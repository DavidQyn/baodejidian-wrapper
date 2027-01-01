// SPDX-License-Identifier: GPL-2.0-only
// 更新走一遍：本机假装 GitHub。不给参数，用源码跑（假装是 AppImage）；给程序路径，就是打好的旧版，连真的 GitHub 更新到最新版，看文件有没有换掉
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron, chromium } from 'playwright-core';

const tmp = mkdtempSync(path.join(tmpdir(), 'update-')), sleep = t => new Promise(r => setTimeout(r, t)), linux = process.platform === 'linux' ? ['--no-sandbox'] : [];
const until = async (f, t, what) => { for (const end = Date.now() + t; Date.now() < end; await sleep(300)) { const x = await f(); if (x) return x; } throw new Error('没等到：' + what); };
if (process.argv[2]) {
  const exe = process.argv[2], PORT = 9334, p = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}`, ...linux], { stdio: 'inherit' }); let gone = false; p.on('exit', () => { gone = true; });
  const b = await until(() => chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => null), 60000, '打开'), page = await until(() => b.contexts().flatMap(c => c.pages()).find(x => x.url().startsWith('file:')), 20000, '窗口');
  await page.locator('[data-act=update]').waitFor({ timeout: 60000 }); const want = /有新版 ([\d.]+)/.exec(await page.locator('#update').innerText())[1]; console.log('有新版', want); await page.click('[data-act=update]');
  await until(async () => { const t = gone ? '' : await page.locator('#update').innerText({ timeout: 1000 }).catch(() => ''); if (t.includes('没有更新成')) throw new Error(t); return gone; }, 300000, '旧版退出'); console.log('旧版退出了');
  const now = () => { try { return process.platform === 'win32' ? execFileSync('powershell', ['-NoProfile', '-C', `(Get-Item '${exe}').VersionInfo.ProductVersion`], { encoding: 'utf8' }).trim() : process.platform === 'darwin' ? execFileSync('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', exe.replace(/MacOS\/[^/]+$/, 'Info.plist')], { encoding: 'utf8' }).trim() : createHash('sha256').update(readFileSync(exe)).digest('hex'); } catch { return ''; } };
  if (process.platform === 'linux') { const r = await (await fetch('https://api.github.com/repos/DavidQyn/baodejidian-wrapper/releases/latest')).json(); assert.equal('sha256:' + now(), r.assets.find(x => x.name.endsWith('.AppImage')).digest); }
  else await until(() => now().startsWith(want), 180000, '换成新版');
  await until(() => { try { return process.platform === 'win32' ? execFileSync('tasklist', ['/FI', `IMAGENAME eq ${path.basename(exe)}`], { encoding: 'utf8' }).includes(path.basename(exe)) : execFileSync('pgrep', ['-f', process.platform === 'darwin' ? exe : '(mount_|appimage_extracted_).*baodejidian'], { encoding: 'utf8' }); } catch { return false; } }, 60000, '自己重新打开');
  console.log('更新到', want, '并且重新打开了'); process.exit(0);
}
const ROOT = path.resolve(import.meta.dirname, '..'), mark = path.join(tmp, 'started'), mine = path.join(tmp, 'app.AppImage'), fresh = Buffer.from(`#!/bin/sh\necho "$@" > ${mark}\n${'#'.repeat(3e6)}\n`); writeFileSync(mine, '#!/bin/sh\n'); chmodSync(mine, 0o755);
let bad = true, away = true; const name = 'baodejidian-9.9.9-linux-x86_64.AppImage', server = createServer((q, r) => {
  if (q.url === '/api') return r.end(JSON.stringify({ tag_name: 'v9.9.9', assets: [{ name, size: fresh.length, digest: 'sha256:' + createHash('sha256').update(fresh).digest('hex') }] }));
  if (q.url === `/files/v9.9.9/${name}`) { r.writeHead(302, { Location: `http://${away ? 'localhost' : '127.0.0.1'}:${server.address().port}/blob` }); return r.end(); }
  assert.equal(q.url, '/blob'); assert.ok(!away, '不该去别的网址'); const x = Buffer.from(fresh); if (bad) x[x.length - 2] ^= 1; r.write(x.subarray(0, 1.5e6)); setTimeout(() => r.end(x.subarray(1.5e6)), 1500);
}).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r)); const base = `http://127.0.0.1:${server.address().port}`, SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const a = await _electron.launch({ executablePath: createRequire(import.meta.url)('electron'), args: [...linux, ROOT, `--user-data-dir=${tmp}/data`], env: { ...process.env, UPDATE_API: base + '/api', UPDATE_FILES: base + '/files', UPDATE_KIND: 'AppImage', APPIMAGE: mine } });
const home = await a.firstWindow(), shot = async n => { if (SHOTS) await home.screenshot({ path: path.join(SHOTS, n + '.png') }); }; await home.locator('[data-act=update]').waitFor(); await home.fill('[name=origin]', 'stock.example.com'); await shot('update-1');
await home.click('[data-act=update]'); await home.getByText('被转到了别的网址').waitFor(); away = false; console.log('ok 转到别的网址：不下载');
await home.click('[data-act=update]'); await home.getByText(/^[1-9]\d?%$/).waitFor(); await shot('update-2'); await home.getByText('和发布的不一样').waitFor(); await shot('update-3');
assert.equal(readFileSync(mine, 'utf8'), '#!/bin/sh\n'); assert.ok(!existsSync(mine + '.new')); assert.equal(await home.inputValue('[name=origin]'), 'stock.example.com'); console.log('ok 文件被改过：不装，正在填的还在');
bad = false; const closed = new Promise(r => a.process().once('exit', r)); await home.click('[data-act=update]'); await closed; await until(() => existsSync(mark), 15000, '重新打开'); assert.ok(readFileSync(mine).equals(fresh)); console.log('ok 换成新版，自己重新打开'); process.exit(0);
