[半日闲](README.md) / 开发与贡献

# 开发与贡献

欢迎提交可复现的问题、常用中文译名、计分预设和界面改进。反馈电视问题时，注明浏览器、遥控器按键和复现步骤。示例请用虚构昵称，截图时避开家庭 IP、二维码和配对码。

## 在独立的数据目录里开发

安装 Node.js 22.13 或更高版本，执行 `npm ci`、`npm run build` 和 `npm test`。测试会创建临时数据库，服务测试使用临时端口。

在两个终端中分别启动后端和前端。下面的命令适用于 macOS 和 Linux，默认 3721 端口需空闲。

```sh
# 终端一
HOST=127.0.0.1 DATA_DIR=output/dev-data npm start
```

```sh
# 终端二
npm run dev
```

打开 Vite 打印的本机地址。开发服务器把 `/api` 和 `/media` 代理到 `127.0.0.1:3721`。修改服务端后重启终端一。投屏和离线文件请在重新构建后用正式服务验证。

## 提交改动

- 一个 PR 聚焦一项改动。说明复现步骤、预期行为和验证方式。涉及界面时，附上对应屏幕尺寸的截图。
- 调整规则、计分、存储或同步时，在 `test/` 补充回归测试。提交前重新执行 `npm run build` 和 `npm test`。
- 沿用仓库的 Prettier 配置。检查 `git diff --cached`，不要提交个人数据、上传的封面、令牌、数据库或本机备份。
- [变更记录](CHANGELOG.md) 按版本整理。发布时保持 `package.json`、锁文件和版本标签一致。

## 维护本地资料库

- 在 [catalog/names.txt](catalog/names.txt) 中按「BGG 编号 中文名 别名」添加一行，用空格分隔。重启服务后生效。
- 重建索引需要 Python 3.9 以上和 [BGG Data Full](https://www.kaggle.com/datasets/sylvainballerini/bgg-data-full) 同结构的 ZIP。运行 `python3 catalog/build.py /path/to/archive.zip` 会覆盖 `catalog/games.json.gz`，不会改写用户藏库。核对记录数、快照日期和[数据许可](THIRD_PARTY_NOTICES.md)，运行测试后重启服务。

## 项目结构

| 目录 | 主要内容 |
| --- | --- |
| [src/client](src/client) | [React 入口](src/client/main.jsx)、通用组件和样式。按桌游库 `library/`、玩家 `players/`、计分与战绩 `score/`、骰子与计时 `tools/`、电视投屏 `tv/` 分组 |
| [src/server](src/server) | [Express 服务](src/server/index.js)、SQLite 存储、[玩家管理](src/server/players.js)、[设备授权与家庭战绩](src/server/family.js) |
| [src/shared](src/shared) | 前后端共用的[筛选与评分](src/shared/library.js)、[计分规则](src/shared/scoring.js)、[对局校验](src/shared/records.js)和[桌面工具逻辑](src/shared/tabletop.js) |
| [catalog](catalog) | 本地检索、桌游索引、中文别名和示例数据 |
| [public](public) | 内置封面、字体、图标和背景图 |
| [scripts](scripts) | [离线计分板打包](scripts/offline.js)、[管理员密码重置](scripts/reset-password.js)和 [macOS 启停脚本](scripts/macos) |
| [test](test) | 使用 Node.js 内置测试框架的单元测试和服务集成测试 |
| [docs](docs) | 使用手册、部署指南和截图 |

根目录的 [index.html](index.html) 是 Vite 入口，[server.js](server.js) 是 `npm start` 和后台服务共用的启动入口。构建产物放在 `dist/`，运行数据默认放在 `data/`，两者都不提交到 Git。

## JSON API

| 路径 | 用途 |
| --- | --- |
| GET /api/health | 服务健康检查 |
| GET /api/library | 访客菜单、资料库状态及当前登录状态 |
| POST /api/login、/api/logout、/api/password | 初始化、登录、登出、改密 |
| GET /api/search?q=、/api/cover/:id | 管理员查资料、获取封面 |
| POST /api/players、PUT 或 DELETE /api/players/:id | 管理员新增、编辑或删除玩家。玩家列表随 /api/library 返回 |
| GET /api/avatars/:revision | 读取本机压缩的玩家头像 |
| POST /api/games、PUT 或 DELETE /api/games/:id | 新增、修改、删除 |
| POST 或 DELETE /api/games/:id/loan | 管理员用 `playerId` 登记借出，用当前 `loanId` 确认归还 |
| PUT /api/games/order | 保存藏库默认顺序 |
| GET /api/backup、POST /api/restore | 下载与事务恢复 |
| GET /api/scorers/me、POST /api/scorers/request | 查询身份和申请授权 |
| GET /api/scorers、POST /api/scorers/approve、DELETE /api/scorers/:id | 管理员查看、授权或撤销设备 |
| GET 或 POST /api/records、GET 或 DELETE /api/records/:id | 家庭战绩列表、保存、详情与删除，修改和删除须提交当前版本号 |
| POST /api/tv、/api/tv/:code/:action | 建立大屏会话、配对、同步和断开 |
