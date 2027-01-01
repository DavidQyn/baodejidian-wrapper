// SPDX-License-Identifier: GPL-2.0-only
// 深浅色跟随系统，放在 head 里先跑，免得闪一下
'use strict';
{ const dark = matchMedia('(prefers-color-scheme: dark)'), set = () => document.documentElement.classList.toggle('pf-v6-theme-dark', dark.matches); set(); dark.addEventListener('change', set); }
