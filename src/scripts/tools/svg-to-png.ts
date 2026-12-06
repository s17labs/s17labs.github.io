import { iconSvg } from '../../icons';
import {
  announce,
  appendDedupeFiles,
  downloadBlob,
  ExportLimitError,
  formatKB,
  makePlaceholderItem,
  makeResultItem,
  MAX_EXPORT_DIMENSION,
  rasterizeSvg,
  readFileAsText,
  renderUploadGrid,
  resetResultsUI,
  setupDropZone,
} from './lib';
import { downloadResultsAsZip, updateZipButton, type ZipExportOptions } from './zip-export';
import { restoreToolState, watchToolState } from './tool-state';

// ── State ──────────────────────────────────────────────────────────────────
const saved = restoreToolState('s17-svg-to-png-v1', {
  width: Number((document.getElementById('input-w') as HTMLInputElement).value) || 512,
});

let files: File[] = []; // File objects
let results: { blob: Blob; name: string }[] = []; // per converted PNG

// ── DOM refs ───────────────────────────────────────────────────────────────
const dropZone = document.getElementById('drop-zone')!;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const dzEmpty = document.getElementById('dz-empty')!;
const dzFilled = document.getElementById('dz-filled')!;
const dzGrid = document.getElementById('dz-preview-grid')!;
const dzCountLbl = document.getElementById('dz-count-label')!;
const dzChangeBtn = document.getElementById('dz-change-btn')!;
const inputW = document.getElementById('input-w') as HTMLInputElement;
inputW.value = String(saved.width);
const sizeErrorEl = document.getElementById('size-error')!;
const convertBtn = document.getElementById('convert-btn') as HTMLButtonElement;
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
  zipName: () => `svg-to-png-${Date.now()}.zip`,
  kindWord: 'PNGs',
  packingHtml: `${iconSvg('circle-notch', 'spin')} Packing ZIP…`,
  singleIconHtml: iconSvg('download'),
  multiIconHtml: iconSvg('file-zipper'),
  singleLabel: 'Save PNG',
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

function isSVG(f: File): boolean {
  return f.name.toLowerCase().endsWith('.svg') || f.type === 'image/svg+xml';
}

// ── Drop zone ──────────────────────────────────────────────────────────────
setupDropZone({
  zone: dropZone,
  input: fileInput,
  changeButton: dzChangeBtn,
  accept: isSVG,
  onFiles: addFiles,
});

// ── Add files & render preview ─────────────────────────────────────────────
function addFiles(newFiles: File[]): void {
  appendDedupeFiles(files, newFiles);
  if (!files.length) return;
  renderUploadPreview();
  clearResults();
  convertBtn.disabled = false;
}

function renderUploadPreview(): void {
  for (const u of previewUrls) URL.revokeObjectURL(u);
  previewUrls = [];
  renderUploadGrid({
    grid: dzGrid,
    emptyEl: dzEmpty,
    filledEl: dzFilled,
    countLabel: dzCountLbl,
    zone: dropZone,
    files,
    countText: (n) => `${n} SVG file${n !== 1 ? 's' : ''} selected`,
    renderTile: makeSVGTile,
  });
}

// Render the actual SVG artwork (scripts don't run in an <img>) plus a
// truncated filename. The shared .dz-thumb img rule scales it to fit.
function makeSVGTile(file: File): HTMLElement {
  const tile = document.createElement('div');
  tile.className = 'dz-thumb svg-file';

  const img = document.createElement('img');
  img.alt = file.name;
  const url = URL.createObjectURL(file);
  previewUrls.push(url);
  img.src = url;
  tile.appendChild(img);

  const nameEl = document.createElement('div');
  nameEl.className = 'svg-name';
  nameEl.textContent = file.name.replace(/\.svg$/i, '');
  tile.appendChild(nameEl);

  return tile;
}

window.addEventListener('resize', () => {
  if (files.length) renderUploadPreview();
});

