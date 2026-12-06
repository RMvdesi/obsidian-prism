import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

import * as arch from '../sidecars/daemon/conversation-archive.mjs';
import {
  clearVerifiedRefusedHubCache,
  probeWindowsStorageBusySync,
  probeWindowsStorageBusyAsync,
} from '../sidecars/daemon/archive-storage-probe.mjs';
import {
  decodeWindowsConsoleOutput,
  evaluateWindowsHostExitGateAsync,
  evaluateWindowsHostExitGateSync,
  probeWindowsLockfileReleasedSync,
  parseCsvFields,
  isWindowlessTasklistTitle,
} from '../sidecars/daemon/archive-process-gate.mjs';
import {
  scanBrainStorageAsync,
  clearBrainScanCache,
  safeMoveBrainDirSync,
  parseDarwinVmStatAvailableMb,
  parseLinuxMeminfoAvailableMb,
  getAvailableOsMemoryMbAsync,
  computeMemoryPressureReport,
  collectStorageHealthExtrasAsync,
} from '../sidecars/daemon/brain-archive.mjs';
import { DaemonLoop } from '../src/daemon/daemon-loop.mjs';
import { PrismDaemon } from '../sidecars/daemon/main.mjs';
import { handleDockActions } from '../src/daemon/prism-dock-actions.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const makeGuid = (n) => `10900000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('5-signal Windows host exit gate ignores windowless sidecar_sdk Antigravity.exe and blocks on any live signal', async () => {
  const tmpRoot = mkTmp('prism-gate-5sig-');
  let liveServer = null;
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    const lockfile = path.join(tmpRoot, 'lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    fs.writeFileSync(lockfile, '');

    const csvWindowlessSidecar = [
      '"Antigravity.exe","41001","Console","1","112,248 K","Unknown","HOST\\User","0:00:00","N/A"',
      '"Antigravity.exe","41002","Console","1","115,748 K","Unknown","HOST\\User","0:00:00","暂缺"',
    ].join('\n');

    assert.deepEqual(parseCsvFields(csvWindowlessSidecar.split('\n')[0]), [
      'Antigravity.exe', '41001', 'Console', '1', '112,248 K', 'Unknown', 'HOST\\User', '0:00:00', 'N/A',
    ]);
    assert.equal(isWindowlessTasklistTitle('N/A'), true);
    assert.equal(isWindowlessTasklistTitle('暂缺'), true);
    assert.equal(isWindowlessTasklistTitle('暫缺'), true);
    assert.equal(isWindowlessTasklistTitle('該当なし'), true);
    assert.equal(isWindowlessTasklistTitle('н/д'), true);
    assert.equal(isWindowlessTasklistTitle('OleMainThreadWndName'), true);
    assert.equal(isWindowlessTasklistTitle('Default IME'), true);
    assert.equal(isWindowlessTasklistTitle('MSCTFIME UI'), true);
    assert.equal(isWindowlessTasklistTitle('GDI+ Window'), true);
    assert.equal(isWindowlessTasklistTitle('DWM Notification Window'), true);
    assert.equal(isWindowlessTasklistTitle('Google design theme - obsidian-prism - Antigravity'), false);

    // 1) All 5 signals clean (known exited hostPid, CDP ECONNREFUSED, lockfile absent, 0 LS, windowless) -> running=false
    const missingLockfile = path.join(tmpRoot, 'missing-lockfile');
    const passGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'refused' }),
      probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    });
    assert.equal(passGate.running, false);
    assert.equal(passGate.blockers.length, 0);
    assert.equal(passGate.ignoredSidecars.length, 2);
    assert.equal(passGate.signals.hostPidStatus, 'knownExited');
    assert.equal(passGate.signals.cdpStatus, 'refused');

    // 1b) Strict unknowns & timeout: unknown hostPid/cdpPort or TCP timeout MUST NOT pass windowless sidecar gate
    const unknownPidGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 0,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      probeCdpPortFn: async () => ({ status: 'refused' }),
    });
    assert.equal(unknownPidGate.running, true);
    assert.equal(unknownPidGate.signals.hostPidStatus, 'unknown');

    const timeoutCdpGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'timeout' }),
    });
    assert.equal(timeoutCdpGate.running, true);
    assert.equal(timeoutCdpGate.signals.cdpStatus, 'timeout');

    // Real existing lockfile on disk MUST NOT pass via shared r+ alone
    assert.equal(probeWindowsLockfileReleasedSync(lockfile).released, false);
    assert.equal(probeWindowsLockfileReleasedSync(missingLockfile).released, true);

    // First iteration of createLoopRunningChecker MUST NOT skip probe due to throttle
    let firstCalls = 0;
    const rawFirst = () => { firstCalls += 1; return false; };
    rawFirst.__allowLoopThrottle = true;
    const firstChecker = arch.createLoopRunningChecker(rawFirst, rawFirst, 500, () => 10000);
    assert.equal(firstChecker(), false);
    assert.equal(firstCalls, 1);

    // 2) Signal 1 fail: language_server alive
    const lsFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: `${csvWindowlessSidecar}\n"language_server_windows_x64.exe","5888","Console","1","1,600,000 K","Unknown","HOST\\\\User","0:02:00","N/A"`,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(lsFail.running, true);
    assert.equal(lsFail.signals.lsCount, 1);

    // 3) Signal 2 fail: hostPid alive
    const pidFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 5876,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => true,
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(pidFail.running, true);
    assert.equal(pidFail.signals.hostPidDead, false);

    // 4) Signal 3 fail: loopback CDP port reachable -> closes when server shuts down
    liveServer = net.createServer((sock) => sock.end());
    await new Promise((resolve) => liveServer.listen(0, '127.0.0.1', resolve));
    const livePort = liveServer.address().port;
    const cdpFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: livePort,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(cdpFail.running, true);
    assert.equal(cdpFail.signals.cdpUnreachable, false);
    await new Promise((resolve) => liveServer.close(resolve));
    liveServer = null;

    // 5) Signal 4 fail: lockfile busy
    const lockFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: false, existed: true, reason: 'EBUSY' }),
    });
    assert.equal(lockFail.running, true);
    assert.equal(lockFail.signals.lockfileReleased, false);

    // 6) Signal 5 fail: Antigravity.exe has visible window title
    const winFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: '"Antigravity.exe","5876","Console","1","168,000 K","Running","HOST\\\\User","0:00:41","Google design theme"',
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(winFail.running, true);
    assert.equal(winFail.signals.allWindowless, false);

    // 7) Full executeArchiveTaskSequence with windowless sidecar passes & traces ignoredSidecars
    const subId = makeGuid(1);
    const mainId = makeGuid(2);
    const oldTime = new Date(Date.now() - 4 * 3600000);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main');
    fs.writeFileSync(path.join(convDir, `${subId}.db`), 'sub');
    fs.utimesSync(path.join(convDir, `${subId}.db`), oldTime, oldTime);
    arch.saveCatalogIndex(archiveDir, {
      [mainId]: { summary: 'Main', status: 'IDLE', lastModifiedTime: oldTime.toISOString() },
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainId, lastModifiedTime: oldTime.toISOString() },
    });

    const seqRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        evaluateExitGate: async () => passGate,
      }
    );
    assert.equal(seqRes.ok, true);
    assert.equal(seqRes.movedCount, 1);
    const trace = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(trace.includes('HOST_EXITED'));
    assert.ok(trace.includes('ignoredSidecars'));
    assert.ok(trace.includes('41001'));
  } finally {
    if (liveServer) try { liveServer.close(); } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Windows exit gate decodes real GBK CP936 tasklist /V bytes ("暂缺") and tolerates hidden Windows system windows', async () => {
  const gbkZanQue = Buffer.from([0xD4, 0xDD, 0xC8, 0xB1]); // "暂缺" in CP936 / GBK
  assert.equal(decodeWindowsConsoleOutput(gbkZanQue), '暂缺');

  const linePrefix = Buffer.from('"Antigravity.exe","52001","Console","1","112,248 K","Unknown","HOST\\User","0:00:00","', 'ascii');
  const lineSuffix = Buffer.from('"\r\n', 'ascii');
  const gbkRow = Buffer.concat([linePrefix, gbkZanQue, lineSuffix]);
  const hiddenRows = Buffer.from([
    '"Antigravity.exe","52002","Console","1","115,748 K","Unknown","HOST\\User","0:00:00","OleMainThreadWndName"',
    '"Antigravity.exe","52003","Console","1","96,000 K","Unknown","HOST\\User","0:00:00","Default IME"',
    '"Antigravity.exe","52004","Console","1","98,000 K","Unknown","HOST\\User","0:00:00","MSCTFIME UI"',
    '"Antigravity.exe","52005","Console","1","99,000 K","Unknown","HOST\\User","0:00:00","GDI+ Window"',
    '"Antigravity.exe","52006","Console","1","101,000 K","Unknown","HOST\\User","0:00:00","DWM Notification Window"',
  ].join('\r\n'), 'ascii');
  const rawTasklistBuf = Buffer.concat([gbkRow, hiddenRows]);

  let asyncEncoding = null;
  const asyncGate = await evaluateWindowsHostExitGateAsync({
    hostPid: 999999,
    cdpPort: 59999,
    lockfilePath: path.join(os.tmpdir(), `nonexistent-lock-${process.pid}`),
    execAsync: async (_bin, _args, opts) => {
      asyncEncoding = opts?.encoding;
      return rawTasklistBuf;
    },
    killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
    probeCdpPortFn: async () => ({ status: 'refused' }),
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  });

  assert.equal(asyncEncoding, 'buffer');
  assert.equal(asyncGate.running, false);
  assert.equal(asyncGate.blockers.length, 0);
  assert.equal(asyncGate.ignoredSidecars.length, 6);
  const decodedRow = asyncGate.ignoredSidecars.find((s) => s.pid === 52001);
  assert.ok(decodedRow, 'GBK row must appear in ignoredSidecars');
  assert.equal(decodedRow.windowTitle, '暂缺');

  let syncEncoding = null;
  const syncGate = evaluateWindowsHostExitGateSync({
    hostPid: 999999,
    cdpAlreadyRefused: true,
    lockfilePath: path.join(os.tmpdir(), `nonexistent-lock-${process.pid}`),
    exec: (_bin, _args, opts) => {
      syncEncoding = opts?.encoding;
      return rawTasklistBuf;
    },
    killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  });

  assert.equal(syncEncoding, 'buffer');
  assert.equal(syncGate.running, false);
  assert.equal(syncGate.blockers.length, 0);
  assert.equal(syncGate.ignoredSidecars.length, 6);
  assert.equal(syncGate.ignoredSidecars.find((s) => s.pid === 52001)?.windowTitle, '暂缺');
});

