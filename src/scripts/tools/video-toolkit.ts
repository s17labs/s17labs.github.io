import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { iconSvg } from '../../icons';
import { announce, downloadBlob, setupDropZone, splitFileName } from './lib';
import { restoreToolState } from './tool-state';
import { downloadResultsAsZip, type ZipExportOptions } from './zip-export';
import { FrameCapturer, scanVideoFrames, seekTo, type FrameScanResult } from './video-capture';
import {
  MAX_GIF_FRAMES,
  MAX_SHEET_FRAMES,
  MAX_TOTAL_SHEET_FRAMES,
  applyStride,
  clamp,
  estimateFrameCount,
  estimateTotalFrames,
  formatBytes,
  formatDuration,
  formatTimecode,
  frameRangeLabel,
  frameTimesFromFps,
  planExtraction,
  sampleTimes,
  sheetFileName,
  sheetGrid,
  splitIntoSheets,
  strideLabel,
  timesInRange,
  simplifyAspect,
  type SheetLayoutMode,
} from './video-utils';

/* Video Toolkit — a handful of small, local video tools:
   1. load a video   2. details & trim   3. GIF maker
   4. frame sheets   5. frame grabber
   Everything decodes and encodes in the browser; nothing is uploaded. */

const STATE_KEY = 's17-video-toolkit-v1';
const MAX_FPS_SAMPLE_SECONDS = 2.5;
/** Preview frames are cached only while they stay under this many bytes. */
const MAX_PREVIEW_CACHE_BYTES = 40_000_000;

type LoopMode = 'forever' | 'once' | '2' | '3' | '5';
type PaletteMode = 'per-frame' | 'shared';
type SheetSampling = 'even' | 'all' | 'stride';

const saved = restoreToolState(STATE_KEY, {
  gifWidth: 480,
  gifFps: 12,
  gifColors: 128,
  gifSpeed: 1,
  gifLoop: 'forever' as LoopMode,
  gifPalette: 'shared' as PaletteMode,
  sheetCount: 12,
  sheetSampling: 'even' as SheetSampling,
  sheetStride: 2,
  sheetLayout: 'grid' as SheetLayoutMode,
  sheetCell: 240,
  sheetTimestamps: true,
  sheetHeader: true,
  sheetFormat: 'png' as 'png' | 'jpeg',
  sheetQuality: 90,
});

// ── DOM refs ─────────────────────────────────────────────────────────────
const dropZone = document.getElementById('drop-zone')!;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const dzEmpty = document.getElementById('dz-empty')!;
const dzFilled = document.getElementById('dz-filled')!;
const dzFileName = document.getElementById('dz-file-name')!;
const dzMeta = document.getElementById('dz-meta')!;
const dzChangeBtn = document.getElementById('dz-change-btn')!;
const uploadError = document.getElementById('upload-error')!;

const videoPanel = document.getElementById('video-panel')!;
const gifPanel = document.getElementById('gif-panel')!;
const sheetPanel = document.getElementById('sheet-panel')!;
const grabPanel = document.getElementById('grab-panel')!;
const video = document.getElementById('video-preview') as HTMLVideoElement;

const infoFormat = document.getElementById('info-format')!;
const infoResolution = document.getElementById('info-resolution')!;
const infoAspect = document.getElementById('info-aspect')!;
const infoDuration = document.getElementById('info-duration')!;
const infoFps = document.getElementById('info-fps')!;
const infoFrames = document.getElementById('info-frames')!;
const infoSize = document.getElementById('info-size')!;
const scanFramesBtn = document.getElementById('scan-frames-btn') as HTMLButtonElement;
const scanFramesStatus = document.getElementById('scan-frames-status')!;

const trimStartInput = document.getElementById('trim-start') as HTMLInputElement;
const trimEndInput = document.getElementById('trim-end') as HTMLInputElement;
const trimStartBtn = document.getElementById('trim-start-btn') as HTMLButtonElement;
const trimEndBtn = document.getElementById('trim-end-btn') as HTMLButtonElement;
const trimSummary = document.getElementById('trim-summary')!;

const gifWidthRow = document.getElementById('gif-width-row')!;
const gifFps = document.getElementById('gif-fps') as HTMLInputElement;
const gifFpsValue = document.getElementById('gif-fps-value')!;
const gifColors = document.getElementById('gif-colors') as HTMLInputElement;
const gifColorsValue = document.getElementById('gif-colors-value')!;
const gifSpeedInput = document.getElementById('gif-speed') as HTMLInputElement;
const gifSpeedValue = document.getElementById('gif-speed-value')!;
const gifLoopRow = document.getElementById('gif-loop-row')!;
const gifPaletteRow = document.getElementById('gif-palette-row')!;
const gifPaletteNote = document.getElementById('gif-palette-note')!;
const gifEstimate = document.getElementById('gif-estimate')!;
const gifBtn = document.getElementById('gif-btn') as HTMLButtonElement;
const gifProgressWrap = document.getElementById('gif-progress-wrap')!;
const gifProgressFill = document.getElementById('gif-progress-fill')!;
const gifProgressLabel = document.getElementById('gif-progress-label')!;
const gifResult = document.getElementById('gif-result')!;
const gifPreviewWrap = document.getElementById('gif-preview-wrap')!;
const gifCanvas = document.getElementById('gif-canvas') as HTMLCanvasElement;
const gifPreviewImg = document.getElementById('gif-preview-img') as HTMLImageElement;
const gifPreviewPlay = document.getElementById('gif-preview-play') as HTMLButtonElement;
const gifPreviewLoop = document.getElementById('gif-preview-loop') as HTMLInputElement;
const gifPreviewHide = document.getElementById('gif-preview-hide') as HTMLInputElement;
const gifPreviewInfo = document.getElementById('gif-preview-info')!;
const gifMeta = document.getElementById('gif-meta')!;
const gifDownloadBtn = document.getElementById('gif-download-btn') as HTMLButtonElement;

const sheetCountInput = document.getElementById('sheet-count') as HTMLInputElement;
const sheetCountPresets = document.getElementById('sheet-count-presets')!;
const sheetCountField = document.getElementById('sheet-count-field')!;
const sheetSamplingRow = document.getElementById('sheet-sampling-row')!;
const sheetSamplingNote = document.getElementById('sheet-sampling-note')!;
const sheetStrideField = document.getElementById('sheet-stride-field')!;
const sheetStrideInput = document.getElementById('sheet-stride') as HTMLInputElement;
const sheetStrideNote = document.getElementById('sheet-stride-note')!;
const sheetLayoutRow = document.getElementById('sheet-layout-row')!;
const sheetCell = document.getElementById('sheet-cell') as HTMLInputElement;
const sheetCellValue = document.getElementById('sheet-cell-value')!;
const sheetTimestamps = document.getElementById('sheet-timestamps') as HTMLInputElement;
const sheetHeader = document.getElementById('sheet-header') as HTMLInputElement;
const sheetFormatRow = document.getElementById('sheet-format-row')!;
const sheetQualityField = document.getElementById('sheet-quality-field')!;
const sheetQuality = document.getElementById('sheet-quality') as HTMLInputElement;
const sheetQualityValue = document.getElementById('sheet-quality-value')!;
const sheetPlan = document.getElementById('sheet-plan')!;
const sheetPlanSummary = document.getElementById('sheet-plan-summary')!;
const sheetBtn = document.getElementById('sheet-btn') as HTMLButtonElement;
const sheetProgressWrap = document.getElementById('sheet-progress-wrap')!;
const sheetProgressFill = document.getElementById('sheet-progress-fill')!;
const sheetProgressLabel = document.getElementById('sheet-progress-label')!;
const sheetResult = document.getElementById('sheet-result')!;
const sheetList = document.getElementById('sheet-list')!;
const sheetDownloadAllBtn = document.getElementById('sheet-download-all-btn') as HTMLButtonElement;
const sheetZipWrap = document.getElementById('sheet-zip-progress-wrap')!;
const sheetZipFill = document.getElementById('sheet-zip-progress-fill')!;
const sheetZipLabel = document.getElementById('sheet-zip-progress-label')!;

