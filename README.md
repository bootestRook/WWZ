# 断潮 · 北外滩七号客运站

一款支持单人和 2–4 人局域网合作的第一人称防守游戏。队员从上海滨江街区的不同角落出发，穿过堵塞的车道、医院转运区和断桥，在尸潮抵达前赶到七号客运站，守住登船大厅的供能核心。

- 右上角小地图标出自己、核心、队友和附近的感染者，按 **M** 查看回防路线。靠近物资箱后可看到发光描边。外围街区有游荡的感染者，每波结束后会重新分布并补充物资。
- 单人可以让电脑队友补位。多人由房主选择规则，支持断线托管和重连。
- 按 **C** 发射钩锁，可连续牵引至地面、墙面和天花板。感染者追击途中会根据附近可见队员的距离重新选择目标。
- 角色、街景和受击效果由 WebGPU 渲染，第一人称手部使用 WebGL 2，声音通过 Web Audio 合成。

[游玩说明](survival/游玩说明.txt) · [防守模式开发与测试](survival/README.md) · [关卡编辑与渲染](docs/关卡开发.md)

## 从源码运行

在仓库根目录执行命令。以下步骤使用 Python 3.13 和 Node.js 24。构建单人页面时，Python 脚本会调用 Node.js 生成感染者寻路网格。联机和自动化测试还需使用 npm 安装依赖。

### 单人

```sh
python -X utf8 -B survival/package.py
```

用启用硬件加速、支持 WebGPU 和 WebGL 2 的桌面版 Edge 或 Chrome 打开 `dist/断潮.html`。页面包含全部游戏资源，可离线游玩。修改游戏代码后重新执行构建命令并刷新页面。

### 局域网合作

所有队员使用同一版本的源码，先完成单人构建，再在各自电脑上执行以下命令。

```sh
npm ci --prefix survival/lan
node survival/lan/server.cjs
```

保持终端运行，在本机浏览器打开 <http://127.0.0.1:19707/>。房主创建房间，把邀请发给同一局域网的队员。其他队员在各自的页面中选择「加入房间」并粘贴邀请。只在可信局域网使用。

### 自动化测试

完成上述构建和依赖安装后，在 PowerShell 7 中运行。测试前可用 Ctrl+C 停止手动启动的服务。

```powershell
$tests = Get-ChildItem survival/tests/*.cjs | Where-Object { $_.BaseName -notin @('pilot', 'long-solo', 'long-lan') }
node --test --test-concurrency=1 $tests.FullName
```

## 项目结构

| 路径 | 内容 |
| --- | --- |
| [survival/](survival/) | 防守模式、战局模拟、联机服务、界面、音效和测试 |
| [cpu/](cpu/) | 两个网页入口共用的街区生成、渲染、着色器与移动碰撞，另含软件光栅器回归测试 |
| [level/](level/) 和 [player/](player/) | Godot 源关卡、角色与场景脚本 |
| [tools/](tools/) 和 [tests/](tests/) | 关卡生成、字体精简、路径与碰撞检查 |
| [assets/](assets/) | 场景标牌字体与导入参数 |
| [project.godot](project.godot) | 使用 Godot 4.7.2 打开源关卡，便于检查布局与碰撞 |

运行 `python -X utf8 -B cpu/build.py` 可另行生成 `dist/七号客运站.html`，用于自由探索街区和测试可破坏构件。防守玩法通过 `survival/package.py` 构建。

仓库不含发行包、运行时、依赖安装目录、录像或本机缓存。`启动断潮联机.cmd` 和 [打包脚本](survival/release.ps1) 用于生成和运行 Windows 便携包。源码开发使用上面的 Node.js 命令。

## 第三方组件

- 标牌字体为 Noto Sans SC 子集，见 [SIL Open Font License](assets/OFL.txt)。
- 关卡体验版使用 Rapier 3D 0.21.0，见 [Apache License 2.0](cpu/vendor/RAPIER-LICENSE.txt)。
- 局域网服务使用 [ws](survival/lan/package-lock.json)，由 npm 按锁文件安装。Windows 打包脚本使用本机 Node.js 运行时并附带 [Node.js 许可](survival/launcher/Node-LICENSE.txt)。