test('daemon-loop typo fix + requestCdpBrowserClose post-send WS error/close both return true', async () => {
  const tmpRoot = mkTmp('prism-daemon-cdp-');
  try {
    // 1) daemon-loop recoverPendingRunInBackgroundOnBoot passes valid getDefaultWindowsAppStoragePath & restores marker
    const runInBgRecovery = require('../src/platform/run-in-bg-recovery.cjs');
    const fakeAppStorage = path.join(tmpRoot, 'app_storage.json');
    const fakePending = path.join(tmpRoot, 'pending-run-in-bg.json');
    fs.writeFileSync(fakeAppStorage, JSON.stringify({ runInBackground: false }), 'utf8');
    runInBgRecovery.writePendingRunInBgRestoreMarker(fakeAppStorage, true, { markerPath: fakePending });
    const daemonLoopSrc = fs.readFileSync(path.join(ROOT, 'src/daemon/daemon-loop.mjs'), 'utf8');
    assert.ok(daemonLoopSrc.includes('conversationArchive.getDefaultWindowsAppStoragePath'));
    assert.equal(daemonLoopSrc.includes('getDefaultAntigravityAppStoragePath'), false);
    const loop = new DaemonLoop({
      rootDir: ROOT,
      pendingRunInBgMarkerPath: fakePending,
      log: () => {},
    });
    assert.equal(typeof arch.getDefaultWindowsAppStoragePath, 'function');
    loop.recoverPendingRunInBackgroundOnBoot();
    const recovered = JSON.parse(fs.readFileSync(fakeAppStorage, 'utf8'));
    assert.equal(recovered.runInBackground, true);
    assert.equal(fs.existsSync(fakePending), false);

    // 2) requestCdpBrowserClose: post-send error resolves true; pre-send error resolves false
    const fakeFetch = async (url) => {
      if (url.endsWith('/json/version')) {
        return {
          ok: true,
          json: async () => ({
            Browser: 'Antigravity/2.38',
            webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/browser/test-ws',
          }),
        };
      }
      return {
        ok: true,
        json: async () => [{ type: 'page', title: 'Antigravity - Workspace', url: 'vscode-file://vscode-app/workbench.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1' }],
      };
    };

    const makeMockWs = (behavior) =>
      class MockWs {
        constructor() {
          this.listeners = new Map();
          queueMicrotask(() => {
            if (behavior === 'error-before-open') {
              this._emit('error', new Error('ECONNREFUSED'));
              return;
            }
            this._emit('open');
            queueMicrotask(() => {
              if (behavior === 'error-after-send') this._emit('error', new Error('ECONNRESET'));
              else if (behavior === 'close-after-send') this._emit('close');
            });
          });
        }
        addEventListener(ev, fn) {
          if (!this.listeners.has(ev)) this.listeners.set(ev, []);
          this.listeners.get(ev).push(fn);
        }
        send() {}
        close() {}
        _emit(ev, arg) {
          for (const fn of this.listeners.get(ev) || []) fn(arg);
        }
      };

    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('error-after-send') }), true);
    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('close-after-send') }), true);
    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('error-before-open') }), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Exit auto-archive Win32 Watcher handoff + Watcher Claim ACK & WATCHER_HANDOFF_UNCLAIMED timeout', async () => {
  const tmpRoot = mkTmp('prism-watcher-ack-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const daemon = new PrismDaemon({
      rootDir: ROOT,
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
      silent: true,
    });
    daemon._sawLiveHost = true;
    daemon._autoArchiveExitRan = false;

    // 1) Win32 exit auto-archive with live Watcher routes via .archive-task-pending.json instead of spawning in Job Object
    let detachedSpawnCount = 0;
    const exitHandoffOk = daemon.updateStorageSubsystem.triggerDetachedExitArchiveSync(arch, false, {
      platform: 'win32',
      watcherAlive: true,
      autoArchiveOnExit: true,
      convDir,
      archiveDir,
      spawnHook: () => { detachedSpawnCount += 1; return { spawned: true }; },
    });
    assert.equal(exitHandoffOk, true);
    assert.equal(detachedSpawnCount, 0);
    const pendingExit = arch.readPendingArchiveTask(archiveDir);
    assert.equal(pendingExit?.action, 'auto-exit-archive');
    arch.clearPendingArchiveTask(archiveDir);

    // 2) archive-and-restart Claim ACK succeeds when Watcher moves pending -> .archive-task-claimed-* (not mere unlink)
    const claimedRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 400,
        watcherClaimPollMs: 25,
        onPendingWritten: async ({ pendingFile, taskId }) => {
          setTimeout(() => {
            try {
              const claimedPath = path.join(archiveDir, `.archive-task-claimed-test-${taskId}.json`);
              fs.renameSync(pendingFile, claimedPath);
            } catch {}
          }, 40);
        },
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(claimedRes.ok, true);
    assert.equal(claimedRes.scheduled, true);
    assert.equal(claimedRes.method, 'watcher-handoff');
    for (const f of fs.readdirSync(archiveDir)) {
      if (f.startsWith('.archive-task-claimed-')) fs.unlinkSync(path.join(archiveDir, f));
    }
    arch.clearActiveArchiveTask(archiveDir);

    // 2b) Mere unlink of pending without active/claimed record MUST NOT falsely report claimed
    const falseUnlinkRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 120,
        watcherClaimPollMs: 25,
        onPendingWritten: async ({ pendingFile }) => {
          setTimeout(() => { try { fs.unlinkSync(pendingFile); } catch {} }, 25);
        },
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(falseUnlinkRes.ok, false);
    assert.equal(falseUnlinkRes.code, 'WATCHER_HANDOFF_UNCLAIMED');

    // 3) WATCHER_HANDOFF_UNCLAIMED when Watcher never claims within timeout, cleaning up stale pending
    const unclaimedRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 120,
        watcherClaimPollMs: 25,
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(unclaimedRes.ok, false);
    assert.equal(unclaimedRes.scheduled, false);
    assert.equal(unclaimedRes.code, 'WATCHER_HANDOFF_UNCLAIMED');
    assert.ok(unclaimedRes.error.length > 10);
    assert.equal(arch.readPendingArchiveTask(archiveDir), null, 'Unclaimed timeout must clean orphaned pending file');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('C# CdpClient.cs & Watcher Program.cs anti-dual-boot, <8s .daemon.pid grace, windowless sidecar tolerance & /warnaserror compile', () => {
  const cdpCs = fs.readFileSync(path.join(ROOT, 'installer/common/CdpClient.cs'), 'utf8');
  const watcherCs = fs.readFileSync(path.join(ROOT, 'installer/watcher/Program.cs'), 'utf8');

  const nodeIdx = cdpCs.indexOf('string nodeExe = FindFallbackNodeExecutable();');
  const agyIdx = cdpCs.indexOf('string agExe = FindAntigravityExecutable(preferredAgExe);');
  assert.ok(nodeIdx > 0 && agyIdx > nodeIdx, 'EnsureNativeDaemonRunning must prefer FindFallbackNodeExecutable before Antigravity');
  assert.ok(cdpCs.includes('IsNodeMajorAtLeast(nodeExe, 22)'), 'EnsureNativeDaemonRunning must enforce Node >= 22');
  assert.ok(cdpCs.includes('ObsPrismDaemon_') && cdpCs.includes('if (!own || IsNativeDaemonAlive(pluginDir))'), 'EnsureNativeDaemonRunning must serialize via per-root Mutex and abort spawn when !own');
  assert.ok(cdpCs.includes('TimeSpan.FromSeconds(8).Ticks'), 'IsNativeDaemonAlive must protect <8s alive daemon PID files');

  assert.ok(watcherCs.includes('MainWindowHandle') && watcherCs.includes('MainWindowTitle'));
  assert.ok(watcherCs.includes('WATCHER_EXIT_FALLBACK_START') && watcherCs.includes('archive-trace.log'));
  assert.equal(/Win32_Process|Get-CimInstance|Add-Type|taskkill/i.test(watcherCs), false, 'Watcher C# must have 0 WMI/AV-redline patterns');

  if (process.platform === 'win32') {
    const cscPath = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    if (fs.existsSync(cscPath)) {
      const tmpOut = path.join(os.tmpdir(), `prism-w1a-test-${process.pid}.dll`);
      try {
        execFileSync(
          cscPath,
          [
            '/nologo', '/warnaserror', '/target:library',
            '/r:System.dll', '/r:System.Core.dll', '/r:System.Net.Http.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll',
            `/out:${tmpOut}`,
            path.join(ROOT, 'installer/common/MiniJson.cs'),
            path.join(ROOT, 'installer/common/CdpClient.cs'),
            path.join(ROOT, 'installer/common/RuntimeChannels.cs'),
            path.join(ROOT, 'installer/watcher/Program.cs'),
            path.join(ROOT, 'installer/watcher/FilePicker.cs'),
          ],
          { windowsHide: true, stdio: 'pipe' }
        );
      } finally {
        try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch {}
      }
    }
  }
});

