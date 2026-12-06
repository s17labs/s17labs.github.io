import { iconSvg } from '../../icons';
import {
  announce,
  appendDedupeFiles,
  downloadBlob,
  exportSizeError,
  formatKB,
  makePlaceholderItem,
  makeResultItem,
  readFileAsDataURL,
  renderUploadGrid,
  resetResultsUI,
  setupDropZone,
  splitFileName,
} from './lib';
import { downloadResultsAsZip, updateZipButton, type ZipExportOptions } from './zip-export';
import { restoreToolState, watchToolState } from './tool-state';

// ── State ──────────────────────────────────────────────────────────────────
const defaultW = Number((document.getElementById('input-w') as HTMLInputElement).value) || 800;
const defaultH = Number((document.getElementById('input-h') as HTMLInputElement).value) || 600;
const saved = restoreToolState('s17-image-resizer-v1', {
  width: defaultW,
  height: defaultH,
  locked: true,
  lastChanged: 'w' as 'w' | 'h',
});

let files: File[] = [];
let results: { blob: Blob; name: string }[] = []; // per processed image
let aspectLocked = saved.locked;
let aspectRatio = saved.width / Math.max(1, saved.height);
let lastChanged: 'w' | 'h' = saved.lastChanged === 'h' ? 'h' : 'w';

// ── DOM refs ───────────────────────────────────────────────────────────────
const dropZone = document.getElementById('drop-zone')!;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const dzEmpty = document.getElementById('dz-empty')!;
const dzFilled = document.getElementById('dz-filled')!;
const dzGrid = document.getElementById('dz-preview-grid')!;
const dzCountLabel = document.getElementById('dz-count-label')!;
const dzChangeBtn = document.getElementById('dz-change-btn')!;
const inputW = document.getElementById('input-w') as HTMLInputElement;
const inputH = document.getElementById('input-h') as HTMLInputElement;
inputW.value = String(saved.width);
inputH.value = String(saved.height);
const sizeErrorEl = document.getElementById('size-error')!;
const resizeBtn = document.getElementById('resize-btn') as HTMLButtonElement;
const resultsPanel = document.getElementById('results-panel')!;
const resultsList = document.getElementById('results-list')!;
const dlAllBtn = document.getElementById('dl-all-btn') as HTMLButtonElement;
const dlIcon = document.getElementById('dl-icon')!;
const dlLabel = document.getElementById('dl-label')!;
const zipWrap = document.getElementById('zip-progress-wrap')!;
const zipFill = document.getElementById('zip-progress-fill')!;
const zipLabel = document.getElementById('zip-progress-label')!;

// Object URLs for upload previews (revoked on re-render to avoid leaks)
let previewUrls: string[] = [];

// Object URLs for result thumbnails (revoked when results are cleared)
let thumbUrls: string[] = [];

const zipOpts = (): ZipExportOptions => ({
  results,
  zipName: () => `resized-images-${Date.now()}.zip`,
  kindWord: 'images',
  packingHtml: `${iconSvg('circle-notch', 'spin')} Packing ZIP…`,
  singleIconHtml: iconSvg('download'),
  multiIconHtml: iconSvg('file-zipper'),
  singleLabel: 'Download Image',
  multiLabel: (n) => `Download All (${n})`,
  ui: {
    button: dlAllBtn,
    iconSlot: dlIcon,
    labelSlot: dlLabel,
    progressWrap: zipWrap,
    progressFill: zipFill,
    progressLabel: zipLabel,
  },
});

// ── Drop zone interactions ─────────────────────────────────────────────────
setupDropZone({
  zone: dropZone,
  input: fileInput,
  changeButton: dzChangeBtn,
  accept: (f) => f.type.startsWith('image/'),
  onFiles: addFiles,
});

// ── Add files ─────────────────────────────────────────────────────────────
function addFiles(newFiles: File[]): void {
  appendDedupeFiles(files, newFiles);
  if (!files.length) return;
  renderUploadPreview();
  clearResults();
  resizeBtn.disabled = false;
}

