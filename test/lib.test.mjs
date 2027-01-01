// SPDX-License-Identifier: GPL-2.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fast from '../app/fast.js';
import lib from '../app/lib.js';
const { canOpenOutside, cleanConfig, newer, originOf, pickUpdate, sameOrigin } = lib;

test('网址：收成域名，不加密的不收', () => {
  for (const [a, b] of [['stock.example.com', 'https://stock.example.com'], [' https://Stock.Example.com/admin#me ', 'https://stock.example.com'], ['https://a.example:8443/x', 'https://a.example:8443'], ['localhost:8787', 'http://localhost:8787'], ['http://127.0.0.1:1', 'http://127.0.0.1:1']]) assert.equal(originOf(a), b);
  for (const x of ['', null, 'http://stock.example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'https://u:p@a.example', 'https://', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example']) assert.throws(() => originOf(x), undefined, String(x));
});
test('只认同一个网址，外面只开网页和邮件', () => {
  assert.ok(sameOrigin('https://a.example/x', 'https://a.example')); for (const x of ['https://a.example.evil/', 'http://a.example/', 'https://a.example:444/', 'about:blank', '']) assert.ok(!sameOrigin(x, 'https://a.example'), x);
  assert.ok(canOpenOutside('https://x.example')); for (const x of ['file:///c:/windows', 'ms-settings:', 'javascript:1', 'http://x.example', 'x']) assert.ok(!canOpenOutside(x), x);
});
test('设置文件坏了一部分，别的还在', () => {
  for (const x of [null, 1, [], { sites: 1 }]) assert.deepEqual(cleanConfig(x), { sites: [], auto: null, win: null });
  const ok = { id: 'a', name: '库存', origin: 'https://a.example' }, c = cleanConfig({ sites: [ok, { ...ok, id: 'c', door: 'admin' }, { id: 'b', name: 'x', origin: 'http://b.example' }, null], auto: { id: 'a', fast: 1 }, win: { width: 1, height: 900, x: 0 } });
  assert.deepEqual(c, { sites: [ok], auto: { id: 'a', fast: false }, win: { width: 480, height: 900, max: false } }); assert.equal(cleanConfig({ sites: [ok], auto: { id: 'z' } }).auto, null); assert.deepEqual(cleanConfig({ sites: [ok, { ...ok, id: 'c' }], auto: { id: 'c', fast: true } }).auto, { id: 'a', fast: true });
  const { id, ...bare } = ok, d = cleanConfig({ sites: [bare], auto: { fast: true } }); assert.match(d.sites[0].id, /^[\da-f-]{36}$/); assert.deepEqual(d.auto, { id: d.sites[0].id, fast: true });
});
test('快速登录：只认自己点的那一次，一次就用掉', () => {
  const site = { id: 'a', origin: 'https://a.example' }, code = 'c'.repeat(43), url = fast.begin(site); assert.match(url, /^https:\/\/a\.example\/\?app=[0-9a-f]{64}$/);
  for (const x of ['x', 'https://login?code=' + code, 'baodejidian://other?code=' + code, 'baodejidian://login', 'baodejidian://login?code=' + code + 'x']) assert.equal(fast.finish(x), null, x);
  const r = fast.finish('baodejidian://login?code=' + code); assert.equal(r.site, site); assert.equal(createHash('sha256').update(r.verifier).digest('hex'), url.split('app=')[1]); assert.equal(fast.finish('baodejidian://login?code=' + code), null);
});
test('版本比较', () => { assert.ok(newer('v1.10.0', '1.9.9')); for (const [a, b] of [['1.0.0', '1.0.0'], ['1.0.0', '1.0.1'], ['ci', '1.0.0'], ['2.0.0-beta.1', '1.0.0']]) assert.ok(!newer(a, b)); });
test('更新：只认比现在新、名字对、有 SHA-256 的包', () => {
  const a = { name: 'baodejidian-1.3.0-windows-x64-setup.exe', size: 9, digest: 'sha256:' + 'a'.repeat(64) }, r = { tag_name: 'v1.3.0', assets: [{ ...a, name: 'evil.exe' }, a] };
  assert.deepEqual(pickUpdate(r, 'exe', '1.2.0'), { version: '1.3.0', file: a.name, sha256: 'a'.repeat(64), size: 9 }); assert.equal(pickUpdate(r, 'dmg', '1.2.0'), null); assert.equal(pickUpdate(r, null, '1.2.0').file, null);
  for (const [x, now] of [[r, '1.3.0'], [{ ...r, draft: true }, '1.2.0'], [{ ...r, prerelease: true }, '1.2.0'], [{ ...r, tag_name: 'v1.3.0/../x' }, '1.2.0'], [null, '1.2.0'], [{ message: 'rate limit' }, '1.2.0']]) assert.equal(pickUpdate(x, 'exe', now), null);
  for (const bad of [{ digest: null }, { digest: 'sha256:zz' }, { size: 0 }, { size: 2e9 }]) assert.equal(pickUpdate({ ...r, assets: [{ ...a, ...bad }] }, 'exe', '1.2.0').file, null);
});
