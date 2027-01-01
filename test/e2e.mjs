// SPDX-License-Identifier: GPL-2.0-only
// 整条路走一遍：本地起一个真的库存工具（STOCK 是它的文件夹），填网址、用密码登录、加通行密钥、快速登录。浏览器用 Chromium，iPhone 通行密钥用虚拟的
import assert from 'node:assert/strict';
import { createHash, pbkdf2Sync } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { _electron, chromium } from 'playwright-core';

const STOCK = path.resolve(process.env.STOCK || '../baodejidian-stock'), ROOT = path.resolve(import.meta.dirname, '..'), SHOTS = process.env.SHOTS && path.resolve(process.env.SHOTS); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const data = mkdtempSync(path.join(tmpdir(), 'wrapper-')), db = mkdtempSync(path.join(tmpdir(), 'wrapper-db-'));
process.chdir(STOCK); const { unstable_startWorker } = await import(pathToFileURL(createRequire(path.join(STOCK, 'x.js')).resolve('wrangler')));
const text = value => ({ type: 'plain_text', value }), w = await unstable_startWorker({ config: 'wrangler.jsonc', dev: { persist: db, server: { port: 0, hostname: 'localhost' }, inspector: false, logLevel: 'error', watch: false }, bindings: { PEPPER: text('test-only-Pepper-0123456789-abcdefgh'), SETUP_CODE: text('setup-code-123'), GATE: text('') } });
const base = `http://localhost:${new URL(await w.url).port}`; process.chdir(ROOT);
const away = createServer((q, r) => r.end('away')).listen(0, '127.0.0.1'); await new Promise(r => away.once('listening', r));