const snapshotBtn = document.getElementById('snapshot-btn') as HTMLButtonElement;
const snapshotCopyBtn = document.getElementById('snapshot-copy-btn') as HTMLButtonElement;
const snapshotResult = document.getElementById('snapshot-result')!;
const snapshotImg = document.getElementById('snapshot-img') as HTMLImageElement;
const snapshotMeta = document.getElementById('snapshot-meta')!;
const snapshotDownloadBtn = document.getElementById('snapshot-download-btn') as HTMLButtonElement;

// ── State ─────────────────────────────────────────────────────────────────
interface VideoMeta {
  file: File;
  url: string;
  duration: number;
  width: number;
  height: number;
  fps: number | null;
}

let meta: VideoMeta | null = null;
let busy = false;

let gifWidth = [240, 320, 480, 640].includes(saved.gifWidth) ? saved.gifWidth : 480;
let gifSpeed = clamp(saved.gifSpeed || 1, 0.25, 4);
let gifLoop: LoopMode = ['forever', 'once', '2', '3', '5'].includes(saved.gifLoop) ? saved.gifLoop : 'forever';
let gifPalette: PaletteMode = saved.gifPalette === 'per-frame' ? 'per-frame' : 'shared';
let sheetCount = clamp(Math.round(saved.sheetCount || 12), 2, 200);
let sheetSampling: SheetSampling = ['even', 'all', 'stride'].includes(saved.sheetSampling)
  ? saved.sheetSampling
  : 'even';
let sheetStride = clamp(Math.round(saved.sheetStride || 2), 2, 1000);
let sheetLayout: SheetLayoutMode = saved.sheetLayout === 'strip' ? 'strip' : 'grid';
let sheetFormat: 'png' | 'jpeg' = saved.sheetFormat === 'jpeg' ? 'jpeg' : 'png';

/** Exact per-frame presentation times, once the user has counted them. */
let frameScan: FrameScanResult | null = null;
/** Exact frame times for one trim range, found while exporting. */
let rangeScan: { start: number; end: number; times: number[]; fps: number } | null = null;
let scanning = false;

let gifBlob: Blob | null = null;
let gifObjectUrl: string | null = null;
let sheetResults: { blob: Blob; name: string }[] = [];
let sheetThumbs: string[] = [];
let snapshotBlob: Blob | null = null;
let snapshotUrl: string | null = null;
let snapshotTime = 0;

// GIF preview state — the encoded frames are kept so the preview can pause,
// loop, and report which frame is on screen.
interface PreviewFrame {
  index: Uint8Array;
  palette: number[][];
}
let previewFrames: PreviewFrame[] = [];
let previewCanvasCtx: CanvasRenderingContext2D | null = null;
let previewImageData: ImageData | null = null;
let previewPixels: Uint8ClampedArray<ArrayBuffer> | null = null;
let previewFrameIndex = 0;
let previewLastTick = 0;
let previewDelay = 100;
let previewPlaying = true;
let previewRaf = 0;

const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d', { willReadFrequently: true })!;

// ── Helpers ──────────────────────────────────────────────────────────────
function baseName(name: string): string {
  const { base } = splitFileName(name);
  return base || 'video';
}

function setProgress(
  wrap: HTMLElement,
  fill: HTMLElement,
  value: number,
  label: HTMLElement,
  text: string,
): void {
  wrap.classList.add('visible');
  const pct = Math.round(clamp(value, 0, 1) * 100);
  fill.style.width = `${pct}%`;
  fill.parentElement?.setAttribute('aria-valuenow', String(pct));
  label.textContent = text;
}

function hideProgress(wrap: HTMLElement): void {
  wrap.classList.remove('visible');
}

/** The controls that fight over the <video> element while it is decoding.
    They lock together so a half-finished export can never be interrupted by
    a second capture, and they unlock together when it is done. */
function lockVideoControls(locked: boolean): void {
  gifBtn.disabled = locked;
  sheetBtn.disabled = locked;
  scanFramesBtn.disabled = locked;
  snapshotBtn.disabled = locked;
  trimStartBtn.disabled = locked;
  trimEndBtn.disabled = locked;
}

function getTrimRange(): { start: number; end: number } {
  const duration = meta?.duration ?? 0;
  const start = clamp(Number(trimStartInput.value) || 0, 0, duration);
  const end = clamp(Number(trimEndInput.value) || 0, 0, duration);
  return start <= end ? { start, end } : { start: end, end: start };
}

const clipboardImages = Boolean(navigator.clipboard) && typeof ClipboardItem !== 'undefined';

async function copyBlobAsPng(makePng: () => Promise<Blob | null>): Promise<boolean> {
  if (!clipboardImages) return false;
  try {
    const blob = await makePng();
    if (!blob) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text.length;
  while (cut > 1 && ctx.measureText(`${text.slice(0, cut)}…`).width > maxWidth) cut -= 1;
  return `${text.slice(0, cut)}…`;
}

/** Sample a few seconds of muted playback to estimate the average frame rate. */
async function sampleAverageFps(): Promise<number | null> {
  const rvfc = video.requestVideoFrameCallback;
  if (!rvfc) return null;
  const wasMuted = video.muted;
  video.muted = true;
  try {
    return await new Promise<number | null>((resolve) => {
      let first = -1;
      let last = -1;
      let count = 0;
      let settled = false;
      const timeout = window.setTimeout(() => finish(), (MAX_FPS_SAMPLE_SECONDS + 0.5) * 1000);
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        video.pause();
        try {
          video.currentTime = 0;
        } catch {
          /* non-seekable stream — nothing to reset */
        }
        resolve(count > 1 && last > first ? (count - 1) / (last - first) : null);
      };
      const onFrame = (_now: number, frameMeta: { mediaTime: number }) => {
        if (settled) return;
        if (first < 0) first = frameMeta.mediaTime;
        last = frameMeta.mediaTime;
        count += 1;
        if (last - first >= MAX_FPS_SAMPLE_SECONDS || count >= 120) {
          finish();
          return;
        }
        rvfc.call(video, onFrame);
      };
      video.addEventListener('error', finish, { once: true });
      // The callback has to be waiting before the seek, and the seek has to
      // land before playback starts — otherwise the decoder races ahead and
      // drops a frame, which skews the average.
      rvfc.call(video, onFrame);
      seekTo(video, Math.min(0.0005, video.duration * 0.25))
        .then(() => {
          video.play().catch(finish);
        })
        .catch(finish);
    });
  } finally {
    video.muted = wasMuted;
  }
}

// ── Frame count ───────────────────────────────────────────────────────────

/** The total number of frames in the clip — exact after a scan, estimated
    from the sampled frame rate before that. */
function totalFrameCount(): number | null {
  if (!meta) return null;
  if (frameScan) return frameScan.times.length;
  return estimateTotalFrames(meta.duration, meta.fps);
}

function updateFrameCount(): void {
  if (!meta) {
    infoFrames.textContent = '—';
    return;
  }
  if (frameScan) {
    const { times, fps, dropped } = frameScan;
    infoFrames.textContent = `${times.length.toLocaleString()}`;
    infoFrames.title = dropped
      ? `Counted exactly — ${dropped} frame${dropped === 1 ? ' was' : 's were'} skipped by the browser during playback.`
      : `Counted exactly — ${fps.toFixed(2)} fps average.`;
    return;
  }
  const estimate = estimateTotalFrames(meta.duration, meta.fps);
  infoFrames.textContent = estimate ? `≈ ${estimate.toLocaleString()}` : '—';
  infoFrames.title = estimate
    ? `Estimated from ${meta.fps?.toFixed(2)} fps × ${meta.duration.toFixed(1)}s. Count every frame for an exact number.`
    : 'Frame rate unknown — count every frame for an exact number.';
}

