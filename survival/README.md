# 断潮

单人和局域网合作共用七号客运站场景。首次构建与本地启动见[项目首页](../README.md)，操作和房间流程见[游玩说明](游玩说明.txt)。

## 命中反馈

六种枪械分别设置受击动作、声音和飞溅的强度、方向与持续时间。手部回弹只改变第一人称模型，视角输入、伤害、射速与命中判定沿用原规则。

- 主机解析每次直接命中的 `shot.impacts`，每五个整数依次为目标 ID、世界坐标 X、Y、Z（厘米）和标志。标志低两位表示命中头部和直接击杀，高位记录该目标的接触次数。散射对同一目标合并，穿过多个目标时逐个记录。技能连锁和自动设备不产生本人的射击命中提示。联机协议为 V4。
- `render/crowd.js` 和 `cpu/infected.wgsl` 按接触位置驱动躯干、肩颈、屈膝和倒地方向。最近一次命中的血迹跟随模型。动作使用姿势插值，模拟位置保持不变。
- `render/impacts.js` 在现有透明绘制批次内生成血雾、飞滴和墙地血迹。近处表面经碰撞取样，跳过玻璃、网和不连续的边缘。最多同时保留 72 组飞溅和 128 处环境血迹，血迹在 12 秒内淡出。粒子随机数独立于战局。
- `ui/sound.js` 按枪械、部位、致死与距离分层混音，`ui/hud.js` 区分躯干、头部、击杀和多触点。联机先播放本地开火动作与声音，主机确认后再表现命中。延迟较高时两者会有时间差。

## 工程边界

- 通过 `cpu/build.py` 可独立构建关卡体验版。游戏是独立 WebGPU 页面，第一人称手部使用 WebGL 2。使用 `cpu/build.py` 的 `world_data()` 从当前关卡生成场景，沿用材质、街景、移动碰撞和角色网格。
- 防守版打包时，`salvage.py` 布置 126 个固定搜刮现场，`evacuation.py` 加入 113 组事故车列、封锁点和转运残迹，大件沿用街道模型碰撞。`cpu/abandonment.py` 补充受损底商、垂线、路面破损和风积物，小件不阻挡移动。场景和可搜索箱子分开，搜完仍留有周围的杂物。
- 开局由主机按种子给每个席位分配不同的街区角落，检查地面、近身障碍、视线、起步路段和到站路线。首波准备期多人 150 秒、单人 165 秒。地图上按地面路线绘制的青色虚线供参考，离开已连通的街道后可能暂时看不到路线。
- 10 个外围街区各补充一个资源箱和一个消耗品箱，优先避开上次落点，第一轮偏向回防方向。分诊楼在巨潮后补充高价值补给。散群每组目标 2–7 名，偏向转运、分诊和高价值物资现场，轮换时保留近处、目视和交战中的个体。桥区、客运站和两者之间的中轴不生成散群。禁刷不阻止已经发现玩家的个体追入。
- 主潮数量为 `v.alive`，外围散群数量为 `v.roaming`，二者均使用同一份主机快照。主潮清完即可结算。街区遭遇也会计入个人击杀，`v.roamKills` 单列整局散群击杀。
- `cpu/gpu.js` 接受可选的角色绘制器、相机视野和战局数据。原场景保留准星拾取。战局使用模拟层判定命中，不读回准星像素。渲染 Worker 同时只保留一个在途帧。主线程只保留最新待绘视角，完成时回收角色缓冲并立即提交下一帧。
- `sim/session.js` 以每秒 60 次更新驱动整备、就绪、分批进攻、结算、换防和下一波。普通规则单波最多 3,200 名，千人潮最多 4,800 名。波数没有固定终点。首波名额受规则、真人数、补位和难度影响。
- `sim/lanes.js` 和 `sim/horde.js` 定义四区 32 条路径、半米密度统计、局部换道、追击、攀爬、回流和闸门判定。远处仍参与模拟。相邻个体通过空间网格计算分离，贴近玩家时复用城市碰撞，过闸时继续向后疏散。超高密度下仍可能互相穿插。
- `sim/combat.js`、`trace.js` 和 `economy.js` 负责命中、主动技能、拾取、救援、设施和共享闸门。千人潮的连锁脉冲只由真人直接命中触发。应急蓄能在每五波一次的巨潮开始时转成拦截次数，未用完的次数随该波结束清空。
- `sim/bots.js` 让电脑队员通过同一套移动与技能输入进行换防、侧翼协防、搜集陪同、救援和断线托管。跨层救援受路程、医疗技能冷却和倒地时间限制。
- `render/crowd.js` 使用动作图集、分级网格和实例化绘制。`render/props.js` 绘制队员、物资、工事和特效。`ui/` 包含菜单、人物、持械、声场、战斗信息、战术地图、输入和面板。
- `lan/server.cjs` 从本地打包页面读取模拟和地图，进房时比对二进制协议版本。`lan/rooms.cjs` 管理房间、按序处理输入和席位。服务每秒发出约 20 份可独立解码的快照，连续编号、地面满血且无动作的普通个体占 7 字节，其他状态按需加字段。快照还包括场景、队员和事件。带宽随活动数量及接收人数增加。
- `link.js` 预测本人移动与开火反馈，重放尚未确认的操作。服务器负责实际伤害和命中提示。远端移动默认缓冲 50 毫秒，出现抖动时按到包时间增加，最多额外 85 毫秒。弱网会增加远端位置显示滞后，断流时本地反馈可能与最终结算有差异。
- 同一服务最多同时容纳 8 个房间，每房 4 个席位。仅供可信局域网使用。房主权限可以转移，服务进程不会迁移。战局保存在内存，参数和结算记录在本地浏览器。发行包不包含公网服务、跨账号存档或商店发布流程。

