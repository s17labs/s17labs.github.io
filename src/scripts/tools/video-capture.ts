/* Frame extraction engine for the Video Toolkit.
 *
 * Seeking a long-GOP file is expensive: every seek decodes from the previous
 * keyframe, which for a 720p clip can cost well over a second per frame. This
 * engine measures that cost once and then picks the cheaper strategy:
 *
 *   seek     — jump to each timestamp (accurate, cost scales with frame count)
 *   playback — play the clip once and grab frames as they are presented
 *              (real-time cost, independent of frame count)
 *
 * Frames are handed back in chunks so the caller can encode (quantize, write)
 * between chunks while the video is paused — that keeps memory bounded and
 * the captured frame aligned with its timestamp. */

export interface CaptureFrame {
  /** Index into the requested `times` array. */
  index: number;
  /** Media time of the presented frame, in seconds. */
  mediaTime: number;
  /** The video element holding the frame — draw it immediately. */
  source: CanvasImageSource;
}

export interface CaptureOptions {
  /** Timestamps to capture, ascending. */
  times: number[];
  /** Frames per chunk. Smaller chunks keep memory low. */
  chunkSize?: number;
  /** Force a strategy instead of letting the engine choose. */
  strategy?: 'auto' | 'seek' | 'playback';
  /** Reports which strategy was picked. */
  onStrategy?: (strategy: 'seek' | 'playback') => void;
  /** Progress after every captured frame. */
  onProgress?: (done: number, total: number) => void;
}

type FrameCallback = VideoFrameRequestCallback;

export class FrameCapturer {
  private readonly video: HTMLVideoElement;
  private readonly chunk: CaptureFrame[] = [];
  private chunkSize: number;
  private onChunk: (frames: CaptureFrame[]) => Promise<void> | void;

  constructor(
    video: HTMLVideoElement,
    options: { chunkSize?: number; onChunk: (frames: CaptureFrame[]) => Promise<void> | void },
  ) {
    this.video = video;
    this.chunkSize = options.chunkSize ?? 24;
    this.onChunk = options.onChunk;
  }

  private get hasFrameCallback(): boolean {
    return typeof this.video.requestVideoFrameCallback === 'function';
  }

