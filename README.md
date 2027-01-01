# 宝德机电库存管理 桌面版

把[库存管理](https://github.com/DavidQyn/baodejidian-stock)的网页装进一个独立的窗口：双击图标就打开，不用记网址。数据都在服务器上，这里只是一个外壳。

## 安装

到 [Releases](https://github.com/DavidQyn/baodejidian-wrapper/releases/latest) 下载：

| 系统 | 文件 | 第一次打开 |
| --- | --- | --- |
| Windows 10、11 | `…-windows-x64-setup.exe` | 没有买签名，会提示“Windows 已保护你的电脑”。点“更多信息”，再点“仍要运行” |
| macOS | `…-macos.dmg` | 会被拦下。到“系统设置 → 隐私与安全性”，点“仍要打开” |
| Linux | `.AppImage` 或 `.deb` | AppImage 要先加上执行权限 |

## 使用

1. 第一次打开，填库存管理的网址，选员工入口或管理员入口。可以加好几个，随时用菜单“文件 → 切换系统”换。
2. 先用密码登录，到“我的账号”里加一把通行密钥，位置选“这台设备”。
3. 以后选系统的页面上会多出**快速登录**，点它，按指纹、刷脸或输 PIN 就进去了。勾上“以后打开软件直接进这里”，连选系统这一步也省了。

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| 快速登录（通行密钥） | 可以，要先设好 Windows Hello | 不行，苹果要求付费签名 | 不行，系统没有这个功能 |
| 密码登录，没过期不用再登 | 可以 | 可以 | 可以 |

用手机扫码登录在这里常常不成功：浏览器自己处理扫码，这里交给 Windows，而 Windows 去连手机厂商的中转服务器时，不走用户开的代理。请给这台电脑单独加一把。

“文件”菜单里还有打印和存成 PDF，合同和送货单可以用。

网页更新了，这里自动就是新的，不用重装。只有外壳自己有新版时，选系统的页面上会提示下载。

## 安全

- 不存密码。本机只有系统的名字、网址和加密的登录状态。
- 只收 `https://` 的网址，证书不对就不打开。本机测试用的 `localhost` 除外。
- 网页在沙盒里运行，碰不到电脑上的文件。摄像头、定位、通知一律不给。
- 网页只能留在填的那个网址里，别的链接交给系统浏览器打开。
- 除了填的网址，只在启动时连一次 GitHub，看有没有新版。
- 外壳里带着一个 Chromium，要跟着 Electron 更新，建议至少每两个月发一版。

## 开发

需要 Node.js 22。

```sh
npm ci
npm start
npm test                                  # 网址和设置的检查
STOCK=../baodejidian-stock npm run e2e    # 连本地的库存工具走一遍，那边要先 npm ci
npm run css                               # 改过 app/ 里的页面后，重新挑 PatternFly 样式
npx electron-builder --win                # 打包，在 dist/
```

发新版：改 `package.json` 的版本，推到 `main`。测试和打包都过了，会自动打标签（如 `v1.0.1`）并发到 Releases。版本没改的，只测试和打包，不发布。

打包方式参考 [maskrom-studio](https://github.com/gahingwoo/maskrom-studio)（Electron 和 electron-builder），外壳的做法参考 [Cockpit Client](https://github.com/cockpit-project/cockpit/tree/main/src/client)（一个窗口装着网页，可以选连哪一台）。

## 许可证

GPL-2.0-only，见 [LICENSE](LICENSE)。公司名、标志、文案和照片不在授权范围内。PatternFly 是 MIT；Red Hat Text 和 Red Hat Display 字体是 SIL OFL 1.1，见 `app/fonts/OFL.txt`；Electron 是 MIT。