/** Play the clip once and count the frames the browser actually presents. */
async function scanFrames(): Promise<void> {
  if (!meta || busy || scanning) return;
  const current = meta;
  scanning = true;
  lockVideoControls(true);
  scanFramesBtn.setAttribute('aria-busy', 'true');
  scanFramesBtn.innerHTML = `${iconSvg('circle-notch', 'spin')}Counting…`;
  scanFramesStatus.textContent = 'Playing the clip once, muted…';

  try {
    const result = await scanVideoFrames(video, {
      fps: current.fps,
      onProgress: (seen, mediaTime) => {
        scanFramesStatus.textContent = `Counting… ${seen} frames · ${mediaTime.toFixed(1)}s`;
      },
    });
    if (!meta || meta.url !== current.url) return; // a different video was loaded
    frameScan = result;
    if (result.fps > 0 && meta.fps === null) meta.fps = result.fps;
    infoFps.textContent = result.fps > 0 ? `${result.fps.toFixed(2)} fps avg` : infoFps.textContent;
    scanFramesStatus.textContent = result.dropped
      ? `Counted ${result.times.length} frames exactly — the browser skipped ${result.dropped} during playback.`
      : `Counted ${result.times.length} frames exactly.`;
    announce(`Counted ${result.times.length} frames.`);
  } catch (error) {
    console.error(error);
    scanFramesStatus.textContent = 'This browser cannot count video frames.';
  } finally {
    scanning = false;
    lockVideoControls(false);
    scanFramesBtn.removeAttribute('aria-busy');
    scanFramesBtn.innerHTML = `${iconSvg('film')}Count every frame`;
    updateFrameCount();
    updateEstimates();
  }
}

scanFramesBtn.addEventListener('click', () => {
  void scanFrames();
});

// ── Upload ───────────────────────────────────────────────────────────────
function isAcceptedFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|m4v|mov|webm|mkv|avi|ogv|mpg|mpeg)$/i.test(file.name);
}

function showUploadError(message: string): void {
  uploadError.textContent = message;
  uploadError.classList.add('visible');
}

function clearUploadError(): void {
  uploadError.textContent = '';
  uploadError.classList.remove('visible');
}

function resetOutputs(): void {
  gifBlob = null;
  sheetResults = [];
  snapshotBlob = null;
  frameScan = null;
  rangeScan = null;
  for (const url of [gifObjectUrl, ...sheetThumbs, snapshotUrl]) {
    if (url) URL.revokeObjectURL(url);
  }
  gifObjectUrl = null;
  sheetThumbs = [];
  snapshotUrl = null;
  previewFrames = [];
  previewFrameIndex = 0;
  gifResult.hidden = true;
  sheetResult.hidden = true;
  snapshotResult.hidden = true;
  snapshotCopyBtn.disabled = true;
  sheetDownloadAllBtn.disabled = true;
  hideProgress(gifProgressWrap);
  hideProgress(sheetProgressWrap);
  hideProgress(sheetZipWrap);
}

function populateMeta(): void {
  if (!meta) return;
  const { file, duration, width, height } = meta;
  const mime = file.type || 'video (unknown container)';
  infoFormat.textContent = mime.replace('video/', '').toUpperCase();
  infoFormat.title = mime;
  infoResolution.textContent = `${width} × ${height}`;
  infoAspect.textContent = simplifyAspect(width, height);
  infoDuration.textContent = formatDuration(duration);
  infoFps.textContent = 'Sampling…';
  infoSize.textContent = formatBytes(file.size);
  infoFrames.textContent = '—';
  scanFramesStatus.textContent =
    'Plays the clip once, muted, and counts the frames the browser actually shows.';

  trimStartInput.value = '0';
  trimEndInput.value = duration.toFixed(1);
  trimStartInput.max = String(duration);
  trimEndInput.max = String(duration);
  updateTrimUi();
}

function loadVideo(file: File): void {
  clearUploadError();
  resetOutputs();
  if (meta) URL.revokeObjectURL(meta.url);
  meta = null;

  const url = URL.createObjectURL(file);
  let settled = false;
  const timer = window.setTimeout(() => {
    if (settled) return;
    settled = true;
    showUploadError('Timed out while reading that file. Try a different video.');
  }, 15000);

  const onLoaded = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!video.videoWidth || !video.videoHeight || duration <= 0) {
      showUploadError('That file has no readable video track.');
      return;
    }
    meta = { file, url, duration, width: video.videoWidth, height: video.videoHeight, fps: null };
    populateMeta();
    videoPanel.hidden = false;
    gifPanel.hidden = false;
    sheetPanel.hidden = false;
    grabPanel.hidden = false;
    void sampleAverageFps().then((fps) => {
      if (!meta || meta.url !== url) return; // a different video was loaded meanwhile
      meta.fps = fps;
      infoFps.textContent = fps ? `${fps.toFixed(2)} fps avg` : 'Not available';
      updateFrameCount();
      updateEstimates();
    });
  };

  video.addEventListener('loadedmetadata', onLoaded, { once: true });
  video.addEventListener(
    'error',
    () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      showUploadError('This browser could not decode that file. Try an MP4 (H.264) or WebM.');
    },
    { once: true },
  );

  video.src = url;
  video.load();

  dzEmpty.style.display = 'none';
  dzFilled.classList.add('visible');
  dzFileName.textContent = file.name;
  dzFileName.title = file.name;
  dzMeta.textContent = formatBytes(file.size);
  dropZone.removeAttribute('role');
  dropZone.removeAttribute('tabindex');
  dropZone.removeAttribute('aria-label');
  dropZone.removeAttribute('aria-describedby');
}

setupDropZone({
  zone: dropZone,
  input: fileInput,
  changeButton: dzChangeBtn,
  accept: isAcceptedFile,
  onFiles: (files) => {
    const file = files[0];
    if (file) loadVideo(file);
  },
});

// ── Trim ─────────────────────────────────────────────────────────────────
function updateTrimUi(): void {
  const { start, end } = getTrimRange();
  // A cached range scan only applies to the range it was taken from.
  if (rangeScan && (Math.abs(rangeScan.start - start) > 0.02 || Math.abs(rangeScan.end - end) > 0.02)) {
    rangeScan = null;
  }
  trimSummary.textContent = `Clip: ${formatTimecode(start)} – ${formatTimecode(end)} (${(end - start).toFixed(1)}s)`;
  updateEstimates();
}

function normalizeTrim(changed: 'start' | 'end'): void {
  if (!meta) return;
  const duration = meta.duration;
  let start = Number(trimStartInput.value);
  let end = Number(trimEndInput.value);
  if (!Number.isFinite(start)) start = 0;
  if (!Number.isFinite(end)) end = duration;
  start = clamp(start, 0, duration);
  end = clamp(end, 0, duration);
  if (end - start < 0.1) {
    if (changed === 'start') end = clamp(start + 0.1, 0, duration);
    else start = clamp(end - 0.1, 0, duration);
    if (end - start < 0.1) {
      start = 0;
      end = duration;
    }
  }
  trimStartInput.value = start.toFixed(1);
  trimEndInput.value = end.toFixed(1);
  updateTrimUi();
}

trimStartInput.addEventListener('input', () => updateTrimUi());
trimEndInput.addEventListener('input', () => updateTrimUi());
trimStartInput.addEventListener('change', () => normalizeTrim('start'));
trimEndInput.addEventListener('change', () => normalizeTrim('end'));
trimStartBtn.addEventListener('click', () => {
  trimStartInput.value = video.currentTime.toFixed(1);
  normalizeTrim('start');
});
trimEndBtn.addEventListener('click', () => {
  trimEndInput.value = video.currentTime.toFixed(1);
  normalizeTrim('end');
});

