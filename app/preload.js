// SPDX-License-Identifier: GPL-2.0-only
// 只给选系统的页面用，远程网页没有这个
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const ask = name => async (...a) => { const r = await ipcRenderer.invoke(name, ...a); if (r.error) throw new Error(r.error); return r.ok; };
contextBridge.exposeInMainWorld('app', { ...Object.fromEntries(['state', 'save', 'remove', 'open', 'download'].map(n => [n, ask(n)])), onChange: fn => { ipcRenderer.on('changed', () => fn()); } });
