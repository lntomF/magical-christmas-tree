# Magical Gesture Christmas Tree

<div align="center">

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-f0c975)](https://lntomf.github.io/magical-christmas-tree/) ![Three.js](https://img.shields.io/badge/Three.js-0.174-black) ![MediaPipe](https://img.shields.io/badge/MediaPipe-Local%20WASM-10a37f) ![Vite](https://img.shields.io/badge/Vite-6.x-646cff)

</div>

**为你的冬夜屏幕，点亮一棵随手势聚散、承载记忆与烟花的 3D 粒子圣诞树。**

- **全 GPU 粒子美学**：约 4.2 万颗树体粒子、7 层垂坠松枝、双螺旋彗星光带与 4 套渐变主题配色，在 3D 圣诞树与漫天星云之间沿同一条螺旋轨迹丝滑聚散；纯 GPU 环形飘雪与解析式粒子烟花带来丝滑高帧率体验。

- **沉浸式记忆照片云**：内置多张雪夜拍立得卡片，也支持批量上传本地照片、定制专属祝福标题与背景音乐（内置 Web Audio 节日八音盒或本地音频）；捏合、食指、左右挥手或点击卡片即可将照片飞至镜头前清晰聚焦。

- **本地手势无痕运行**：基于本地 MediaPipe WASM 与模型离线识别手势，摄像头画面与照片仅在浏览器本地处理，零上传、零侵入；无摄像头时亦可通过鼠标与键盘完整交互。

## 赞助商

<p align="center">
  <a href="https://api.shunyin.eu.cc/sign-up?aff=P5tA">
    <img src="readme-image/Sponsor/sponsor-xiai.png" width="200" alt="XIAI中转">
  </a>
</p>

<p align="center">
  <strong>智能互联 · 自由创造</strong><br>
  <sub>Smarter Links, Freer Creation</sub>
</p>

<p align="center">
  感谢 <a href="https://api.shunyin.eu.cc/sign-up?aff=P5tA"><strong>XIAI中转</strong></a> 赞助本项目。<br>
  满血 AI 中转：官方模型直连，无降智、无套壳；一行配置接入 Codex / Claude Code。
</p>

<p align="center">
  <sub>
    本项目为纯前端本地 WebGL + MediaPipe 交互应用，不依赖任何 API Key，亦不会读写你的模型供应商配置。
  </sub>
</p>

## 你可以用它做什么

- **手势魔法聚散**：对着摄像头握拳聚成圣诞树，张开手掌化作旋转星云，左右移动手掌自由控制视角旋转。
- **聚焦珍贵记忆**：伸出指尖捏合或点击卡片，让专属拍立得照片飞到镜头前放大展示；比出食指、左右挥手或直接点击照片即可切换下一张。
- **节日氛围拉满**：剪刀手一键切换「经典红金 / 冰雪银蓝 / 梦幻粉紫 / 翡翠金光」四套主题，我爱你手势（🤟）随时绽放牡丹、菊花、柳枝、双环与棕榈 3D 礼花。
- **定制专属贺卡**：打开右侧「定制圣诞夜」抽屉，自由修改祝福主副标题、上传最多 24 张个人照片、开启内置八音盒或上传本地 BGM。

## 实际效果展示

> **实机渲染**：以下均为浏览器 1440×900 实测截图，包含 3D 粒子树、极光雪山夜空、拍立得照片云、解析式 GPU 烟花与定制抽屉。

<table align="center">
  <tr align="center" style="font-weight: bold; background-color: transparent;">
    <td>🎄 经典红金 · 圣诞树态</td>
    <td>✨ 星云散开 · 记忆浮现</td>
  </tr>
  <tr align="center">
    <td width="50%">
      <img src="readme-image/preview-tree.png" alt="经典红金圣诞树态" style="max-width:100%; border-radius: 8px;" />
    </td>
    <td width="50%">
      <img src="readme-image/preview-scatter.png" alt="星云散开态" style="max-width:100%; border-radius: 8px;" />
    </td>
  </tr>
  <tr align="center" style="font-weight: bold; background-color: transparent;">
    <td>🖼️ 照片聚焦 · 点击/手势切图</td>
    <td>🎆 冰雪银蓝 · 3D 烟花秀</td>
  </tr>
  <tr align="center">
    <td width="50%">
      <img src="readme-image/preview-photo.png" alt="照片聚焦模式" style="max-width:100%; border-radius: 8px;" />
    </td>
    <td width="50%">
      <img src="readme-image/preview-fireworks.png" alt="冰雪银蓝与烟花秀" style="max-width:100%; border-radius: 8px;" />
    </td>
  </tr>
  <tr align="center" style="font-weight: bold; background-color: transparent;">
    <td colspan="2">⚙️ 定制圣诞夜 · 祝福 / 照片 / 音乐 / 主题实时编辑</td>
  </tr>
  <tr align="center">
    <td colspan="2">
      <img src="readme-image/preview-drawer.png" alt="定制圣诞夜抽屉" style="max-width:85%; border-radius: 8px;" />
    </td>
  </tr>
</table>

## 手势与快捷键操作

采用互不冲突的正交手势集与 7 帧滚动多数投票平滑器，大幅降低过渡误触：

| 手势 / 按键 | 动作描述 | 效果 |
| :--- | :--- | :--- |
| ✊ **握拳** | 聚拢手掌 | 聚成 3D 圣诞树 |
| 🖐️ **张开手掌** | 五指自然展开 | 星云散开 / 退出照片聚焦 |
| 👌 **指尖捏合** | 拇指与食指轻捏，其余手指展开 | 聚焦放大照片（再次捏合切下一张） |
| ☝️ **食指 / 挥手** | 竖起食指，或聚焦态左右挥手 | 切换下一张 / 上一张照片 |
| ✌️ **剪刀手** | 食指与中指比 V | 循环切换四套配色主题 |
| 🤟 **我爱你手势** | 拇指 + 食指 + 小指展开 | 开启 / 关闭 3D 烟花秀 |
| ↔️ **手移左右** | 手掌位于画面左侧 / 右侧 | 控制视角向左 / 向右旋转 |

无摄像头或喜欢键盘鼠标操作时，可使用以下快捷键：

- `Space`：切换圣诞树聚散
- `F` / 点击照片：聚焦放大并切换下一张照片（`←` / `→` 前后切换，`Esc` 退出）
- `1` / `2` / `3`：切换配色 / 飘雪开关 / 烟花秀开关
- `M`：播放 / 暂停音乐（内置八音盒或自定义 BGM）
- `H`：隐藏 / 显示全部 UI 面板，进入纯净观赏模式
- 鼠标左键拖拽：自由旋转视角

## 快速开始

### 🌐 在线体验（推荐手机端直接打开）

👉 **https://lntomf.github.io/magical-christmas-tree/**

> 手机浏览器调用摄像头需要 **HTTPS 安全环境**，请直接访问上方在线链接（建议使用系统 **Safari** 或 **Chrome** 打开；若从微信/抖音内打开，请点右上角 `…` 选择“在默认浏览器中打开”）。

### 🤖 AI 一键启动快捷指令（复制发给 AI 即可）

不会敲命令也没关系，直接复制下方指令发给你常用的 AI 工具，即可自动完成拉取、装包与启动：

#### 1. 通用 Agent 一键指令（Codex / Claude Code / WorkBuddy 通用）

直接将下面这段话发送给 **WorkBuddy**、**Codex** 或 **Claude Code**（或其他具备终端执行权限的本地 AI Agent）：

```text
请帮我一键拉取并启动圣诞树项目：
1. 检查本机是否已安装 Git 与 Node.js（18+），如未安装请先提示或协助安装；
2. 在当前合适的工作目录下执行：git clone https://github.com/lntomF/magical-christmas-tree.git 并进入项目目录；
3. 运行 npm install 安装依赖（如果网络较慢，可自动切换 npmmirror 国内镜像重试）；
4. 启动开发服务器：npm run dev（确保监听 0.0.0.0:5173，兼容 localhost 与 127.0.0.1）；
5. 启动成功后，在默认浏览器中帮我打开 http://127.0.0.1:5173/ 并告诉我可以开始体验手势控制、上传照片和自定义祝福了。
```

#### 2. Codex / Claude Code 命令行单行快捷启动

如果你在终端里使用 **Codex CLI** 或 **Claude Code CLI**，直接复制下面任意一行回车即可：

```powershell
# Codex CLI 一键启动
codex "克隆 https://github.com/lntomF/magical-christmas-tree.git，安装依赖并启动 npm run dev（0.0.0.0:5173），完成后用浏览器打开 http://127.0.0.1:5173/"

# Claude Code CLI 一键启动
claude "克隆 https://github.com/lntomF/magical-christmas-tree.git，运行 npm install 并启动 npm run dev，最后打开 http://127.0.0.1:5173/"
```

> **WorkBuddy 用户**：打开 WorkBuddy 对话框，直接粘贴第 1 节的「通用 Agent 一键指令」发送即可，WorkBuddy 会自动在本地执行克隆、装包并拉起网页。

#### 3. 豆包 / DeepSeek 对话一键生成启动脚本提示词

如果你使用的是 **豆包** 或 **DeepSeek** 网页/桌面端对话（无本地终端时），发送下面这段话让它直接为你生成“双击即跑”的一键启动脚本：

```text
我想在我的电脑上运行开源项目 https://github.com/lntomF/magical-christmas-tree.git （基于 Vite + Three.js + MediaPipe 的 3D 手势圣诞树）。
请根据我的系统（Windows 11 / macOS）直接生成一个可直接保存双击运行的一键启动脚本（.bat / .ps1 或 .command）：
1. 自动检测 Git 和 Node.js 环境，没有则给出官方下载指引；
2. 自动克隆仓库（已存在则 git pull 更新）、执行 npm install（附带国内 npmmirror 镜像加速）；
3. 后台启动 npm run dev 并自动用 Chrome/Edge 打开 http://127.0.0.1:5173/；
4. 同时附上一份极简排错清单（如端口占用、Node 版本过低、浏览器摄像头权限开启方法）。
```

> 若你为 **豆包 / DeepSeek** 接入了本地终端插件或 Agent 模式，也可以直接使用第 1 节的「通用 Agent 一键指令」让它全自动执行。

### 环境准备

- [Node.js](https://nodejs.org/) 18+（建议 20 LTS 或更高）
- 现代桌面浏览器（推荐 Chrome / Edge，开启 WebGL 硬件加速）

### 克隆与运行

```powershell
git clone https://github.com/lntomF/magical-christmas-tree.git
cd magical-christmas-tree
npm install
npm run dev
```

启动后在浏览器访问：

```text
http://localhost:5173/
```

> 本项目已配置 `server.host = '0.0.0.0'`，在 Windows 下同时兼容 `localhost` 与 `127.0.0.1` 访问。

### 生产构建

```powershell
npm run build
npm run preview
```

构建产物输出至 `dist/`，可在本地 `npm run preview` 预览或部署到任意静态托管服务（GitHub Pages、Vercel、Cloudflare Pages 等）。

## 隐私与安全边界

- **本地离线识别**：MediaPipe WASM 文件与 `gesture_recognizer.task` 模型均在本地提供，摄像头视频流仅在浏览器内存中实时推理，不会上传至任何服务器。
- **纯本地媒体处理**：上传的照片与 BGM 音频均通过浏览器 `ObjectURL` 在本地解码渲染，刷新即清理，不留存任何个人数据。

## 致谢

本项目在灵感与视觉/交互设计上参考并融合了以下优秀开源项目，在此致以诚挚感谢：

- [Soft1919/gesture-christmas-tree](https://github.com/Soft1919/gesture-christmas-tree) — 细腻的多层松枝粒子树、极光雪山夜空、六角飘雪与礼花设计思路
- [echoezy9527/christmas-tree-generated-by-gemini-3](https://github.com/echoezy9527/christmas-tree-generated-by-gemini-3) — 拍立得记忆照片云、照片聚焦放大、自定义祝福与背景音乐交互创意

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

Star 一下，上传几张属于你的照片，在漫天雪夜与烟花里点亮今年的圣诞树。
