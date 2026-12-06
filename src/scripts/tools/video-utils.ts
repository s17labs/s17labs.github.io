/* Pure helpers for the Video Toolkit. Kept dependency-free and
   DOM-free so they can be unit-tested with node --test. */

export const MAX_GIF_FRAMES = 300;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Bytes → human-readable string (B, KB, MB, GB). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'] as const;
  let value = bytes;
  let unit = 'B';
  for (const next of units) {
    value /= 1024;
    unit = next;
    if (value < 1024) break;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${unit}`;
}

/** Seconds → `m:ss` (or `h:mm:ss` past one hour). */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Seconds → `m:ss.d` — compact timecode for frame captions. */
export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

/** Reduce a pixel aspect ratio to a tidy `w:h` string, e.g. 16:9. */
export function simplifyAspect(width: number, height: number): string {
  if (!width || !height) return '—';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  const w = Math.round(width) / d;
  const h = Math.round(height) / d;
  // Very long gcd chains leave unwieldy ratios (e.g. 683:384) — fall back to decimal.
  if (w > 40 || h > 40) return `${(width / height).toFixed(2)}:1`;
  return `${w}:${h}`;
}

export interface SheetLayout {
  cols: number;
  rows: number;
}

/** `count` evenly spaced, mid-cell timestamps across [start, end]. */
export function sampleTimes(start: number, end: number, count: number): number[] {
  const safeStart = Math.max(0, Math.min(start, end));
  const safeEnd = Math.max(safeStart + 0.001, Math.max(start, end));
  const span = safeEnd - safeStart;
  const n = Math.max(1, Math.floor(count));
  const step = span / n;
  return Array.from({ length: n }, (_, i) => safeStart + (i + 0.5) * step);
}

export interface ExtractionPlan {
  /** Evenly spaced capture times inside [start, end], mid-frame biased. */
  times: number[];
  /** Frames per second actually used after clamping to maxFrames. */
  fps: number;
}

/** Evenly sample frames across [start, end] at `fps`. When that would
    exceed `maxFrames`, the rate is clamped down instead of dropping frames
    unevenly. Mid-frame sampling avoids black leader frames. */
export function planExtraction(
  start: number,
  end: number,
  fps: number,
  maxFrames: number,
): ExtractionPlan {
  const safeStart = Math.max(0, Math.min(start, end));
  const safeEnd = Math.max(safeStart + 0.001, Math.max(start, end));
  const span = safeEnd - safeStart;
  const wanted = Math.max(1, Math.floor(span * Math.max(1, fps)));
  const count = Math.min(wanted, Math.max(1, Math.floor(maxFrames)));
  return { times: sampleTimes(safeStart, safeEnd, count), fps: count / span };
}

/** Frame count for the GIF estimate line without allocating times. */
export function estimateFrameCount(
  start: number,
  end: number,
  fps: number,
  maxFrames: number,
): number {
  const span = Math.max(0, end - start);
  if (span === 0) return 0;
  return Math.min(Math.max(1, Math.floor(span * Math.max(1, fps))), Math.max(1, Math.floor(maxFrames)));
}

// ── Frame sheets ──────────────────────────────────────────────────────────

/** Frames per sheet. Anything above this is split across several sheets. */
export const MAX_SHEET_FRAMES = 25;

export type SheetLayoutMode = 'grid' | 'strip';

export interface SheetRange {
  /** 1-based sheet number. */
  index: number;
  /** Total number of sheets. */
  total: number;
  /** 1-based frame numbers on this sheet (inclusive). */
  from: number;
  to: number;
  /** How many frames this sheet holds. */
  count: number;
}

/** Split `total` frames into sheets of at most `maxPerSheet` frames. */
export function splitIntoSheets(total: number, maxPerSheet = MAX_SHEET_FRAMES): SheetRange[] {
  const n = Math.max(0, Math.floor(total));
  const per = Math.max(1, Math.floor(maxPerSheet));
  const sheets: SheetRange[] = [];
  for (let start = 0; start < n; start += per) {
    const count = Math.min(per, n - start);
    sheets.push({ index: sheets.length + 1, total: 0, from: start + 1, to: start + count, count });
  }
  const totalSheets = sheets.length;
  for (const sheet of sheets) sheet.total = totalSheets;
  return sheets;
}

/** Grid dimensions for a sheet: near-square, or a single row for strips. */
export function sheetGrid(count: number, mode: SheetLayoutMode = 'grid'): SheetLayout {
  const n = Math.max(1, Math.floor(count));
  if (mode === 'strip') return { cols: n, rows: 1 };
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

/** `clip-frame-sheet-1-of-3.png` — order is obvious at a glance. */
export function sheetFileName(base: string, index: number, total: number, ext: string): string {
  const suffix = total > 1 ? `-${index}-of-${total}` : '';
  return `${base}-frame-sheet${suffix}.${ext}`;
}

/** `frames 1–25` / `frame 7` — human label for a sheet or a single frame. */
export function frameRangeLabel(from: number, to: number): string {
  return from === to ? `frame ${from}` : `frames ${from}–${to}`;
}

// ── Frame counts & strides ────────────────────────────────────────────────

/** Upper bound on how many frames one export may sample. */
export const MAX_TOTAL_SHEET_FRAMES = 1000;

/** Estimated total frames in a clip. `null` when the frame rate is unknown. */
export function estimateTotalFrames(duration: number, fps: number | null): number | null {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  if (!fps || !Number.isFinite(fps) || fps <= 0) return null;
  return Math.max(1, Math.round(duration * fps));
}

/** Half a frame period — how far a frame may sit outside a range boundary
    and still count as being inside it. */
export function frameTolerance(fps: number | null): number {
  if (!fps || !Number.isFinite(fps) || fps <= 0) return 0.02;
  return Math.max(0.008, 0.5 / fps);
}

/** Frame timestamps implied by a constant frame rate across [start, end].
    The count follows the frame boundaries of the rate: frames at k/fps that
    fall inside the range. `clipTotal` caps it at the clip's own length. */
export function frameTimesFromFps(
  start: number,
  end: number,
  fps: number,
  clipTotal?: number,
): number[] {
  const span = Math.max(0, end - start);
  if (!(span > 0) || !(fps > 0)) return [];
  let count = Math.floor(end * fps) - Math.floor(start * fps) + 1;
  if (clipTotal && clipTotal > 0) count = Math.min(count, clipTotal);
  count = Math.max(1, count);
  const step = span / count;
  return Array.from({ length: count }, (_, i) => start + (i + 0.5) * step);
}

/** Keep the frames whose presentation time falls inside [start, end]. */
export function timesInRange(
  times: number[],
  start: number,
  end: number,
  fps: number | null,
): number[] {
  const tolerance = frameTolerance(fps);
  const from = start - tolerance;
  const to = end + tolerance;
  return times.filter((t) => t >= from && t <= to);
}

/** Keep every `stride`-th frame — stride 1 keeps them all, 2 every other. */
export function applyStride(times: number[], stride: number): number[] {
  const n = Math.max(1, Math.floor(stride));
  if (n === 1) return times.slice();
  return times.filter((_, i) => i % n === 0);
}

/** `every frame`, `every other frame`, `every 3rd frame` — reads as a phrase. */
export function strideLabel(stride: number): string {
  const n = Math.max(1, Math.floor(stride));
  if (n === 1) return 'every frame';
  if (n === 2) return 'every other frame';
  if (n === 3) return 'every 3rd frame';
  return `every ${n}th frame`;
}

