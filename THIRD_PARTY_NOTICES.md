[半日闲](README.md) / 数据来源与第三方声明

# 数据来源与第三方声明

[MIT 许可](LICENSE) 适用于项目原创代码和文档文字。下列数据、字体、第三方软件及其图像分别按各自的许可或权利归属处理。

## 游戏数据

| 项目 | 说明 |
| --- | --- |
| 上游 | [BoardGameGeek](https://boardgamegeek.com/) 游戏资料，由 Sylvain Ballerini 整理为 [BGG Data Full](https://www.kaggle.com/datasets/sylvainballerini/bgg-data-full) |
| 快照 | 2026-09-22，共 141,336 条基础游戏记录 |
| 本地文件 | [压缩索引](catalog/games.json.gz) 和[中文名补充表](catalog/names.txt) |
| 加工过程 | [构建脚本](catalog/build.py) 筛选基础游戏，提取名称、年份、人数、时长和图片路径等字段，按评分人数排序，并根据分类、机制与复杂度推断一个主类型。另补充常用中文译名和别名 |
| 许可 | 数据索引及其改编按 [Creative Commons 署名－非商业性使用－相同方式共享 4.0 国际](https://creativecommons.org/licenses/by-nc-sa/4.0/) 提供。再分发时请保留署名、来源、许可链接和修改说明，遵守非商业与相同方式共享条件 |

示例评分、对局和介绍仅用于展示应用功能。游戏版本可能影响人数、时长和计分方式，请以实际持有的版本为准。

## 图像与字体

- **桌游封面**　[24 张示例封面](public/covers/) 所用 BGG 图片链接来自 Threnjen 整理的 [Board Game Database from BoardGameGeek](https://www.kaggle.com/datasets/threnjen/board-games-database-from-boardgamegeek)。其他封面可由用户上传或按索引中的地址获取。游戏商标、封面及插画的权利归相应权利人所有。项目不授予这些图像的再分发许可，使用或再分发前请另行确认。此说明同样适用于[界面截图](docs/images/)中的封面。
- **标题字体**　[Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng)，Copyright 2018 The Ma Shan Zheng Project Authors。应用内置「半日闲」三个字的 WOFF 子集，保留 [SIL Open Font License 1.1 原文](public/fonts/MaShanZheng-OFL.txt)。
- **桌面插画**　[首页背景](public/night.webp) 由 ImageGen 生成，保留了[创作提示词](catalog/illustration.txt)。

## 软件依赖

[package.json](package.json) 列出直接依赖，[package-lock.json](package-lock.json) 记录安装版本及许可信息。各组件及其依赖保留各自的许可声明，安装后可在对应包目录查看原文。

| 组件 | 用途 | 包声明的许可 |
| --- | --- | --- |
| [React、React DOM](https://github.com/facebook/react) | 界面 | MIT |
| [Lucide React](https://github.com/lucide-icons/lucide) | 图标 | ISC，部分图标沿用 Feather 的 MIT 声明 |
| [SortableJS](https://github.com/SortableJS/Sortable) | 拖动排序 | MIT |
| [node-qrcode](https://github.com/soldair/node-qrcode) | 配对二维码 | MIT |
| [Express](https://github.com/expressjs/express) | 本地服务 | MIT |
| [opencc-js](https://github.com/nk2028/opencc-js) | 简繁转换 | MIT 和 Apache-2.0 |
| [sharp](https://github.com/lovell/sharp) | 封面和头像处理 | Apache-2.0 |
