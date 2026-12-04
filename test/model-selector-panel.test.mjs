import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function readSliderCss() {
  const source = fs.readFileSync(path.join(ROOT, 'vendor/effort-slider/upstream-client.js'), 'utf8');
  const literal = source.match(/var SLIDER_CSS = ("(?:\\.|[^"\\])*");/);
  assert.ok(literal, 'SLIDER_CSS string literal must remain readable');
  return JSON.parse(literal[1]);
}

test('Issue #257: enhanced model panel locks width safely on desktop & 360px narrow viewports without horizontal overflow', () => {
  const css = readSliderCss();
  const rule = css.match(/\[data-testid='model-selector-panel'\]\.ces-ag-panel-enhanced\{([^}]+)\}/);
  assert.ok(rule, 'enhanced model panel rule must exist');
  const declarations = rule[1];
  assert.match(declarations, /(?:^|;)width:min\(320px,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(declarations, /(?:^|;)min-width:min\(100%,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(declarations, /(?:^|;)max-width:min\(100%,calc\(100vw - 24px\)\)!important(?:;|$)/);
  assert.match(declarations, /(?:^|;)box-sizing:border-box!important(?:;|$)/);
  assert.match(declarations, /(?:^|;)overflow-x:hidden!important(?:;|$)/);
  assert.match(declarations, /(?:^|;)max-height:26rem!important(?:;|$)/);

  // Menuitem rows & inner model-name containers must clamp and ellipsize long fr/de/es/tr labels cleanly
  const rowRule = css.match(/\[data-testid='model-selector-panel'\] \[role='menuitem'\]\{([^}]+)\}/);
  assert.ok(rowRule, 'model-selector-panel menuitem clamping rule must exist');
  assert.match(rowRule[1], /(?:^|;)max-width:100%(?:;|$)/);
  assert.match(rowRule[1], /(?:^|;)min-width:0(?:;|$)/);
  assert.match(rowRule[1], /(?:^|;)box-sizing:border-box(?:;|$)/);

  const labelRule = css.match(
    /\[data-testid='model-selector-panel'\] \[role='menuitem'\]>:is\(div,span\):not\(\.shrink-0\):not\(\.rounded-full\):not\(\[data-ces-has-icon='1'\]\),\[data-testid='model-selector-panel'\] \[role='menuitem'\] \[data-testid='model-selector-effort-group'\]\{([^}]+)\}/
  );
  assert.ok(labelRule, 'model-selector-panel menuitem label truncation rule must exist');
  assert.match(labelRule[1], /(?:^|;)min-width:0(?:;|$)/);
  assert.match(labelRule[1], /(?:^|;)overflow:hidden(?:;|$)/);
  assert.match(labelRule[1], /(?:^|;)text-overflow:ellipsis(?:;|$)/);

  // Preserve Antigravity 2.38.0 pointer-events, effort title ellipsis, and effort value flex-shrink:0
  const sectionRule = css.match(/(?:^|\})\.ces-ag-section\{([^}]+)\}/);
  assert.ok(sectionRule && /(?:^|;)pointer-events:auto!important(?:;|$)/.test(sectionRule[1]), '.ces-ag-section must keep pointer-events:auto!important');
  const titleRule = css.match(/\.ces-ag-effort-title\{([^}]+)\}/);
  assert.ok(
    titleRule &&
      /(?:^|;)min-width:0(?:;|$)/.test(titleRule[1]) &&
      /(?:^|;)overflow:hidden(?:;|$)/.test(titleRule[1]) &&
      /(?:^|;)text-overflow:ellipsis(?:;|$)/.test(titleRule[1]),
    '.ces-ag-effort-title must keep ellipsis truncation'
  );
  const valueRule = css.match(/\.ces-ag-effort-value\{([^}]+)\}/);
  assert.ok(valueRule && /(?:^|;)flex-shrink:0(?:;|$)/.test(valueRule[1]), '.ces-ag-effort-value must keep flex-shrink:0');

  // CSS hygiene: 0 :has(, 0 [class*=]
  assert.equal(css.includes(':has('), false, 'SLIDER_CSS must contain 0 :has(');
  assert.equal(/\[class[\*\^\$]=/.test(css), false, 'SLIDER_CSS must contain 0 [class*=] triggers');
});
