import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const api = require('../src/runtime/titlebar-overlay.js');

test('titlebar scrim: parseRgba reads rgb/rgba/oklab (the .modal-backdrop colour) and rejects transparent/garbage', () => {
  assert.deepEqual(api.parseRgba('rgba(0, 0, 0, 0.3)'), [0, 0, 0, 0.3]);
  assert.deepEqual(api.parseRgba('rgb(10 20 30 / 50%)'), [10, 20, 30, 0.5]);
  assert.deepEqual(api.parseRgba('rgb(1, 2, 3)'), [1, 2, 3, 1]);
  assert.deepEqual(api.parseRgba('oklab(0 0 0 / 0.3)').map((v) => +v.toFixed(2)), [0, 0, 0, 0.3]);
  assert.deepEqual(api.parseRgba('oklab(1 0 0)').slice(0, 3).map(Math.round), [255, 255, 255]);
  assert.equal(api.parseRgba('oklab(100% 0 0 / 50%)')[3], 0.5);
  // chromatic oklab is deliberately unsupported (kept out of Ch1 budget): treated as no layer -> CSS-variable fallback
  assert.equal(api.parseRgba('oklab(0.5 0.1 0 / 0.3)'), null);
  for (const bad of ['transparent', 'rgba(0, 0, 0, 0)', 'oklab(garbage)', 'oklab(0 0)', '', null, undefined]) {
    assert.equal(api.parseRgba(bad), null, String(bad));
  }
});

test('titlebar scrim: compositeLayers reproduces the measured #FAFAFA -> #AFAFAF', () => {
  assert.equal(api.rgbToHex(api.compositeLayers([250, 250, 250], [[0, 0, 0, 0.3]])), '#afafaf');
  // top-down list is applied bottom-up (last element touches the base first)
  assert.deepEqual(api.compositeLayers([100, 100, 100], [[0, 0, 0, 0.5], [255, 255, 255, 0.5]]), [89, 89, 89]);
  assert.deepEqual(api.compositeLayers([1, 2, 3], []), [1, 2, 3]);
});

function makeWin({ stack, rect = { right: 1000, top: 0, width: 800, height: 32 }, wco, throwOnSample = false }) {
  const calls = { overlay: [], points: [] };
  const vars = { '--background': '#ffffff', '--sidebar': '#fafafa', '--secondary-foreground': '#111111' };
  const html = { style: { getPropertyValue: () => '' } };
  const styles = {
    backdrop: { backgroundColor: 'oklab(0 0 0 / 0.3)', opacity: '1' },
    bar: { backgroundColor: 'rgb(250, 250, 250)', opacity: '1' },
    clear: { backgroundColor: 'rgba(0, 0, 0, 0)', opacity: '1' },
  };
  const doc = {
    documentElement: html,
    body: { classList: { contains: (c) => c === 'theme-light' } },
    getElementById: () => null,
    createElement: () => ({}),
    querySelector: () => (rect ? { getBoundingClientRect: () => rect } : null),
    elementsFromPoint(x, y) {
      if (throwOnSample) throw new Error('boom');
      calls.points.push([x, y]);
      return stack.map((id) => ({ id }));
    },
  };
  const win = {
    document: doc,
    navigator: { windowControlsOverlay: wco },
    electronNative: { setTitleBarOverlay: (p) => calls.overlay.push(p) },
    getComputedStyle: (el) => (el === html ? { getPropertyValue: (k) => vars[k] || '' } : styles[el.id]),
  };
  return { win, doc, calls };
}

const run = (cfg) => {
  const { win, doc, calls } = makeWin(cfg);
  const r = api.syncTitleBarOverlay({ win, doc, isDark: false, palette: 'host' });
  api.dispose(doc, win);
  return { r, calls };
};

test('titlebar scrim: always on - composites the backdrop beneath the strip, sampling at the bar right edge - 3px, vertically centred', () => {
  const { r, calls } = run({ stack: ['backdrop', 'bar'] });
  assert.equal(r.color, '#afafaf');
  assert.equal(r.symbolColor, '#111111');
  assert.deepEqual(calls.points[0], [997, 16]);
});

test('titlebar scrim: prefers windowControlsOverlay.getTitlebarAreaRect() when visible', () => {
  const wco = { visible: true, getTitlebarAreaRect: () => ({ right: 500, top: 10, width: 400, height: 20 }) };
  const { r, calls } = run({ stack: ['backdrop', 'bar'], wco });
  assert.equal(r.color, '#afafaf');
  assert.deepEqual(calls.points[0], [497, 20]);
});

test('titlebar scrim: no backdrop, transparent layers, or an opaque top layer leave the base colour', () => {
  assert.equal(run({ stack: ['bar'] }).r.color, '#fafafa');
  assert.equal(run({ stack: ['clear', 'bar'] }).r.color, '#fafafa');
  assert.equal(run({ stack: ['bar', 'backdrop'] }).r.color, '#fafafa'); // opaque bar hides what is below it
});

test('titlebar scrim: fallback to the CSS-variable colour when no rect, elementsFromPoint throws, or an empty stack', () => {
  for (const cfg of [{ stack: ['backdrop'], rect: null }, { stack: ['backdrop'], throwOnSample: true }, { stack: [] }]) {
    const { r } = run(cfg);
    assert.equal(r.color, '#fafafa');
    assert.equal(r.symbolColor, '#111111');
  }
});