## 构建

从仓库根目录用 PowerShell 7 运行。只构建单人版时仅需第一条命令。最后一条命令用于生成 Windows 便携包，要求本机安装官方 Node.js 24.14.0 Windows x64。发行脚本核对该运行时的 SHA-256 和锁定的 ws 版本。更换 Node 版本时应同步更新校验值与随附的完整许可。

```powershell
python -X utf8 -B survival/package.py
npm ci --prefix survival/lan
$tests = Get-ChildItem survival/tests/*.cjs | Where-Object { $_.BaseName -notin @('pilot','long-solo','long-lan') }
node --test --test-concurrency=1 $tests.FullName
node survival/tests/session.cjs --balance --surge --stress
node survival/tests/lan.cjs --real
pwsh -NoProfile -File survival/release.ps1 -Zip
```

单页输出在 `dist/断潮.html`，无需访问外部资源。Windows 包在 `dist/断潮-Windows` 和同名 ZIP，包含运行时、Node 与 ws 许可、两个启动器、说明、服务端和相同客户端。源码、测试环境、浏览器用户数据和原场景勘察包均不随包附带。

## 复测

以下示例先按上文生成 Windows 便携包。安装了 Edge、Chrome 和 Playwright Core 的开发机可指定模块绝对路径。仅在测试进程中使用 Playwright，游戏不加载它。

```powershell
$pw = (node -p "require.resolve('playwright-core')")
$env:GAME_FILE = (Resolve-Path 'dist/断潮-Windows/dist/断潮.html').Path
$env:WIDTH = 1920
node survival/verify-browser.cjs $pw msedge --stress
$env:WIDTH = 2560
node survival/verify-browser.cjs $pw chrome --stress --surge --wide
node survival/tests/lan.cjs --real $env:GAME_FILE --browser $pw --round
node survival/verify-feedback.cjs $pw chrome
node survival/verify-feedback.cjs $pw msedge
```

- 直接运行浏览器测试覆盖主菜单、地图、选角、标记、交易、战术地图、设置、双键瞄准开火、换弹、观战、失败和重开。可把环境变量 `SHOTS` 指向测试截图目录。浏览器测试会在隔离页面里强制触发阵亡和失守，以便验证界面转换。
- `--stress` 通过测试脚本一次性生成 4,000 和 8,000 个活动单位。`--wide` 固定高空机位，扩大进入视锥的范围。每档转向和开火采样约 3.6 秒，测量渲染完成消息间隔。进入视锥的数量包含可能被建筑遮挡的单位。该测试无法代替长时间负载或物理显示器帧间隔测试。
- `session.cjs` 的平衡观察使用确定性种子、脚本移动和理想瞄准。团队分防与单点防守会产生不同结果。模拟和快照编解码计时不包含画面、传输和浏览器开销。
- `lan.cjs --browser` 使用本机独立浏览器和服务端口，经局域网地址验证联机。加 `--round` 会等实际战局自然结束，检查结算、刷新和再战。
- `verify-feedback.cjs` 给上下行各加 17–100 毫秒的有序延迟，使用浏览器鼠标事件测量从按下到后坐反馈函数、权威开火事件的耗时。结果不包含显示器扫描和音频设备延迟。

## 长局和碰撞回归

以下命令沿用上文的 `$pw` 和 `GAME_FILE`。浏览器验证直接从便携包读取服务端和页面。每场独立运行会生成新的 `.work/survival/campaign-时间戳` 目录，内有逐波数据、截图和结尾汇总。

```powershell
$env:LAN_SERVER = (Resolve-Path 'dist/断潮-Windows/survival/lan/server.cjs').Path
$env:WAVES = '20'
$env:WIDTH = '1920'
node survival/verify-campaign.cjs $pw --surge
$env:WIDTH = '1280'
node survival/verify-campaign.cjs $pw --lan --surge

node survival/tests/long-solo.cjs --html $env:GAME_FILE --waves 20 --surge --seed 883 --pilot-hz 20
node survival/tests/long-lan.cjs --html $env:GAME_FILE --rooms dist/断潮-Windows/survival/lan/rooms.cjs --waves 20 --surge
node survival/tests/lanes.cjs --blockers --stress
node survival/tests/density.cjs --blockers
```

- 去掉 `--surge` 运行常规波次。浏览器长局按实际时间运行，从菜单建房、选角和准备开始。战斗中由 `tests/pilot.cjs` 读取各自视图并提供输入，不跳波、不注入生命或资源。脚本瞄准和购物时机较理想，不能用来估计玩家胜率。
- `long-solo.cjs` 与 `long-lan.cjs` 从包中解出战局与地图，逐步推进 60 Hz 固定时钟，省去画面和实时等待。单人脚本接受 `--seed` 与 `--pilot-hz`，后者改变操作采样频率，不改变模拟步长。联机脚本使用四条本机 WebSocket 连接，比较同帧结果并在目标波验证房主离线和恢复。可带 `--log 文件路径` 追加 JSONL。
- 堵路和密度专项固定角色位置并提高角色及闸门耐久，让整波敌人通过后再统计。密度每半秒采样一次，计入同层高度差小于 0.55 米、水平中心间距小于 0.20 米的个体。这项统计无法证明每个动作姿势的网格都无交叠。
- 真机跨电脑、多型号显卡、长时间无线网络抖动和真人难度反馈需要独立验收。
