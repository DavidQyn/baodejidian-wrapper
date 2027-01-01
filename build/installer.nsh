; 卸载时把 baodejidian:// 这个网址也去掉（软件第一次打开时登记的，浏览器登录后靠它回来）
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey HKCU "Software\Classes\baodejidian"
  ${endIf}
!macroend
