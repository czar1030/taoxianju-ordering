# 陶仙居鱼籽炸酱面 · 扫码点单智能体

这是一个手机优先的点单项目，顾客点单、后厨收单、店主后台共用一套菜单和订单数据。通过 Node.js 启动时使用 SQLite 文件持久化，直接双击 `index.html` 时保留浏览器本地回退模式。

## 打开方式

推荐使用 Node.js 启动完整版本：

```powershell
npm install
npm start
```

然后访问 `http://localhost:4173`。数据库文件会写入 `data/taoxianju.sqlite`，该目录已加入 `.gitignore`。

也可以直接双击 `index.html`，此时浏览器会使用 `localStorage` 作为离线回退，不会连接 SQLite。

店主登录后台后可以看到「扫码入口」区域。二维码默认指向 `http://192.168.1.125:4173/`，顾客手机连接同一 Wi-Fi 后扫码即可打开手机点单页。如果电脑的局域网地址发生变化，需要重新生成二维码或同步修改 `index.html` 中的地址。

## 5 分钟演示流程

1. 在「顾客点单」点击「听推荐」，再点左上角五角星，展示推荐理由和语音播放。
2. 选择堂食或打包，给「鱼籽炸酱面」和一份小吃加数量，点「查看订单」并确认下单。
3. 切到「后厨收单」，查看桌号、菜品、备注和金额，依次点「开始制作」「标记完成」。
4. 切到「店主后台」，编辑任意菜品价格并保存，回到顾客页确认价格已更新。
5. 在后台点击「标记售罄」，回到顾客页查看菜品变灰并不可加入订单，再点「恢复售卖」。

## 后续替换真实菜单

当前内置的是演示菜单。菜单包含鱼籽炸酱面、热干面、肉酱拌面、番茄肉酱面、凉面、原汤粉、牛肉面、羊肉面、牛肉粉、卤蛋、拍黄瓜、酸梅汤和茉莉花茶。店主可以在后台直接新增、改名、改价、改分类和标记售罄。

当前示例价格为热干面 5 元、肉酱拌面 8 元、番茄肉酱面 8 元、凉面 6 元、原汤粉 4 元、牛肉面 15 元、羊肉面 15 元、牛肉粉 15 元、卤蛋 2 元、拍黄瓜 10 元、酸梅汤 6 元、茉莉花茶 5 元。

后厨和店主后台都需要身份认证。演示账号为 `kitchen / 123456` 和 `owner / 123456`。

菜单图片已下载到 `assets` 目录，来源是百度图片搜索返回的中文站点图片。鱼籽炸酱面使用发单方提供的本地图片。

顾客页已按扫码点单场景优化，包含固定分类栏、菜品搜索、推荐标签、大图菜品卡、清晰的加入按钮和底部购物车。

下单后顾客页只显示“我的订单”入口，点击后才展开订单号、桌号、菜品、数量和合计。后厨和店主登录页右上角都提供叉号退出入口。

页面右上角的月亮按钮可以切换浅色和深色主题，主题选择会保存在当前浏览器。

## 数据和接口

- `server.js` 使用 [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) 初始化并读写 SQLite 数据库。
- `GET /api/state` 返回菜单和订单快照。
- `POST /api/menu` 保存菜单变更。
- `POST /api/orders/:id` 创建或更新订单，`PATCH /api/orders/:id` 更新制作状态。
- 浏览器打开页面时会优先从 API 同步，API 不可用时回退到本地浏览器存储。

## 模型、引用和素材来源

- 本项目由 OpenAI Codex 辅助编写，模型信息见 [OpenAI Codex](https://openai.com/codex/)。
- 页面字体使用 [Google Fonts · Noto Sans SC](https://fonts.google.com/specimen/Noto+Sans+SC)。网络不可用时会回退到系统中文字体。
- 数据库驱动使用 [better-sqlite3](https://www.npmjs.com/package/better-sqlite3)，服务端使用 Node.js 原生 `http` 模块，参考 [Node.js HTTP 文档](https://nodejs.org/api/http.html)。
- 菜品图片文件保存在 `assets/`。其中 `*-baidu.*` 文件来自百度图片搜索结果对应的中文站点，使用前请按实际授权情况替换或取得授权。鱼籽炸酱面主图来自项目提供的本地素材。
- 页面交互使用浏览器标准能力，包括 [Fetch API](https://developer.mozilla.org/zh-CN/docs/Web/API/Fetch_API)、[Web Speech API](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Speech_API) 和 [Web Storage API](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Storage_API)。

界面文案没有使用极限词或功效类说法。

## 关键截图

截图已放在 `screenshots` 目录，现场可直接打开查看：

- `01-customer-menu.png` 顾客手机菜单
- `02-recommendation.png` 听推荐与五角星理由
- `03-checkout.png` 堂食订单确认和金额
- `04-kitchen-order.png` 后厨收单
- `05-owner-dashboard.png` 店主菜单后台
