import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { flattenNestedCss } = require(path.join(ROOT, 'src/compiler/css-flatten.cjs'));
const { minifyCss } = require(path.join(ROOT, 'src/compiler/css-pack.cjs'));

const RUNNING_TOKENS = [
  '--ag-cs-run-star',
  '--_rs',
  '--ag-cs-run-wash',
  '--_rb',
  '--_rr',
  '--_ro',
];

test('non-follow accent tones override running status indicator tokens and preserve follow/mono semantics', () => {
  const cssPath = path.join(ROOT, 'style.css');
  const testPath = path.join(ROOT, 'test/accent-tone-running-indicator.test.mjs');
  const css = fs.readFileSync(cssPath, 'utf8');

  assertCssHygiene(css, 'style.css');
  assertFileHygiene([cssPath, testPath]);

  const warmLightIdx = css.indexOf('&:is([data-ag-cs-palette="warm"],[data-ag-cs-palette="obsidian"][data-ag-cs-light-preset="alabaster"])');
  assert.ok(warmLightIdx > 0, 'warm/alabaster light block must exist in style.css');

  const accentBlockIdx = css.indexOf('&[data-ag-cs-style]{');
  assert.ok(accentBlockIdx > warmLightIdx, 'accent override block must appear after warm/alabaster palette block');

  const lightAccentBlockIdx = css.indexOf('&[data-ag-cs-style][data-ag-cs-style][data-ag-cs-theme="light"]{');
  assert.ok(lightAccentBlockIdx > accentBlockIdx, 'light accent override block must appear after dark/base accent block');

  const darkAccentSection = css.slice(accentBlockIdx, lightAccentBlockIdx);
  const lightAccentSection = css.slice(lightAccentBlockIdx, css.indexOf('&[data-ag-cs-corners="sharp"]', lightAccentBlockIdx));

  const darkRunLine = darkAccentSection
    .split('\n')
    .find((l) => l.includes('&[data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"])'));
  assert.ok(darkRunLine, 'base/dark accent block must define running token overrides for non-follow, non-mono tones');
  for (const tok of RUNNING_TOKENS) {
    assert.ok(darkRunLine.includes(`${tok}:`), `base/dark non-follow accent rule must override ${tok}`);
  }
  assert.equal(darkRunLine.includes(':is('), false, 'accent running rule must not introduce :is()');

  const darkMonoLine = darkAccentSection
    .split('\n')
    .find((l) => l.includes('&[data-ag-cs-accent="mono"]'));
  assert.ok(darkMonoLine, 'dark mono rule must exist');
  for (const tok of RUNNING_TOKENS) {
    assert.ok(darkMonoLine.includes(`${tok}:`), `dark mono rule must keep explicit ${tok}`);
  }

  const lightRunLine = lightAccentSection
    .split('\n')
    .find((l) => l.includes('&[data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"])'));
  assert.ok(lightRunLine, 'light accent block must override running star and ring glow for non-follow, non-mono tones');
  assert.ok(lightRunLine.includes('--ag-cs-run-star:var(--ag-cs-accent)'), 'light non-follow accent rule must use --ag-cs-accent for --ag-cs-run-star');
  assert.ok(lightRunLine.includes('--_ro:'), 'light non-follow accent rule must override --_ro');

  const lightMonoLine = lightAccentSection
    .split('\n')
    .find((l) => l.includes('&[data-ag-cs-accent="mono"]'));
  assert.ok(lightMonoLine, 'light mono rule must exist');
  for (const tok of RUNNING_TOKENS) {
    assert.ok(lightMonoLine.includes(`${tok}:`), `light mono rule must define ${tok}`);
  }

  const flattened = flattenNestedCss(minifyCss(css));
  assertCssHygiene(flattened, 'flattened style.css');
  assert.ok(
    flattened.includes('html[data-ag-cs-style][data-ag-cs-style][data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"]),html[data-ag-cs-style][data-ag-cs-style][data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"])>body{--ag-cs-run-star:'),
    'flattened CSS must emit base/dark non-follow, non-mono running override selector'
  );
  assert.ok(
    flattened.includes('html[data-ag-cs-style][data-ag-cs-style][data-ag-cs-style][data-ag-cs-theme="light"][data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"]),html[data-ag-cs-style][data-ag-cs-style][data-ag-cs-style][data-ag-cs-theme="light"][data-ag-cs-accent]:not([data-ag-cs-accent="follow"]):not([data-ag-cs-accent="mono"])>body{--ag-cs-run-star:'),
    'flattened CSS must emit light non-follow, non-mono running override selector'
  );
});
