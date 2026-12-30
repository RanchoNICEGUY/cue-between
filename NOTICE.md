# 来源及使用范围

本目录是「句间」首次开发的代码、示例字幕和产品演示。没有外部素材包、网络字体、图标库、统计脚本或嵌入音乐。界面图标用项目内的 SVG 路径绘制，样片《过岬》由 [Canvas 场景源码](tools/film/coast.js)逐帧生成，JPEG 来自样片首帧。演示图和操作视频来自本工具本身。用户自行选择的文件不属于项目。

没有为本版本附加开源许可。仓库可见性与许可范围是两件事，复制、修改或再分发本项目代码和作品前请先确认授权。外部项目沿用各自许可。

## 查阅资料

- [W3C WebVTT](https://www.w3.org/TR/webvtt1/) 用于了解字幕块、标识、注释及正文时间的表示方法。本工具仅处理说明中列出的子集。
- [美国国会图书馆的 SubRip 格式说明](https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml) 用于核对时间行、编号和空行。
- [Emil Kowalski 的交互动效指南](https://github.com/emilkowalski/skills) 和 [GoogleChrome 的现代 Web 指南](https://github.com/GoogleChrome/modern-web-guidance) 用于核对输入提示、焦点、低动态偏好及操作反馈。[Radix Colors](https://github.com/radix-ui/colors) 与 [shadcn/ui](https://github.com/shadcn-ui/ui) 作为色阶和对话框交互参考。界面用系统控件和项目自己的样式实现。

## 可选开发工具

[Playwright](https://github.com/microsoft/playwright) 用于开发期的浏览器操作与样片复现。[FFmpeg](https://ffmpeg.org/) 用于本地编码。项目不附带浏览器、测试工具或任何编码器二进制，实际许可与可用编码能力取决于使用者安装的版本。
