import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fsAtomic = require('../src/utils/fs-atomic.cjs');
const { loadUsageDiskCache, putUsageDiskCache, flushUsageDiskCache, flushUsageDiskCacheAsync } = await import('../src/daemon/telemetry-cache.mjs');
const { discoverLocalConversations } = await import('../vendor/pulse-dashboard/sidecars/panel/local-conversations.mjs');
const { ComposerDraftsStore, purgeComposerDraftsFileAsync, purgeComposerDraftsFileSync } = await import('../src/daemon/composer-drafts-store.mjs');

test('Windows NTFS junction persistence: usage cache, local conversations, and composer drafts survive restarts while untrusted junctions stay blocked', { skip: process.platform !== 'win32' }, async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-win-junc-persist-'));
  const origUserProfile = process.env.USERPROFILE;
  t.after(() => {
    if (origUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = origUserProfile;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const fakeHome = path.join(tmpRoot, 'home');
  const fakeGemini = path.join(fakeHome, '.gemini');
  const realCfg = path.join(tmpRoot, 'data', 'config');
  const realAgy = path.join(tmpRoot, 'data', 'antigravity');
  const realConvDir = path.join(realAgy, 'conversations');
  const evilTarget = path.join(tmpRoot, 'evil-target');
  const evilLink = path.join(tmpRoot, 'evil-link');

  fs.mkdirSync(fakeGemini, { recursive: true });
  fs.mkdirSync(realCfg, { recursive: true });
  fs.mkdirSync(realConvDir, { recursive: true });
  fs.mkdirSync(evilTarget, { recursive: true });

  const cfgJunc = path.join(fakeGemini, 'config');
  const agyJunc = path.join(fakeGemini, 'antigravity');
  fs.symlinkSync(realCfg, cfgJunc, 'junction');
  fs.symlinkSync(realAgy, agyJunc, 'junction');
  fs.symlinkSync(evilTarget, evilLink, 'junction');

  process.env.USERPROFILE = fakeHome;

  // 1) fs-atomic helpers accept trusted ~/.gemini/config junction and still reject arbitrary junctions
  assert.ok(fsAtomic.assertNotSymlinkSync(cfgJunc, 'cfg')?.isDirectory());
  assert.ok((await fsAtomic.assertNotSymlinkAsync(cfgJunc, 'cfg'))?.isDirectory());
  const atomicViaJunc = path.join(cfgJunc, 'atomic-check.json');
  assert.equal(await fsAtomic.writeFileAtomicAsync(atomicViaJunc, '{"ok":true}'), true);
  assert.equal(fs.readFileSync(path.join(realCfg, 'atomic-check.json'), 'utf8'), '{"ok":true}');
  assert.throws(() => fsAtomic.assertNotSymlinkSync(evilLink, 'evil'), /Refusing symbolic link/);
  await assert.rejects(() => fsAtomic.assertNotSymlinkAsync(evilLink, 'evil'), /Refusing symbolic link/);
  await assert.rejects(() => fsAtomic.writeFileAtomicAsync(path.join(evilLink, 'a.json'), '{}'), /Refusing symbolic link/);

  // 2) telemetry-cache: sync + async flush and cold reload survive ~/.gemini/config junction
  const usageFile = path.join(cfgJunc, 'obsidian-prism-usage-rollup-cache.json');
  const cid1 = '11111111-2222-3333-4444-555555555555';
  const cid2 = '66666666-7777-8888-9999-aaaaaaaaaaaa';
  const rec1 = {
    cascadeId: cid1,
    stepCount: 4,
    lastModifiedSec: 1766200000,
    calls: 2,
    days: { '2026-12-20': { total: 1200, tokens: 1200, input: 800, output: 400, calls: 2 } },
  };
  const rec2 = {
    cascadeId: cid2,
    stepCount: 6,
    lastModifiedSec: 1766200100,
    calls: 3,
    days: { '2026-12-20': { total: 2400, tokens: 2400, input: 1600, output: 800, calls: 3 } },
  };
  const telWrite = { _usageCacheFile: usageFile };
  putUsageDiskCache(telWrite, cid1, 4, 1766200000, rec1, 'local');
  flushUsageDiskCache(telWrite);
  putUsageDiskCache(telWrite, cid2, 6, 1766200100, rec2, 'local');
  await flushUsageDiskCacheAsync(telWrite);
  assert.equal(fs.existsSync(path.join(realCfg, 'obsidian-prism-usage-rollup-cache.json')), true);

  const telReload = { _usageCacheFile: usageFile };
  const reloaded = loadUsageDiskCache(telReload);
  assert.equal(reloaded.get('local')?.size, 2, 'Reloading usage cache through trusted ~/.gemini/config junction must preserve entries');
  assert.equal(reloaded.get('local')?.get(cid1)?.record?.days?.['2026-12-20']?.total, 1200);
  assert.equal(reloaded.get('local')?.get(cid2)?.record?.days?.['2026-12-20']?.total, 2400);

  // Untrusted junction cache file must still be ignored on load
  fs.writeFileSync(path.join(evilTarget, 'evil-usage.json'), fs.readFileSync(path.join(realCfg, 'obsidian-prism-usage-rollup-cache.json'), 'utf8'));
  const telEvil = { _usageCacheFile: path.join(evilLink, 'evil-usage.json') };
  assert.equal(loadUsageDiskCache(telEvil).size, 0, 'Untrusted junction usage cache must remain blocked');

  // 3) discoverLocalConversations: discovers conversations under trusted ~/.gemini/antigravity junction
  fs.writeFileSync(path.join(realConvDir, `${cid1}.db`), 'stub-db');
  const disc = await discoverLocalConversations({ host: 'app', home: fakeHome });
  assert.equal(disc.errors, 0);
  assert.deepEqual(disc.conversations.map((c) => c.id), [cid1]);

  // 4) ComposerDraftsStore: async flush, sync flush, reload, and purge succeed through trusted ~/.gemini/config junction
  const draftsFile = path.join(cfgJunc, 'obsidian-prism-drafts.json');
  const storeA = new ComposerDraftsStore({ filePath: draftsFile, debounceMs: 5 });
  const putRes = await storeA.upsertAsync('conv:1', 'hello from junction', Date.now(), 1, 'win1');
  assert.equal(putRes.ok, true);
  await storeA.flush();
  storeA.dispose({ flush: false });
  assert.equal(fs.existsSync(path.join(realCfg, 'obsidian-prism-drafts.json')), true);

  const storeB = new ComposerDraftsStore({ filePath: draftsFile, debounceMs: 5 });
  const got = await storeB.loadAsync('conv:1');
  assert.equal(got.found, true);
  assert.equal(got.text, 'hello from junction');
  await storeB.upsertAsync('conv:2', 'sync persisted draft', Date.now(), 1, 'win1');
  const syncFlush = storeB.flushSync();
  assert.equal(syncFlush.ok, true);
  storeB.dispose({ flush: false });

  const storeC = new ComposerDraftsStore({ filePath: draftsFile, debounceMs: 5 });
  assert.equal((await storeC.loadAsync('conv:2')).text, 'sync persisted draft');
  storeC.dispose({ flush: false });

  assert.equal((await purgeComposerDraftsFileAsync({ filePath: draftsFile })).deleted, true);
  fs.writeFileSync(path.join(realCfg, 'obsidian-prism-drafts.json'), '{"version":1,"entries":{}}');
  assert.equal(purgeComposerDraftsFileSync({ filePath: draftsFile }).deleted, true);

  // Untrusted junction drafts parent must still throw
  const evilStore = new ComposerDraftsStore({ filePath: path.join(evilLink, 'obsidian-prism-drafts.json'), debounceMs: 5 });
  await assert.rejects(() => evilStore.loadAsync('conv:1'), /Refusing symbolic link or non-directory drafts parent/);
  evilStore.dispose({ flush: false });
});
