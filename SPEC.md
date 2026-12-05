# Black & Gold Embodied AI (Navigation & VLA) 个人主页 — Codex 可直接交付工程方案

> [!IMPORTANT]
> 本文档是一份**可直接交付给 Codex（或任意编码 Agent）执行的完整工程规格说明书**。它借鉴参考站 [Damián Panes (`dapan.es`)](https://www.dapan.es/) 的双画布 2× 像素渲染、Bayer 抖动光影、可拖拽等距棋盘与 `#rotulo` 渐进阅读体验，同时全面重构为**黑金复古 1-bit 像素美学**、**强制默认英文（支持 EN / 中文切换）**以及**6 套真实具身科研硬件实体 + 各自独立的具身物理动作交互**。

---

## 1. 项目概览与核心设计原则

### 1.1 参考站美学与体验基因保留（源自 `dapan.es` 实测）
为了确保成品具备原站获奖级的视觉辨识度与极简质感，保留以下核心渲染与排版机制：

1. **2× 低分辨率像素双画布渲染**：全屏锁定视口（`overflow: hidden`），底层 `#board-canvas`（仿真网格地面与科研硬件实体）与上层 `#hud-canvas`（浮动标签与引导提示）以 **半分辨率（`Math.floor(vw / 2) × Math.floor(vh / 2)`）** 绘制，再通过 CSS 放大 2 倍并强制 `image-rendering: pixelated`，确保在任意 1x / 2x / 3x 屏幕上都呈现锐利粗粝的复古像素质感。
2. **极简黑金双色 + 有序 Bayer Dithering（抖动光影）**：用 4×4 Bayer 抖动矩阵实现棋盘边缘暗角聚光灯（随相机/光标动态移动）和实体激活时的像素点阵投影/扫描光束，杜绝廉价渐变、毛玻璃或高斯模糊阴影。
3. **可拖拽漫游的等距仿真地面**：网格地面比视口更大，用户按住鼠标/手指拖拽自由平移（带阻尼惯性），底部初始显示像素提示 `Drag to move around`（中文模式下为 `拖动地面探索`），首次拖拽后永久淡出。
4. **沉浸聚焦内容区 `#rotulo` 与阅读器 `#articulo`**：激活某个硬件实体后，其余地面淡入曜石黑，实体执行专属具身动作并停留在视口上方，下方展开 `#rotulo`（像素大标题横向 `clip-path` 擦除 + 正文/列表逐字打字机显影 + 悬停链接时同级其他条目暗淡至 `0.32`）；点击文章或项目详情平滑切入 SPA 长文阅读器 `#articulo`。
5. **无障碍键盘导航与隐藏彩蛋**：保留 `Tab` 呼出的像素边框快捷导航栏 `#piezas`；保留左下角无标签格子的**隐藏暗门彩蛋（Sim2Real Hatch）**。

### 1.2 核心定制升级（区别于原站的三大特色）
- **强制默认英文 + 中英双语切换**：首次打开**强制默认英文（`en`）**，不因浏览器中文系统自动跳中文；右上角提供 `[ EN | 中 ]` 切换按钮，支持零刷新无缝切换。
- **真实科研硬件全家桶（5 大板块 / 6 台硬件 + 1 暗门）**：彻底抛弃国际象棋棋子，换为具身导航与 VLA 实验室的标志性真实硬件——**双目 RGB-D 相机 / Livox 雷达**（About Me）、**GPU 计算节点**（Publications）、**宇树四足狗 + ALOHA/Franka 双臂工作站双硬件联合区**（统一进入 Projects）、**手持遥操手柄 / VR 头显**（Blogs & Notes）、**导航路标 / 航点旗**（Contact），以及左下角 **Sim2Real 仿真暗门**。
- **具身化实体专属交互（核心亮点）**：**严禁沿用国际象棋“点击推倒棋子”的统一动作！** 每个科研硬件必须按照自身的物理特性与研究职责执行专属交互动画与音效——例如**宇树四足狗小跑迈步巡航**、**ALOHA/Franka 双臂下探夹取方块并举起**、**双目/Livox 雷达旋转扫描点云**、**GPU 节点抽出算力刀片并满载点亮 LED**、**VR 头显与遥操手柄浮起投射全息视角**、**航点旗升旗展开并广播到达信标**。退出时各自执行对应的物理复位动作。

### 1.3 严格禁令（Anti-Patterns — Codex 必须避免）
- **禁止**做成普通纵向滚动的卡片式个人主页（主视图必须锁定视口 `100dvh`，无传统顶部导航栏和页脚）。
- **禁止**让硬件实体做“棋子倾倒/扶起”动画或出现 `Lift it to go back` 等国际象棋残余文案。
- **禁止**根据浏览器语言自动默认展示中文（必须强制默认英文 `en`）。
- **禁止**在 Canvas 中出现抗锯齿糊边（尤其是中文像素字，必须执行硬阈值二值化）。
- **禁止**使用霓虹紫/赛博蓝渐变、毛玻璃（`backdrop-filter: blur`）、圆角阴影卡片。
- **禁止**依赖外部无法离线加载的 `.mp3`/`.mp4` 素材（音效全部用 Web Audio API 程序化合成，彩蛋用纯 Canvas 程序化动画实现）。

---

## 2. 黑金视觉设计系统与 1-Bit 抖动管线

### 2.1 色彩 Tokens（CSS Custom Properties & Canvas Constants）

| Token 名称 | Hex 值 | RGB 值 | 用途说明 |
| :--- | :--- | :--- | :--- |
| `--obsidian` | `#0a0a0c` | `10, 10, 12` | 全局底色、暗格地面、面板背景、反色文字、精灵 1px 描边 |
| `--gold` | `#e6c268` | `230, 194, 104` | 主前景鎏金色、亮格地面、正文文字、1-bit 抖动亮像素 |
| `--gold-bright` | `#fae19c` | `250, 225, 156` | 悬停/激活高光、传感器发光点、A\* 导航路径点、LED 峰值 |
| `--gold-mid` | `#b5903d` | `181, 144, 61` | 硬件金属暗面、地面边界坐标刻度、代码注释、次级边框 |
| `--gold-dim` | `#6e5622` | `110, 86, 34` | 禁用态、分割虚线、低优先级元数据（BibTeX 标签等） |
| `--danger-gold` | `#d97736` | `217, 119, 54` | 仅用于 Sim2Real 暗门彩蛋深渊与 GPU 高负载告警灯（极克制使用） |

> [!TIP]
> **黑金高级感秘诀**：主画布严格控制在 **2 色主调（`#0a0a0c` + `#e6c268`）+ 少量高光（`#fae19c`）与暗金结构线（`#b5903d`）**。避免高饱和荧光黄或土豪金渐变，保持精密冷峻的“复古科研示波器 × 黑金实验室”质感。

### 2.2 双画布 2× 像素缩放规格

```css
.viewport-stage {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  overscroll-behavior: none;
  background: var(--obsidian);
  user-select: none;
  touch-action: none;
}

.pixel-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: -moz-crisp-edges;
  image-rendering: pixelated;
}

#hud-canvas {
  pointer-events: none;
}
```

- 逻辑缓冲尺寸计算：`const bufW = Math.max(160, Math.floor(viewportW / 2));`、`const bufH = Math.max(160, Math.floor(viewportH / 2));`
- 坐标换算：所有指针事件坐标除以 `2`（或 `bufW / rect.width`）映射到逻辑像素坐标系。
- 关闭平滑：`ctx.imageSmoothingEnabled = false;`，所有绘制坐标先取整 `Math.round()` / `Math.floor()`。

### 2.3 有序 4×4 Bayer Dithering（抖动算法规范）

在 `src/engine/dither.ts` 中实现标准 4×4 Bayer 阈值矩阵（归一化至 `[0, 1)`）：

```ts
export const BAYER_4X4: readonly number[][] = [
  [0 / 16,  8 / 16,  2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16,  6 / 16],
  [3 / 16, 11 / 16,  1 / 16,  9 / 16],
  [15 / 16, 7 / 16, 13 / 16,  5 / 16],
];
```

抖动应用场景（操作离屏 `ImageData` 或预烘焙 `CanvasPattern` 保持 60 FPS）：
1. **动态径向聚光暗角（Radial Vignette）**：以视口中心向光标轻微偏移（权重 `0.22`）为圆心 `(cx, cy)`，计算像素归一化距离 `d = hypot(x - cx, y - cy) / maxRadius`；当 `d > 0.42` 时，`fade = clamp((d - 0.42) / 0.55, 0, 1)` 与 `BAYER_4X4[y & 3][x & 3]` 比较，若 `fade > threshold` 则置为 `--obsidian`（`#0a0a0c`）。
2. **仿真地面亮格纹理**：采用柔和的高密度 Bayer 抖动或 1px 边缘阶梯，使金色硬件轮廓站在亮格上依然清晰。
3. **激活态特效光束与投影**：用于 LiDAR 扫描扇区、VR 头显全息光锥、激活设备底部的点阵锚定投影。

### 2.4 双语字体与中文像素锐化规范

| 层级 | 英文 (`en`，默认) | 中文 (`zh`) | 字号与行高 | 渲染策略 |
| :--- | :--- | :--- | :--- | :--- |
| Canvas 标签 / HUD / 板块大标题 | `Silkscreen` / `Fusion Pixel 12px` | `Fusion Pixel 12px Proportional`（或 `Cubic 11`） | 逻辑像素 `12px`（2× 后呈 `24px` 像素块） | **硬二值化像素光栅化**：绘制到离屏小画布后遍历 `ImageData`，执行 `alpha >= 115 ? 255 : 0` 并填充纯色 `--gold` 或 `--obsidian`，彻底杜绝中文字体发虚 |
| 板块介绍正文 (`#rotulo .body`) | `Lora`, Georgia, serif | `Noto Serif SC`, `Lora`, serif | 桌面 `20px / 1.65`，移动（`<=700px`）`17px / 1.6` | DOM 渲染，延续 `dapan.es` 像素标题 + 衬线正文的高级反差 |
| 文章阅读器 (`#articulo`) | `Lora`, serif | `Noto Serif SC`, serif | 正文 `18px / 1.7`，`h1: 28px`，`h2: 22px` | 垂直滚动容器，底部留白 `96px`，无 Footer |
| 代码 / BibTeX / 遥测数据 | `JetBrains Mono`, monospace | `JetBrains Mono`, monospace | `0.85em` | 用于代码片段、BibTeX、HUD 坐标 `(x, y)` 与硬件状态徽标 |

> [!NOTE]
> **字体加载**：通过 Google Fonts 加载 `Lora`、`Noto Serif SC`、`JetBrains Mono`、`Silkscreen`；中文像素体支持在 `public/fonts/` 可选内置开源 WOFF2 或自动回退至系统等宽体 + 硬二值化阈值，并在 `document.fonts.ready` 后触发一次 Canvas 文字缓存刷新。

---

## 3. 系统架构与项目目录结构

### 3.1 技术栈选型
- **构建与框架**：`Vite 6` + `React 19` + `TypeScript 5`（`strict: true`）
- **样式**：原生模块化 CSS（`src/styles/*.css`）+ CSS Variables
- **Markdown 解析**：`marked`（渲染中英双语 Blogs & Notes 及项目/论文详情）
- **音效引擎**：原生 Web Audio API（零外部音频文件）
- **部署目标**：纯静态产物（`dist/`），内置 GitHub Actions 自动部署至 **GitHub Pages**。

### 3.2 核心架构解耦设计

> **核心原则**：60 FPS Canvas 引擎运行在纯 TypeScript 类（`LabBoardEngine`）中，**严禁在 `requestAnimationFrame` 内调用 React `setState`**。引擎通过离散回调事件（`entityHovered`、`entityActivated`、`entityReady`、`entityReturned`、`firstPanCompleted`、`hatchEntered`）驱动低频 React UI 覆盖层。

```mermaid
flowchart LR
    User["用户交互 (Mouse / Touch / Keyboard)"] --> Engine["LabBoardEngine (纯 TS 60fps 引擎)"]
    User --> UI["React UI Overlay (低频状态层)"]

    subgraph CanvasLayer["双像素画布渲染层 (Half-Res 2x)"]
        Engine --> BoardC["#board-canvas (仿真网格 / 6 硬件实体 / A* 路径 / Bayer 暗角)"]
        Engine --> HudC["#hud-canvas (实体标签 / 动作提示 / 坐标遥测)"]
        Engine --> EntityFX["EntityChoreography (各硬件专属动作与像素特效)"]
        Engine --> Abyss["SimAbyssRenderer (左下角 Sim2Real 暗门彩蛋)"]
    end

    Engine -- "离散状态回调" --> Store["AppState (activeEntity / route / locale='en' / muted)"]
    UI -- "命令调用 (activateEntity / returnEntity / resetCam)" --> Engine
    Engine --> Audio["SynthAudio (分硬件 Web Audio 音效合成)"]
    Store --> Rotulo["#rotulo (像素标题擦除 + 打字机正文/列表)"]
    Store --> Article["#articulo (SPA 论文/项目/博客阅读器)"]
    Store --> TopHUD["TopRightHUD (EN/中 | SFX | INDEX)"]
    Store --> Piezas["#piezas (Tab / INDEX 5 板块快捷导航栏)"]
    Content["src/content/* (双语 TS 数据 + MD 文章)"] --> Store
```

### 3.3 完整文件目录结构

```text
embodied-portfolio/
├── index.html                        # 字体预加载、默认 lang="en"、曜石黑底防白屏
├── package.json
├── tsconfig.json
├── vite.config.ts                    # 支持 GitHub Pages base 配置
├── .github/
│   └── workflows/
│       └── deploy.yml                # GitHub Pages 自动构建部署
├── public/
│   └── cv-placeholder.pdf            # 占位简历说明或静态占位文件
└── src/
    ├── main.tsx                      # 入口挂载
    ├── App.tsx                       # 顶层状态协调：Engine 桥接、Hash 路由与双语同步
    ├── types/
    │   └── schema.ts                 # 全量强类型接口（EntityId、双语文本、论文、项目、博客）
    ├── styles/
    │   ├── tokens.css                # 黑金色板、字体变量、z-index
    │   ├── global.css                # 视口锁定、pixelated、滚动条、无障碍样式
    │   ├── rotulo.css                # #rotulo 展开面板、clip-path 标题、打字机与悬停暗淡
    │   ├── articulo.css              # #articulo 沉浸式长文阅读器与 <=700px 窄屏适配
    │   └── hud.css                   # 右上角 HUD、#piezas 快捷栏、BibTeX 弹窗
    ├── engine/
    │   ├── constants.ts              # 网格尺寸、瓦片宽高、相机阻尼、5 大板块（6 台硬件）坐标表
    │   ├── isoMath.ts                # 等距投影 gridToScreen / screenToGrid / 命中测试
    │   ├── dither.ts                 # 4x4 Bayer 矩阵、径向暗角、点阵投影与光束绘制
    │   ├── pixelText.ts              # 1-bit 硬二值化中英文像素文字渲染与离屏缓存
    │   ├── sprites.ts                # 6 台真实科研硬件像素精灵（含多阶段动作帧）+ 暗门精灵
    │   ├── entityActions.ts          # 5 组具身动作编排器（含 Projects 双硬件联动：走步+夹取）
    │   ├── pathfinder.ts             # 轻量网格 A* 寻路（悬停时渲染等距导航虚线）
    │   ├── audio.ts                  # Web Audio API 分硬件复古音效合成器
    │   ├── simAbyss.ts               # 左下角 Sim2Real 暗门彩蛋（3D 线框导航通道）
    │   └── LabBoardEngine.ts         # 主循环、相机拖拽惯性、状态机、实体动作调度
    ├── content/
    │   ├── i18n.ts                   # UI 固定文案中英词典（含各硬件专属复位提示语）
    │   ├── profile.ts                # About Me 个人简介、教育与研究主线（双语占位）
    │   ├── publications.ts           # Publications 学术论文与 BibTeX（双语占位）
    │   ├── projects.ts               # Projects 统一项目列表（含 Navigation & VLA 全部项目）
    │   ├── notes.ts                  # Blogs & Notes 文章列表（含双语 Markdown 全文）
    │   └── contact.ts                # Contact 联系方式与学术主页链接
    └── components/
        ├── PixelHeadingCanvas.tsx    # 2x 二值化像素大标题 + clip-path 横向擦除
        ├── TypewriterBlock.tsx       # 逐词/逐字符显影组件（支持点击跳过与 reduced-motion）
        ├── TopRightHUD.tsx           # 极简黑金像素工具条：[EN|中] [SFX] [INDEX]
        ├── KeyboardNavBar.tsx        # #piezas：Tab 聚焦或点击 INDEX 展开的 5 板块快捷栏
        ├── RotuloPanel.tsx           # 实体激活后展开的内容区（适配 5 个核心板块）
        ├── ArticleReader.tsx         # #articulo：论文详情 / 项目详情 / 博客阅读器
        ├── BibtexModal.tsx           # 黑金像素边框 BibTeX 预览与一键复制弹窗
        └── FallbackView.tsx          # 语义化 SEO / 无 JS 降级视图
```

---

## 4. 等距仿真地面与摄像机物理规范

### 4.1 等距网格与坐标投影（`src/engine/isoMath.ts`）
- **仿真网格**：逻辑范围 `col ∈ [-7, 7]`，`row ∈ [-7, 7]`（共 `15 × 15` 格，模拟 MuJoCo / Isaac Lab 仿真标定地面，外缘自然消隐在 Bayer 径向暗角中）。
- **瓦片尺寸（逻辑半分辨率像素）**：`TILE_W = 40`，`TILE_H = 20`（严格 `2:1` 像素等距菱形比例，斜边为完美 2:1 无锯齿阶梯线）。
- **核心投影公式**：

```ts
export function gridToScreen(
  gx: number,
  gy: number,
  camX: number,
  camY: number,
  bufW: number,
  bufH: number
): { x: number; y: number } {
  const isoX = (gx - gy) * (TILE_W / 2);
  const isoY = (gx + gy) * (TILE_H / 2);
  return {
    x: Math.round(bufW / 2 + isoX - camX),
    y: Math.round(bufH / 2 + isoY - camY),
  };
}

export function screenToGrid(
  sx: number,
  sy: number,
  camX: number,
  camY: number,
  bufW: number,
  bufH: number
): { gx: number; gy: number } {
  const rx = sx - bufW / 2 + camX;
  const ry = sy - bufH / 2 + camY;
  const gx = (rx / (TILE_W / 2) + ry / (TILE_H / 2)) / 2;
  const gy = (ry / (TILE_H / 2) - rx / (TILE_W / 2)) / 2;
  return { gx, gy };
}
```

### 4.2 仿真地面细节与 A\* 导航微交互
1. **双色交替棋盘格**：`(Math.floor(gx) + Math.floor(gy)) % 2 === 0` 为亮格（高密度黑金 Bayer 纹理 + 极细边缘），奇数为暗格（`--obsidian`）。
2. **原点与标定刻度**：`(0, 0)` 处绘制极简 3px 十字仿真原点标定记号，外围边界格渲染极克制的 `1px` 像素坐标刻度（如 `X+4`, `Y-3`）。
3. **悬停 A\* 导航轨迹**：当光标悬停在任一科研硬件实体上时，`pathfinder.ts` 计算从中心原点 `(0, 0)`（或上一激活实体位置）到目标实体的网格最短路径，以 `--gold-bright` 渲染带流动虚线动画（marching ants）的 1px 等距导航折线与终点十字标靶。

### 4.3 拖拽、惯性与聚焦镜头
- **拖拽判定**：`pointerdown` 位移超过 `DRAG_THRESHOLD = 6` CSS px 进入 `isDragging = true`；否则 `pointerup` 触发实体点击。
- **惯性阻尼**：松手后速度每帧乘以 `0.88` 滑行直至 `hypot(vx, vy) < 0.08`。
- **弹性钳制**：`camX ∈ [-180, 180]`、`camY ∈ [-110, 110]`，拖出软边界施加 `0.35` 阻力并在松手后平滑回弹。
- **聚焦自动对中**：激活任意硬件实体时，相机在 `380ms` 内用 `easeOutCubic` 将该实体平滑移至视口上方黄金舞台位（桌面 `(bufW * 0.5, bufH * 0.24)`，移动 `(bufW * 0.5, bufH * 0.21)`），同时保存原相机偏移 `(savedCamX, savedCamY)`，待实体复位归位时平滑恢复。

---

## 5. 真实科研硬件全家桶实体设计与具身动作编排（核心）

### 5.1 五大板块硬件实体（含 Projects 双硬件联合区）+ 1 隐藏暗门映射总表

全部 **5 个核心板块**由 **6 台真实科研硬件**承载，其中 **`Projects` 板块将宇树四足狗（Navigation）与 ALOHA/Franka 双臂工作站（VLA）并排放置在同一联合实验区**（共享一块双格鎏金边框地板与同一个 `Projects` 标签），点击两者中任意一台硬件都会**同步触发双硬件联动具身动作，并进入同一个 `Projects` 页面**：

| Entity ID | 真实科研硬件像素实体 | 领域定位 | 网格坐标 `(gx, gy)` | 对应内容板块（EN / 中） | 悬停/点击交互核心动作（非倾倒！） |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `about` | **双目 RGB-D 相机 + Livox 雷达支架** | 感知 / 定位 | `(0, 0)` | `About Me` / `关于我` | 镜头转向 + 发射 360° 鎏金 Bayer 点云扫描环完成身份锁定 |
| `publications` | **多卡 GPU 计算节点机柜** | 算力 / 论文 | `(-3, -1)` | `Publications` / `学术论文` | 前置 GPU 刀片滑轨抽出 + 8 颗负载 LED 瀑布式满载点亮 + 散热像素粒子 |
| `projects` | **双硬件联合实验区：宇树四足狗（Go2）+ ALOHA / Franka 双臂工作站**（水平并排相邻） | 导航 + VLA 项目 | 四足狗 `(1, -2)` & 双臂 `(2, -3)`（中心 `(1.5, -2.5)`） | `Projects` / `科研项目` | **点击任意一台均进入同一 `Projects` 页**：四足狗小跑**迈步走两步** + 雷达扫描，**同步**双臂下探**夹取并举起**金色方块 |
| `notes` | **手持遥操手柄 + VR 头显底座** | 数据采集 / 记录 | `(-2, 2)` | `Blogs & Notes` / `博客与笔记` | VR 头显悬浮抬升 + 双手柄转向握持态 + 向上投射 1-bit 全息点阵阅读光锥 |
| `contact` | **导航路标 / 航点旗信标** | 航点 / 联系 | `(3, 2)` | `Contact` / `联系方式` | 伸缩旗杆升起 + 鎏金航点旗迎风展开飘动 + 底部扩散 `GOAL REACHED` 同心脉冲环 |
| `sim_hatch` | **Sim2Real 仿真地板暗门**（**无文字标签**） | 隐藏彩蛋 | `(-2, 5)` | *(无标签)* | 首次点击铰链掀开露井口；二次点击潜入 3D 线框导航体素深渊 |

> [!NOTE]
> **为什么 `projects` 双硬件放在 `(1, -2)` 与 `(2, -3)`？**
> 代入等距公式 `isoX = (gx - gy) * 20`、`isoY = (gx + gy) * 10`：两者处于**完全相同的屏幕纵坐标（`isoY = -10`）**，水平中心相距 `40` 逻辑像素（放大 2× 后为 `80` CSS 像素），视觉上紧密并排组成一个“双机器人联合实验台”，且绝不会互相遮挡！

### 5.2 像素精灵与联合实验区渲染规格（`src/engine/sprites.ts`）
所有硬件精灵均由纯代码 **ASCII Pixel Map + 轻量程序化像素叠加层** 驱动，零外部图片依赖：
- 画幅规格：单台硬件控制在 `28×36` 至 `34×40` 逻辑像素（2× 缩放后呈现 `56×72` 至 `68×80` CSS 像素），保证双机械臂、四足狗四条腿、GPU 机柜散热栅格等真实科研硬件细节一眼可辨。
- **`projects` 双硬件联合区特殊规格**：
  - 地板渲染：在 `(1, -2)` 与 `(2, -3)` 两格周围绘制一圈连体的 `1px` `--gold-mid` 虚线实验区边界框（悬停时高亮为 `--gold-bright`）。
  - 统一标签与命中：两台硬件共用一个居中悬浮像素标签 `Projects` / `科研项目`；光标悬停在宇树四足狗或 ALOHA/Franka 双臂任意一台的 `hitBox` 上，都会同时触发整个 `projects` 联合区的悬停高亮与 A\* 导航轨迹（指向联合区中心），点击任意一台都进入同一个 `Projects` 页面。
- 调色板字符映射：
  - `.` = 透明
  - `0` = `--obsidian` (`#0a0a0c`) — **强制 1px 黑色外轮廓描边**与暗部阴影，确保金色硬件站在亮格上绝不融边
  - `1` = `--gold` (`#e6c268`) — 硬件主体受光面
  - `2` = `--gold-bright` (`#fae19c`) — 传感器镜头、LED 指示灯、夹爪方块、高光边缘
  - `3` = `--gold-mid` (`#b5903d`) — 金属暗面、散热孔、机械连杆与底座结构
- 每台硬件需定义完整 5 组动作状态帧/参数：
  - `idleFrames`: 2–4 帧低频待机动画
  - `hoverFrames`: 1–2 帧警戒/预备姿态
  - `activateSequence`: 4–6 帧关键动作序列（或关节/位移关键帧）
  - `activeHoldFrames`: 2–4 帧展开内容期间的持续工作循环帧
  - `returnSequence`: 反向或专属复位动作序列

### 5.3 核心交互状态机

```mermaid
stateDiagram-v2
    [*] --> BOARD_IDLE
    BOARD_IDLE --> BOARD_PANNING : pointerdown + move > 6px
    BOARD_PANNING --> BOARD_IDLE : pointerup (inertia settle)
    BOARD_IDLE --> ENTITY_ACTIVATING : click hardware / select via #piezas
    ENTITY_ACTIVATING --> ENTITY_ACTIVE : bespoke action finishes (560ms-680ms)
    ENTITY_ACTIVE --> ARTICLE_READING : click article / project / paper detail
    ARTICLE_READING --> ENTITY_ACTIVE : click Back / popstate
    ENTITY_ACTIVE --> ENTITY_RETURNING : click active hardware / Esc
    ARTICLE_READING --> ENTITY_RETURNING : Esc (if directly closing)
    ENTITY_RETURNING --> BOARD_IDLE : bespoke return finishes (340ms-440ms) + restore camera

    BOARD_IDLE --> HATCH_OPENING : click sim_hatch (closed)
    HATCH_OPENING --> BOARD_IDLE : hatch stays visibly open
    BOARD_IDLE --> ABYSS_DESCENDING : click sim_hatch (already open)
    ABYSS_DESCENDING --> ABYSS_ACTIVE : zoom-into-shaft transition
    ABYSS_ACTIVE --> BOARD_IDLE : click Exit / Esc
```

### 5.4 五大板块具身硬件动作编排明细（`src/engine/entityActions.ts`）

Codex 必须严格按下列物理特性实现各硬件的独立动作编排（取代统一的棋子倾倒）：

1. **`projects` — 双硬件联合实验区（宇树四足狗 Go2 + ALOHA/Franka 双臂工作站）· 同步走步 + 夹取联动**
   - **待机 (`IDLE`)**：
     - 左侧**宇树四足狗**四足站立、躯干每 `900ms` 轻微呼吸起伏 `1px`、背上 Livox Mid-360 雷达顶灯慢闪；
     - 右侧**ALOHA/Franka 双臂工作站**双 6-DoF 机械臂悬停在实验桌上方，桌面中央放置一枚 `4×4` 鎏金像素目标方块，夹爪指示灯慢闪。
   - **悬停 (`HOVER`)**：光标移到两台设备任意一台上，两台同步进入就绪态——四足狗抬头亮起摄像头、双臂平行夹爪同步张开 `+2px` 并锁定桌面方块，地面亮起 A\* 导航虚线与双格实验区高亮边框。
   - **激活 (`ENTITY_ACTIVATING`, `700ms`，双机错峰协同演出)**：
     - 相机居中对准双硬件联合中心 `(1.5, -2.5)`，其余地面淡出至 `--obsidian`。
     - **左侧宇树四足狗（`0–620ms`）**：执行 **2 步对角小跑步态（Trot Gait：`FL+RR` → `FR+RL` × 2 步）**，沿前向小幅移动 `(+8px, +4px)`，每次落脚在爪下生成 2–3 颗 `1px` 鎏金微尘粒子；走完后进入**半蹲警戒扫描姿态**并扫出 1-bit 雷达扇弧。
     - **右侧 ALOHA/Franka 双臂（延迟 `80ms` 启动，`80–700ms`）**：双臂协同下探至目标方块两侧 → 平行夹爪干脆闭合夹紧（闪现 2px 抓取十字星光 `GRASP OK`）→ 平稳将金色方块垂直举升 `8px` 悬停展示。
     - 动画结束后下方展开**同一个 `Projects` 内容面板**（默认展示全部项目，支持顶部分类筛选）。
   - **展开保持 (`ENTITY_ACTIVE`)**：左侧四足狗保持半蹲呼吸 + 每 `1.4s` 周期雷达扫弧；右侧双臂稳定举持方块并伴随 `1px` 策略微调颤动；双机上方居中显示 `Park lab units to go back` / `点击设备复位返回`。
   - **复位 (`ENTITY_RETURNING`, `440ms`)**：点击两台硬件任意一台或按 `Esc`，双机同步复位——四足狗站起倒退小跑 2 步回原格，同时双臂平稳放下方块回桌面、张开夹爪并回缩至待机位；地面淡入恢复。

2. **`about` — 双目 RGB-D 相机 + Livox 雷达支架 · 空间点云扫描**
   - **待机 (`IDLE`)**：三脚架上安装 RealSense 风格长条双目模组与圆柱形 Livox 激光雷达，镜头每隔 `2s` 划过 `1px` 高光反光。
   - **悬停 (`HOVER`)**：双目镜头同时点亮 `--gold-bright`，前方投射短距视锥虚线。
   - **激活 (`ENTITY_ACTIVATING`, `580ms`)**：
     - 传感器云台左右轻微摆动校准，从雷达顶盖向外扩散一圈 **4×4 Bayer 抖动同心扫描波** 与稀疏鎏金 3D 点云散点，同时其余地面暗化。
   - **展开保持 (`ENTITY_ACTIVE`)**：周围漂浮 6–8 颗缓慢闪烁的 1px 标定点云粒子，镜头保持聚焦脉冲；上方提示 `Stop scan to go back` / `停止扫描返回`。
   - **复位 (`ENTITY_RETURNING`, `360ms`)**：点云粒子收拢回镜头中心，云台回正待机。

3. **`publications` — 多卡 GPU 计算节点机柜 · 刀片抽出与满载点亮**
   - **待机 (`IDLE`)**：等距 4U 多卡 GPU 服务器机箱，前板带有散热栅格与 4 颗慢速轮巡的暗金/亮金状态 LED。
   - **悬停 (`HOVER`)**：机箱 LED 切换为快速流水灯，风扇格栅帧率加快。
   - **激活 (`ENTITY_ACTIVATING`, `620ms`)**：
     - `0–260ms`：前置 GPU 计算刀片沿等距导轨向前平滑抽出 `4px`，露出内部整齐排列的 GPU 阵列与发亮金边。
     - `260–620ms`：8 颗 GPU 负载 LED 呈训练 Epoch 瀑布式逐颗拉满亮起，排气口飘出极克制的 `1px` 上升像素热浪粒子。
   - **展开保持 (`ENTITY_ACTIVE`)**：刀片保持抽出，LED 柱按 GPU 利用率随机律动；上方提示 `Dock compute node to go back` / `推回节点返回`。
   - **复位 (`ENTITY_RETURNING`, `380ms`)**：LED 逐级熄灭降频，刀片“咔哒”推回机箱导轨闭合。

4. **`notes` — 手持遥操手柄 + VR 头显底座 · 全息第一人称启动**
   - **待机 (`IDLE`)**：像素风 VR 头显稳放于展台，两侧对称摆放一对 6-DoF 遥操追踪手柄，头显前屏微弱呼吸灯。
   - **悬停 (`HOVER`)**：头显前屏亮起 2px 横向波形，双遥操手柄轻微上浮 `1px`。
   - **激活 (`ENTITY_ACTIVATING`, `600ms`)**：
     - VR 头显平稳上浮 `4px`，双手柄同步倾转进入活跃遥操握持姿态；头显前方/上方投射出一束呈扇形展开的 **1-bit Bayer 抖动全息阅读光锥** 与右上角极小 `REC` 闪点。
   - **展开保持 (`ENTITY_ACTIVE`)**：头显悬浮缓动 + 全息光锥内部极细扫描线缓缓上滚；上方提示 `Exit VR POV to go back` / `摘下头显返回`。
   - **复位 (`ENTITY_RETURNING`, `360ms`)**：全息光锥向下坍缩关闭，头显与手柄平稳落回底座。

5. **`contact` — 导航路标 / 航点旗信标 · 升旗展开与到达脉冲**
   - **待机 (`IDLE`)**：等距测绘底座配折叠状态的短杆与小旗，地面环绕微弱虚线目标环。
   - **悬停 (`HOVER`)**：地面 `GOAL` 十字准星外扩 `2px` 亮起。
   - **激活 (`ENTITY_ACTIVATING`, `560ms`)**：
     - 伸缩旗杆垂直向上拉升 `+5px`，鎏金航点旗“啪”地展开进入 3 帧迎风飘动动画，同时底座向四周发射 2 圈等距菱形 `GOAL REACHED` 鎏金像素脉冲环。
   - **展开保持 (`ENTITY_ACTIVE`)**：航点旗持续柔和飘动，顶端信标每 `1.2s` 发出一次短促电波弧；上方提示 `Clear waypoint to go back` / `收回航点返回`。
   - **复位 (`ENTITY_RETURNING`, `340ms`)**：旗帜收拢、伸缩杆回缩归位。

---

## 6. 内容面板 (`#rotulo`)、阅读器 (`#articulo`) 与学术功能规范

### 6.1 `#rotulo` 动效与排版细节
- **触发时机**：当激活硬件的 `ENTITY_ACTIVATING` 动作完成瞬间（`ENTITY_ACTIVE`）自动展开；位于激活硬件正下方，水平居中，最大宽度 `min(680px, 90vw)`，超长内容仅在面板内部垂直滚动。
- **像素大标题 (`PixelHeadingCanvas`)**：将当前板块标题渲染为 2× 硬二值化像素 Canvas，`clip-path: inset(0 100% 0 0)` 在 `360ms steps(24)` 内横向擦除展开。
- **打字机渐显 (`TypewriterBlock`)**：正文与条目以 `18ms/step` 逐块显影并节流播放键盘微响；点击面板任意位置或处于 `prefers-reduced-motion: reduce` 时立即全显并解锁全部链接。
- **链接聚光悬停**：悬停任意链接/论文/项目条目时，同级兄弟项降暗至 `opacity: 0.32`（`transition: opacity 180ms ease`）。
- **返回方式**：点击上方处于工作态的硬件实体、点击提示文字、或按 `Escape`，均触发该硬件专属复位动画并返回仿真地面。

### 6.2 五大内容板块结构（5 个实体区域入口 + 1 暗门）

1. **`about`（`About Me` / `关于我` — 双目 RGB-D + Livox 雷达）**
   - 简明第一人称学术简介（院校、实验室、研究聚焦 Embodied Navigation 与 VLA Models）。
   - 研究关键词像素徽章：`Vision-Language Navigation`、`VLA`、`3D Scene Graph`、`Sim2Real`、`Mobile Manipulation`。
   - 紧凑教育/实习经历时间线 + 底部快捷动作：`Download CV (PDF)`、`View Publications →`。

2. **`publications`（`Publications` / `学术论文` — GPU 计算节点）**
   - 顶部极简筛选像素标签：`All` | `Navigation` | `VLA`。
   - 每篇论文展示：标题（点击可在 `#articulo` 中阅读摘要/TL;DR/核心方法详解）、作者列表（本人姓名用 `--gold-bright` 加粗下划线高亮）、会议年份像素标签（如 `[CVPR 2026]`、`[RSS 2025]`、`[CoRL 2025]`）、行内操作：`arXiv` · `Project` · `Code` · `BibTeX`（一键弹窗复制并提示 `Copied!` / `已复制`）。

3. **`projects`（`Projects` / `科研项目` — 宇树四足狗 + ALOHA/Franka 双臂联合区）**
   - 统一合并为一个 `Projects` 页面（点击宇树四足狗或双臂工作站均进入此页面），默认展示全部具身智能项目（同时涵盖 Navigation 与 VLA 方向）。
   - 面板顶部提供像素筛选标签 `[ All | Navigation | VLA ]` 方便按细分方向过滤。
   - 点击任意项目条目可进入 `#articulo` 详情页，项目配图/GIF 默认施加黑金复古滤镜（`filter: grayscale(1) sepia(0.55) hue-rotate(8deg) saturate(1.8) contrast(1.08)`），点击图片或右上角 `[ RAW COLOR ]` 按钮可切换原彩。

4. **`notes`（`Blogs & Notes` / `博客与笔记` — 手持遥操手柄 + VR 头显）**
   - 论文精读、遥操数据采集笔记、Sim2Real 复现踩坑记录与个人随笔列表（带日期与预计阅读分钟数）。
   - 点击条目通过 Hash 路由跳转并滑入 `#articulo` 全屏沉浸阅读。

5. **`contact`（`Contact` / `联系方式` — 导航路标 / 航点旗）**
   - 一句简洁真诚的交流邀请（欢迎交流 Embodied Navigation / VLA 研究、合作与实习机会）。
   - 链接列表：Email（点击直接复制到剪贴板）、Google Scholar、GitHub、X (Twitter)、Zhihu / ORCID。

6. **`sim_hatch`（隐藏彩蛋 — 左下角 Sim2Real 仿真地板暗门）**
   - 位于网格 `(-2, 5)`，无悬停文字标签。
   - 首次点击掀开铰链盖板露井口；再次点击钻入井口，进入全屏程序化 2× 像素 Canvas 场景 `SimAbyssRenderer`：以黑金 Bayer 抖动 3D 透视线框渲染一条持续巡航的机器人导航体素走廊，漂浮 `OBS_RGB` / `LIDAR_PTS` / `VLA_ACT[dx,dy,grip]` 遥测流，鼠标可微调巡航视角；按 `Esc` 或点击左上角 `[ RETURN TO LAB ]` 返回（暗门保持掀开状态）。

### 6.3 `#articulo` 沉浸式阅读器规范
- 居中单栏最大宽度 `680px`，顶部提供黑金反色像素按钮 `← Back` / `← 返回`。
- 完整支持 Markdown 标题、引用块（`3px solid var(--gold)` 左边框）、代码框（`JetBrains Mono` + `1px solid var(--gold-dim)`）、列表、表格、配图（支持黑金/原彩切换）。
- 底部保留 `96px` 留白，无多余 Footer。

---

## 7. 强制默认英文与双语切换架构（`EN / 中文`）

### 7.1 默认语言与静态路由规范
- **强制默认英文（Hard Requirement）**：
  - `<html lang="en">` 为初始文档语言。
  - **禁止读取 `navigator.language` 自动切中文**。
  - 语言解析严格遵循以下优先级：
    1. URL Hash 显式指定的语言前缀（如 `#/zh/publications` → `'zh'`，`#/en/about` → `'en'`）
    2. 用户此前手动点击切换后写入的 `localStorage.getItem('embodied_lang')`（仅接受 `'en' | 'zh'`）
    3. 默认兜底：**强制 `'en'`**。
- **GitHub Pages 零 404 静态路由**：采用 Hash 语义路由（`#/en/`、`#/en/about`、`#/en/publications`、`#/en/projects`、`#/en/projects/:id`、`#/en/notes/:slug`、`#/en/contact`、`#/zh/...`），任意路径直接刷新均不报 404。

### 7.2 实时无缝切换与右上角极简 HUD
右上角固定三个像素边框微按钮（`TopRightHUD.tsx`）：
- `[ EN | 中 ]`：当前语言高亮反色；点击即时切换并持久化到 `localStorage`，**不重置相机位置、不中断当前激活硬件的动作状态、不关闭正在阅读的文章**，同步更新 Canvas 标签、硬件复位提示语、`#rotulo` / `#articulo` 文案与 `document.title`。
- `[ SFX: ON / OFF ]`：音效静音开关，持久化到 `localStorage`。
- `[ INDEX ]`：展开/收起左上角 `#piezas` 快捷导航栏（方便导师/访客一键直达任意模块）。

### 7.3 核心 TypeScript Schema（`src/types/schema.ts`）

```ts
export type Locale = 'en' | 'zh';

export interface LocalizedText {
  en: string;
  zh: string;
}

export type EntityId =
  | 'about'
  | 'publications'
  | 'projects'
  | 'notes'
  | 'contact';

export type EnginePhase =
  | 'BOARD_IDLE'
  | 'BOARD_PANNING'
  | 'ENTITY_ACTIVATING'
  | 'ENTITY_ACTIVE'
  | 'ENTITY_RETURNING'
  | 'HATCH_OPENING'
  | 'ABYSS_DESCENDING'
  | 'ABYSS_ACTIVE';

export interface PublicationItem {
  id: string;
  title: LocalizedText;
  authors: string[];
  highlightAuthor: string;
  venue: string;
  year: number;
  category: 'navigation' | 'vla';
  tldr: LocalizedText;
  abstract: LocalizedText;
  detailMarkdown?: LocalizedText;
  links: {
    arxiv?: string;
    project?: string;
    code?: string;
    pdf?: string;
  };
  bibtex: string;
}

export interface ProjectItem {
  id: string;
  domain: 'navigation' | 'vla';
  title: LocalizedText;
  tagline: LocalizedText;
  year: string;
  tags: string[];
  repoUrl?: string;
  demoUrl?: string;
  detailMarkdown: LocalizedText;
}

export interface NoteArticle {
  slug: string;
  title: LocalizedText;
  date: string;
  readMinutes: number;
  tags: string[];
  summary: LocalizedText;
  contentMarkdown: LocalizedText;
}
```

---

## 8. 程序化 Web Audio 分硬件音效引擎（`src/engine/audio.ts`）

全程使用原生 `AudioContext` 合成，零外部音频资源，每台硬件匹配专属物理声效：

| 方法名 | 触发时机 | 合成参数设计 |
| :--- | :--- | :--- |
| `unlock()` | 首次 `pointerdown` / `keydown` | 初始化或 `resume()` `AudioContext` |
| `playHover()` | 光标移入硬件实体 | `triangle` 波 `680Hz -> 820Hz`，`26ms`，极轻增益 `0.03` |
| `playProjectsDuoActivate()` | 点击 Projects 联合区（宇树四足狗 + 双臂） | 错峰叠加调用 `playQuadrupedTrot()`（`t=0ms`）与 `playArmGrasp()`（`t=120ms`，增益微降 20% 防削波），听感层次分明 |
| `playQuadrupedTrot()` | 宇树四足狗走两步子音效 | 4 声错拍短促低通噪声 + `130Hz` 脉冲（间隔 `110ms`），模拟 4 爪轻踏仿真地面 |
| `playArmGrasp()` | ALOHA/Franka 双臂夹取子音效 | `sawtooth` 低通伺服滑音 `210Hz -> 310Hz`（`180ms`）+ 末端清脆金属卡扣 `920Hz`（`25ms`） |
| `playArmRelease()` | Projects 联合区复位子音效 | 反转释放卡扣 `740Hz -> 420Hz` + 轻步退回微响 |
| `playSensorScan()` | 双目 RGB-D / Livox 扫描 | 光学快门短脉冲 + 带通扫频雷达 Ping `520Hz -> 1280Hz`（`260ms`） |
| `playGpuSpinUp()` | GPU 节点刀片抽出点亮 | 导轨金属滑动咔哒声 + 低频风扇涡轮爬升 `95Hz -> 240Hz`（`340ms`） |
| `playVrBoot()` | VR 头显与遥操启动 | 双音阶复古全息开机和弦 `440Hz -> 660Hz` + 轻微触觉震动脉冲 |
| `playWaypointReach()` | 航点旗升起与信标广播 | 旗杆升起短滑音 + 双连“航点到达”清脆电子音 `784Hz -> 1046Hz` |
| `playStandbyReturn()` | 通用硬件复位归位 | 柔和下行确认音 `340Hz -> 200Hz`（`100ms`） |
| `playTypeTick()` | `#rotulo` 打字机（节流 `>=45ms`） | 带通短噪声脉冲（`2200Hz`, `Q=4`, `12ms`, 增益 `0.022`） |
| `playHatchOpen()` / `playAbyssEnter()` | 暗门掀开 / 潜入深渊 | 低频方波门轴声 / 谐振下潜扫频 `110Hz -> 55Hz` |

---

## 9. 无障碍、响应式与降级策略

1. **全键盘操作**：
   - `Tab` 唤出左上角 `#piezas` 像素快捷栏（展示 5 个核心板块按钮：`About Me`、`Publications`、`Projects`、`Blogs & Notes`、`Contact`），`Enter` / `Space` 直接触发镜头飞跃与硬件激活。
   - `Escape` 逐级退出（BibTeX 弹窗 → 文章阅读器 → 硬件复位归位 → 退出 Sim2Real 彩蛋）。
   - 方向键 `ArrowUp/Down/Left/Right` 可在地面空闲态微调平移视角。
2. **移动端适配（`<= 700px`）**：
   - 完整支持单指触控平移地面与点击硬件，锁定页面橡皮筋回弹；硬件点击命中半径扩大 `+6` 逻辑像素。
   - 硬件激活后停靠视口上方 `21%`，下方 `75%` 流畅滚动 `#rotulo`；进入 `#articulo` 时全屏展示阅读内容与顶部像素 `← Back` / `← 返回` 按钮。
3. **动态减弱 (`prefers-reduced-motion: reduce`)**：
   - 跳过多帧位移/打字机等待，直接切换至目标硬件的激活静态帧并立即展示 `#rotulo` 内容。
4. **语义降级 (`FallbackView.tsx` + `<noscript>`)**：
   - 保留语义完整且对 SEO 友好的结构化 HTML 内容，在无 JS 环境下自动呈现干净的黑金学术简历页面。

---

## 10. 初始双语占位数据规划（方便后续 5 分钟替换真实信息）

所有个人资料严格集中在 `src/content/` 目录下，每条占位数据标注 `// [REPLACE WITH YOUR INFO]`：
- **About Me (`profile.ts`)**：`Alex Chen / 陈明远`（占位名），Embodied AI Student，聚焦 `Embodied Navigation & Vision-Language-Action (VLA) Models`。
- **Publications (`publications.ts`，3 篇逼真占位论文)**：
  1. *GeoVLA: Grounding Vision-Language-Action Policies with 3D Metric-Semantic Maps for Long-Horizon Navigation* (`CVPR 2026`, `navigation`)
  2. *NavChunk: Action-Chunked Hierarchical Diffusion for Zero-Shot Vision-Language Navigation* (`RSS 2025`, `navigation`)
  3. *DexALOHA-Flow: Fast Vision-Language-Action Adaptation for Bimanual Manipulation* (`CoRL 2025`, `vla`)
- **Projects (`projects.ts`，Navigation 2 项 + VLA 2 项)**：
  - Navigation：`Go2-VLN-Stack`（基于宇树四足狗与 Livox 雷达的开放词汇室内导航栈）、`MetricSG-Nav`（实时 3D 场景图导航框架）
  - VLA：`MiniALOHA-VLA`（面向双臂工作站的轻量级 VLA 微调与遥操采集套件）、`Sim2Real-GraspBench`（Franka 仿真到真机操作评测基准）
- **Blogs & Notes (`notes.ts`，2 篇完整双语 Markdown 笔记)**：
  1. *Deploying Vision-Language Navigation on Unitree Go2 with Livox Mid-360* / *在宇树 Go2 与 Livox Mid-360 上部署视觉语言导航实战*
  2. *Notes on Bimanual Teleoperation Data Quality for VLA Training* / *面向 VLA 训练的双臂遥操数据采集质量笔记*

---

## 11. Codex 分阶段执行路线与验收清单

### 11.1 推荐开发里程碑（按序构建验证）
1. **Milestone 1 — 工程骨架、强制英文默认与双语基础设施**：初始化 Vite + React + TS、黑金 CSS Tokens、字体加载、Hash 路由与严格默认 `en` 语言逻辑、双语占位内容文件。
2. **Milestone 2 — 双画布等距仿真地面与 Bayer 抖动管线**：实现 `isoMath.ts`、`dither.ts`、`pixelText.ts`（含中文硬二值化）、拖拽阻尼、边界回弹与动态径向暗角。
3. **Milestone 3 — 6 台科研硬件精灵、A\* 路径与 5 组具身专属动作状态机**：完成 `sprites.ts` 与 `entityActions.ts`，实现 `Projects` 双硬件联动（四足狗走两步 + 双臂夹取方块同屏同步触发与复位），以及双目/Livox 点云扫描、GPU 刀片抽出、VR 全息启动、航点旗升旗及各自复位动作。
4. **Milestone 4 — `#rotulo`、统一 `Projects` 筛选与 `#articulo` 阅读器**：完成像素大标题擦除、`TypewriterBlock`、论文筛选与 BibTeX 弹窗、统一 `Projects` 页（`[ All | Navigation | VLA ]` 筛选）、双语 Markdown 阅读器与图片黑金/原彩切换。
5. **Milestone 5 — 分硬件 Web Audio 音效与 Sim2Real 暗门彩蛋**：完成 `audio.ts` 全部专属合成音效、`simAbyss.ts` 3D 线框导航通道彩蛋、右上角 HUD 与 `#piezas` 快捷栏。
6. **Milestone 6 — 响应式测试、类型/构建检查与部署配置**：核对 `1440×900` 与 `390×844` 布局，执行 `tsc --noEmit` 与 `npm run build` 零错误，补全 GitHub Actions `deploy.yml` 与 `README.md`。

### 11.2 最终验收 Checklist
- [ ] **强制默认英文**：首次无缓存打开（即使中文浏览器）必须展示英文界面；点击 `[EN | 中]` 可在任意页面状态无缝切换中英且不丢视角/当前激活态。
- [ ] **2× 像素锐度与黑金纯净度**：双 Canvas 无模糊抗锯齿，中文像素字经硬二值化锐利清晰；严格遵守黑金配色系统。
- [ ] **5 组真实科研硬件具身交互（含 Projects 双机联动）**：
  - [ ] `Projects` 双硬件联合区（宇树四足狗 + ALOHA/Franka 双臂工作站并排放置）：点击任意一台均进入同一个 `Projects` 页面，且双机联动演出——四足狗迈步走两步并雷达扫描、双臂同步下探夹取并举起方块，返回时同步退步 + 放下松爪；
  - [ ] 双目 RGB-D + Livox 雷达（`About Me`）：点击后发射 Bayer 点云扫描波，返回时收拢；
  - [ ] GPU 计算节点（`Publications`）：点击后抽出刀片并满载点亮 LED，返回时推回机箱；
  - [ ] 手持遥操手柄 + VR 头显（`Blogs & Notes`）：点击后悬浮投射全息光锥，返回时落回底座；
  - [ ] 导航路标 / 航点旗（`Contact`）：点击后旗杆升起、旗帜展开飘动并发出到达脉冲，返回时收拢。
- [ ] **无国际象棋残余**：全站无“棋子倒下/扶起”动画或 `Lift it` 等无关文案。
- [ ] **完整内容与学术功能**：`About Me`、`Publications`（含 BibTeX 复制）、统一 `Projects`（含 `All / Navigation / VLA` 筛选）、`Blogs & Notes`（Markdown 阅读）、`Contact`、`Sim2Real 暗门` 全部可用。
- [ ] **构建就绪**：`npm run typecheck` 与 `npm run build` 零报错。