// ── Option controls ──────────────────────────────────────────────────────
function wireChoiceRow(
  row: HTMLElement,
  attr: string,
  onPick: (value: string) => void,
): (value: string) => void {
  const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>('.choice-btn'));
  const apply = (value: string): void => {
    for (const btn of buttons) {
      const active = btn.dataset[attr] === value;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  };
  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const value = btn.dataset[attr];
      if (value === undefined) return;
      // Move the pressed state first — the picker callbacks only change the
      // data, so without this the row would keep highlighting the old choice.
      apply(value);
      onPick(value);
    });
  }
  return apply;
}

const applyGifWidth = wireChoiceRow(gifWidthRow, 'width', (value) => {
  gifWidth = Number(value);
  persist();
  updateEstimates();
});
const applyGifLoop = wireChoiceRow(gifLoopRow, 'loop', (value) => {
  gifLoop = value as LoopMode;
  persist();
});
const applyGifPalette = wireChoiceRow(gifPaletteRow, 'palette', (value) => {
  gifPalette = value === 'shared' ? 'shared' : 'per-frame';
  gifPaletteNote.textContent =
    gifPalette === 'shared'
      ? 'Shared builds one palette from sampled frames — faster export and a smaller file.'
      : 'Per frame re-colors every frame for the best color accuracy — slower on long clips.';
  persist();
});
const applySheetLayout = wireChoiceRow(sheetLayoutRow, 'layout', (value) => {
  sheetLayout = value === 'strip' ? 'strip' : 'grid';
  persist();
  updateEstimates();
});
const applySheetFormat = wireChoiceRow(sheetFormatRow, 'format', (value) => {
  sheetFormat = value === 'jpeg' ? 'jpeg' : 'png';
  sheetQualityField.hidden = sheetFormat !== 'jpeg';
  persist();
});
const applySheetCount = wireChoiceRow(sheetCountPresets, 'count', (value) => {
  sheetCountInput.value = value;
  sheetCount = Number(value);
  persist();
  updateEstimates();
});
const applySheetSampling = wireChoiceRow(sheetSamplingRow, 'sampling', (value) => {
  sheetSampling = value as SheetSampling;
  persist();
  applySamplingUi();
  updateEstimates();
});

/** Show or hide the controls that only apply to the current sampling mode. */
function applySamplingUi(): void {
  const even = sheetSampling === 'even';
  sheetCountField.hidden = !even;
  sheetStrideField.hidden = sheetSampling !== 'stride';
  sheetStrideNote.textContent =
    sheetSampling === 'stride'
      ? `${strideLabel(sheetStride)} of the ${totalFrameCount()?.toLocaleString() ?? '—'} frames in the clip.`
      : '2 = every other frame, 3 = every third frame…';
  sheetSamplingNote.textContent =
    sheetSampling === 'even'
      ? 'Evenly spaced picks the frame count you choose, spread across the trimmed clip.'
      : sheetSampling === 'all'
        ? 'Every frame walks the clip and keeps each frame it finds in the trimmed range.'
        : `Keeps ${strideLabel(sheetStride)} from the trimmed range — the rest are skipped.`;
}

gifFps.value = String(clamp(Math.round(saved.gifFps || 12), 1, 30));
gifColors.value = String(clamp(Math.round(saved.gifColors || 128), 16, 256));
gifSpeedInput.value = String(gifSpeed);
sheetCell.value = String(clamp(Math.round(saved.sheetCell || 240), 120, 400));
sheetQuality.value = String(clamp(Math.round(saved.sheetQuality || 90), 50, 100));
sheetCountInput.value = String(sheetCount);
sheetStrideInput.value = String(sheetStride);
sheetTimestamps.checked = saved.sheetTimestamps !== false;
sheetHeader.checked = saved.sheetHeader !== false;

gifFpsValue.textContent = `${gifFps.value} fps`;
gifColorsValue.textContent = gifColors.value;
gifSpeedValue.textContent = `${gifSpeedInput.value}×`;
sheetCellValue.textContent = `${sheetCell.value}px`;
sheetQualityValue.textContent = `${sheetQuality.value}%`;

applyGifWidth(String(gifWidth));
applyGifLoop(gifLoop);
applyGifPalette(gifPalette);
applySheetLayout(sheetLayout);
applySheetFormat(sheetFormat);
applySheetCount(String(sheetCount));
applySheetSampling(sheetSampling);

gifFps.addEventListener('input', () => {
  gifFpsValue.textContent = `${gifFps.value} fps`;
  persist();
  updateEstimates();
});
gifColors.addEventListener('input', () => {
  gifColorsValue.textContent = gifColors.value;
  persist();
});
gifSpeedInput.addEventListener('input', () => {
  gifSpeed = Number(gifSpeedInput.value);
  gifSpeedValue.textContent = `${gifSpeed}×`;
  persist();
  updateEstimates();
});
sheetCell.addEventListener('input', () => {
  sheetCellValue.textContent = `${sheetCell.value}px`;
  persist();
  updateEstimates();
});
sheetQuality.addEventListener('input', () => {
  sheetQualityValue.textContent = `${sheetQuality.value}%`;
  persist();
});
sheetCountInput.addEventListener('input', () => {
  const value = clamp(Math.round(Number(sheetCountInput.value) || 0), 2, 200);
  sheetCount = value;
  // Keep the preset row honest: a typed number that is not a preset clears it.
  applySheetCount(String(value));
  persist();
  updateEstimates();
});
sheetCountInput.addEventListener('change', () => {
  sheetCountInput.value = String(sheetCount);
});
sheetStrideInput.addEventListener('input', () => {
  sheetStride = clamp(Math.round(Number(sheetStrideInput.value) || 0), 2, 1000);
  persist();
  applySamplingUi();
  updateEstimates();
});
sheetStrideInput.addEventListener('change', () => {
  sheetStrideInput.value = String(sheetStride);
});
sheetTimestamps.addEventListener('change', () => {
  persist();
  updateEstimates();
});
sheetHeader.addEventListener('change', () => {
  persist();
  updateEstimates();
});

// ── Persisted state ──────────────────────────────────────────────────────
function collectState() {
  return {
    gifWidth,
    gifFps: Number(gifFps.value),
    gifColors: Number(gifColors.value),
    gifSpeed: Number(gifSpeedInput.value),
    gifLoop,
    gifPalette,
    sheetCount,
    sheetSampling,
    sheetStride,
    sheetLayout,
    sheetCell: Number(sheetCell.value),
    sheetTimestamps: sheetTimestamps.checked,
    sheetHeader: sheetHeader.checked,
    sheetFormat,
    sheetQuality: Number(sheetQuality.value),
  };
}

function persist(): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(collectState()));
  } catch {
    /* storage unavailable — settings just won't persist */
  }
}

// ── Estimates ────────────────────────────────────────────────────────────
function updateEstimates(): void {
  if (!meta) return;
  const { start, end } = getTrimRange();
  const span = Math.max(0, end - start);
  const fps = Number(gifFps.value);
  const wanted = Math.floor(span * fps);
  const count = estimateFrameCount(start, end, fps, MAX_GIF_FRAMES);
  const capped = wanted > MAX_GIF_FRAMES;
  gifEstimate.textContent =
    span <= 0
      ? 'Set a trim range with a non-zero length to convert.'
      : `≈ ${count} frames at ${(count / span).toFixed(1)} fps from a ${formatDuration(span)} clip` +
        (capped ? ` (capped at ${MAX_GIF_FRAMES} frames)` : '') +
        (gifSpeed !== 1 ? ` · plays at ${gifSpeed}×` : '');

  const aspect = meta.height / meta.width;
  const cellW = clamp(Math.round(Number(sheetCell.value)), 120, 400);
  const cellH = Math.max(2, Math.round(cellW * aspect));
  const headerH = sheetHeader.checked ? 46 : 0;
  const labelH = sheetTimestamps.checked ? 22 : 0;
  const pad = 12;
  const gap = 8;

  renderSheetPlan({ start, end, cellW, cellH, headerH, labelH, pad, gap });
}

