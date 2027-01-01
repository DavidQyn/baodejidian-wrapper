// SPDX-License-Identifier: GPL-2.0-only
// 选系统的页面：列出加过的系统，快速登录、打开、改、删；没有系统时直接显示添加表单
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const B = 'pf-v6-c-button', DOOR = { staff: '员工入口', admin: '管理员入口' };
const btn = (text, act, kind = 'secondary', id = '') => `<button type="${act ? 'button' : 'submit'}" class="${B} ${kind.split(' ').map(k => 'pf-m-' + k).join(' ')}"${act ? ` data-act="${act}"` : ''}${id ? ` data-id="${esc(id)}"` : ''}><span class="${B}__text">${esc(text)}</span></button>`;
const alertBox = (kind, title, body = '') => `<div class="pf-v6-c-alert pf-m-${kind} pf-m-inline" role="status"><p class="pf-v6-c-alert__title">${esc(title)}</p>${body ? `<div class="pf-v6-c-alert__action-group">${body}</div>` : ''}</div>`;
const field = (name, text, value, attrs, help) => `<div class="pf-v6-c-form__group"><div class="pf-v6-c-form__group-label"><label class="pf-v6-c-form__label" for="f-${name}"><span class="pf-v6-c-form__label-text">${text}</span> <span class="pf-v6-c-form__label-required" aria-hidden="true">&#42;</span></label></div><div class="pf-v6-c-form__group-control"><span class="pf-v6-c-form-control"><input id="f-${name}" name="${name}" value="${esc(value)}" required aria-describedby="h-${name}" ${attrs}></span><div class="pf-v6-c-form__helper-text" id="h-${name}"><div class="pf-v6-c-helper-text"><div class="pf-v6-c-helper-text__item"><span class="pf-v6-c-helper-text__item-text">${help}</span></div></div></div></div></div>`;
const radio = (v, now) => `<div class="pf-v6-c-radio"><input class="pf-v6-c-radio__input" type="radio" name="door" value="${v}" id="d-${v}"${v === now ? ' checked' : ''}><label class="pf-v6-c-radio__label" for="d-${v}">${DOOR[v]}</label></div>`;

let S, edit = null, asking = '', error = ''; // edit：正在改的系统，{} 是新加；asking：等着确认删除的
function page(title, desc, body, foot = '') {
  $('#app').innerHTML = `<div class="pf-v6-c-login"><div class="pf-v6-c-login__container"><header class="pf-v6-c-login__header"><div class="brand"><img src="icon.png" alt="">宝德机电</div></header>
    <main class="pf-v6-c-login__main"><div class="pf-v6-c-login__main-header"><h1 class="pf-v6-c-title pf-m-3xl">${title}</h1><p class="pf-v6-c-login__main-header-desc">${desc}</p></div><div class="pf-v6-c-login__main-body"><div class="pf-v6-l-stack pf-m-gutter">${body}</div></div></main>
    <footer class="pf-v6-c-login__footer"><p>${foot}桌面版 ${esc(S.version)}</p></footer></div></div>`;
}
const row = x => `<div class="pf-v6-l-stack__item">${x}</div>`;
function draw() {
  const top = (S.update ? row(alertBox('info', `有新版 ${S.update}`, btn('去下载', 'download', 'link inline'))) : '') + (error || S.notice ? row(alertBox('danger', error || S.notice.text)) : '');
  if (edit || !S.sites.length) {
    const e = edit || {}, first = !S.sites.length;
    page(first ? '连接到系统' : e.id ? '修改系统' : '添加系统', '填库存管理的网址，以后点一下就能打开。', `${top}<form class="pf-v6-c-form" novalidate>${field('origin', '网址', e.origin || '', 'type="text" inputmode="url" placeholder="https://" maxlength="200" autocomplete="off" autofocus', '和浏览器地址栏里的一样。')}${field('name', '名字', e.name || '库存管理', 'type="text" maxlength="30" autocomplete="off"', '方便自己认。')}
      <div class="pf-v6-c-form__group" role="radiogroup" aria-labelledby="g-door"><div class="pf-v6-c-form__group-label" id="g-door"><span class="pf-v6-c-form__label-text">从哪里登录</span></div><div class="pf-v6-c-form__group-control pf-m-stack">${radio('staff', e.door || 'staff')}${radio('admin', e.door)}</div></div>
      <div class="pf-v6-c-form__group pf-m-action"><div class="pf-v6-c-form__actions">${btn('保存', '', 'primary')}${first ? '' : btn('取消', 'cancel', 'link')}</div></div></form>`);
    $('[autofocus]').focus(); return;
  }
  page('选择系统', S.sites.some(s => s.key) ? '快速登录用通行密钥，不用填密码。' : '登录过的，没过期就不用再登录。', `${top}${S.sites.map(s => row(`<div class="pf-v6-c-card pf-m-bordered"><div class="pf-v6-c-card__title"><h2 class="pf-v6-c-card__title-text">${esc(s.name)}</h2><div class="host">${esc(s.origin.replace(/^https:\/\//, ''))}，${DOOR[s.door]}</div></div>
    ${asking === s.id ? `<div class="pf-v6-c-card__body">从这台电脑上删掉？登录状态也会清掉，系统里的数据不受影响。</div><div class="pf-v6-c-card__footer"><div class="pf-v6-c-action-list">${btn('删除', 'remove', 'danger', s.id)}${btn('取消', 'cancel', 'link')}</div></div>`
    : `<div class="pf-v6-c-card__body"><div class="pf-v6-c-check"><input class="pf-v6-c-check__input" type="checkbox" id="a-${esc(s.id)}"${S.auto?.id === s.id ? ' checked' : ''}><label class="pf-v6-c-check__label" for="a-${esc(s.id)}">以后打开软件直接进这里</label></div>${S.hello && !s.key ? '<p class="host">想用快速登录：先在 Windows 的“设置 → 帐户 → 登录选项”里设好 PIN 或指纹，再打开这里，用密码登录，到“我的账号”里加一把通行密钥，位置选“这台设备”。</p>' : ''}</div>
    <div class="pf-v6-c-card__footer"><div class="pf-v6-c-action-list">${s.key ? btn('快速登录', 'fast', 'primary', s.id) + btn('打开', 'open', 'secondary', s.id) : btn('打开', 'open', 'primary', s.id)}${btn('修改', 'edit', 'link', s.id)}${btn('删除', 'ask', 'link danger', s.id)}</div></div>`}</div>`)).join('')}${row(btn('添加系统', 'add', 'link inline'))}`, '');
}
async function load() { S = await app.state(); draw(); }
const go = (id, fast) => app.open(id, fast, $(`#a-${CSS.escape(id)}`).checked);
const ACT = {
  fast: id => go(id, true), open: id => go(id, false), add() { edit = {}; draw(); }, edit(id) { edit = S.sites.find(s => s.id === id); draw(); }, ask(id) { asking = id; draw(); $('[data-act="remove"]').focus(); }, cancel() { edit = null; asking = ''; draw(); },
  async remove(id) { await app.remove(id); asking = ''; await load(); }, download: () => app.download(),
};
const attempt = async fn => { error = ''; try { await fn(); } catch (e) { error = e.message; draw(); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) attempt(() => ACT[b.dataset.act](b.dataset.id)); });
document.addEventListener('submit', e => {
  e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), id = edit?.id;
  attempt(async () => { edit = { ...v, ...(id ? { id } : {}) }; await app.save(edit); edit = null; await load(); });
});
app.onChange(() => { edit = null; asking = ''; error = ''; load(); }); load();