test('brain/ co-archival, EXDEV 4-step rollback, conflict preflight, allowlist, async scan cache & atomic restore', async () => {
  const tmpRoot = mkTmp('prism-brain-coarchive-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const brainDir = path.join(tmpRoot, 'brain');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const now = Date.now();
    const oldSubTime = new Date(now - 6 * 3600000);
    const oldMainTime = new Date(now - 30 * 86400000);
    const mainActiveId = makeGuid(500);
    const oldMainId = makeGuid(501);
    const subId = makeGuid(502);
    const protectedOldMainId = makeGuid(503);

    fs.writeFileSync(path.join(convDir, `${mainActiveId}.db`), 'active-main');
    fs.writeFileSync(path.join(convDir, `${oldMainId}.db`), 'old-main');
    fs.utimesSync(path.join(convDir, `${oldMainId}.db`), oldMainTime, oldMainTime);
    fs.writeFileSync(path.join(convDir, `${protectedOldMainId}.db`), 'protected-old-main');
    fs.utimesSync(path.join(convDir, `${protectedOldMainId}.db`), oldMainTime, oldMainTime);
    fs.writeFileSync(path.join(convDir, `${subId}.db`), 'sub-db');
    fs.writeFileSync(path.join(convDir, `${subId}.db-wal`), 'sub-wal');
    fs.utimesSync(path.join(convDir, `${subId}.db`), oldSubTime, oldSubTime);

    for (const [id, payload] of [[subId, 'sub-artifact'], [oldMainId, 'old-main-artifact'], [mainActiveId, 'active-artifact']]) {
      const d = path.join(brainDir, id);
      fs.mkdirSync(path.join(d, 'scratch'), { recursive: true });
      fs.writeFileSync(path.join(d, 'scratch', 'notes.md'), payload);
    }

    clearBrainScanCache();
    const preBrain = await scanBrainStorageAsync(brainDir, { force: true });
    assert.equal(preBrain.brainCount, 3);
    assert.ok(preBrain.brainBytes > 0);
    assert.equal(preBrain.partial, false);
    const cachedBrain = await scanBrainStorageAsync(brainDir);
    assert.equal(cachedBrain.brainCount, 3);

    arch.saveCatalogIndex(archiveDir, {
      [mainActiveId]: { summary: 'Recent Main', status: 'IDLE', lastModifiedTime: new Date(now - 60000).toISOString() },
      [oldMainId]: { summary: 'Legacy Main', status: 'IDLE', lastModifiedTime: oldMainTime.toISOString() },
      [protectedOldMainId]: { summary: 'Visible Old Main', status: 'IDLE', lastModifiedTime: oldMainTime.toISOString() },
      [subId]: { summary: 'Sub Worker', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    }, { extraSignals: { protectedMainIds: [protectedOldMainId] } });

    const archRes = arch.archiveConversations({
      convDir,
      archiveDir,
      brainDir,
      mode: 'subagents+old-main',
      subagentMaxAgeHours: 2,
      mainMaxAgeDays: 14,
      keepRecentMain: 1,
      now,
      checkRunning: () => false,
    });
    assert.equal(archRes.ok, true);
    assert.equal(archRes.movedCount, 2);
    assert.equal(archRes.movedBrainCount, 2);
    assert.equal(fs.existsSync(path.join(convDir, `${protectedOldMainId}.db`)), true, 'protectedMainIds must protect visible old main');
    assert.equal(fs.existsSync(path.join(brainDir, mainActiveId)), true);
    assert.equal(fs.existsSync(path.join(brainDir, subId)), false);
    assert.equal(fs.existsSync(path.join(archRes.batchDir, 'brain', subId, 'scratch', 'notes.md')), true);
    assert.equal(fs.existsSync(path.join(archRes.batchDir, 'brain', oldMainId, 'scratch', 'notes.md')), true);

    const manifest = JSON.parse(fs.readFileSync(path.join(archRes.batchDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.movedBrainCount, 2);
    assert.ok(manifest.items.every((it) => it.brainArchived === true));

    // Atomic restore restores both .db and brain/<uuid>
    const restoreRes = arch.restoreArchiveBatch({ convDir, archiveDir, brainDir, batchName: archRes.batchName, checkRunning: () => false });
    assert.equal(restoreRes.ok, true);
    assert.equal(restoreRes.restoredCount, 2);
    assert.equal(restoreRes.restoredBrainCount, 2);
    assert.equal(fs.readFileSync(path.join(brainDir, subId, 'scratch', 'notes.md'), 'utf8'), 'sub-artifact');
    assert.equal(fs.readFileSync(path.join(convDir, `${subId}.db-wal`), 'utf8'), 'sub-wal');

    // Unified activeAllowlist protects oldMainId from BOTH DB archival and brain archival
    const archAgain = arch.archiveConversations({
      convDir,
      archiveDir,
      brainDir,
      activeAllowlist: [oldMainId],
      mode: 'subagents+old-main',
      subagentMaxAgeHours: 2,
      mainMaxAgeDays: 14,
      keepRecentMain: 1,
      now,
      checkRunning: () => false,
    });
    assert.equal(archAgain.ok, true);
    assert.equal(archAgain.movedCount, 1);
    assert.equal(archAgain.movedBrainCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${oldMainId}.db`)), true, 'activeAllowlist must protect DB as well as brain');
    assert.equal(fs.existsSync(path.join(brainDir, oldMainId, 'scratch', 'notes.md')), true);
    assert.equal(fs.existsSync(path.join(convDir, `${subId}.db`)), false);

    // Preflight skip check: seed batch where brain conflict exists -> skips without partial DB restore
    const pfConv = path.join(tmpRoot, 'pf-conv');
    const pfBrain = path.join(tmpRoot, 'pf-brain');
    const pfArch = path.join(tmpRoot, 'pf-arch');
    fs.mkdirSync(pfConv, { recursive: true });
    fs.mkdirSync(path.join(pfBrain, subId), { recursive: true });
    fs.writeFileSync(path.join(pfBrain, subId, 'note.md'), 'archived-note');
    fs.writeFileSync(path.join(pfConv, `${subId}.db`), 'pf-sub');
    fs.utimesSync(path.join(pfConv, `${subId}.db`), oldSubTime, oldSubTime);
    arch.saveCatalogIndex(pfArch, {
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    });
    const pfArchRes = arch.archiveConversations({ convDir: pfConv, archiveDir: pfArch, brainDir: pfBrain, mode: 'subagents', subagentMaxAgeHours: 2, now, checkRunning: () => false });
    fs.mkdirSync(path.join(pfBrain, subId), { recursive: true });
    fs.writeFileSync(path.join(pfBrain, subId, 'live.md'), 'conflict');
    const pfRestore = arch.restoreArchiveBatch({ convDir: pfConv, archiveDir: pfArch, brainDir: pfBrain, batchName: pfArchRes.batchName, checkRunning: () => false });
    assert.equal(pfRestore.ok, true);
    assert.equal(pfRestore.skippedCount, 1);
    assert.equal(pfRestore.restoredCount, 0);
    assert.equal(fs.existsSync(path.join(pfConv, `${subId}.db`)), false, 'Conflicting brain must prevent DB restore');

    // Rollback check: if restoring brain/ fails (e.g. brainDir parent blocked by file), .db files roll back atomically to batchDir
    const rbConv = path.join(tmpRoot, 'rb-conv');
    const rbBrainSource = path.join(tmpRoot, 'rb-brain-src');
    const rbArch = path.join(tmpRoot, 'rb-arch');
    fs.mkdirSync(rbConv, { recursive: true });
    fs.mkdirSync(path.join(rbBrainSource, subId), { recursive: true });
    fs.writeFileSync(path.join(rbBrainSource, subId, 'a.txt'), 'ok');
    fs.writeFileSync(path.join(rbConv, `${subId}.db`), 'rb-sub');
    fs.utimesSync(path.join(rbConv, `${subId}.db`), oldSubTime, oldSubTime);
    arch.saveCatalogIndex(rbArch, {
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    });
    const rbArchRes = arch.archiveConversations({ convDir: rbConv, archiveDir: rbArch, brainDir: rbBrainSource, mode: 'subagents', subagentMaxAgeHours: 2, now, checkRunning: () => false });
    assert.equal(rbArchRes.movedBrainCount, 1);
    const badBrainFile = path.join(tmpRoot, 'not-a-dir-brain');
    fs.writeFileSync(badBrainFile, 'blocker');
    const rbFail = arch.restoreArchiveBatch({ convDir: rbConv, archiveDir: rbArch, brainDir: badBrainFile, batchName: rbArchRes.batchName, checkRunning: () => false });
    assert.equal(rbFail.ok, false);
    assert.equal(rbFail.failed.length, 1);
    assert.equal(fs.existsSync(path.join(rbConv, `${subId}.db`)), false, 'Failed brain restore must roll back .db file out of convDir');
    assert.equal(fs.existsSync(path.join(rbArchRes.batchDir, `${subId}.db`)), true, 'Rolled-back .db file must remain safely in batchDir');

    // EXDEV cross-volume copy-verify-delete fallback preserves all content
    const exdevSrc = path.join(tmpRoot, 'exdev-src');
    const exdevDst = path.join(tmpRoot, 'exdev-dst');
    fs.mkdirSync(path.join(exdevSrc, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(exdevSrc, 'nested', 'data.bin'), 'cross-volume-payload');
    const proxyFs = {
      ...fs,
      renameSync(a, b) {
        if (a === path.resolve(exdevSrc) && b === path.resolve(exdevDst)) {
          const e = new Error('EXDEV'); e.code = 'EXDEV'; throw e;
        }
        return fs.renameSync(a, b);
      },
    };
    const mvRes = safeMoveBrainDirSync(exdevSrc, exdevDst, { fsImpl: proxyFs });
    assert.equal(mvRes.method, 'copy-verify-delete');
    assert.equal(fs.existsSync(exdevSrc), false);
    assert.equal(fs.readFileSync(path.join(exdevDst, 'nested', 'data.bin'), 'utf8'), 'cross-volume-payload');

    // EXDEV Step-3 failure must atomically roll back .removing back to safeSrc (no split brain)
    const rbExSrc = path.join(tmpRoot, 'rbex-src');
    const rbExDst = path.join(tmpRoot, 'rbex-dst');
    fs.mkdirSync(rbExSrc, { recursive: true });
    fs.writeFileSync(path.join(rbExSrc, 'keep.txt'), 'intact');
    const failStep3Fs = {
      ...fs,
      renameSync(a, b) {
        if (a === path.resolve(rbExSrc) && b === path.resolve(rbExDst)) {
          const e = new Error('EXDEV'); e.code = 'EXDEV'; throw e;
        }
        if (b === path.resolve(rbExDst)) {
          throw new Error('Injected destination publish failure');
        }
        return fs.renameSync(a, b);
      },
    };
    assert.throws(() => safeMoveBrainDirSync(rbExSrc, rbExDst, { fsImpl: failStep3Fs }), /Injected destination publish failure/);
    assert.equal(fs.existsSync(rbExDst), false);
    assert.equal(fs.readFileSync(path.join(rbExSrc, 'keep.txt'), 'utf8'), 'intact');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('3-tier memory pressure + StorageGuard 5GB blindspot fix + gomemlimit-apply + memory-flush-cache RPCs', async () => {
  const tmpRoot = mkTmp('prism-pressure-rpc-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const brainDir = path.join(tmpRoot, 'brain');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    // 1) Pure 3-tier classifier checks
    assert.equal(computeMemoryPressureReport({ totalMb: 1600, brainMb: 0, lsMemoryMb: 933, agyFamilyMb: null, osFreeMb: null }).memoryPressureLevel, 0);
    assert.equal(computeMemoryPressureReport({ totalMb: 2500, brainMb: 0, osFreeMb: 8192 }).memoryPressureLevel, 1);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, brainMb: 5000, osFreeMb: 8192 }).memoryPressureLevel, 1);
    assert.equal(computeMemoryPressureReport({ totalMb: 4000, brainMb: 0, osFreeMb: 8192 }).memoryPressureLevel, 2);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, agyFamilyMb: 5000, osFreeMb: 8192 }).memoryPressureLevel, 2);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, osFreeMb: 1200 }).memoryPressureLevel, 3);

    // 2) StorageGuard 5GB blindspot: 0 subagents & LS < 4GB, but brainMb >= 5GB triggers idle banner with full #109 payload
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      storageGuardStatePath: path.join(tmpRoot, 'sg-state.json'),
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
      silent: true,
    });
    let sentBannerExpr = '';
    daemon.sessions.set('ws://local-pressure', {
      scopeKey: 'local',
      session: {
        closed: false,
        send: async (_m, p) => {
          if (typeof p?.expression === 'string' && p.expression.includes('data-ag-cs-lang') && p.expression.length < 1500) {
            return { result: { value: 'zh-CN' } };
          }
          sentBannerExpr = p.expression;
          return { result: { value: { mounted: true } } };
        },
        evaluate: async () => ({ dismissed: true }),
      },
    });
    const mainId = makeGuid(901);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main-ok');
    const notifyRes = await daemon._checkStorageGuardAndNotify({
      convDir,
      archiveDir,
      brainMb: 19700,
      brainCount: 85,
      osFreeMb: 3800,
      osTotalMb: 16384,
      agyFamilyMb: 2100,
      lsMemoryMb: 900,
      gomemlimitCurrent: '',
      summaries: new Map([[mainId, { title: 'Main', status: 'IDLE', lastModifiedMs: Date.now() - 10000 }]]),
      checkIdle: async () => ({ idle: true }),
    });
    assert.equal(notifyRes.shown, true);
    assert.equal(notifyRes.health.memoryPressureLevel, 1);
    assert.equal(notifyRes.health.brainMb, 19700);
    assert.equal(notifyRes.health.osFreeMb, 3800);
    assert.ok(sentBannerExpr.includes('19700'));
    assert.ok(sentBannerExpr.includes('"gomemlimitRecommended":"2GiB"'));

    // 3) gomemlimit-apply & memory-flush-cache via both executeRepoAction and handleDockAction
    const execCalls = [];
    const gmRes = await daemon.executeRepoAction({
      action: 'gomemlimit-apply',
      _testOverrides: {
        platform: 'win32',
        execAsync: async (file, args) => { execCalls.push([file, args]); return ''; },
        env: {},
      },
    });
    assert.equal(gmRes.ok, true);
    assert.equal(gmRes.action, 'gomemlimit-apply');
    assert.equal(gmRes.appliedValue, '2GiB');
    assert.equal(execCalls[0][0], 'reg.exe');

    let idleReleased = false;
    daemon.telemetrySubsystem.releaseIdle = (force) => { idleReleased = Boolean(force); return true; };
    const flushRes = await handleDockActions(
      'memory-flush-cache',
      {},
      {
        baseDir: ROOT,
        configDir: tmpRoot,
        ctx: { executeRepoAction: (req) => daemon.executeRepoAction(req) },
      }
    );
    assert.equal(flushRes.ok, true);
    assert.equal(flushRes.action, 'memory-flush-cache');
    assert.equal(flushRes.released, true);
    assert.equal(flushRes.releasedTelemetry, true);
    assert.equal(flushRes.busy, false);
    assert.equal(idleReleased, true);
    assert.ok(typeof flushRes.beforeMb === 'number' && flushRes.beforeMb > 0);
    assert.ok(typeof flushRes.afterMb === 'number' && flushRes.afterMb > 0);

    // Busy telemetry state must truthfully report busy=true & released=false
    daemon.telemetrySubsystem._telemetryInFlight = 1;
    daemon.telemetrySubsystem.releaseIdle = () => false;
    const busyFlushRes = await daemon.executeRepoAction({ action: 'memory-flush-cache' });
    assert.equal(busyFlushRes.released, false);
    assert.equal(busyFlushRes.busy, true);
    daemon.telemetrySubsystem._telemetryInFlight = 0;

    // Both storage-snooze and storage-guard-snooze route cleanly
    const snooze1 = await daemon.executeRepoAction({ action: 'storage-snooze', hours: 24 });
    const snooze2 = await daemon.executeRepoAction({ action: 'storage-guard-snooze', hours: 24 });
    assert.equal(snooze1.ok, true);
    assert.equal(snooze1.action, 'storage-snooze');
    assert.equal(snooze2.ok, true);
    assert.equal(snooze2.action, 'storage-guard-snooze');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Isolated agy.exe release via pure read-only metadata probe & hub_*.json refused cache', async () => {
  clearVerifiedRefusedHubCache();
  // 0) Static redline assertions on archive-storage-probe.mjs (0 file handles / renames / state.vscdb)
  const probeSrc = fs.readFileSync(path.join(ROOT, 'sidecars/daemon/archive-storage-probe.mjs'), 'utf8');
  assert.equal(/\b(?:openSync|renameSync|writeFileSync|unlinkSync|DatabaseSync)\b/.test(probeSrc), false);
  assert.equal(/state\.vscdb/i.test(probeSrc), false);

  const tmpRoot = mkTmp('prism-agy-storage-probe-');
  let liveHubSrv = null;
  let closedHubSrv = null;
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const daemonDir = path.join(baseDir, 'daemon');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(daemonDir, { recursive: true });

    const missingLock = path.join(tmpRoot, 'missing-lockfile');
    const agyOnlyCsv = [
      '"agy.exe","4196","Console","1","102,400 K","Unknown","HOST\\User","0:00:05","N/A"',
      '"agy.exe","21164","Console","1","98,200 K","Unknown","HOST\\User","0:00:04","N/A"',
    ].join('\r\n');
    const baseGateOpts = {
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLock,
      tasklistCsv: agyOnlyCsv,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'refused' }),
      probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    };

    // 1) Injected probe returning busy:false clears isolated agy.exe
    const injectedClear = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      probeStorageBusyFn: async () => ({ busy: false, reason: 'clear' }),
    });
    assert.equal(injectedClear.running, false);
    assert.equal(injectedClear.blockers.length, 0);
    assert.equal(injectedClear.ignoredAcp.length, 2);
    assert.ok(injectedClear.ignoredAcp.every((item) => item.isolatedNoStorageLock === true));

    // 2) Real clean temp directory (old .db + old convDir mtime >12s + stale hub_*.json with dead port) clears agy.exe
    const oldDb = path.join(convDir, `${makeGuid(1)}.db`);
    fs.writeFileSync(oldDb, 'old-db');
    const oldTime = new Date(Date.now() - 600_000);
    fs.utimesSync(oldDb, oldTime, oldTime);
    fs.utimesSync(convDir, oldTime, oldTime);

    closedHubSrv = net.createServer((s) => s.end());
    await new Promise((resolve) => closedHubSrv.listen(0, '127.0.0.1', resolve));
    const deadPort = closedHubSrv.address().port;
    await new Promise((resolve) => closedHubSrv.close(resolve));
    closedHubSrv = null;

    const staleHubPath = path.join(daemonDir, 'hub_stale.json');
    fs.writeFileSync(staleHubPath, JSON.stringify({ pid: 77777, httpsPort: deadPort, httpPort: deadPort }), 'utf8');
    fs.utimesSync(staleHubPath, oldTime, oldTime);

    const realCleanGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: (pid) => {
        if (pid === 77777) return true; // simulate PID reuse by unrelated OS process
        const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
      },
    });
    assert.equal(realCleanGate.running, false, 'Stale hub_*.json with ECONNREFUSED port must NOT falsely block');
    assert.equal(realCleanGate.blockers.length, 0);
    assert.equal(realCleanGate.ignoredAcp.length, 2);

    // 3) Missing or non-existent convDir must fail-closed
    const missingConvGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir: '',
    });
    assert.equal(missingConvGate.running, true);
    assert.equal(missingConvGate.blockers.length, 2);
    const nonExistentProbe = await probeWindowsStorageBusyAsync(path.join(tmpRoot, 'does-not-exist', 'conversations'));
    assert.equal(nonExistentProbe.busy, true);
    assert.equal(nonExistentProbe.reason, 'invalid-or-missing-dir');

    // 4) Recent (<12s) metadata files in baseDir must fail-closed with recent-metadata-write
    const metaFiles = [
      'conversation_summaries.db',
      'conversation_summaries.db-wal',
      'conversation_summaries.db-shm',
      'agyhub_summaries_proto.pb',
      'antigravity_state.pbtxt',
    ];
    for (const metaName of metaFiles) {
      const metaPath = path.join(baseDir, metaName);
      fs.writeFileSync(metaPath, `active-${metaName}`);
      const metaGate = await evaluateWindowsHostExitGateAsync({ ...baseGateOpts, convDir });
      assert.equal(metaGate.running, true, `${metaName} recent write must block`);
      assert.equal(metaGate.blockers.length, 2);
      assert.equal(metaGate.blockers[0].reason, 'recent-metadata-write');
      fs.unlinkSync(metaPath);
    }

    // 4b) Recent (<12s) new .db, .db-wal, convDir mtime, and future clock-skew mtime must fail-closed with recent-conv-write / recent-metadata-write
    const freshDbPath = path.join(convDir, `${makeGuid(2)}.db`);
    fs.writeFileSync(freshDbPath, 'fresh-db');
    fs.utimesSync(convDir, oldTime, oldTime); // isolate file-level mtime check from dir mtime
    const freshConvProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(freshConvProbe.busy, true);
    assert.equal(freshConvProbe.reason, 'recent-conv-write');
    fs.unlinkSync(freshDbPath);
    fs.utimesSync(convDir, oldTime, oldTime);

    const freshConvWal = path.join(convDir, `${makeGuid(1)}.db-wal`);
    fs.writeFileSync(freshConvWal, 'wal-data');
    fs.utimesSync(convDir, oldTime, oldTime);
    const convWalProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(convWalProbe.busy, true);
    assert.equal(convWalProbe.reason, 'recent-conv-write');
    fs.unlinkSync(freshConvWal);

    // convDir itself recently touched (e.g. file deletion/rename inside convDir) must block even if .db files are old
    fs.utimesSync(convDir, new Date(), new Date());
    const convDirTouchProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(convDirTouchProbe.busy, true);
    assert.equal(convDirTouchProbe.reason, 'recent-conv-write');
    fs.utimesSync(convDir, oldTime, oldTime);

    // Future clock skew on base metadata file must fail-closed
    const futureMeta = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(futureMeta, 'future-skew');
    const futureTime = new Date(Date.now() + 30_000);
    fs.utimesSync(futureMeta, futureTime, futureTime);
    const futureProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(futureProbe.busy, true);
    assert.equal(futureProbe.reason, 'recent-metadata-write');
    fs.unlinkSync(futureMeta);

    // 4c) Symlink baseDir/convDir or metadata file must fail-closed (via pure mock fsImpl)
    const symlinkProbe = probeWindowsStorageBusySync(convDir, {
      fsImpl: {
        lstatSync: () => ({ isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false, mtimeMs: oldTime.getTime() }),
        readdirSync: () => [],
        readFileSync: () => '',
      },
    });
    assert.equal(symlinkProbe.busy, true);
    assert.equal(symlinkProbe.reason, 'invalid-or-missing-dir');

    const symlinkMetaProbe = probeWindowsStorageBusySync(convDir, {
      fsImpl: {
        lstatSync: (p) => {
          if (path.basename(p) === 'conversation_summaries.db') {
            return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false, mtimeMs: oldTime.getTime() };
          }
          if (p === path.resolve(convDir) || p === path.dirname(path.resolve(convDir))) {
            return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false, mtimeMs: oldTime.getTime() };
          }
          const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e;
        },
        readdirSync: () => [],
        readFileSync: () => '',
      },
    });
    assert.equal(symlinkMetaProbe.busy, true);
    assert.equal(symlinkMetaProbe.reason, 'symlink-storage-file');

    // 5) P2 hub_*.json read-only refused cache: Async records refused dead port -> Sync hits cache -> mtime change invalidates
    clearVerifiedRefusedHubCache();
    const recentHubTime = new Date(Date.now() - 3600_000); // 1h ago (inside 12h hubRecentSyncMs window)
    fs.utimesSync(staleHubPath, recentHubTime, recentHubTime);
    const livePidKill = (pid) => {
      if (pid === 77777) return true;
      const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
    };
    const asyncCachedPass = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(asyncCachedPass.running, false);

    const syncCacheHit = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncCacheHit.running, false, 'Sync gate must reuse verified refused hub_*.json cache within 60s');
    assert.equal(syncCacheHit.ignoredAcp.length, 2);

    // Changing hub_*.json mtime invalidates cache key -> Sync falls back to fail-closed
    const newerHubTime = new Date(Date.now() - 1800_000);
    fs.utimesSync(staleHubPath, newerHubTime, newerHubTime);
    const syncAfterMtimeChange = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncAfterMtimeChange.running, true);
    assert.equal(syncAfterMtimeChange.blockers[0].reason, 'hub-pid-recent-alive');

    // Re-populate cache via Async, then explicit clearVerifiedRefusedHubCache() invalidates Sync hit
    await evaluateWindowsHostExitGateAsync({ ...baseGateOpts, convDir, killFn: livePidKill });
    clearVerifiedRefusedHubCache();
    const syncAfterClear = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncAfterClear.running, true);
    assert.equal(syncAfterClear.blockers[0].reason, 'hub-pid-recent-alive');
    fs.utimesSync(staleHubPath, oldTime, oldTime);

    // 6) Injected probe error (EBUSY) must fail-closed
    const lockedGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      probeStorageBusyFn: async () => ({ busy: true, reason: 'file-lock-busy' }),
    });
    assert.equal(lockedGate.running, true);
    assert.equal(lockedGate.blockers.length, 2);
    assert.equal(lockedGate.blockers[0].reason, 'file-lock-busy');

    // 7) Live hub_*.json listening on 127.0.0.1 must fail-closed
    liveHubSrv = net.createServer((s) => s.end());
    await new Promise((resolve) => liveHubSrv.listen(0, '127.0.0.1', resolve));
    const livePort = liveHubSrv.address().port;
    const liveHubPath = path.join(daemonDir, 'hub_live.json');
    fs.writeFileSync(liveHubPath, JSON.stringify({ pid: 88888, httpsPort: livePort }), 'utf8');
    const liveHubGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: (pid) => {
        if (pid === 88888) return true;
        const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
      },
    });
    assert.equal(liveHubGate.running, true);
    assert.equal(liveHubGate.blockers.length, 2);
    assert.equal(liveHubGate.blockers[0].reason, 'hub-alive');
  } finally {
    clearVerifiedRefusedHubCache();
    if (liveHubSrv) try { liveHubSrv.close(); } catch {}
    if (closedHubSrv) try { closedHubSrv.close(); } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Settle storage drift guard aborts with HOST_RESTARTED_DURING_SETTLE when metadata or .db mutates mid-settle', async () => {
  const tmpRoot = mkTmp('prism-settle-drift-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const oldTime = new Date(Date.now() - 5 * 3600_000);
    const mainId = makeGuid(10);
    const subId = makeGuid(11);
    const subDbPath = path.join(convDir, `${subId}.db`);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main-db');
    fs.writeFileSync(subDbPath, 'sub-db-v1');
    fs.utimesSync(path.join(convDir, `${mainId}.db`), oldTime, oldTime);
    fs.utimesSync(subDbPath, oldTime, oldTime);
    fs.utimesSync(convDir, oldTime, oldTime);
    arch.saveCatalogIndex(archiveDir, {
      [mainId]: { summary: 'Main', status: 'IDLE', lastModifiedTime: oldTime.toISOString() },
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainId, lastModifiedTime: oldTime.toISOString() },
    });

    // Case A: conversation_summaries.db-wal appears/mutates during settle-1 sleep
    let archiveCallsA = 0;
    const walPath = path.join(baseDir, 'conversation_summaries.db-wal');
    const resWalDrift = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 100,
        recheckGapMs: 50,
      },
      {
        platform: 'win32',
        evaluateExitGate: async () => ({
          running: false,
          blockers: [],
          ignoredAcp: [{ imageName: 'agy.exe', pid: 4196, isolatedNoStorageLock: true }],
          ignoredSidecars: [],
        }),
        sleep: async (ms) => {
          if (ms === 100 && !fs.existsSync(walPath)) {
            fs.writeFileSync(walPath, 'new-wal-activity');
          }
        },
        archiveFn: () => {
          archiveCallsA += 1;
          return { ok: true, movedCount: 1 };
        },
      }
    );
    assert.equal(resWalDrift.ok, false);
    assert.equal(resWalDrift.code, 'HOST_RESTARTED_DURING_SETTLE');
    assert.equal(resWalDrift.relaunched, false);
    assert.equal(archiveCallsA, 0, 'archiveConversations must NOT run after settle-1 storage drift');
    assert.equal(fs.existsSync(subDbPath), true, 'Original .db must remain untouched on disk');
    const traceA = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceA.includes('settle-1-storage-drift'));
    fs.unlinkSync(walPath);

    // Case B: convDir *.db mtime/size changes during recheckGapMs (settle-2)
    let archiveCallsB = 0;
    const resConvDbDrift = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 100,
        recheckGapMs: 50,
      },
      {
        platform: 'win32',
        evaluateExitGate: async () => ({
          running: false,
          blockers: [],
          ignoredAcp: [{ imageName: 'agy.exe', pid: 4196, isolatedNoStorageLock: true }],
          ignoredSidecars: [],
        }),
        sleep: async (ms) => {
          if (ms === 50) {
            fs.writeFileSync(subDbPath, 'sub-db-mutated-size-changed');
          }
        },
        archiveFn: () => {
          archiveCallsB += 1;
          return { ok: true, movedCount: 1 };
        },
      }
    );
    assert.equal(resConvDbDrift.ok, false);
    assert.equal(resConvDbDrift.code, 'HOST_RESTARTED_DURING_SETTLE');
    assert.equal(resConvDbDrift.relaunched, false);
    assert.equal(archiveCallsB, 0, 'archiveConversations must NOT run after settle-2 storage drift');
    assert.equal(fs.readFileSync(subDbPath, 'utf8'), 'sub-db-mutated-size-changed');
    const traceB = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceB.includes('settle-2-storage-drift'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('HOST_EXIT_TIMEOUT empty-desktop rescue relaunches host only when Antigravity desktop window is truly absent and lockfile released', async () => {
  const tmpRoot = mkTmp('prism-timeout-rescue-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    // 1) Empty desktop (allWindowless=true, blocked by agy.exe) -> relaunches host & writes sanitized blockers
    let rescueLaunchCalls = 0;
    const rescueRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'agy.exe', pid: 4196, reason: 'hub-alive', windowTitle: 'C:\\Users\\Secret\\Path' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: true, hostPidStatus: 'knownExited' },
        }),
        launchHost: async (exe, args) => {
          rescueLaunchCalls += 1;
          assert.equal(exe, 'C:\\Antigravity\\Antigravity.exe');
          assert.deepEqual(args, ['--remote-debugging-port=0']);
          return true;
        },
      }
    );
    assert.equal(rescueRes.ok, false);
    assert.equal(rescueRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(rescueRes.relaunched, true);
    assert.equal(rescueLaunchCalls, 1);

    const diskResult = arch.readLastArchiveResult(archiveDir);
    assert.equal(diskResult.relaunched, true);
    assert.equal(diskResult.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(diskResult.blockers.length, 1);
    assert.equal(diskResult.blockers[0].imageName, 'agy.exe');
    assert.equal(diskResult.blockers[0].pid, 4196);
    assert.equal(diskResult.blockers[0].reason, 'hub-alive');
    assert.equal(diskResult.blockers[0].windowTitle, undefined, 'Sanitized blocker summary must omit raw windowTitle');
    assert.equal(diskResult.blockers[0].hasWindowTitle, true);
    const traceText = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceText.includes('HOST_EXIT_TIMEOUT_RELAUNCH'));

    // 2) Windowed Antigravity.exe still alive -> MUST NOT relaunch
    let blockedLaunchCalls = 0;
    const stillOpenRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'Antigravity.exe', pid: 5512, windowTitle: 'Workspace - Antigravity' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: false, hostPidStatus: 'knownExited' },
        }),
        launchHost: async () => {
          blockedLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(stillOpenRes.ok, false);
    assert.equal(stillOpenRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(stillOpenRes.relaunched, false);
    assert.equal(blockedLaunchCalls, 0);

    // 3) Empty desktop (allWindowless=true) BUT lockfile NOT released (early startup 0-2s before window title appears) -> MUST NOT relaunch
    const activeLockfile = path.join(tmpRoot, 'lockfile');
    fs.writeFileSync(activeLockfile, '');
    let lockHeldLaunchCalls = 0;
    const lockHeldCustomRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        lockfilePath: activeLockfile,
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        probeLockfileFn: () => ({ released: false, existed: true, status: 'present-not-exclusive' }),
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'agy.exe', pid: 4196, reason: 'hub-alive' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: true, hostPidStatus: 'knownExited', lockfileReleased: false },
        }),
        launchHost: async () => {
          lockHeldLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(lockHeldCustomRes.ok, false);
    assert.equal(lockHeldCustomRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(lockHeldCustomRes.relaunched, false);
    assert.equal(lockHeldLaunchCalls, 0);

    // 3b) Real non-custom gate with windowless Antigravity.exe + real lockfile on disk -> MUST NOT relaunch
    const windowlessCsv = '"Antigravity.exe","5512","Console","1","120,000 K","Unknown","HOST\\User","0:00:01","N/A"';
    const lockHeldRealRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        lockfilePath: activeLockfile,
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        tasklistCsv: windowlessCsv,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        launchHost: async () => {
          lockHeldLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(lockHeldRealRes.ok, false);
    assert.equal(lockHeldRealRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(lockHeldRealRes.relaunched, false);
    assert.equal(lockHeldLaunchCalls, 0);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('OS available memory parsers handle macOS vm_stat (16KB/4KB pages), Linux /proc/meminfo, clamping & malformed inputs', () => {
  // Apple Silicon 16384-byte page size: (5587 + 286578 + 129) * 16384 / 1048576 = 4567.1 MB
  const armVmStat = [
    'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
    'Pages free:                                     5587.',
    'Pages active:                                 287848.',
    'Pages inactive:                               286578.',
    'Pages speculative:                               129.',
    'Pages wired down:                             192847.',
  ].join('\n');
  assert.equal(parseDarwinVmStatAvailableMb(armVmStat, 16384), 4567.1);

  // Intel Mac 4096-byte page size: (100000 + 400000) * 4096 / 1048576 = 1953.1 MB
  const intelVmStat = [
    'Mach Virtual Memory Statistics: (page size of 4096 bytes)',
    'Pages free:                                   100000.',
    'Pages inactive:                               400000.',
  ].join('\n');
  assert.equal(parseDarwinVmStatAvailableMb(intelVmStat, 16384), 1953.1);

  // Clamps to totalMb if page sum exceeds total
  assert.equal(parseDarwinVmStatAvailableMb(armVmStat, 2048), 2048);

  // Rejects malformed / missing page size / missing counters
  assert.equal(parseDarwinVmStatAvailableMb(''), null);
  assert.equal(parseDarwinVmStatAvailableMb('Pages free: 100.'), null);
  assert.equal(parseDarwinVmStatAvailableMb('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages wired down: 100.'), null);
  assert.equal(parseDarwinVmStatAvailableMb('Mach Virtual Memory Statistics: (page size of 16 bytes)\nPages free: 100.'), null);

  // Linux /proc/meminfo MemAvailable (kB -> MB)
  const meminfo = [
    'MemTotal:       16384000 kB',
    'MemFree:          180000 kB',
    'MemAvailable:    6291456 kB',
    'Buffers:          512000 kB',
  ].join('\n');
  assert.equal(parseLinuxMeminfoAvailableMb(meminfo, 16000), 6144);
  assert.equal(parseLinuxMeminfoAvailableMb(meminfo, 4096), 4096);
  assert.equal(parseLinuxMeminfoAvailableMb('MemTotal: 16384000 kB\nMemFree: 180000 kB\n', 16000), null);
  assert.equal(parseLinuxMeminfoAvailableMb(''), null);
});

test('getAvailableOsMemoryMbAsync & collectStorageHealthExtrasAsync prevent false critical alerts on macOS/Linux while preserving real critical detection', async () => {
  const totalBytes = 16 * 1024 * 1024 * 1024;
  const lowFreememBytes = 71 * 1024 * 1024; // Typical macOS Pages free (~71 MB)

  const healthyDarwinVmStat = [
    'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
    'Pages free:                                     5587.',
    'Pages inactive:                               286578.',
    'Pages speculative:                               129.',
  ].join('\n');

  // 1) macOS healthy machine: os.freemem() is 71 MB, vm_stat available is 4567.1 MB -> level 0 (no false critical banner)
  let execCalls = 0;
  const darwinExtras = await collectStorageHealthExtrasAsync({
    scanTotalMb: 293,
    lsMemoryMb: 489,
    _testOverrides: {
      brainMb: 230,
      brainCount: 12,
      osMemProbe: {
        platform: 'darwin',
        freememFn: () => lowFreememBytes,
        totalmemFn: () => totalBytes,
        execFileAsync: async (bin, args) => {
          execCalls += 1;
          assert.equal(bin, 'vm_stat');
          assert.deepEqual(args, []);
          return healthyDarwinVmStat;
        },
      },
    },
  });
  assert.equal(execCalls, 1);
  assert.equal(darwinExtras.osFreeMb, 4567.1);
  assert.equal(darwinExtras.memoryPressureLevel, 0);
  assert.deepEqual(darwinExtras.pressureReasons, []);

  // 2) macOS genuinely low memory (< 1536 MB even with inactive pages) -> still triggers level 3 critical
  const lowDarwinVmStat = [
    'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
    'Pages free:                                     5000.',
    'Pages inactive:                                40000.',
    'Pages speculative:                                 0.',
  ].join('\n'); // 45000 * 16384 / 1048576 = 703.1 MB
  const criticalDarwinExtras = await collectStorageHealthExtrasAsync({
    scanTotalMb: 293,
    lsMemoryMb: 489,
    _testOverrides: {
      brainMb: 230,
      brainCount: 12,
      osMemProbe: {
        platform: 'darwin',
        freememFn: () => lowFreememBytes,
        totalmemFn: () => totalBytes,
        execFileAsync: async () => lowDarwinVmStat,
      },
    },
  });
  assert.equal(criticalDarwinExtras.osFreeMb, 703.1);
  assert.equal(criticalDarwinExtras.memoryPressureLevel, 3);
  assert.ok(criticalDarwinExtras.pressureReasons.includes('os-free-critical'));

  // 3) macOS vm_stat timeout/error safely falls back to os.freemem()
  const darwinFallback = await getAvailableOsMemoryMbAsync({
    platform: 'darwin',
    freememFn: () => 2048 * 1048576,
    totalmemFn: () => totalBytes,
    execFileAsync: async () => { throw new Error('ETIMEDOUT'); },
  });
  assert.equal(darwinFallback, 2048);

  // 4) Linux reads /proc/meminfo MemAvailable and falls back on ENOENT
  const linuxAvail = await getAvailableOsMemoryMbAsync({
    platform: 'linux',
    freememFn: () => lowFreememBytes,
    totalmemFn: () => totalBytes,
    readFileAsync: async (p) => {
      assert.equal(p, '/proc/meminfo');
      return 'MemTotal: 16777216 kB\nMemFree: 72704 kB\nMemAvailable: 5242880 kB\n';
    },
  });
  assert.equal(linuxAvail, 5120);

  const linuxFallback = await getAvailableOsMemoryMbAsync({
    platform: 'linux',
    freememFn: () => 3072 * 1048576,
    totalmemFn: () => totalBytes,
    readFileAsync: async () => { throw new Error('ENOENT'); },
  });
  assert.equal(linuxFallback, 3072);

  // 5) Windows uses os.freemem() directly without spawning subprocesses or reading /proc
  let winExtraCalls = 0;
  const winAvail = await getAvailableOsMemoryMbAsync({
    platform: 'win32',
    freememFn: () => 6144 * 1048576,
    totalmemFn: () => totalBytes,
    execFileAsync: async () => { winExtraCalls += 1; return ''; },
    readFileAsync: async () => { winExtraCalls += 1; return ''; },
  });
  assert.equal(winAvail, 6144);
  assert.equal(winExtraCalls, 0);
});