// ── Upload preview grid ────────────────────────────────────────────────────
function renderUploadPreview(): void {
  for (const u of previewUrls) URL.revokeObjectURL(u);
  previewUrls = [];
  renderUploadGrid({
    grid: dzGrid,
    emptyEl: dzEmpty,
    filledEl: dzFilled,
    countLabel: dzCountLabel,
    zone: dropZone,
    files,
    countText: (n) => `${n} image${n !== 1 ? 's' : ''} selected`,
    renderTile: (file) => {
      const tile = document.createElement('div');
      tile.className = 'dz-thumb';
      const img = document.createElement('img');
      img.alt = file.name;
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      img.src = url;
      tile.appendChild(img);
      return tile;
    },
  });
}

// Re-render on resize so desktop↔mobile switch works
window.addEventListener('resize', () => {
  if (files.length) renderUploadPreview();
});

// ── Aspect ratio ───────────────────────────────────────────────────────────
function setAspectLocked(locked: boolean): void {
  aspectLocked = locked;
  document.getElementById('aspect-track')!.classList.toggle('on', locked);
  document.getElementById('aspect-label')!.textContent = locked ? 'Lock Aspect Ratio' : 'Free Resize';
  document.getElementById('aspect-toggle-row')!.setAttribute('aria-checked', String(locked));
  if (locked && Number(inputW.value) && Number(inputH.value))
    aspectRatio = Number(inputW.value) / Number(inputH.value);
}

const aspectRow = document.getElementById('aspect-toggle-row')!;
aspectRow.addEventListener('click', () => setAspectLocked(!aspectLocked));
aspectRow.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    setAspectLocked(!aspectLocked);
  }
});

inputW.addEventListener('input', () => {
  lastChanged = 'w';
  if (aspectLocked) {
    const w = Number(inputW.value);
    if (w > 0) inputH.value = String(Math.round(w / aspectRatio));
  }
  refreshSizeError();
});

inputH.addEventListener('input', () => {
  lastChanged = 'h';
  if (aspectLocked) {
    const h = Number(inputH.value);
    if (h > 0) inputW.value = String(Math.round(h * aspectRatio));
  }
  refreshSizeError();
});

// ── Export size limits ─────────────────────────────────────────────────────
/** Entered dimensions, falling back to the defaults for empty/invalid input. */
function targetDims(): { w: number; h: number } {
  const dim = (input: HTMLInputElement, fallback: number): number => {
    const v = Math.round(Number(input.value));
    return Number.isFinite(v) && v >= 1 ? v : fallback;
  };
  return { w: dim(inputW, defaultW), h: dim(inputH, defaultH) };
}

function showSizeError(msg: string | null): void {
  sizeErrorEl.textContent = msg ?? '';
  sizeErrorEl.classList.toggle('visible', Boolean(msg));
}

/** Live check of the entered dimensions so an oversized target is caught
    before any file is processed. Aspect-locked output is checked per file. */
function refreshSizeError(): string | null {
  const { w, h } = targetDims();
  const msg = exportSizeError(w, h);
  showSizeError(msg);
  return msg;
}

// ── Resize ─────────────────────────────────────────────────────────────────
resizeBtn.addEventListener('click', () => {
  if (!files.length) return;
  const sizeProblem = refreshSizeError();
  if (sizeProblem) {
    announce(sizeProblem);
    return;
  }
  clearResults();
  resultsPanel.style.display = '';
  results = [];
  resultsList.setAttribute('aria-busy', 'true');
  let done = 0;
  let failed = 0;

  for (const file of files) {
    processFile(file, (ok) => {
      if (!ok) failed++;
      done++;
      if (done === files.length) {
        resultsList.setAttribute('aria-busy', 'false');
        updateZipButton(zipOpts(), results.length);
        dlAllBtn.disabled = results.length === 0;
        const succeeded = results.length;
        // Per-file limits depend on each source ratio; drop a stale inline
        // error once the batch settles and re-check what the inputs say.
        refreshSizeError();
        if (failed) {
          announce(`${succeeded} image${succeeded === 1 ? '' : 's'} resized, ${failed} failed`);
        } else {
          announce(`${succeeded} image${succeeded === 1 ? '' : 's'} resized`);
        }
      }
    });
  }

  dlAllBtn.disabled = true; // disable until all processed
});

