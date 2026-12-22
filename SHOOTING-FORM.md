# 球员身高与投篮动作

身高采用对应 NBA 球员档案中的公示值，与档案中的厘米精度一致。不同年份球队名单可能有差别（例如库里也曾列 6 英尺 3 英寸）；这不是对裸足身高的复测。主投手指跳投完成时发力的手，不是写字手，也不是上篮可以用哪只手。当前十位球员的代表性跳投均为右手。

下表的动作依据是联盟/球队比赛片段或第一方讲解的定性参考；出手高度和偏移系数是为游戏设计的参数，不是篮球追踪数据，也不是对视频测量的结果。雷·阿伦在画面右侧更明显的是人物坐标里的主投侧偏移；这与他在 NBA 总决赛那球从球场右侧底角投出是两回事。

| 球员 | NBA 登记身高 | 主投手 | 游戏球心释放高度 | 主投侧偏移系数 | 动作参考 |
| --- | --- | --- | ---: | ---: | --- |
| 斯蒂芬·库里 | [188 cm / 6′2″](https://www.nba.com/player/201939) | 右 | 2.30 m | 0.04 | [库里本人拆解](https://www.nba.com/watch/video/artof3bblock)：连贯抬球，较早出手，球路高；游戏设较低释放点。 |
| 克莱·汤普森 | [196 cm / 6′5″](https://www.nba.com/player/202691) | 右 | 2.54 m | 0.12 | [NBA 录像分析](https://www.nba.com/news/film-study-hot-shooting-thompson-gets-free)：接球动作短，释放位置高。 |
| 雷·阿伦 | [196 cm / 6′5″](https://www.nba.com/stats/player/951/career) | 右 | 2.57 m | 0.24 | [总决赛录像](https://www.nba.com/watch/video/this-date-in-history-ray-allens-clutch-3-pointer-in-game-6)：转身归正、抬高球后右手释放；游戏突出主投侧。 |
| 雷吉·米勒 | [201 cm / 6′7″](https://www.nba.com/stats/player/397/career) | 右 | 2.53 m | 0.20 | [步行者比赛回顾](https://www.nba.com/pacers/news/i-almost-fell-over-oral-history-reggie-miller-8-points-9-seconds)：球权一到手就能快速抬球，在游戏里保留偏宽的手肘。 |
| 拉里·伯德 | [206 cm / 6′9″](https://www.nba.com/stats/player/1449/career) | 右 | 2.68 m | 0.24 | [1986 三分赛](https://www.nba.com/watch/video/1986-nba-three-point-contest)：头侧较高的位置抬球，节奏从容。 |
| 德克·诺维茨基 | [213 cm / 7′0″](https://www.nba.com/stats/player/1717/career) | 右 | 2.97 m | 0.25 | [NBA 招牌后仰](https://www.nba.com/watch/video/signature-move-dirk-nowitzki)、[2006 三分赛](https://www.nba.com/watch/video/lookback-at-dirk-nowitzki-winning-2006-3-point-content)：身高与伸臂叠加，游戏中为最高释放点；后仰只是动作参考。 |
| 达米恩·利拉德 | [188 cm / 6′2″](https://www.nba.com/player/203081) | 右 | 2.34 m | 0.08 | [开拓者球员本人拆解超远三分](https://www.nba.com/blazers/forwardcenter/lillard-breaks-down-deep-three-steal-fourth-quarter-versus-nets)：紧凑抬球，顺畅向上释放。 |
| 迈克尔·乔丹 | [198 cm / 6′6″](https://www.nba.com/stats/player/893/career) | 右 | 2.64 m | 0.12 | [NBA 后仰集锦](https://www.nba.com/watch/video/michael-jordans-signature-move-the-fadeaway)：以起跳和高点释放表现招牌中投。 |
| 科比·布莱恩特 | [198 cm / 6′6″](https://www.nba.com/player/977) | 右 | 2.63 m | 0.11 | [NBA 招牌投篮录像](https://www.nba.com/watch/video/games/suns/2016/03/23/0021501065-lal-phx-play1.nba)：高举球、右手释放，带后仰节奏。 |
| 勒布朗·詹姆斯 | [206 cm / 6′9″](https://www.nba.com/player/2544) | 右 | 2.66 m | 0.17 | [NBA 后撤三分](https://www.nba.com/watch/video/lebron-james-steps-back-to-nail-a-3-pointer)：较明显的主投侧发力；日常的左手倾向不等于跳投用左手。 |

## 坐标与参数

- `heightCm` 是登记身高；`release` 是模拟中离地的球心高度（米）。建模分解是 `release = heightCm / 100 + 有效的头顶到释放球心距离`，后项包含起跳、伸臂和出手时机的合成效果；表中数值独立配置，不是由固定人体比例自动计算。
- `form.setX` 是向主投侧的非负偏移系数（无单位，乘以第一人称画面半宽对应的局部空间距离）。右手为正、左手为负，即 `signedSetX = (shootHand === 'left' ? -1 : 1) * form.setX`；此处的正方向是球员面对篮筐时的本地右方。默认右投。 `form.setY` 是第一人称抬球动画参数，不等于世界坐标中的 `release`。
- 角色原先的相对出手节奏、比赛特性、命中窗口参数和球路角度保留；这版统一拉长游戏中的蓄力时间，不是对实战出手速度的测量。动画与球路仍由代码分别消费这些字段，官方链接不参与运行。

## 游戏中出手甜点

力度条亮线是游戏内的手感参数，不是球员的真实力量百分比。亮线、判定窗口和举球动作以同一个出手时刻计算：库里和利拉德可在上升较早阶段出手，詹姆斯有更明显的下蹲与发力，诺维斯基和乔丹接近最高点时再出手。体力减少会缩短蓄力、收窄窗口，不会让球员的亮线跳动。鼠标和空格松手稍晚时，力道会在最高处多停一会儿，余地是绿区半宽的六成；身体动作不变。再晚力道开始回落，再次经过亮线仍能出手，但保留原有的下落损耗。

| 球员 | 甜点位置 |
| --- | ---: |
| 库里 | 68% |
| 利拉德 | 71% |
| 汤普森 | 73% |
| 米勒 | 77% |
| 詹姆斯 | 80% |
| 雷·阿伦 | 83% |
| 科比 | 85% |
| 伯德 | 86% |
| 乔丹 | 89% |
| 诺维斯基 | 92% |