/** How the sheet sampling resolves into a concrete list of frame times. */
interface ResolvedSampling {
  /** Timestamps that will be captured. */
  times: number[];
  /** How many frames the clip holds inside the range, before striding. */
  inRange: number;
  /** True when the numbers come from an exact frame scan. */
  exact: boolean;
  /** Short phrase describing the mode, e.g. "every 3rd frame". */
  mode: string;
}

function resolveSampling(start: number, end: number, rangeTimes?: number[]): ResolvedSampling {
  const fps = meta?.fps ?? null;
  if (sheetSampling === 'even') {
    return {
      times: sampleTimes(start, end, sheetCount),
      inRange: sheetCount,
      exact: true,
      mode: 'evenly spaced',
    };
  }

  // "Every frame" and "every Nth" walk the clip's real frames. With an exact
  // scan we know where they are; without one we fall back to the frame rate.
  const cachedRange =
    rangeScan && Math.abs(rangeScan.start - start) < 0.02 && Math.abs(rangeScan.end - end) < 0.02
      ? rangeScan.times
      : undefined;
  const all =
    rangeTimes ??
    cachedRange ??
    (frameScan
      ? timesInRange(frameScan.times, start, end, frameScan.fps || fps)
      : frameTimesFromFps(
          start,
          end,
          fps ?? 0,
          estimateTotalFrames(meta?.duration ?? 0, meta?.fps ?? null) ?? undefined,
        ));

  if (sheetSampling === 'all') {
    return {
      times: all,
      inRange: all.length,
      exact: Boolean(frameScan) || Boolean(cachedRange),
      mode: 'every frame',
    };
  }
  const kept = applyStride(all, sheetStride);
  return {
    times: kept,
    inRange: all.length,
    exact: Boolean(frameScan) || Boolean(cachedRange),
    mode: strideLabel(sheetStride),
  };
}

/** Draw the "what you are about to get" preview before anything is exported. */
function setSheetPlanSummary(text: string): void {
  if (sheetPlanSummary.textContent !== text) sheetPlanSummary.textContent = text;
}

function renderSheetPlan(options: {
  start: number;
  end: number;
  cellW: number;
  cellH: number;
  headerH: number;
  labelH: number;
  pad: number;
  gap: number;
}): void {
  const { start, end, cellW, cellH, headerH, labelH, pad, gap } = options;
  const span = Math.max(0, end - start);
  if (!meta || span <= 0) {
    sheetPlan.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'sheet-plan-warn';
    note.textContent = 'Set a trim range longer than zero to build sheets.';
    sheetPlan.append(note);
    setSheetPlanSummary('No sheets — set a trim range longer than zero.');
    return;
  }

  const resolved = resolveSampling(start, end);
  const total = resolved.times.length;
  const ranges = splitIntoSheets(total, MAX_SHEET_FRAMES);

  sheetPlan.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'sheet-plan-head';
  const exactMark = resolved.exact ? '' : '≈ ';
  const sampled =
    sheetSampling === 'stride'
      ? `${exactMark}${total.toLocaleString()} of ${resolved.inRange.toLocaleString()} frames`
      : `${exactMark}${total.toLocaleString()} frame${total === 1 ? '' : 's'}`;
  const summary = `${sampled} sampled · ${resolved.mode} · ${ranges.length} sheet${ranges.length === 1 ? '' : 's'}`;
  head.innerHTML =
    `<strong>${sampled}</strong> sampled` +
    ` · ${resolved.mode} · ${ranges.length} sheet${ranges.length === 1 ? '' : 's'}`;
  sheetPlan.append(head);
  // The visible plan is rebuilt on every change, so it cannot be the live
  // region itself — the summary line announces the same numbers politely.
  setSheetPlanSummary(summary);

  if (!resolved.exact) {
    const note = document.createElement('p');
    note.className = 'sheet-plan-note';
    note.textContent =
      'Estimated from the frame rate — use “Count every frame” in the details above for exact numbers.';
    sheetPlan.append(note);
  }

  const list = document.createElement('ul');
  list.className = 'sheet-plan-list';
  for (const range of ranges) {
    const { cols, rows } = sheetGrid(range.count, sheetLayout);
    const width = pad * 2 + cols * cellW + (cols - 1) * gap;
    const height = pad * 2 + headerH + rows * (cellH + labelH) + (rows - 1) * gap;
    const item = document.createElement('li');
    item.className = 'sheet-plan-row';
    item.innerHTML =
      `<b>Sheet ${range.index}${ranges.length > 1 ? ` of ${ranges.length}` : ''}</b>` +
      `<span>${range.count} frame${range.count === 1 ? '' : 's'}</span>` +
      `<span>${frameRangeLabel(range.from, range.to)}</span>` +
      `<span>${cols}×${rows}</span>` +
      `<span>${width}×${height}px</span>`;
    list.append(item);
  }
  sheetPlan.append(list);

  if (total === 0) {
    const warn = document.createElement('p');
    warn.className = 'sheet-plan-warn';
    warn.textContent = 'No frames in this range — widen the trim or pick a smaller stride.';
    sheetPlan.append(warn);
    setSheetPlanSummary('No frames in this range — widen the trim or pick a smaller stride.');
  } else if (total > MAX_TOTAL_SHEET_FRAMES) {
    const warn = document.createElement('p');
    warn.className = 'sheet-plan-warn';
    warn.textContent =
      `That is ${total.toLocaleString()} frames — over the ${MAX_TOTAL_SHEET_FRAMES.toLocaleString()} frame limit. ` +
      'Use a bigger stride or a shorter trim range.';
    sheetPlan.append(warn);
    setSheetPlanSummary(
      `Too many frames — ${total.toLocaleString()} sampled, the limit is ${MAX_TOTAL_SHEET_FRAMES.toLocaleString()}.`,
    );
  }
}

/** Build one palette from several frames — a small contact sheet of the
    sampled frames is quantized once, so every frame shares its colors. */
function buildSharedPalette(
  frames: { pixels: ImageData }[],
  colors: number,
  width: number,
  height: number,
): [number, number, number][] {
  const sample = frames.slice(0, 8);
  if (sample.length === 1) return quantize(sample[0].pixels.data, colors, { format: 'rgb565' });
  const cols = Math.ceil(Math.sqrt(sample.length));
  const rows = Math.ceil(sample.length / cols);
  const thumbW = Math.max(2, Math.round(width / 4));
  const thumbH = Math.max(2, Math.round(height / 4));
  const canvas = document.createElement('canvas');
  canvas.width = cols * thumbW;
  canvas.height = rows * thumbH;
  const ctx = canvas.getContext('2d')!;
  sample.forEach((frame, i) => {
    const buffer = document.createElement('canvas');
    buffer.width = width;
    buffer.height = height;
    const bctx = buffer.getContext('2d')!;
    bctx.putImageData(frame.pixels, 0, 0);
    ctx.drawImage(buffer, (i % cols) * thumbW, Math.floor(i / cols) * thumbH, thumbW, thumbH);
  });
  const merged = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return quantize(merged.data, colors, { format: 'rgb565' });
}

// ── GIF maker ────────────────────────────────────────────────────────────
gifBtn.addEventListener('click', () => {
  void makeGif();
});