function processFile(file: File, onDone?: (ok: boolean) => void): void {
  const { w: targetW, h: targetH } = targetDims();
  const { base: baseName, ext } = splitFileName(file.name);
  const isJpeg = ext === 'jpg' || ext === 'jpeg';
  const mime = isJpeg ? 'image/jpeg' : 'image/png';

  const item = makePlaceholderItem({
    fileName: file.name,
    statusHtml: `${iconSvg('circle-notch', 'spin')} Processing…`,
    downloadIconHtml: iconSvg('download'),
  });
  resultsList.appendChild(item);

  const fail = (msg: string): void => {
    const meta = item.querySelector('.result-meta');
    if (meta) meta.textContent = msg;
    announce(msg);
    onDone?.(false);
  };

  readFileAsDataURL(file).then(
    (dataUrl) => {
      const img = new Image();
      img.onerror = () => fail(`Failed to load ${file.name} — file may be corrupt.`);
      img.onload = () => {
        let outW = targetW,
          outH = targetH;
        if (aspectLocked) {
          const r = img.naturalWidth / img.naturalHeight;
          if (lastChanged === 'w') outH = Math.round(outW / r);
          else outW = Math.round(outH * r);
        }
        outW = Math.max(1, outW);
        outH = Math.max(1, outH);

        const sizeProblem = exportSizeError(outW, outH);
        if (sizeProblem) {
          showSizeError(sizeProblem);
          fail(`${file.name} — ${sizeProblem}`);
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        canvas.getContext('2d')!.drawImage(img, 0, 0, outW, outH);

        const outName = `${baseName}-${outW}x${outH}.${isJpeg ? 'jpg' : 'png'}`;

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              fail(`Failed to encode ${file.name}.`);
              return;
            }
            const thumbUrl = URL.createObjectURL(blob);
            thumbUrls.push(thumbUrl);

            const thumb = document.createElement('img');
            thumb.src = thumbUrl;
            thumb.className = 'result-thumb';
            thumb.alt = outName;

            const { item: doneItem } = makeResultItem({
              thumb,
              name: outName,
              metaHtml: `${outW} &times; ${outH} px &middot; ${formatKB(blob.size)}`,
              downloadIconHtml: iconSvg('download'),
              onDownload: () => downloadBlob(blob, outName),
            });
            item.replaceWith(doneItem);

            results.push({ blob, name: outName });
            onDone?.(true);
          },
          mime,
          isJpeg ? 0.92 : undefined,
        );
      };
      img.src = dataUrl;
    },
    (err: Error) => fail(err.message),
  );
}

// ── Download All → single or ZIP ───────────────────────────────────────────
dlAllBtn.addEventListener('click', () => void downloadResultsAsZip(zipOpts()));

// ── Clear results ──────────────────────────────────────────────────────────
function clearResults(): void {
  for (const u of thumbUrls) URL.revokeObjectURL(u);
  thumbUrls = [];
  results = [];
  resultsList.setAttribute('aria-busy', 'false');
  resetResultsUI({
    list: resultsList,
    panel: resultsPanel,
    progressWrap: zipWrap,
    progressFill: zipFill,
    actionBtn: dlAllBtn,
  });
}

// ── Persist settings ───────────────────────────────────────────────────────
setAspectLocked(aspectLocked);
watchToolState('s17-image-resizer-v1', () => ({
  width: Number(inputW.value) || defaultW,
  height: Number(inputH.value) || defaultH,
  locked: aspectLocked,
  lastChanged,
}));
