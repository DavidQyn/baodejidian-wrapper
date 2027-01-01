// SPDX-License-Identifier: GPL-2.0-only
// 两个窗口：一个选系统（本地页面），一个显示远程网页。远程网页拿不到任何本机的能力，和在浏览器里一样
'use strict';
const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeTheme, net, screen, session, shell } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { DOORS, canOpenOutside, cleanConfig, cleanSite, sameOrigin } = require('./lib.js');
const fast = require('./fast.js'), updates = require('./update.js');

const NAME = '宝德机电库存管理', REPO = 'DavidQyn/baodejidian-wrapper', RELEASES = `https://github.com/${REPO}/releases/latest`;
const HOME = path.join(__dirname, 'index.html'), HOME_URL = pathToFileURL(HOME).href, ICON = path.join(__dirname, 'icon.png');

// 请求头里不能有中文，换成英文名
app.userAgentFallback = app.userAgentFallback.replace(/ \S+ (Chrome\/\S+) Electron\/\S+/, ` $1 BaodejidianWrapper/${app.getVersion()}`);
app.setName(NAME); app.commandLine.appendSwitch('lang', 'zh-CN');
if (process.platform === 'win32') app.setAppUserModelId('com.baodejidian.wrapper');

/* ---------- 设置：只有系统的名字和网址，没有密码 ---------- */
const file = () => path.join(app.getPath('userData'), 'config.json');
let config = cleanConfig(null);
function read() { try { config = cleanConfig(JSON.parse(fs.readFileSync(file(), 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') console.warn('设置读不出来，用空的', e.message); } }
function save() { const f = file(), t = f + '.new'; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(t, JSON.stringify(config, null, 2)); fs.renameSync(t, f); }

/* ---------- 选系统的窗口 ---------- */
let home = null, notice = null, update = null; // notice：上次没打开的原因；update：有新版，{ version, file…, step: 空/百分比/'install', wrong }
function showHome(why) {
  notice = why || null;
  if (home) { home.webContents.send('changed'); home.show(); return home.focus(); }
  home = new BrowserWindow({ width: 560, height: 720, minWidth: 420, minHeight: 480, title: NAME, icon: ICON, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#151515' : '#f2f2f2', webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } });
  const w = home; w.once('ready-to-show', () => w.show()); w.on('closed', () => { home = null; });
  w.webContents.on('will-navigate', e => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  editMenu(w); w.loadFile(HOME);
}
// 只听选系统那个页面的话
function on(name, fn) {
  ipcMain.handle(name, async (e, ...args) => {
    if (!home || e.sender !== home.webContents || e.senderFrame !== home.webContents.mainFrame || e.senderFrame.url.split('#')[0] !== HOME_URL) throw new Error('不允许');
    try { return { ok: await fn(...args) }; } catch (err) { return { error: err.message }; }
  });
}
const siteOf = id => { const s = config.sites.find(x => x.id === id); if (!s) throw new Error('这个系统已经删掉了'); return s; };
on('state', () => ({ sites: config.sites, auto: config.auto, notice, update, version: app.getVersion() }));
on('save', x => {
  const s = cleanSite(x), i = config.sites.findIndex(y => y.id === s.id);
  if (config.sites.some(y => y.id !== s.id && y.origin === s.origin && y.door === s.door)) throw new Error('这个网址和入口已经加过了');
  if (i < 0) config.sites.push(s); else config.sites[i] = s;
  save();
});
on('remove', async id => {
  const s = siteOf(id); config.sites = config.sites.filter(x => x !== s); if (config.auto?.id === id) config.auto = null; save();
  // 同一个网址没有别的入口在用了，登录状态一起清掉
  if (!config.sites.some(x => x.origin === s.origin)) { if (view?.site.origin === s.origin) view.win.destroy(); await session.fromPartition(partition(s.origin)).clearStorageData(); }
});
on('open', (id, quick, auto) => { const s = siteOf(id); config.auto = auto === true ? { id, fast: quick === true } : config.auto?.id === id ? null : config.auto; save(); openSite(s, quick === true); });
on('download', () => shell.openExternal(RELEASES));
on('update', () => { doUpdate(); });

/* ---------- 远程网页的窗口 ---------- */
let view = null; // { win, site, then }，then：页面打开后接着做的事
const partition = origin => 'persist:' + origin.replace(/[^a-z\d.-]+/g, '_'); // 每个网址的登录状态各放各的
function makeSession(origin) {
  const s = session.fromPartition(partition(origin)); if (s.ready) return; s.ready = true;
  // 网页要摄像头、定位、通知这些，一律不给；复制文字可以
  const may = (url, what) => what === 'clipboard-sanitized-write' && sameOrigin(url, origin);
  s.setPermissionRequestHandler((wc, what, done, d) => done(may(d.requestingUrl, what))); s.setPermissionCheckHandler((wc, what, from) => may(from, what));
  s.setDevicePermissionHandler(() => false); s.setSpellCheckerEnabled(false);
  s.on('will-download', (e, item) => item.setSaveDialogOptions({ title: '存到哪里', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) }));
  // 找到了通行密钥，要回答用哪一个，不回答网页会一直等。只有一个就用它，有几个就问
  s.on('select-webauthn-account', async (e, d, done) => {
    let id; try { const a = d.accounts; if (a.length === 1) { id = a[0].credentialId; return; } const r = await dialog.showMessageBox(view.win, { message: '用哪个账号登录？', buttons: [...a.map(x => x.name || x.displayName || '没有名字'), '取消'], cancelId: a.length, noLink: true }); id = a[r.response]?.credentialId; } finally { done(id); }
  });
}
// 快速登录：还登录着就不用做什么，要登录就去系统浏览器
const quick = async me => { if (await fast.look(me.win.webContents) === 'login') await shell.openExternal(fast.begin(me.site, DOORS[me.site.door])); };
// 从浏览器回来了：换成登录，再刷新页面
async function back(url) {
  const r = fast.finish(url); if (!r || !config.sites.some(s => s.id === r.site.id)) return wake();
  openSite(r.site, async me => { const wrong = await fast.trade(me.win.webContents, r); if (wrong) return dialog.showMessageBox(me.win, { type: 'warning', message: '没有登录成', detail: wrong, buttons: ['好'] }); me.win.loadURL(me.site.origin + DOORS[me.site.door]).catch(() => { /* did-fail-load 里处理 */ }); });
}
const wake = () => { const w = view?.win || home; if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else showHome(); };
// then 是 true 就快速登录
function openSite(site, then) {
  if (view && view.site.origin !== site.origin) view.win.destroy();
  if (!view) {
    makeSession(site.origin); const b = config.win, seen = b && b.x !== undefined && screen.getAllDisplays().some(({ workArea: a }) => b.x + 100 < a.x + a.width && b.x + b.width - 100 > a.x && b.y >= a.y && b.y + 50 < a.y + a.height);
    const win = new BrowserWindow({ width: b?.width || 1280, height: b?.height || 860, ...(seen ? { x: b.x, y: b.y } : {}), minWidth: 480, minHeight: 400, title: NAME, icon: ICON, webPreferences: { partition: partition(site.origin), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false } });
    if (b?.max) win.maximize();
    const me = view = { win, site, then: null }, wc = win.webContents;
    win.on('close', () => { config.win = { ...win.getNormalBounds(), max: win.isMaximized() }; try { save(); } catch (e) { console.warn(e.message); } });
    win.on('closed', () => { if (view === me) view = null; });
    const giveUp = text => { showHome({ text }); win.destroy(); }; // 先开后关，不然最后一个窗口没了，软件会退出
    // 只能留在这个网址里，别的链接交给系统浏览器
    const leave = (e, url) => { if (sameOrigin(url, me.site.origin)) return; e.preventDefault(); if (canOpenOutside(url)) shell.openExternal(url); };
    wc.on('will-navigate', e => leave(e, e.url)); wc.on('will-redirect', e => { if (e.isMainFrame) leave(e, e.url); });
    wc.setWindowOpenHandler(({ url }) => { if (sameOrigin(url, me.site.origin)) setImmediate(() => wc.loadURL(url)); else if (canOpenOutside(url)) shell.openExternal(url); return { action: 'deny' }; });
    wc.on('did-fail-load', (e, code, text, url, main) => { if (!main || code === -3) return; const s = me.site; giveUp(`打不开“${s.name}”。请检查网络和网址，再试一次。（${text || code}）`); });
    wc.on('did-finish-load', () => { const f = me.then; me.then = null; f?.(me)?.catch(err => console.warn('快速登录', err.message)); });
    wc.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && !win.isDestroyed()) { giveUp(`“${me.site.name}”意外停了，请再打开一次。`); } });
    editMenu(win);
  }
  view.site = site; view.then = then === true ? quick : then || null; view.win.show(); view.win.focus();
  view.win.loadURL(site.origin + DOORS[site.door]).catch(() => { /* did-fail-load 里处理 */ });
  home?.close();
}

/* ---------- 菜单 ---------- */
function editMenu(win) {
  win.webContents.on('context-menu', (e, p) => {
    const f = p.editFlags, m = [...(p.isEditable ? [{ label: '剪切', role: 'cut', enabled: f.canCut }] : []), ...(p.isEditable || p.selectionText ? [{ label: '复制', role: 'copy', enabled: f.canCopy }] : []), ...(p.isEditable ? [{ label: '粘贴', role: 'paste', enabled: f.canPaste }, { label: '全选', role: 'selectAll' }] : []), ...(p.linkURL && canOpenOutside(p.linkURL) ? [{ label: '复制链接', click: () => clipboard.writeText(p.linkURL) }] : [])];
    if (m.length) Menu.buildFromTemplate(m).popup({ window: win });
  });
}
const inView = fn => () => { if (view) fn(view.win.webContents, view.win); };
const goBy = n => inView(wc => { const h = wc.navigationHistory; if (h.canGoToOffset(n)) h.goToOffset(n); });
const zoom = d => () => { const wc = BrowserWindow.getFocusedWindow()?.webContents; if (wc) wc.setZoomLevel(d ? Math.max(-3, Math.min(5, wc.getZoomLevel() + d)) : 0); };
async function toPdf(wc, win) {
  const r = await dialog.showSaveDialog(win, { title: '存成 PDF', defaultPath: path.join(app.getPath('documents'), (wc.getTitle().replace(/[\\/:*?"<>|]/g, ' ').trim() || NAME) + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled) return;
  try { await fs.promises.writeFile(r.filePath, await wc.printToPDF({ printBackground: true, preferCSSPageSize: true })); shell.showItemInFolder(r.filePath); } catch (e) { dialog.showErrorBox('没存成', e.message); }
}
function menu() {
  const mac = process.platform === 'darwin', sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: mac ? NAME : '文件', submenu: [{ label: '切换系统', accelerator: 'CmdOrCtrl+Shift+O', click: () => showHome() }, sep, { label: '打印', accelerator: 'CmdOrCtrl+P', click: inView(wc => wc.print()) }, { label: '存成 PDF', click: inView(toPdf) }, sep, { label: '退出', role: 'quit' }] },
    { label: '编辑', submenu: [{ label: '撤销', role: 'undo' }, { label: '重做', role: 'redo' }, sep, { label: '剪切', role: 'cut' }, { label: '复制', role: 'copy' }, { label: '粘贴', role: 'paste' }, { label: '全选', role: 'selectAll' }] },
    { label: '查看', submenu: [{ label: '后退', accelerator: mac ? 'Cmd+[' : 'Alt+Left', click: goBy(-1) }, { label: '前进', accelerator: mac ? 'Cmd+]' : 'Alt+Right', click: goBy(1) }, { label: '刷新', accelerator: 'CmdOrCtrl+R', click: inView(wc => wc.reload()) }, sep, { label: '放大', accelerator: 'CmdOrCtrl+=', click: zoom(0.5) }, { label: '缩小', accelerator: 'CmdOrCtrl+-', click: zoom(-0.5) }, { label: '原来的大小', accelerator: 'CmdOrCtrl+0', click: zoom(0) }, sep, { label: '全屏', role: 'togglefullscreen' }] },
    { label: '帮助', submenu: [{ label: '检查更新', click: () => lookUpdate(true) }, { label: '下载页', click: () => shell.openExternal(RELEASES) }, { label: '关于', click: () => dialog.showMessageBox({ type: 'info', title: '关于', message: NAME, detail: `版本 ${app.getVersion()}\nElectron ${process.versions.electron}\n许可证 GPL-2.0-only`, buttons: ['好'] }) }] },
  ]));
}
/* ---------- 更新 ---------- */
const changed = () => home?.webContents.send('changed', true);
// 打开时看一次，之后每 6 小时看一次。连不上 GitHub 就算了，不打扰；自己点的才说结果
let asked = ''; async function lookUpdate(byHand) {
  const say = (message, detail = '') => byHand && dialog.showMessageBox({ type: 'info', title: '检查更新', message, detail, buttons: ['好'] });
  if (update?.step !== undefined) return showHome();
  try { update = await updates.check(); } catch (e) { console.warn('检查更新', e.message); return say('没有查到', '连不上 GitHub，请过一会儿再试，或者去下载页看看。'); }
  changed(); if (!update) return say('已经是最新版', `版本 ${app.getVersion()}`);
  if (home && !byHand || !byHand && asked === update.version) return; asked = update.version; // 选系统的页面上有提示；同一个新版只问一次
  const r = await dialog.showMessageBox({ type: 'info', title: '检查更新', message: `有新版 ${update.version}`, detail: update.file ? '更新时软件会关掉，装好再自动打开。正在填的内容请先保存。' : '这一份不能自己更新，要去下载页下载。', buttons: [update.file ? '现在更新' : '去下载页', '以后再说'], defaultId: 0, cancelId: 1, noLink: true });
  if (r.response === 0) { if (update.file) { showHome(); doUpdate(); } else shell.openExternal(RELEASES); }
}
async function doUpdate() {
  const u = update; if (!u?.file || u.step !== undefined) return; u.wrong = ''; u.step = 0; changed();
  const bar = n => { for (const w of [home, view?.win]) if (w && !w.isDestroyed()) w.setProgressBar(n); };
  try { await updates.install(u, p => { u.step = p === 100 ? 'install' : p; bar(p === 100 ? 2 : p / 100); changed(); }); }
  catch (e) { console.warn('更新', e.message); delete u.step; u.wrong = e.message; bar(-1); if (home) changed(); else showHome(); }
}

/* ---------- 开始 ---------- */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // 浏览器交回来的网址：Windows 和 Linux 放在第二次启动的参数里，macOS 是单独的事件
  const isOurs = x => x.startsWith(fast.SCHEME + '://');
  app.on('second-instance', (e, argv) => { const url = argv.find(isOurs); if (url) back(url); else wake(); });
  app.on('open-url', (e, url) => { e.preventDefault(); if (isOurs(url) && app.isReady()) back(url); });
  app.on('web-contents-created', (e, wc) => wc.on('will-attach-webview', x => x.preventDefault()));
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.whenReady().then(() => {
    session.defaultSession.setSpellCheckerEnabled(false); // 不然会去谷歌下载英文词典
    if (app.isPackaged) app.setAsDefaultProtocolClient(fast.SCHEME);
    read(); menu(); const a = config.auto;
    if (a) openSite(siteOf(a.id), a.fast); else showHome();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) showHome(); });
    if (app.isPackaged || process.env.UPDATE_API) { updates.tidy(); lookUpdate(); setInterval(lookUpdate, 6 * 3600e3); }
  });
}
