import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  layerBox,
  parseOverlaySettings,
} from '../src/scripts/tools/icon-maker-overlay.ts';

test('layerBox centers a layer, then applies its offsets', () => {
  assert.deepEqual(layerBox(70, 0, 0), { x: 15, y: 15, size: 70 });
  // Default overlay badge: 35% in the bottom-right.
  assert.deepEqual(layerBox(35, 22, 22), { x: 54.5, y: 54.5, size: 35 });
  assert.deepEqual(layerBox(20, -30, -10), { x: 10, y: 30, size: 20 });
});

test('parseOverlaySettings accepts a valid overlay and normalizes color', () => {
  assert.deepEqual(
    parseOverlaySettings({
      source: 'bi',
      name: 'star-fill',
      color: '#0F766E',
      scale: 35,
      offsetX: 22,
      offsetY: -5,
    }),
    { source: 'bi', name: 'star-fill', color: '#0f766e', scale: 35, offsetX: 22, offsetY: -5 },
  );
  assert.equal(
    parseOverlaySettings({ source: 'text', name: 'Hi', color: '#ffffff', scale: 10, offsetX: -50, offsetY: 50 })
      ?.name,
    'Hi',
  );
});

test('parseOverlaySettings rejects anything malformed', () => {
  const valid = { source: 'fa', name: 'bolt', color: '#ff4136', scale: 35, offsetX: 0, offsetY: 0 };
  for (const bad of [
    null,
    'overlay',
    { ...valid, source: 'none' },
    { ...valid, source: 'emoji' },
    { ...valid, name: '' },
    { ...valid, name: 42 },
    { ...valid, source: 'text', name: '123456789' },
    { ...valid, color: 'red' },
    { ...valid, color: '#fff' },
    { ...valid, scale: 9 },
    { ...valid, scale: 121 },
    { ...valid, scale: 35.5 },
    { ...valid, offsetX: 51 },
    { ...valid, offsetY: -51 },
    { ...valid, offsetY: '22' },
  ]) {
    assert.equal(parseOverlaySettings(bad), null, JSON.stringify(bad));
  }
});

import { decodeDesign, encodeDesign } from '../src/scripts/tools/icon-maker-share.ts';
import { parseHeadlessRequest } from '../src/scripts/tools/icon-maker-headless.ts';

test('share design round-trips through the URL hash', () => {
  const design = {
    v: 1 as const,
    source: 'bi',
    name: 'archive-fill',
    iconColor: '#bc4b26',
    bgColor: '#fff3d9',
    bgColor2: '#f2d492',
    bgType: 'gradient',
    bgAngle: 90,
    bgShape: 'square',
    scale: 70,
    offsetY: 0,
    offsetX: -12,
    rotation: 30,
    flipX: true,
    flipY: false,
    overlay: { source: 'bi', name: 'star-fill', color: '#0f766e', scale: 26, offsetX: 24, offsetY: 24 },
  };
  assert.deepEqual(decodeDesign('#d=' + encodeDesign(design)), design);
});

test('decodeDesign rejects malformed hashes', () => {
  assert.equal(decodeDesign(''), null);
  assert.equal(decodeDesign('#d=!!!'), null);
  assert.equal(decodeDesign('#d=' + encodeDesign({ v: 1, source: 'svg' } as never)), null);
});

test('headless request parses readable params', () => {
  const req = parseHeadlessRequest(
    '?render=png&size=256&source=bi&name=flag-fill&color=facc15&bg=0f2e2e&scale=70&overlayName=stopwatch&overlayColor=2dd4bf',
    '',
  );
  assert.equal(req.format, 'png');
  assert.equal(req.size, 256);
  assert.equal(req.design?.name, 'flag-fill');
  assert.equal(req.design?.iconColor, '#facc15');
  assert.equal(req.design?.overlay?.name, 'stopwatch');
});

test('headless request prefers share hash and rejects bad format', () => {
  const design = {
    v: 1 as const, source: 'bi', name: 'star-fill', iconColor: '#ffffff',
    bgColor: '#000000', bgColor2: '#ffffff', bgType: 'solid', bgAngle: 135,
    bgShape: 'square', scale: 70, offsetY: 0,
  };
  const req = parseHeadlessRequest('?render=gif&name=other', '#d=' + encodeDesign(design));
  assert.equal(req.format, null);
  assert.equal(req.design?.name, 'star-fill');
});