function updatePreviewInfo(): void {
  if (!previewFrames.length) {
    gifPreviewInfo.textContent = '';
    return;
  }
  const n = previewFrames.length;
  const seconds = (previewFrameIndex * previewDelay) / 1000;
  gifPreviewInfo.textContent = `Frame ${previewFrameIndex + 1} / ${n} · ${formatTimecode(seconds)}${previewPlaying ? '' : ' · paused'}`;
}

function setPreviewPlaying(playing: boolean): void {
  previewPlaying = playing;
  gifPreviewPlay.innerHTML = playing ? `${iconSvg('pause')}Pause` : `${iconSvg('play')}Play`;
  updatePreviewInfo();
}

function drawPreviewFrame(index: number): void {
  const frame = previewFrames[index];
  if (!frame || !previewCanvasCtx || !previewImageData || !previewPixels) return;
  const lut = new Uint8Array(frame.palette.length * 3);
  frame.palette.forEach((color, i) => {
    lut[i * 3] = color[0];
    lut[i * 3 + 1] = color[1];
    lut[i * 3 + 2] = color[2];
  });
  const data = previewPixels;
  const source = frame.index;
  for (let p = 0, o = 0; p < source.length; p += 1, o += 4) {
    const c = source[p] * 3;
    data[o] = lut[c];
    data[o + 1] = lut[c + 1];
    data[o + 2] = lut[c + 2];
    data[o + 3] = 255;
  }
  previewCanvasCtx.putImageData(previewImageData, 0, 0);
  previewFrameIndex = index;
  updatePreviewInfo();
}

function startPreviewLoop(): void {
  cancelAnimationFrame(previewRaf);
  previewLastTick = 0;
  const tick = (now: number) => {
    if (!previewFrames.length) return;
    if (previewPlaying) {
      if (!previewLastTick) previewLastTick = now;
      const elapsed = now - previewLastTick;
      if (elapsed >= previewDelay) {
        const advance = Math.floor(elapsed / previewDelay);
        previewLastTick += advance * previewDelay;
        const count = previewFrames.length;
        if (gifPreviewLoop.checked) {
          drawPreviewFrame((previewFrameIndex + advance) % count);
        } else {
          const next = previewFrameIndex + advance;
          if (next >= count - 1) {
            drawPreviewFrame(count - 1);
            setPreviewPlaying(false);
          } else {
            drawPreviewFrame(next);
          }
        }
      }
    } else {
      previewLastTick = now;
    }
    previewRaf = requestAnimationFrame(tick);
  };
  previewRaf = requestAnimationFrame(tick);
}

function setupPreview(width: number, height: number, delay: number): void {
  previewDelay = delay;
  previewFrameIndex = 0;
  previewLastTick = 0;
  const hasFrames = previewFrames.length > 0;
  gifCanvas.hidden = !hasFrames;
  gifPreviewImg.hidden = hasFrames;
  gifPreviewPlay.hidden = !hasFrames;
  if (hasFrames) {
    gifCanvas.width = width;
    gifCanvas.height = height;
    previewCanvasCtx = gifCanvas.getContext('2d');
    previewPixels = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
    previewImageData = new ImageData(previewPixels, width, height);
    drawPreviewFrame(0);
    setPreviewPlaying(true);
    startPreviewLoop();
  } else {
    previewCanvasCtx = null;
    previewImageData = null;
    previewPixels = null;
    gifPreviewInfo.textContent = 'Preview is too large to buffer — the GIF below plays on its own.';
  }
}

gifPreviewPlay.addEventListener('click', () => setPreviewPlaying(!previewPlaying));
gifPreviewHide.addEventListener('change', () => {
  gifPreviewWrap.hidden = gifPreviewHide.checked;
});

async function makeGif(): Promise<void> {
  if (!meta || busy || scanning) return;
  const current = meta;
  const { start, end } = getTrimRange();
  const span = end - start;
  if (!(span > 0)) {
    announce('Set a trim range longer than zero first.');
    return;
  }
  busy = true;
  lockVideoControls(true);
  gifResult.hidden = true;
  previewFrames = [];
  setProgress(gifProgressWrap, gifProgressFill, 0, gifProgressLabel, 'Preparing…');

  const scale = Math.min(1, gifWidth / current.width);
  const width = Math.max(2, Math.round(current.width * scale));
  const height = Math.max(2, Math.round(current.height * scale));
  const colors = clamp(Math.round(Number(gifColors.value)), 16, 256);
  const plan = planExtraction(start, end, Number(gifFps.value), MAX_GIF_FRAMES);
  const delay = Math.max(2, Math.round(1000 / (plan.fps * gifSpeed)));
  const repeat = gifLoop === 'forever' ? 0 : gifLoop === 'once' ? -1 : Number(gifLoop);
  const cachePreview = plan.times.length * width * height <= MAX_PREVIEW_CACHE_BYTES;

  scratch.width = width;
  scratch.height = height;

  const encoder = GIFEncoder();
  let sharedPalette: [number, number, number][] | null = null;
  let encoded = 0;
  let strategyNote = 'jumping to each frame';

  try {
    const capturer = new FrameCapturer(video, {
      chunkSize: 12,
      onChunk: async (frames) => {
        // Draw every captured frame once and keep its pixels — the palette
        // needs the real colors, and the encoder needs the indexed bitmap.
        const prepared = frames.map((frame) => {
          scratchCtx.drawImage(frame.source, 0, 0, width, height);
          return { index: frame.index, pixels: scratchCtx.getImageData(0, 0, width, height) };
        });

        if (gifPalette === 'shared') {
          if (!sharedPalette) {
            sharedPalette = buildSharedPalette(prepared, colors, width, height);
          }
          for (const item of prepared) {
            const index = applyPalette(item.pixels.data, sharedPalette, 'rgb565');
            const first = encoded === 0;
            encoder.writeFrame(index, width, height, {
              palette: first ? sharedPalette : undefined,
              delay,
              repeat,
            });
            if (cachePreview) previewFrames.push({ index, palette: sharedPalette });
            encoded += 1;
          }
        } else {
          for (const item of prepared) {
            const palette = quantize(item.pixels.data, colors, { format: 'rgb565' });
            const index = applyPalette(item.pixels.data, palette, 'rgb565');
            encoder.writeFrame(index, width, height, { palette, delay, repeat });
            if (cachePreview) previewFrames.push({ index, palette });
            encoded += 1;
          }
        }

        setProgress(
          gifProgressWrap,
          gifProgressFill,
          encoded / plan.times.length,
          gifProgressLabel,
          `Frame ${encoded} of ${plan.times.length} — ${strategyNote}`,
        );
      },
    });

    await capturer.capture({
      times: plan.times,
      onStrategy: (strategy) => {
        strategyNote = strategy === 'playback' ? 'playing through the clip' : 'jumping to each frame';
      },
      onProgress: (done, total) => {
        setProgress(
          gifProgressWrap,
          gifProgressFill,
          done / total,
          gifProgressLabel,
          `Capturing frame ${done} of ${total} — ${strategyNote}`,
        );
      },
    });

    encoder.finish();
    const bytes = encoder.bytes();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'image/gif' });

    if (gifObjectUrl) URL.revokeObjectURL(gifObjectUrl);
    gifBlob = blob;
    gifObjectUrl = URL.createObjectURL(blob);
    gifPreviewImg.src = gifObjectUrl;
    setupPreview(width, height, delay);
    gifMeta.textContent =
      `${width}×${height} · ${encoded} frames · ${plan.fps.toFixed(1)} fps · ${gifSpeed}× speed · ` +
      `${formatBytes(blob.size)} (source ${formatBytes(current.file.size)})`;
    gifResult.hidden = false;
    announce(`GIF ready — ${encoded} frames, ${formatBytes(blob.size)}.`);
    setProgress(gifProgressWrap, gifProgressFill, 1, gifProgressLabel, 'Done');
  } catch (error) {
    console.error(error);
    gifProgressLabel.textContent = 'Could not build the GIF — try a shorter clip or a smaller width.';
    announce('GIF export failed.');
  } finally {
    busy = false;
    lockVideoControls(false);
    video.pause();
    window.setTimeout(() => hideProgress(gifProgressWrap), 1400);
  }
}

