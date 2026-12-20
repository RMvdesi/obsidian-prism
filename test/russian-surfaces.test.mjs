import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import cdp from '../cdp.js';
import { getStorageWorkbenchLabels } from '../sidecars/daemon/conversation-archive.mjs';
import { renderWorkbenchHtml, WORKBENCH_I18N } from '../vendor/omni-viewer/workbench-page.mjs';

test('Russian archive labels preserve every field and substitution', () => {
  const en = getStorageWorkbenchLabels('en');
  const ru = getStorageWorkbenchLabels('ru_RU');
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) {
    assert.match(ru[key], /[а-яё]/i);
    assert.deepEqual(ru[key].match(/\{\d+\}/g), en[key].match(/\{\d+\}/g));
  }
});

test('Russian workbench selects the tenth column and accepts regional tags', () => {
  const html = renderWorkbenchHtml({ lang: 'ru-RU' });
  assert.match(html, /<html lang="ru"/);
  assert.match(html, /ru:\s*9/);
  assert.equal(WORKBENCH_I18N.viewCanvas[9], 'Холст');
});

test('Russian sidebar strings and cache stay isolated when switching languages', () => {
  const build = language => cdp.buildSidebarStudioExpression(null, null, { config: { language } });
  const base = build('zh-CN');
  const ru = build('ru-RU');
  new vm.Script(ru);
  assert.ok(Buffer.byteLength(ru) < 144 * 1024);
  assert.match(ru, /Выбрана модель/);
  assert.match(ru, /Отключить область/);
  assert.doesNotMatch(ru, /新建对话|永久删除|已切换为|已批量/);
  assert.doesNotMatch(base, /Выбрана модель/);
  assert.equal(build('en'), base);
  assert.equal(build('ru'), ru);
});

test('Sidebar translation keys match source and preserve interpolation order', () => {
  const read = file => fs.readFileSync(new URL('../vendor/sidebar-studio/' + file, import.meta.url), 'utf8');
  const source = read('sidebar-client.js');
  const { labels, templates } = JSON.parse(read('sidebar-ru.json'));
  for (const key of Object.keys(labels)) assert.ok(source.includes("'" + key + "'"), key);
  for (const [key, value] of Object.entries(templates)) {
    assert.ok(source.includes('`' + key + '`'), key);
    assert.deepEqual(value.match(/\$\{[^}]*\}/g), key.match(/\$\{[^}]*\}/g));
  }
});

test('Russian usage cards use 24-hour time and local quota labels', async () => {
  const { default: usage } = await import('../usage-core.js');
  assert.equal(usage.formatHomeHour(18, 'ru-RU'), '18:00');
  assert.equal(usage.shortEta(3660000, 'ru'), '1 ч 1 мин');
  assert.equal(usage.groupQuotaPace({}, 'ru').label, 'Ожидание');
  assert.equal(usage.quotaGroupLabel({}, 'ru'), 'Квота');
});