// 建管理员和一个员工，员工的初始密码先换掉
const PASS = 'abcdefghij', salt = s => createHash('sha256').update(s).digest('hex').slice(0, 32), kdf = (p, s) => pbkdf2Sync(p, Buffer.from(s, 'hex'), 600000, 32, 'sha256').toString('base64url'), fresh = (n, p) => `600000.${salt(n + p)}.${kdf(p, salt(n + p))}`;
const user = () => { let jar = {}; return async (url, b) => { const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, Cookie: Object.entries(jar).map(x => x.join('=')).join('; ') }, body: JSON.stringify(b) }), o = await r.json(); for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); jar[k] = v; } assert.equal(r.status, 200, url + JSON.stringify(o)); return o; }; };
const boss = user(), xiao = user();
await boss('/api/setup', { code: 'setup-code-123', name: '老板', pass: fresh('老板', PASS) });
{ // 管理员要先开动态码才能建账号
  const { createHmac } = await import('node:crypto'), s = (await boss('/api/otp/new', { pass: kdf(PASS, salt('老板' + PASS)) })).secret, raw = Buffer.from([...s].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map(x => parseInt(x, 2)));
  const m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(Date.now() / 30000), 4); const h = createHmac('sha1', raw).update(m).digest(), o = h[19] & 15; await boss('/api/otp/on', { code: String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0') });
}
await boss('/api/user', { name: '小王', role: 'staff', pass: fresh('小王', 'first ' + PASS) });
await xiao('/api/login', { name: '小王', pass: kdf('first ' + PASS, salt('小王first ' + PASS)), as: 'staff' }); await xiao('/api/password', { old: kdf('first ' + PASS, salt('小王first ' + PASS)), pass: fresh('小王', PASS) });

const exe = createRequire(import.meta.url)('electron'), flags = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), ROOT, `--user-data-dir=${data}`];
const launch = async () => {
  const a = await _electron.launch({ executablePath: exe, args: flags });
  await a.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async u => { globalThis.opened.push(u); }; }); return a;
};
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const swap = async (a, fn) => { const p = a.waitForEvent('window'); await fn(); const w = await p; await w.waitForLoadState(); return w; };
const menu = (a, label) => a.evaluate(({ Menu }, l) => { const find = m => { for (const i of m.items) { if (i.label === l) return i; const x = i.submenu && find(i.submenu); if (x) return x; } }; find(Menu.getApplicationMenu()).click(); }, label);
const step = s => console.log('ok', s);
let a, browser;
try {
  a = await launch(); let home = await a.firstWindow(); await home.waitForSelector('form'); await shot(home, '1-first');
  await home.fill('[name=origin]', 'http://stock.example.com'); await home.click('[type=submit]'); await home.getByText('只能用 https://').waitFor();
  await home.fill('[name=origin]', base + '/whatever'); await home.click('[type=submit]'); await home.locator('[data-act=fast]').waitFor(); await shot(home, '2-list'); step('填网址');

  // 系统浏览器：先用密码登录，加一把虚拟的通行密钥，再退出
  const chrome = await chromium.launch({ executablePath: process.env.CHROMIUM }); browser = chrome; const tab = await chrome.newPage(); await tab.goto(base);
  await tab.fill('[name=name]', '小王'); await tab.fill('[name=pass]', PASS); await tab.click('[type=submit]'); await tab.waitForSelector('.pf-v6-c-page');
  const cdp = await tab.context().newCDPSession(tab); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await tab.evaluate(() => { location.hash = '#me'; }); await tab.click('[data-act=passkey-add]'); await tab.getByText('下一步', { exact: true }).click(); await tab.getByText('加好了').waitFor();
  const out = () => tab.evaluate(() => fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })); await out(); step('浏览器里准备好通行密钥');

  await home.locator('[id^=a-]').check(); const page = await swap(a, () => home.click('[data-act=fast]')); await page.waitForSelector('form[data-auth=login]'); assert.equal(page.url(), base + '/');
  assert.deepEqual(await page.evaluate(() => [typeof window.app?.open, typeof require, typeof process]), ['undefined', 'undefined', 'undefined']); assert.match(await page.evaluate(() => navigator.userAgent), /^[ -~]+ BaodejidianWrapper\/[\d.]+ Safari/); step('远程网页拿不到本机能力');
  const opened = async () => { for (let i = 0; i < 50; i++) { const u = await a.evaluate(() => globalThis.opened.shift()); if (u) return u; await page.waitForTimeout(100); } throw new Error('没有打开浏览器'); };
  const go = await opened(); assert.ok(go.startsWith(base + '/?app=')); await tab.goto(go); await tab.click('[data-act=passkey-login]'); await tab.getByText('让桌面版登录？').waitFor(); await shot(tab, '3-allow');
  const reply = tab.waitForResponse(/\/api\/app\/allow$/); await tab.getByText('允许', { exact: true }).click(); const code = (await (await reply).json()).code;
  // 和系统做的一样：带着网址再启动一次，交给已经开着的那个
  const again1 = x => new Promise(r => spawn(exe, [...flags, `baodejidian://login?code=${x}`], { stdio: 'ignore' }).on('exit', r));
  await again1('x'.repeat(42)); assert.equal(await page.locator('form[data-auth=login]').count(), 1); await again1(code); await page.waitForSelector('.pf-v6-c-page', { timeout: 15000 }); await shot(page, '4-in'); assert.match(await page.locator('body').innerText(), /小王/); step('浏览器里用通行密钥登录，点允许，桌面版就登录好了');
  await again1(code); await page.waitForTimeout(300); assert.equal(await page.locator('.pf-v6-c-page').count(), 1); step('同一个码不能再用');
  home = await swap(a, () => menu(a, '切换系统')); await home.locator('[id^=a-]').check(); await home.click('[data-act=fast]').catch(() => {}); await page.waitForTimeout(1500); assert.equal(await a.evaluate(() => globalThis.opened.length), 0); step('还登录着，就不打开浏览器');

  for (const u of [`http://127.0.0.1:${away.address().port}/`, 'https://www.example.com/']) await page.evaluate(x => { const l = document.createElement('a'); l.href = x; document.body.append(l); l.click(); }, u);
  await page.evaluate(() => { window.open('https://www.example.com/new'); window.open('file:///etc/passwd'); }); await page.waitForTimeout(500);
  assert.equal(new URL(page.url()).origin, base); assert.equal(a.windows().length, 1); assert.deepEqual(await a.evaluate(() => globalThis.opened), ['https://www.example.com/', 'https://www.example.com/new']); step('别的网址出不去，交给系统浏览器');
  assert.equal(await page.evaluate(async () => (await navigator.permissions.query({ name: 'geolocation' })).state), 'denied'); step('定位这些一律不给');

  await a.close(); a = await launch(); const again = await a.firstWindow(); await again.waitForSelector('.pf-v6-c-page'); step('重新打开：直接进系统，还登录着');
  await w.dispose(); home = await swap(a, () => again.reload().catch(() => {})); await home.getByText('打不开').waitFor(); await shot(home, '4-offline'); step('连不上时说清楚');
  await home.getByText('删除', { exact: true }).click(); await home.locator('[data-act=remove]').click(); await home.waitForSelector('form'); step('删掉系统');
} finally { await browser?.close(); await a?.close().catch(() => {}); await w.dispose().catch(() => {}); away.close(); for (const d of [data, db]) rmSync(d, { recursive: true, force: true }); }
console.log('全过了'); process.exit(0);