gifDownloadBtn.addEventListener('click', () => {
  if (!gifBlob || !meta) return;
  downloadBlob(gifBlob, `${baseName(meta.file.name)}.gif`);
});

// ── Frame sheet maker ────────────────────────────────────────────────────
interface SheetPlan {
  range: ReturnType<typeof splitIntoSheets>[number];
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  labelH: number;
  originY: number;
  timecodes: number[];
}

let sheetCanvases: { canvas: HTMLCanvasElement; name: string; label: string }[] = [];

sheetBtn.addEventListener('click', () => {
  void makeSheets();
});

async function makeSheets(): Promise<void> {
  if (!meta || busy || scanning) return;
  const current = meta;
  const { start, end } = getTrimRange();
  const span = end - start;
  if (!(span > 0)) {
    announce('Set a trim range longer than zero first.');
    return;
  }
  busy = true;
  lockVideoControls(true);
  sheetResult.hidden = true;
  sheetList.innerHTML = '';
  sheetResults = [];
  sheetCanvases = [];
  setProgress(sheetProgressWrap, sheetProgressFill, 0, sheetProgressLabel, 'Preparing…');

  // "Every frame" / "every Nth" need to know exactly where the clip's real
  // frames are before the sheets can be laid out. A full scan already knows;
  // otherwise count the trimmed range first — one extra pass over the clip.
  let rangeTimes: number[] | undefined;
  if (sheetSampling !== 'even' && !frameScan) {
    sheetProgressLabel.textContent = 'Counting the frames in the trimmed range…';
    try {
      const scan = await scanVideoFrames(video, {
        start,
        end,
        fps: current.fps,
        onProgress: (seen) => {
          sheetProgressLabel.textContent = `Counting the frames in the trimmed range… ${seen} so far`;
        },
      });
      rangeTimes = scan.times;
      // Remember it so the preview for this exact range is exact too.
      rangeScan = { start, end, times: scan.times, fps: scan.fps };
    } catch (error) {
      console.error(error);
    }
  }

  const resolved = resolveSampling(start, end, rangeTimes);
  const total = resolved.times.length;
  if (total === 0) {
    busy = false;
    lockVideoControls(false);
    announce('No frames in that range — widen the trim or pick a smaller stride.');
    return;
  }
  if (total > MAX_TOTAL_SHEET_FRAMES) {
    busy = false;
    lockVideoControls(false);
    announce(
      `That would sample ${total} frames — over the ${MAX_TOTAL_SHEET_FRAMES} frame limit. Use a bigger stride.`,
    );
    return;
  }
  const times = resolved.times;
  const ranges = splitIntoSheets(total, MAX_SHEET_FRAMES);
  const cellW = clamp(Math.round(Number(sheetCell.value)), 120, 400);
  const cellH = Math.max(2, Math.round(cellW * (current.height / current.width)));
  const labelH = sheetTimestamps.checked ? 22 : 0;
  const headerH = sheetHeader.checked ? 46 : 0;
  const pad = 12;
  const gap = 8;

  const plans: SheetPlan[] = ranges.map((range) => {
    const { cols, rows } = sheetGrid(range.count, sheetLayout);
    const width = pad * 2 + cols * cellW + (cols - 1) * gap;
    const height = pad * 2 + headerH + rows * (cellH + labelH) + (rows - 1) * gap;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#121216';
    ctx.fillRect(0, 0, width, height);

    let originY = pad;
    if (sheetHeader.checked) {
      ctx.fillStyle = '#ff4136';
      ctx.fillRect(pad, originY, 4, headerH - 14);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#f1f1f1';
      ctx.font = '600 15px Verdana, sans-serif';
      ctx.fillText(truncateToWidth(ctx, current.file.name, width - pad * 2 - 16), pad + 14, originY + 17);
      ctx.fillStyle = '#8b8b93';
      ctx.font = '11px "Courier New", monospace';
      const fpsText = current.fps ? `${current.fps.toFixed(2)} fps avg` : 'fps unknown';
      const order =
        range.total > 1
          ? ` · Sheet ${range.index} of ${range.total} · ${frameRangeLabel(range.from, range.to)}`
          : '';
      const sub = `${current.width}×${current.height} · ${formatDuration(current.duration)} · ${fpsText}${order} · ${formatBytes(current.file.size)}`;
      ctx.fillText(truncateToWidth(ctx, sub, width - pad * 2 - 16), pad + 14, originY + 36);
      originY += headerH;
    }

    return {
      range,
      canvas,
      ctx,
      cols,
      rows,
      cellW,
      cellH,
      labelH,
      originY,
      timecodes: times.slice(range.from - 1, range.to),
    };
  });

  /** Paint captured frames into their sheet cells. */
  const drawFrames = (frames: { index: number; mediaTime: number; source: CanvasImageSource }[]) => {
    for (const frame of frames) {
      const frameNumber = frame.index + 1;
      const plan = plans.find((p) => frameNumber >= p.range.from && frameNumber <= p.range.to);
      if (!plan) continue;
      const cell = frameNumber - plan.range.from;
      const col = cell % plan.cols;
      const row = Math.floor(cell / plan.cols);
      const x = pad + col * (plan.cellW + gap);
      const y = plan.originY + row * (plan.cellH + plan.labelH + gap);

      plan.ctx.fillStyle = '#000';
      plan.ctx.fillRect(x, y, plan.cellW, plan.cellH);
      plan.ctx.drawImage(frame.source, x, y, plan.cellW, plan.cellH);
      plan.ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      plan.ctx.lineWidth = 1;
      plan.ctx.strokeRect(x + 0.5, y + 0.5, plan.cellW - 1, plan.cellH - 1);

      if (sheetTimestamps.checked) {
        plan.ctx.fillStyle = 'rgba(10, 10, 12, 0.78)';
        plan.ctx.fillRect(x, y + plan.cellH, plan.cellW, plan.labelH);
        plan.ctx.fillStyle = '#f1f1f1';
        plan.ctx.font = '11px "Courier New", monospace';
        // Native capture reports the real presentation time; timestamped
        // sampling knows the time it asked for.
        const timecode = formatTimecode(frame.mediaTime ?? plan.timecodes[cell] ?? 0);
        plan.ctx.fillText(`#${frameNumber}  ${timecode}`, x + 6, y + plan.cellH + plan.labelH - 7);
      }
    }
  };

  try {
    const capturer = new FrameCapturer(video, {
      chunkSize: 12,
      onChunk: async (frames) => {
        drawFrames(frames);
      },
    });

    if (sheetSampling === 'even') {
      await capturer.capture({
        times,
        onStrategy: (strategy) => {
          sheetProgressLabel.textContent =
            strategy === 'playback' ? 'Playing through the clip…' : 'Jumping to each frame…';
        },
        onProgress: (done, totalFrames) => {
          setProgress(
            sheetProgressWrap,
            sheetProgressFill,
            done / totalFrames,
            sheetProgressLabel,
            `Frame ${done} of ${totalFrames}`,
          );
        },
      });
    } else {
      // The times are the clip's real frame times, so the same adaptive
      // capture works — it just plays through once instead of seeking.
      await capturer.capture({
        times,
        strategy: 'playback',
        onStrategy: () => {
          sheetProgressLabel.textContent = 'Playing through the clip…';
        },
        onProgress: (done, totalFrames) => {
          setProgress(
            sheetProgressWrap,
            sheetProgressFill,
            done / totalFrames,
            sheetProgressLabel,
            `Frame ${done} of ${totalFrames}`,
          );
        },
      });
    }

    const mime = sheetFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
    const quality = Number(sheetQuality.value) / 100;
    const ext = sheetFormat === 'jpeg' ? 'jpg' : 'png';
    const base = baseName(current.file.name);

    for (const plan of plans) {
      const blob = await canvasToBlob(plan.canvas, mime, sheetFormat === 'jpeg' ? quality : undefined);
      if (!blob) throw new Error('Image encoding failed');
      const name = sheetFileName(base, plan.range.index, plan.range.total, ext);
      sheetResults.push({ blob, name });
      sheetCanvases.push({
        canvas: plan.canvas,
        name,
        label: `${frameRangeLabel(plan.range.from, plan.range.to)} · ${plan.canvas.width}×${plan.canvas.height}px · ${formatBytes(blob.size)}`,
      });
    }

    renderSheetResults();
    sheetResult.hidden = false;
    sheetDownloadAllBtn.disabled = sheetResults.length === 0;
    announce(`${sheetResults.length} frame sheet${sheetResults.length === 1 ? '' : 's'} ready.`);
    setProgress(sheetProgressWrap, sheetProgressFill, 1, sheetProgressLabel, 'Done');
  } catch (error) {
    console.error(error);
    sheetProgressLabel.textContent = 'Could not build the sheets — try fewer frames.';
    announce('Frame sheet export failed.');
  } finally {
    busy = false;
    lockVideoControls(false);
    video.pause();
    window.setTimeout(() => hideProgress(sheetProgressWrap), 1400);
  }
}