// ── Width preset buttons ───────────────────────────────────────────────────
function setW(px: number): void {
  inputW.value = String(px);
  document.querySelectorAll<HTMLElement>('.choice-btn').forEach((b) => {
    const on = Number(b.textContent) === px;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

for (const b of document.querySelectorAll<HTMLElement>('.choice-btn')) {
  b.addEventListener('click', () => setW(Number(b.textContent)));
}

inputW.addEventListener('input', () => {
  document.querySelectorAll<HTMLElement>('.choice-btn').forEach((b) => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  refreshWidthError();
});

// ── Width limits ───────────────────────────────────────────────────────────
function showSizeError(msg: string | null): void {
  sizeErrorEl.textContent = msg ?? '';
  sizeErrorEl.classList.toggle('visible', Boolean(msg));
}

/** Width as entered (falling back to 512 for empty input). */
function targetWidth(): number {
  return Math.round(Number(inputW.value) || 512);
}

function widthProblem(): string | null {
  const w = targetWidth();
  if (w < 16) return 'Width must be at least 16 px.';
  if (w > MAX_EXPORT_DIMENSION) return `Width must be ${MAX_EXPORT_DIMENSION} px or less.`;
  return null;
}

function refreshWidthError(): string | null {
  const msg = widthProblem();
  showSizeError(msg);
  return msg;
}

// ── Convert ────────────────────────────────────────────────────────────────
convertBtn.addEventListener('click', () => {
  if (!files.length) return;
  const problem = refreshWidthError();
  if (problem) {
    announce(problem);
    return;
  }
  clearResults();
  resultsPanel.style.display = '';
  results = [];
  dlAllBtn.disabled = true;
  resultsList.setAttribute('aria-busy', 'true');

  let done = 0;
  let failed = 0;

  for (const file of files) {
    convertFile(file, (ok) => {
      if (!ok) failed++;
      done++;
      if (done === files.length) {
        // All done — update download button
        resultsList.setAttribute('aria-busy', 'false');
        updateZipButton(zipOpts(), results.length);
        dlAllBtn.disabled = results.length === 0;
        const succeeded = results.length;
        if (failed) {
          announce(`${succeeded} SVG${succeeded === 1 ? '' : 's'} converted, ${failed} failed`);
        } else {
          announce(`${succeeded} SVG${succeeded === 1 ? '' : 's'} converted to PNG`);
        }
      }
    });
  }
});

function convertFile(file: File, onDone?: (ok: boolean) => void): void {
  // Height is derived from the SVG's aspect ratio; rasterizeSvg rejects an
  // output that would exceed the shared dimension or pixel budget.
  const targetW = targetWidth();
  const baseName = file.name.replace(/\.svg$/i, '');

  const item = makePlaceholderItem({
    fileName: file.name,
    statusHtml: `${iconSvg('circle-notch', 'spin')} Converting…`,
    downloadIconHtml: iconSvg('download'),
  });
  resultsList.appendChild(item);

  const fail = (msg: string, tooLarge = false): void => {
    if (tooLarge) showSizeError(msg);
    const meta = item.querySelector('.result-meta');
    if (meta) meta.textContent = msg;
    announce(msg);
    onDone?.(false);
  };

  readFileAsText(file).then(
    (svgText) =>
      rasterizeSvg(svgText, targetW).then(
        ({ blob: pngBlob, width: outW, height: outH }) => {
          const outName = `${baseName}-${outW}x${outH}.png`;

          const thumbUrl = URL.createObjectURL(pngBlob);
          thumbUrls.push(thumbUrl);
          const thumb = document.createElement('img');
          thumb.src = thumbUrl;
          thumb.className = 'result-thumb';
          thumb.alt = outName;

          const { item: doneItem } = makeResultItem({
            thumb,
            name: outName,
            metaHtml: `${outW} &times; ${outH} px &middot; ${formatKB(pngBlob.size)} &middot; transparent`,
            downloadIconHtml: iconSvg('download'),
            onDownload: () => downloadBlob(pngBlob, outName),
          });
          item.replaceWith(doneItem);

          results.push({ blob: pngBlob, name: outName });
          onDone?.(true);
        },
        (err: Error) => {
          if (err instanceof ExportLimitError) {
            fail(err.message, true);
            return;
          }
          fail('Failed to render SVG — check the file is valid.');
        },
      ),
    (err: Error) => fail(err.message),
  );
}

// ── Download All → single or ZIP ───────────────────────────────────────────
dlAllBtn.addEventListener('click', () => void downloadResultsAsZip(zipOpts()));

// ── Clear ─────────────────────────────────────────────────────────────────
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

watchToolState('s17-svg-to-png-v1', () => ({
  width: Number(inputW.value) || 512,
}));
