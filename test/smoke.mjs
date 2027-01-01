// SPDX-License-Identifier: GPL-2.0-only
// 打好的包能不能真的打开：启动、填网址、打开一个本机网页，再看看这台机器的通行密钥接口在不在。用法：node test/smoke.mjs 程序路径
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const server = createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end('<title>smoke</title><h1>ok</h1>'); }).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
const PORT = 9333, p = spawn(process.argv[2], [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'smoke-'))}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { stdio: 'inherit' });
let code = 1; try {
  let b; for (let i = 0; !b; i++) try { b = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); } catch (e) { if (i > 60) throw e; await new Promise(r => setTimeout(r, 1000)); }
  const find = async f => { for (let i = 0; i < 100; i++) { for (const c of b.contexts()) for (const x of c.pages()) if (f(x.url())) return x; await new Promise(r => setTimeout(r, 200)); } throw new Error('没等到窗口'); };
  const home = await find(u => u.startsWith('file:')); await home.waitForSelector('[name=origin]'); await home.fill('[name=origin]', `http://localhost:${server.address().port}`); await home.click('[type=submit]'); await home.waitForSelector('[data-act=open]');
  assert.equal(await home.locator('[data-act=fast]').count(), 1); await home.click('[data-act=open]').catch(() => {});
  // 浏览器登录后靠 baodejidian:// 回来，要登记到这个程序上
  if (process.platform === 'win32') { const r = execFileSync('reg', ['query', 'HKCU\\Software\\Classes\\baodejidian\\shell\\open\\command', '/ve'], { encoding: 'utf8' }); assert.ok(r.toLowerCase().includes(path.basename(process.argv[2]).toLowerCase()), r); console.log('网址登记好了'); }
  const page = await find(u => u.startsWith('http://localhost:')); await page.waitForSelector('h1');
  console.log('打开了', await page.title(), await page.evaluate(async () => ({ passkey: !!window.PublicKeyCredential, hello: await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(), bridge: typeof window.app?.open, ua: navigator.userAgent }))); code = 0;
} catch (e) { console.error(e.stack); } finally { p.kill(); server.close(); process.exit(code); }
