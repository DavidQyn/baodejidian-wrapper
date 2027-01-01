// SPDX-License-Identifier: GPL-2.0-only
// 快速登录：登录页一出来，就替人点一下“用通行密钥登录”。指纹、人脸、PIN 由系统来问，这里不存也看不到任何密码
// 靠的是库存工具登录页上的 form[data-auth="login"] 和 [data-act="passkey-login"]，那边改名这里要跟着改
'use strict';
const SCRIPT = `new Promise(done => {
  const end = Date.now() + 15000, look = () => {
    const b = document.querySelector('form[data-auth="login"] [data-act="passkey-login"]');
    if (b) { b.click(); return done('clicked'); }
    // 还登录着，或者页面在等别的（比如动态码），就不用点
    if (document.querySelector('.pf-v6-c-page, form[data-auth]')) return done('skip');
    Date.now() > end ? done('timeout') : setTimeout(look, 100);
  };
  look();
})`;
// 第二个参数：算作用户点的，浏览器才肯弹出来
module.exports = wc => wc.executeJavaScript(SCRIPT, true);