  /** Resolve once the video is parked on `time` and its frame is drawable. */
  private seekReady(time: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const onSeeked = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not seek the video.'));
      };
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('Timed out while seeking the video.'));
      }, 15000);
      const cleanup = () => {
        window.clearTimeout(timer);
        this.video.removeEventListener('seeked', onSeeked);
        this.video.removeEventListener('error', onError);
      };
      this.video.addEventListener('seeked', onSeeked);
      this.video.addEventListener('error', onError);
      this.video.currentTime = Math.max(0, time);
    });
  }

  /** Hand a frame to the chunk buffer and flush when the chunk is full. */
  private async push(frame: CaptureFrame): Promise<void> {
    this.chunk.push(frame);
    if (this.chunk.length >= this.chunkSize) await this.flush();
  }

  /** Deliver everything captured so far to the caller. */
  private async flush(): Promise<void> {
    if (!this.chunk.length) return;
    const ready = this.chunk.splice(0, this.chunk.length);
    await this.onChunk(ready);
  }

  async capture(options: CaptureOptions): Promise<void> {
    const { times, onProgress, onStrategy } = options;
    if (!times.length) return;
    this.chunkSize = options.chunkSize ?? this.chunkSize;

    // Probe with the first frame: one seek tells us how expensive seeking is.
    const probeStart = performance.now();
    await this.seekReady(times[0]);
    const seekCost = performance.now() - probeStart;
    this.chunk.push({ index: 0, mediaTime: times[0], source: this.video });
    onProgress?.(1, times.length);

    const pending = times.map((_, i) => i).slice(1);
    if (!pending.length) {
      await this.flush();
      return;
    }

    const span = Math.max(0, times[times.length - 1] - times[0]);
    const seekEstimate = pending.length * seekCost;
    const playbackEstimate = span; // real-time playback of the remaining range
    const wantsPlayback = options.strategy === 'playback';
    const usePlayback =
      wantsPlayback ||
      (options.strategy !== 'seek' &&
        this.hasFrameCallback &&
        pending.length > 1 &&
        playbackEstimate < seekEstimate * 0.75);

    onStrategy?.(usePlayback ? 'playback' : 'seek');

    if (usePlayback) {
      await this.captureByPlayback(times, pending, onProgress);
    } else {
      for (const index of pending) {
        await this.seekReady(times[index]);
        await this.push({ index, mediaTime: times[index], source: this.video });
        onProgress?.(index + 1, times.length);
      }
    }

    await this.flush();
  }

  /** Play through the clip once and grab frames as the browser presents them. */
  private async captureByPlayback(
    times: number[],
    pending: number[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    const video = this.video;
    const wasMuted = video.muted;
    const wasRate = video.playbackRate;
    const wasControls = video.controls;
    const rvfc = video.requestVideoFrameCallback;
    if (!rvfc) throw new Error('Frame callbacks are unavailable.');

    video.muted = true;
    video.playbackRate = 1;
    // The playhead is driven by the capture pass — take the controls away so a
    // stray scrub cannot derail it, and restore them afterwards.
    video.controls = false;

    const remaining = new Set(pending);
    const spacing = times.length > 1 ? (times[times.length - 1] - times[0]) / (times.length - 1) : 0.04;
    const tolerance = Math.max(0.015, spacing / 2);
    let captured = pending.length - remaining.size + 1;

    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        let paused = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          video.pause();
          resolve();
        };
        const step: FrameCallback = (_now, meta) => {
          if (settled || paused) return;
          const mediaTime = meta.mediaTime;
          for (const index of remaining) {
            if (times[index] <= mediaTime + tolerance) {
              remaining.delete(index);
              this.chunk.push({ index, mediaTime, source: video });
              captured += 1;
              onProgress?.(captured, times.length);
            }
          }
          if (!remaining.size) {
            void this.flush().then(finish);
            return;
          }
          if (mediaTime >= times[times.length - 1] + tolerance) {
            void this.flush().then(finish);
            return;
          }
          if (this.chunk.length >= this.chunkSize) {
            // Pause while the caller encodes, then pick up where we left off.
            paused = true;
            video.pause();
            void (async () => {
              await this.flush();
              if (settled) return;
              paused = false;
              try {
                await video.play();
              } catch {
                finish();
                return;
              }
              rvfc.call(video, step);
            })();
            return;
          }
          rvfc.call(video, step);
        };
        // The callback has to be waiting *before* the seek: a frame that the
        // seek presents is only reported to a callback that already exists.
        rvfc.call(video, step);
        this.seekReady(Math.max(0, times[0] - tolerance))
          .then(() => {
            video.play().catch(finish);
          })
          .catch(finish);
      });
    } finally {
      video.pause();
      video.muted = wasMuted;
      video.playbackRate = wasRate;
      video.controls = wasControls;
    }

    // Anything the playback pass missed (dropped frames, odd timestamps) is
    // fetched with a seek so the output never has holes.
    for (const index of [...remaining]) {
      await this.seekReady(times[index]);
      await this.push({ index, mediaTime: times[index], source: video });
      onProgress?.(captured + 1, times.length);
      captured += 1;
    }
  }
}

export interface FrameScanResult {
  /** Presentation time of every frame the browser showed, in order. */
  times: number[];
  /** Average frame rate measured from the scan. */
  fps: number;
  /** Frames the browser skipped — a gap in the presentation times. */
  dropped: number;
}

