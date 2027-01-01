// SPDX-License-Identifier: GPL-2.0-only
// 不碰 Electron 的部分：网址检查、设置文件的读写格式、版本比较。单独放，好测
'use strict';
const LOCAL = new Set(['localhost', '127.0.0.1']);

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
  return { id: typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : crypto.randomUUID(), name, origin: originOf(x.origin) };
}
// 设置文件可能被改坏，坏的那一条丢掉，不影响别的。1.1.0 以前员工和管理员分两个入口，同一个网址的合成一个；那时存的系统还漏了编号，读的时候补上
function cleanConfig(raw) {
  const sites = [], same = {}; for (const x of Array.isArray(raw?.sites) ? raw.sites.slice(0, 50) : []) try { const s = cleanSite(x); const y = sites.find(y => y.id === s.id || y.origin === s.origin); same[x.id] = (y || s).id; if (!y) sites.push(s); } catch { /* 丢掉 */ }
  const a = raw?.auto, to = a && Object.hasOwn(same, a.id) && same[a.id], auto = to ? { id: to, fast: a.fast === true } : null;
  const w = raw?.win, num = k => Number.isInteger(w?.[k]), win = num('width') && num('height') ? { width: Math.max(480, w.width), height: Math.max(400, w.height), ...(num('x') && num('y') ? { x: w.x, y: w.y } : {}), max: w.max === true } : null;
  return { sites, auto, win };
}
// 1.10.0 比 1.9.0 新
function newer(a, b) {
  const p = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number), x = p(a), y = p(b); if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
// GitHub 的发布里，有没有比现在新、这一份又能装的包。名字要对得上，还要有 SHA-256，不然不装
const PACK = { exe: 'windows-x64-setup.exe', dmg: 'macos.dmg', AppImage: 'linux-x86_64.AppImage', deb: 'linux-amd64.deb' };
function pickUpdate(r, kind, now) {
  if (!r || r.draft || r.prerelease || !newer(r.tag_name, now)) return null; const version = r.tag_name.replace(/^v/, ''); if (!Object.hasOwn(PACK, kind ?? '')) return { version, file: null };
  const file = `baodejidian-${version}-${PACK[kind]}`, a = Array.isArray(r.assets) && r.assets.find(x => x?.name === file); if (!a) return null; // 还没传完，下次再看
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(a.digest)?.[1], size = a.size; return sha256 && Number.isSafeInteger(size) && size > 0 && size < 1e9 ? { version, file, sha256, size } : { version, file: null };
}
module.exports = { pickUpdate, originOf, sameOrigin, canOpenOutside, cleanSite, cleanConfig, newer };
