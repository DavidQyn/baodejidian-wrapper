// SPDX-License-Identifier: GPL-2.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import lib from '../app/lib.js';
const { canOpenOutside, cleanConfig, newer, originOf, sameOrigin } = lib;

test('网址：收成域名，不加密的不收', () => {
  for (const [a, b] of [['stock.example.com', 'https://stock.example.com'], [' https://Stock.Example.com/admin#me ', 'https://stock.example.com'], ['https://a.example:8443/x', 'https://a.example:8443'], ['localhost:8787', 'http://localhost:8787'], ['http://127.0.0.1:1', 'http://127.0.0.1:1']]) assert.equal(originOf(a), b);
  for (const x of ['', null, 'http://stock.example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'https://u:p@a.example', 'https://', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example']) assert.throws(() => originOf(x), undefined, String(x));
});
test('只认同一个网址，外面只开网页和邮件', () => {
  assert.ok(sameOrigin('https://a.example/x', 'https://a.example')); for (const x of ['https://a.example.evil/', 'http://a.example/', 'https://a.example:444/', 'about:blank', '']) assert.ok(!sameOrigin(x, 'https://a.example'), x);
  assert.ok(canOpenOutside('https://x.example')); for (const x of ['file:///c:/windows', 'ms-settings:', 'javascript:1', 'http://x.example', 'x']) assert.ok(!canOpenOutside(x), x);
});
test('设置文件坏了一部分，别的还在', () => {
  for (const x of [null, 1, [], { sites: 1 }]) assert.deepEqual(cleanConfig(x), { sites: [], auto: null, win: null, keys: [] });
  const ok = { id: 'a', name: '库存', origin: 'https://a.example', door: 'admin' }, c = cleanConfig({ sites: [ok, { ...ok }, { id: 'b', name: 'x', origin: 'http://b.example' }, null], auto: { id: 'a', fast: 1 }, win: { width: 1, height: 900, x: 0 }, keys: ['https://a.example', 'https://a.example', 'https://z.example', 1] });
  assert.deepEqual(c, { sites: [ok], auto: { id: 'a', fast: false }, win: { width: 480, height: 900, max: false }, keys: ['https://a.example'] }); assert.equal(cleanConfig({ sites: [ok], auto: { id: 'z' } }).auto, null);
});
test('版本比较', () => { assert.ok(newer('v1.10.0', '1.9.9')); for (const [a, b] of [['1.0.0', '1.0.0'], ['1.0.0', '1.0.1'], ['ci', '1.0.0'], ['2.0.0-beta.1', '1.0.0']]) assert.ok(!newer(a, b)); });
