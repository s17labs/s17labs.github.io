import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyStride,
  clamp,
  estimateFrameCount,
  estimateTotalFrames,
  formatBytes,
  formatDuration,
  formatTimecode,
  frameRangeLabel,
  frameTimesFromFps,
  frameTolerance,
  planExtraction,
  sampleTimes,
  sheetFileName,
  sheetGrid,
  splitIntoSheets,
  strideLabel,
  simplifyAspect,
  timesInRange,
} from '../src/scripts/tools/video-utils.ts';

test('clamp keeps values inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('formatBytes scales units and rounds sensibly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.5 GB');
  assert.equal(formatBytes(Number.NaN), '—');
});

test('formatDuration renders m:ss and h:mm:ss', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3599), '59:59');
  assert.equal(formatDuration(3600), '1:00:00');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatDuration(Number.NaN), '—');
});

test('formatTimecode keeps tenths of a second', () => {
  assert.equal(formatTimecode(0), '0:00.0');
  assert.equal(formatTimecode(3.24), '0:03.2');
  assert.equal(formatTimecode(3.26), '0:03.3');
  assert.equal(formatTimecode(75.9), '1:15.9');
});

test('simplifyAspect reduces to lowest terms', () => {
  assert.equal(simplifyAspect(1920, 1080), '16:9');
  assert.equal(simplifyAspect(1080, 1920), '9:16');
  assert.equal(simplifyAspect(1000, 1000), '1:1');
  assert.equal(simplifyAspect(1440, 1080), '4:3');
});

test('sheetGrid produces near-square grids, or one row for strips', () => {
  for (const n of [1, 4, 6, 9, 12, 16, 25, 30]) {
    const { cols, rows } = sheetGrid(n);
    assert.ok(cols * rows >= n, `${n} frames fit in ${cols}x${rows}`);
    assert.ok(cols === Math.ceil(Math.sqrt(n)));
  }
  assert.deepEqual(sheetGrid(12), { cols: 4, rows: 3 });
  assert.deepEqual(sheetGrid(9), { cols: 3, rows: 3 });
  assert.deepEqual(sheetGrid(12, 'strip'), { cols: 12, rows: 1 });
  assert.deepEqual(sheetGrid(25, 'strip'), { cols: 25, rows: 1 });
});

test('splitIntoSheets splits past the per-sheet limit and numbers the order', () => {
  const sheets = splitIntoSheets(36, 25);
  assert.equal(sheets.length, 2);
  assert.deepEqual(sheets[0], { index: 1, total: 2, from: 1, to: 25, count: 25 });
  assert.deepEqual(sheets[1], { index: 2, total: 2, from: 26, to: 36, count: 11 });
});

test('splitIntoSheets keeps a single sheet for small counts', () => {
  const sheets = splitIntoSheets(25, 25);
  assert.equal(sheets.length, 1);
  assert.deepEqual(sheets[0], { index: 1, total: 1, from: 1, to: 25, count: 25 });
  assert.deepEqual(splitIntoSheets(0, 25), []);
  assert.deepEqual(splitIntoSheets(200, 25).length, 8);
});

test('sheetFileName makes the sheet order obvious', () => {
  assert.equal(sheetFileName('clip', 2, 3, 'png'), 'clip-frame-sheet-2-of-3.png');
  assert.equal(sheetFileName('clip', 1, 1, 'jpg'), 'clip-frame-sheet.jpg');
});

test('frameRangeLabel reads as a range or a single frame', () => {
  assert.equal(frameRangeLabel(1, 25), 'frames 1–25');
  assert.equal(frameRangeLabel(7, 7), 'frame 7');
});

test('sampleTimes spaces frames evenly and mid-cell', () => {
  const times = sampleTimes(0, 10, 5);
  assert.equal(times.length, 5);
  assert.equal(times[0], 1);
  assert.equal(times[4], 9);
  assert.deepEqual(sampleTimes(0, 10, 1), [5]);
});

test('planExtraction spaces frames evenly inside the trim range', () => {
  const { times, fps } = planExtraction(1, 5, 10, 300);
  assert.equal(times.length, 40);
  assert.equal(fps, 10);
  assert.ok(times[0] > 1 && times[0] < 1.1, 'first frame is offset by half a step');
  assert.ok(times[times.length - 1] < 5);
});

test('planExtraction clamps to maxFrames instead of dropping unevenly', () => {
  const { times, fps } = planExtraction(0, 60, 30, 300);
  assert.equal(times.length, 300);
  assert.equal(fps, 5);
  assert.ok(times[times.length - 1] < 60);
});

test('planExtraction tolerates inverted or degenerate ranges', () => {
  const plan = planExtraction(5, 2, 24, 300);
  assert.ok(plan.times.length >= 1);
  const zero = planExtraction(3, 3, 24, 300);
  assert.ok(zero.times.length >= 1);
});

test('estimateFrameCount matches planExtraction after clamping', () => {
  assert.equal(estimateFrameCount(0, 10, 10, 300), 100);
  assert.equal(estimateFrameCount(0, 60, 30, 300), 300);
  assert.equal(estimateFrameCount(2, 2, 30, 300), 0);
});

test('estimateTotalFrames multiplies duration by the frame rate', () => {
  assert.equal(estimateTotalFrames(3, 24), 72);
  assert.equal(estimateTotalFrames(10, 29.97), 300);
  assert.equal(estimateTotalFrames(3, null), null);
  assert.equal(estimateTotalFrames(0, 24), null);
});

test('frameTolerance is half a frame period', () => {
  assert.equal(frameTolerance(24), 0.5 / 24);
  assert.equal(frameTolerance(null), 0.02);
  assert.ok(frameTolerance(240) >= 0.008, 'never collapses to zero');
});

test('frameTimesFromFps generates one timestamp per frame', () => {
  // A 3s clip at 24 fps holds 72 frames — the frame at exactly 3s is past
  // the last one, so the clip total caps the estimate.
  assert.equal(frameTimesFromFps(0, 3, 24, 72).length, 72);
  assert.equal(frameTimesFromFps(0, 3, 24).length, 73);
  // A range that starts and ends on frame boundaries includes both ends.
  assert.equal(frameTimesFromFps(0.75, 2.25, 24, 72).length, 37);
  assert.equal(frameTimesFromFps(0, 2.5, 24, 72).length, 61);
  const times = frameTimesFromFps(0, 3, 24, 72);
  assert.ok(times[0] > 0 && times[0] < 1 / 24);
  assert.ok(times[71] < 3);
  assert.deepEqual(frameTimesFromFps(1, 1, 24), []);
});

test('timesInRange keeps the frames inside a trim range', () => {
  const times = [0, 1, 2, 3, 4, 5];
  assert.deepEqual(timesInRange(times, 1, 3, null), [1, 2, 3]);
  assert.deepEqual(timesInRange(times, 1.5, 3.5, null), [2, 3]);
  assert.deepEqual(timesInRange(times, 10, 20, null), []);
});

test('applyStride keeps every Nth frame', () => {
  const times = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(applyStride(times, 1), times);
  assert.deepEqual(applyStride(times, 2), [1, 3, 5, 7]);
  assert.deepEqual(applyStride(times, 3), [1, 4, 7]);
  assert.equal(applyStride(times, 0).length, times.length, 'a zero stride keeps everything');
});

test('strideLabel reads as a phrase', () => {
  assert.equal(strideLabel(1), 'every frame');
  assert.equal(strideLabel(2), 'every other frame');
  assert.equal(strideLabel(3), 'every 3rd frame');
  assert.equal(strideLabel(10), 'every 10th frame');
});
