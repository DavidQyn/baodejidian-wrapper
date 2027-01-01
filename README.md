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

1. 第一次打开，填库存管理的网址。可以加好几个，随时用菜单“文件 → 切换系统”换。
2. 点**快速登录**，会打开电脑上的浏览器。在那里照平常登录（指纹、手机扫码、密码都行），点“允许”，就回到这里，已经登录好。
3. 勾上“以后打开软件直接进这里”，连选系统这一步也省了。没过期时不用再登录。

也可以点“打开”，直接在窗口里用密码登录。

“文件”菜单里还有打印和存成 PDF，合同和送货单可以用。

网页更新了，这里自动就是新的，不用重装。外壳自己有新版时会提示，点“更新”就下载、安装，再自动打开；也可以点菜单“帮助”里的“检查更新”。

- 只从这个仓库的 Releases 下载，和 GitHub 记的 SHA-256 对上了才装，不会装回旧版。
- Windows 上装给所有人用的，系统会先问一次允不允许。用 deb 装的，系统会要管理员密码。
- 1.1.0 和更早的版本没有这个功能，要自己下载安装一次新版。

## 安全

- 快速登录用一次性的码，60 秒有效；随机数只在内存里，码被别的程序截走也没用（OAuth 的 PKCE 做法）。
- 不存密码。本机只有系统的名字、网址和加密的登录状态。
- 只收 `https://` 的网址，证书不对就不打开。本机测试用的 `localhost` 除外。
- 网页在沙盒里运行，碰不到电脑上的文件。摄像头、定位、通知一律不给。
- 网页只能留在填的那个网址里，别的链接交给系统浏览器打开。
- 除了填的网址，只连 GitHub：打开时和每 6 小时看一次有没有新版，点了更新才下载。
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

更新只认 `DavidQyn/baodejidian-wrapper` 这个地址。改 GitHub 用户名或仓库名以前，要先发一版换成新地址，等大家都更新了再改。不然旧名字空出来，别人注册了就能给所有电脑发更新。

想试旧版能不能更新到最新版，手动运行一次“打包”，勾上 `update`。

打包方式参考 [maskrom-studio](https://github.com/gahingwoo/maskrom-studio)（Electron 和 electron-builder），外壳的做法参考 [Cockpit Client](https://github.com/cockpit-project/cockpit/tree/main/src/client)（一个窗口装着网页，可以选连哪一台）。

## 许可证

GPL-2.0-only，见 [LICENSE](LICENSE)。公司名、标志、文案和照片不在授权范围内。PatternFly 是 MIT；Red Hat Text 和 Red Hat Display 字体是 SIL OFL 1.1，见 `app/fonts/OFL.txt`；Electron 是 MIT。
