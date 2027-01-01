// SPDX-License-Identifier: GPL-2.0-only
// 不碰 Electron 的部分：网址检查、设置文件的读写格式、版本比较。单独放，好测
'use strict';
const LOCAL = new Set(['localhost', '127.0.0.1']);
const DOORS = { staff: '/', admin: '/admin' };

// 用户填的网址，收成“协议 + 域名”。后面的路径不要，入口另外选
function originOf(text) {
  let s = String(text ?? '').trim(); if (!s) throw new Error('请填网址');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.0\.0\.1)([:/]|$)/i.test(s) ? 'http://' : 'https://') + s;
  let u; try { u = new URL(s); } catch { throw new Error('网址不对，请照浏览器地址栏里的填'); }
  if (u.username || u.password) throw new Error('网址里不要带用户名和密码');
  // 不加密的网址，密码会被同一个网络里的人看到；本机测试除外
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) throw new Error('只能用 https:// 开头的网址');
  return u.origin;
}
const sameOrigin = (url, origin) => { try { return new URL(url).origin === origin; } catch { return false; } };
// 交给系统浏览器打开的，只放行网页和邮件
const canOpenOutside = url => { try { return ['https:', 'mailto:'].includes(new URL(url).protocol); } catch { return false; } };

function cleanSite(x) {
  const name = String(x?.name ?? '').trim().slice(0, 30); if (!name) throw new Error('请填名字');
  return { id: /^[\w-]{1,40}$/.test(x.id) ? x.id : crypto.randomUUID(), name, origin: originOf(x.origin), door: Object.hasOwn(DOORS, x.door) ? x.door : 'staff' };
}
// 设置文件可能被改坏，坏的那一条丢掉，不影响别的
function cleanConfig(raw) {
  const sites = []; for (const x of Array.isArray(raw?.sites) ? raw.sites.slice(0, 50) : []) try { const s = cleanSite(x); if (!sites.some(y => y.id === s.id)) sites.push(s); } catch { /* 丢掉 */ }
  const a = raw?.auto, auto = a && sites.some(s => s.id === a.id) ? { id: a.id, fast: a.fast === true } : null;
  const w = raw?.win, num = k => Number.isInteger(w?.[k]), win = num('width') && num('height') ? { width: Math.max(480, w.width), height: Math.max(400, w.height), ...(num('x') && num('y') ? { x: w.x, y: w.y } : {}), max: w.max === true } : null;
  const keys = [...new Set(Array.isArray(raw?.keys) ? raw.keys : [])].filter(o => sites.some(s => s.origin === o)); // 在这台电脑上用成过通行密钥的网址
  return { sites, auto, win, keys };
}
// 1.10.0 比 1.9.0 新
function newer(a, b) {
  const p = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number), x = p(a), y = p(b); if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
module.exports = { DOORS, originOf, sameOrigin, canOpenOutside, cleanSite, cleanConfig, newer };
