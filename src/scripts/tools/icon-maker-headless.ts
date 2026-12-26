import { decodeDesign, encodeDesign, type ShareDesign } from './icon-maker-share.ts';

export type RenderFormat = 'png' | 'svg' | 'android';

export interface HeadlessRequest {
  design: ShareDesign | null;
  format: RenderFormat | null;
  size: number;
  filename: string | null;
}

function num(params: URLSearchParams, key: string, fallback: number): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function bool(params: URLSearchParams, key: string): boolean {
  const raw = params.get(key);
  return raw === '1' || raw === 'true';
}

function color(params: URLSearchParams, key: string, fallback: string): string {
  const raw = params.get(key);
  if (!raw) return fallback;
  return raw.startsWith('#') ? raw : `#${raw}`;
}

/** Readable query params -> design, validated through the share codec. */
export function designFromParams(params: URLSearchParams): ShareDesign | null {
  const name = params.get('name');
  if (!name) return null;
  const overlayName = params.get('overlayName');
  const candidate: ShareDesign = {
    v: 1,
    source: params.get('source') ?? 'bi',
    name,
    iconColor: color(params, 'color', '#f1f1f1'),
    bgColor: color(params, 'bg', '#0e0e10'),
    bgColor2: color(params, 'bg2', '#ffffff'),
    bgType: params.get('bgType') ?? 'solid',
    bgAngle: num(params, 'angle', 135),
    bgShape: params.get('shape') ?? 'square',
    scale: num(params, 'scale', 70),
    offsetY: num(params, 'offsetY', 0),
    offsetX: num(params, 'offsetX', 0),
    rotation: num(params, 'rotation', 0),
    flipX: bool(params, 'flipX'),
    flipY: bool(params, 'flipY'),
    overlay: overlayName
      ? {
          source: params.get('overlaySource') ?? 'bi',
          name: overlayName,
          color: color(params, 'overlayColor', '#0f766e'),
          scale: num(params, 'overlayScale', 35),
          offsetX: num(params, 'overlayX', 22),
          offsetY: num(params, 'overlayY', 22),
        }
      : undefined,
  };
  return decodeDesign(`#d=${encodeDesign(candidate)}`);
}

export function parseHeadlessRequest(search: string, hash: string): HeadlessRequest {
  const params = new URLSearchParams(search);
  const render = params.get('render');
  const format: RenderFormat | null =
    render === 'png' || render === 'svg' || render === 'android' ? render : null;
  const size = Math.min(4096, Math.max(16, Math.round(num(params, 'size', 512))));
  const filename = params.get('filename')?.replace(/[^\w.-]+/g, '-').slice(0, 80) || null;
  return {
    design: decodeDesign(hash) ?? designFromParams(params),
    format,
    size,
    filename,
  };
}