export interface FrameScanOptions {
  /** Range of frames to record. Playback still starts at the beginning. */
  start?: number;
  end?: number;
  /** Frame rate used to decide how close to the edges still counts. */
  fps?: number | null;
  /** Progress after every frame the browser presents. */
  onProgress?: (seen: number, mediaTime: number) => void;
}

/** Park the video on `time` and wait until the frame is ready to draw. */
export function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(0, time);
    if (Math.abs(video.currentTime - target) < 0.001 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Could not seek the video.'));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out while seeking the video.'));
    }, 15000);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = target;
  });
}

/** Play a clip (or a range of it) once and record the presentation time of
    every frame. This is the only reliable way to count a video's frames:
    container metadata rarely carries an exact count, and the browser's own
    decoder is the ground truth for what will actually be shown.

    Playback always starts at the beginning of the clip, even when only a
    range is wanted — seeking mid-clip makes the decoder catch up, and the
    frames it skips on the way would be missing from the count. */
export async function scanVideoFrames(
  video: HTMLVideoElement,
  options: FrameScanOptions = {},
): Promise<FrameScanResult> {
  const rvfc = video.requestVideoFrameCallback;
  if (!rvfc) throw new Error('This browser cannot count video frames.');
  const wasMuted = video.muted;
  const wasRate = video.playbackRate;
  const wasControls = video.controls;
  video.muted = true;
  video.playbackRate = 1;
  video.controls = false;

  const start = options.start ?? 0;
  const end = options.end ?? video.duration;
  const tolerance = options.fps && options.fps > 0 ? Math.max(0.008, 0.5 / options.fps) : 0.02;
  const from = start - tolerance;
  const to = end + tolerance;

  const times: number[] = [];

  try {
    await new Promise<void>((resolve) => {
      let settled = false;
      let lastMediaTime = -Infinity;
      const finish = () => {
        if (settled) return;
        settled = true;
        video.pause();
        resolve();
      };
      const onEnded = () => finish();
      video.addEventListener('ended', onEnded, { once: true });

      const step: FrameCallback = (_now, meta) => {
        if (settled) return;
        const mediaTime = meta.mediaTime;
        // The same frame can be presented twice (once by a seek, once by
        // playback) — only count each one once.
        if (mediaTime > lastMediaTime) {
          lastMediaTime = mediaTime;
          if (mediaTime >= from && mediaTime <= to) {
            times.push(mediaTime);
            options.onProgress?.(times.length, mediaTime);
          }
        }
        if (mediaTime > to) {
          finish();
          return;
        }
        rvfc.call(video, step);
      };

      // The callback has to be waiting *before* the seek: a frame that the
      // seek presents is only reported to a callback that already exists.
      // Waiting for the seek to land before playing also stops the decoder
      // from racing ahead and dropping frames.
      rvfc.call(video, step);
      // Nudge off zero so the seek always re-presents the very first frame.
      seekTo(video, Math.min(0.0005, video.duration * 0.25))
        .then(() => {
          video.play().catch(finish);
        })
        .catch(finish);
    });
  } finally {
    video.pause();
    video.muted = wasMuted;
    video.playbackRate = wasRate;
    video.controls = wasControls;
  }

  // If the very first frame was never presented to the callback it is still
  // a real frame of the clip — add it back.
  if (from <= 0 && times.length && times[0] > 0.0001) times.unshift(0);

  const first = times[0] ?? 0;
  const last = times[times.length - 1] ?? 0;
  const span = last - first;
  const fps = times.length > 1 && span > 0 ? (times.length - 1) / span : 0;

  // A gap much larger than the typical frame interval means the browser
  // skipped frames — worth telling the user about.
  let dropped = 0;
  if (times.length > 2) {
    const deltas: number[] = [];
    for (let i = 1; i < times.length; i += 1) deltas.push(times[i] - times[i - 1]);
    const sorted = deltas.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 0;
    if (median > 0) {
      for (const delta of deltas) if (delta > median * 1.8) dropped += 1;
    }
  }

  return { times, fps, dropped };
}
