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
