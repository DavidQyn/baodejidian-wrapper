// SPDX-License-Identifier: GPL-2.0-only
// 从 PatternFly 里只取用到的样式，生成 app/patternfly.css。做法和 baodejidian-stock 的 tools/pack.cjs 一样
'use strict';
const fs = require('node:fs'), path = require('node:path'), { PurgeCSS } = require('purgecss'), CleanCSS = require('clean-css');
const APP = path.join(__dirname, '..', 'app'), PF = path.join(__dirname, '..', 'node_modules', '@patternfly', 'patternfly'), { version } = require(path.join(PF, 'package.json'));
const files = ['patternfly-base.css', ...['ActionList/action-list', 'Alert/alert', 'Button/button', 'Card/card', 'Check/check', 'Form/form', 'FormControl/form-control', 'HelperText/helper-text', 'Login/login', 'Progress/progress', 'Radio/radio', 'Title/title'].map(f => `components/${f}.css`), 'layouts/Stack/stack.css'];
(async () => {
  const raw = files.map(f => fs.readFileSync(path.join(PF, f), 'utf8')).join('\n').replace(/@import[^;]+;/g, '').replace(/@font-face\s*{[^}]*}/g, '') + '\n.zz-keep{}\n' + fs.readFileSync(path.join(APP, 'app.css'), 'utf8');
  const [out] = await new PurgeCSS().purge({ content: ['index.html', 'home.js', 'theme.js'].map(f => path.join(APP, f)), css: [{ raw }], variables: true, keyframes: true, safelist: { standard: ['zz-keep', 'pf-v6-theme-dark', /^pf-v6-c-progress/, /^pf-m-(primary|secondary|link|danger|inline|info)$/] } });
  const min = new CleanCSS({ level: 1, rebase: false }).minify(out.css.split('.zz-keep')[0]); if (min.errors.length) throw new Error(min.errors.join('\n'));
  const mit = fs.readFileSync(path.join(__dirname, 'patternfly-license.txt'), 'utf8').trim().replace(/^/gm, ' * ').replace(/ +$/gm, '');
  fs.writeFileSync(path.join(APP, 'patternfly.css'), `/*!\n * PatternFly ${version}  https://www.patternfly.org  只保留了用到的部分，由 tools/css.cjs 生成，不要手改\n${mit}\n */\n${min.styles}\n`);
  console.log(`PatternFly ${version}：${Math.round(min.styles.length / 1024)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
