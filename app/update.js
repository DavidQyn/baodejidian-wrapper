// SPDX-License-Identifier: GPL-2.0-only
// 检查、下载、安装新版。做法参考 maskrom-studio（GPL-2.0）：用户点了才下载，只从自己的 Releases 下，和 GitHub 记的 SHA-256 一样才装
'use strict';
const { app, net } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { execFile, spawn } = require('node:child_process'), { promisify } = require('node:util');
const { pickUpdate } = require('./lib.js');
const run = promisify(execFile), REPO = 'DavidQyn/baodejidian-wrapper';
// 没打包时才能换地址，测试用
const API = (!app.isPackaged && process.env.UPDATE_API) || `https://api.github.com/repos/${REPO}/releases/latest`, FILES = (!app.isPackaged && process.env.UPDATE_FILES) || `https://github.com/${REPO}/releases/download`;
const dir = () => path.join(app.getPath('userData'), 'update'), bundle = () => app.getPath('exe').replace(/\/Contents\/MacOS\/[^/]+$/, ''), old = b => path.join(path.dirname(b), '.baodejidian-old.app');

// 这一份是怎么装的。null：没法自己更新，只能去下载页
let how; async function kind() {
  if (how !== undefined) return how;
  if (!app.isPackaged) return how = process.env.UPDATE_KIND || null;
  if (process.platform === 'win32') return how = 'exe'; if (process.platform === 'darwin') return how = 'dmg';
  if (process.env.APPIMAGE) return how = 'AppImage';
  return how = await run('dpkg-query', ['-S', app.getPath('exe')]).then(() => 'deb', () => null);
}
// 有新版就返回 { version, file, url, sha256, size }；file 是空的，就是没有能自己装的包
async function check() {
  const r = await net.fetch(API, { signal: AbortSignal.timeout(15000), credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw new Error(`GitHub 回了 ${r.status}`);
  const u = pickUpdate(await r.json(), await kind(), app.getVersion()); return u && { ...u, url: u.file && `${FILES}/v${u.version}/${u.file}` };
}
// 每一次跳转都先看要去哪里，不是 GitHub 自己的下载网址就不去
const OURS = app.isPackaged ? /^https:\/\/(github\.com|[\w-]+\.githubusercontent\.com)\// : /^http:\/\/127\.0\.0\.1:/;
const open = (url, signal) => new Promise((ok, no) => {
  const q = net.request({ url, redirect: 'manual', credentials: 'omit' }), stop = why => { no(new Error(why)); q.abort(); };
  signal.addEventListener('abort', () => q.abort(), { once: true }); q.on('error', no); q.on('abort', () => no(new Error('断开了')));
  q.on('redirect', (code, method, to) => { if (OURS.test(to)) q.followRedirect(); else stop('被转到了别的网址'); });
  q.on('response', r => { if (r.statusCode === 200) ok(r); else stop(`GitHub 回了 ${r.statusCode}`); }); q.end();
});
// 边下边算 SHA-256。一分钟没有新数据就算断了
async function download(u, to, tell) {
  const stop = new AbortController(); let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), 60000); }; alive();
  const hash = createHash('sha256'), out = await fs.promises.open(to, 'wx', 0o600); let n = 0;
  try {
    for await (const part of await open(u.url, stop.signal)) { alive(); n += part.length; if (n > u.size) { stop.abort(); throw new Error('文件比说好的大'); } hash.update(part); await out.writeFile(part); tell(Math.floor(n / u.size * 100)); }
    await out.sync();
  } catch (e) { throw new Error(stop.signal.aborted && n <= u.size ? '网络断了，没有下载完。' : `没有下载完（${e.message}）。`); } finally { clearTimeout(timer); await out.close(); }
  if (n !== u.size || hash.digest('hex') !== u.sha256) throw new Error('下载的文件和发布的不一样，没有安装。');
}
// Mac：打开 DMG，把里面的软件拷到旁边，再和现在这份对调。中间出错就换回来
async function swapMac(dmg, version) {
  const b = bundle(), at = path.join(dir(), 'dmg'), fresh = path.join(path.dirname(b), '.baodejidian-new.app');
  if (b.includes('/AppTranslocation/') || b.startsWith('/Volumes/')) throw new Error('请先把软件拖到“应用程序”里，再更新。');
  fs.mkdirSync(at); await run('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', at, dmg]);
  try {
    const from = path.join(at, fs.readdirSync(at).find(x => x.endsWith('.app')) || ''), info = async k => (await run('/usr/bin/plutil', ['-extract', k, 'raw', path.join(from, 'Contents', 'Info.plist')])).stdout.trim();
    if (await info('CFBundleIdentifier') !== 'com.baodejidian.wrapper' || await info('CFBundleShortVersionString') !== version) throw new Error('安装包里不是这个软件的新版。');
    fs.rmSync(fresh, { recursive: true, force: true }); fs.rmSync(old(b), { recursive: true, force: true }); await run('/usr/bin/ditto', [from, fresh]);
    fs.renameSync(b, old(b)); try { fs.renameSync(fresh, b); } catch (e) { fs.renameSync(old(b), b); throw e; }
  } finally { await run('/usr/bin/hdiutil', ['detach', '-force', at]).catch(() => {}); fs.rmSync(fresh, { recursive: true, force: true }); }
}
// tell(百分比)；100 以后是安装
async function install(u, tell) {
  const k = await kind(), d = dir(); if (!k || !u.file) throw new Error('这一份不能自己更新，请去下载页。');
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  // AppImage 要下到它自己旁边，才能一步换掉
  const mine = process.env.APPIMAGE, to = k === 'AppImage' ? mine + '.new' : path.join(d, u.file); if (k === 'AppImage') fs.rmSync(to, { force: true });
  let last = -1; try { await download(u, to, p => { if (p !== last) tell(last = p); }); } catch (e) { fs.rmSync(to, { force: true }); throw e; }
  if (k === 'exe') {
    // 安静地装，装好自己打开。装给所有人用的，Windows 会先问一次。要先退出，不然文件占着换不掉
    await new Promise((ok, no) => { const p = spawn(to, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }); p.once('spawn', () => { p.unref(); ok(); }); p.once('error', e => no(new Error(`安装程序打不开（${e.message}）。`))); });
    return app.quit();
  }
  if (k === 'dmg') await swapMac(to, u.version);
  else if (k === 'AppImage') { fs.chmodSync(to, 0o755); fs.renameSync(to, mine); }
  else await run('pkexec', ['apt-get', 'install', '-y', '--', to]).catch(e => { throw new Error([126, 127].includes(e.code) ? '没有给管理员权限，没有安装。' : '系统没有装上。'); });
  app.relaunch({ ...(mine ? { execPath: mine } : {}), args: process.argv.slice(1).filter(x => !x.startsWith('baodejidian:')) }); app.quit();
}
// 上次更新留下的文件
function tidy() { if (!app.isPackaged) return; for (const x of [dir(), ...(process.platform === 'darwin' ? [old(bundle())] : [])]) fs.rm(x, { recursive: true, force: true, maxRetries: 3, retryDelay: 2000 }, () => { /* 下次再删 */ }); }
module.exports = { check, install, tidy };
