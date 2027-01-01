// SPDX-License-Identifier: GPL-2.0-only
// 快速登录：在系统浏览器里登录（手机扫码、指纹、记住的密码都能用），点“允许”，再凭一次性的码回到这里
// 做法和 OAuth 的 PKCE 一样：随机数只在这个程序的内存里，网址里只放它的 SHA-256，所以码被别的程序截走也没用
// 库存工具那边是 src/applogin.js 和 public/applogin.js，改名两边要一起改
'use strict';
const { createHash, randomBytes } = require('node:crypto');
const SCHEME = 'baodejidian', WAIT = 10 * 60e3;
let waiting = null; // { verifier, site, exp }，只认最近点的那一次

// 返回要在浏览器里打开的网址
function begin(site, door) { const verifier = randomBytes(32).toString('base64url'); waiting = { verifier, site, exp: Date.now() + WAIT }; return `${site.origin}${door}?app=${createHash('sha256').update(verifier).digest('hex')}`; }
// 浏览器交回来的网址，对得上就返回 { site, code, verifier }，对不上返回 null
function finish(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const code = u.searchParams.get('code'), w = waiting; if (u.protocol !== SCHEME + ':' || u.host !== 'login' || !/^[\w-]{43}$/.test(code || '') || !w || w.exp < Date.now()) return null;
  waiting = null; return { site: w.site, code, verifier: w.verifier };
}
// 在网页里跑：等页面出来，看是已经登录着（in）、要登录（login），还是别的
const LOOK = `new Promise(done => {
  const end = Date.now() + 15000, look = () => document.querySelector('.pf-v6-c-page') ? done('in') : document.querySelector('form[data-auth="login"]') ? done('login') : document.querySelector('form[data-auth]') || Date.now() > end ? done('other') : setTimeout(look, 100);
  look();
})`;
const look = wc => wc.executeJavaScript(LOOK);
// 在网页里跑：拿码换登录。返回出错的说法，空的就是成了
const trade = (wc, { code, verifier }) => wc.executeJavaScript(`fetch('/api/app/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify({ code, verifier }))} }).then(async r => r.ok ? '' : (await r.json().catch(() => ({}))).error || '服务器没有正常回应', () => '连不上服务器')`);
module.exports = { SCHEME, begin, finish, look, trade };