function renderSheetResults(): void {
  sheetList.innerHTML = '';
  for (let i = 0; i < sheetResults.length; i += 1) {
    const result = sheetResults[i];
    const info = sheetCanvases[i];
    const thumbUrl = URL.createObjectURL(result.blob);
    sheetThumbs.push(thumbUrl);

    const item = document.createElement('div');
    item.className = 'sheet-item';

    const thumb = document.createElement('img');
    thumb.src = thumbUrl;
    thumb.alt = `Preview of ${result.name}`;

    const infoBox = document.createElement('div');
    infoBox.className = 'sheet-item-info';

    const name = document.createElement('div');
    name.className = 'sheet-item-name';
    name.textContent = result.name;

    const meta = document.createElement('div');
    meta.className = 'sheet-item-meta';
    meta.textContent = info?.label ?? '';

    const actions = document.createElement('div');
    actions.className = 'sheet-item-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-sm';
    saveBtn.innerHTML = `${iconSvg('download')}Save`;
    saveBtn.addEventListener('click', () => downloadBlob(result.blob, result.name));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-sm';
    copyBtn.innerHTML = `${iconSvg('copy')}Copy`;
    copyBtn.disabled = !clipboardImages;
    if (!clipboardImages) copyBtn.title = 'Image clipboard is not supported in this browser';
    copyBtn.addEventListener('click', () => {
      void (async () => {
        copyBtn.disabled = true;
        const ok = await copyBlobAsPng(
          () => (info ? canvasToBlob(info.canvas, 'image/png') : Promise.resolve(null)),
        );
        copyBtn.innerHTML = ok ? `${iconSvg('check')}Copied` : `${iconSvg('copy')}Copy failed`;
        announce(ok ? `${result.name} copied to clipboard` : 'Could not copy to clipboard');
        window.setTimeout(() => {
          copyBtn.innerHTML = `${iconSvg('copy')}Copy`;
          copyBtn.disabled = !clipboardImages;
        }, 1800);
      })();
    });

    actions.append(saveBtn, copyBtn);
    infoBox.append(name, meta, actions);
    item.append(thumb, infoBox);
    sheetList.append(item);
  }

  const count = sheetResults.length;
  // The ZIP helper restores the button's innerHTML, which replaces these
  // slots — always look them up again instead of trusting the old refs.
  const iconSlot = document.getElementById('sheet-download-all-icon');
  const labelSlot = document.getElementById('sheet-download-all-label');
  if (iconSlot) iconSlot.innerHTML = count > 1 ? iconSvg('file-zipper') : iconSvg('download');
  if (labelSlot) labelSlot.textContent = count > 1 ? `Download all (${count} sheets)` : 'Download sheet';
}

const sheetZipOptions = (): ZipExportOptions => ({
  results: sheetResults,
  zipName: () => `${baseName(meta?.file.name ?? 'video')}-frame-sheets.zip`,
  kindWord: 'sheets',
  packingHtml: `${iconSvg('circle-notch', 'spin')} Packing ZIP…`,
  singleIconHtml: iconSvg('download'),
  multiIconHtml: iconSvg('file-zipper'),
  singleLabel: 'Download sheet',
  multiLabel: (n) => `Download all (${n} sheets)`,
  ui: {
    button: sheetDownloadAllBtn,
    iconSlot: document.getElementById('sheet-download-all-icon')!,
    labelSlot: document.getElementById('sheet-download-all-label')!,
    progressWrap: sheetZipWrap,
    progressFill: sheetZipFill,
    progressLabel: sheetZipLabel,
  },
});

sheetDownloadAllBtn.addEventListener('click', () => void downloadResultsAsZip(sheetZipOptions()));

// ── Frame grabber ────────────────────────────────────────────────────────
snapshotBtn.addEventListener('click', () => {
  if (!meta) return;
  const t = clamp(video.currentTime, 0, meta.duration);
  const scale = Math.min(1, 2048 / Math.max(meta.width, meta.height));
  const width = Math.max(1, Math.round(meta.width * scale));
  const height = Math.max(1, Math.round(meta.height * scale));
  scratch.width = width;
  scratch.height = height;
  const capture = (): void => {
    scratchCtx.drawImage(video, 0, 0, width, height);
    void canvasToBlob(scratch, 'image/png').then((blob) => {
      if (!blob) {
        announce('Could not capture that frame.');
        return;
      }
      snapshotBlob = blob;
      snapshotTime = t;
      if (snapshotUrl) URL.revokeObjectURL(snapshotUrl);
      snapshotUrl = URL.createObjectURL(blob);
      snapshotImg.src = snapshotUrl;
      snapshotMeta.textContent = `${width}×${height} · t=${formatTimecode(t)} · ${formatBytes(blob.size)}`;
      snapshotResult.hidden = false;
      snapshotCopyBtn.disabled = !clipboardImages;
      announce('Frame captured');
    });
  };
  if (Math.abs(video.currentTime - t) < 0.001) capture();
  else void seekTo(video, t).then(capture, () => announce('Could not seek to that time.'));
});

snapshotDownloadBtn.addEventListener('click', () => {
  if (!snapshotBlob || !meta) return;
  downloadBlob(snapshotBlob, `${baseName(meta.file.name)}-frame-${snapshotTime.toFixed(1)}s.png`);
});

snapshotCopyBtn.addEventListener('click', () => {
  void (async () => {
    snapshotCopyBtn.disabled = true;
    const ok = await copyBlobAsPng(async () => snapshotBlob);
    snapshotCopyBtn.innerHTML = ok ? `${iconSvg('check')}Copied` : `${iconSvg('copy')}Copy failed`;
    announce(ok ? 'Frame copied to clipboard' : 'Could not copy to clipboard');
    window.setTimeout(() => {
      snapshotCopyBtn.innerHTML = `${iconSvg('copy')}Copy to clipboard`;
      snapshotCopyBtn.disabled = !clipboardImages;
    }, 1800);
  })();
});

// ── Init ─────────────────────────────────────────────────────────────────
if (!clipboardImages) {
  snapshotCopyBtn.title = 'Image clipboard is not supported in this browser';
}
updateEstimates();
