// SPDX-License-Identifier: GPL-2.0-only
// build/icon.svg 画成 PNG。各平台的图标格式由 electron-builder 从它生成
'use strict';
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright-core'), R = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), svg = fs.readFileSync(path.join(R, 'build/icon.svg'), 'utf8');
  for (const [size, to] of [[1024, 'build/icon.png'], [256, 'app/icon.png']]) { const p = await b.newPage({ viewport: { width: size, height: size } }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await p.screenshot({ path: path.join(R, to), omitBackground: true }); }
  await b.close();
})();
