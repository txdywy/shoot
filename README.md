# SHOOT 三分大赛

在浏览器里玩的 3D 投篮小游戏。选一位 NBA 传奇射手，按全明星三分大赛的规则投 70 秒。纯前端，没有构建步骤，手机（iOS、安卓、鸿蒙、微信内置浏览器）和电脑都能玩。

## 怎么玩

- 按住屏幕（电脑按住空格或回车）开始投篮动作，力度条往上涨。
- 力度条到绿区时松手，越靠近中间那条亮线越准。
- 松早了会投短，松晚了会投长。每位射手的出手节奏、出手点、弧度和稳定性都不一样，换人要重新找手感。

## 射手

库里、汤普森、雷·阿伦、雷吉·米勒、拉里·伯德、诺维茨基、利拉德、乔丹、科比、詹姆斯，一共 10 位。每人有自己的出手速度、判定窗口、弧度、出手高度、最顺手的投篮点和一个特性，比如库里连进会越投越热，伯德投花球更稳，科比整轮不累。

## 规则

按 NBA 全明星三分大赛的现行规则（参考维基百科）：

- 5 个投篮点，每个点一架 5 个球。前 4 个普通球 1 分，第 5 个花球 2 分。
- 自选一架作为花球架，5 个都是 2 分。
- 2 个超远球，每个 3 分，在 2、3 号点之间和 3、4 号点之间，离三分线约 6 英尺。
- 每轮 70 秒，27 个球，满分 40。
- 首轮 8 人，前三名进决赛，决赛按首轮分数从低到高出场。平分加赛：首轮 30 秒，决赛 60 秒。

另外有自由练习模式，可以随便挑点位练手感。

## 本地运行

```bash
npm i
npm run serve      # 打开 http://localhost:8080
npm test           # 规则和投篮物理测试
npm run smoke      # 用无头 Chromium 在手机和电脑尺寸下各打一轮
npm run bench      # 帧时间对比（软件渲染，只看前后相对值）
```

网址加 `?dpr=1.5` 之类可以固定渲染分辨率；不加时会按帧率自动调整。

## 部署

已经接好 GitHub Actions 自动部署到 Cloudflare Workers（`.github/workflows/cloudflare.yml`）：

- 提到 `main` 的 PR 会先跑一遍 `wrangler deploy --dry-run` 检查。
- 推到 `main` 会部署到 https://shoot.hackx64.eu.org ，再检查 `/healthz` 返回正常。
- 也可以在 Actions 里对 `main` 手动 Run workflow。

Worker（`src/index.mjs`）只负责 `/healthz`，`public/` 里的游戏文件用 Workers 静态资源直接发出去（见 `wrangler.jsonc` 的 `assets`）。

需要的仓库 Secrets（Settings → Secrets and variables → Actions）：

- `CLOUDFLARE_ACCOUNT_ID`：拥有 `hackx64.eu.org` 这个 zone 的账号 ID。
- `CLOUDFLARE_API_TOKEN`：对这个账号有 Workers Scripts: Edit，对 `hackx64.eu.org` 有 Zone: Read 和 Workers Routes: Edit 的 API Token。

## 技术

- three.js r170，放在 `public/vendor/` 里，用相对路径引入，不依赖 CDN 和 import map。
- 投篮用固定步长的物理：重力、空气阻力、后旋带来的马格努斯力，篮筐、篮板、地板的反弹和摩擦（会改变旋转）。
- 球网是 16 根网绳的质点弹簧模拟，球穿过时会被撑开、甩动；碰框时篮筐和篮板会震一下。
- 每位射手有自己的下蹲、起跳和后仰，起跳时机会让最佳出手点落在跳到最高的时候。
- 性能：手机默认 1.5 倍分辨率并按帧率自动升降，开局预编译着色器，菜单页挡住时不渲染，HUD 不用毛玻璃。
- 音效用 WebAudio 现场合成，没有音频文件。
