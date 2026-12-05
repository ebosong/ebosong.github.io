# 黑金像素具身智能个人主页

基于根目录 `SPEC.md` 实现的 Vite 6 + React 19 + TypeScript 5 静态网站。首页是可拖拽的等距实验室；5 个板块由 6 台科研硬件承载。首次访问固定英文，右上角可无刷新切换中文。

## 本地运行

需要 Node.js 22 或更新版本。

```bash
npm install
npm run dev
```

打开终端给出的本地地址。检查与打包：

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

浏览器测试在 Windows 上优先使用已安装的 Edge。其他环境先执行 `npx playwright install chromium`，或通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定 Chromium 路径。

## 只编辑 `src/content/` 替换真实内容

所有个人数据都集中在这里，示例处带有 `// [REPLACE WITH YOUR INFO]`：

- `profile.ts`：姓名、身份、院校、简介、研究关键词、教育/实习时间线、`cvUrl`。替换后将 `exampleContent` 改为 `false`，隐藏示例提示。默认 CV 是程序生成且标注示例的有效 PDF；将 `cvUrl` 设为真实 PDF 地址，或内嵌 `data:application/pdf;base64,...`，即可更换简历。
- `publications.ts`：论文标题、作者、本人高亮姓名、会议、年份、`navigation` / `vla` 分类、摘要、Markdown 详情、链接和 BibTeX。不存在的链接直接省略，不会显示空按钮。当前三篇论文均为虚构占位，不能作为真实发表记录引用。
- `projects.ts`：统一 Projects 页的四个示例项目。`domain` 控制筛选；`id` 决定详情 URL；可填 `repoUrl`、`demoUrl` 和中英 `detailMarkdown`。
- `notes.ts`：博客的 `slug`、日期、阅读时长、标签及中英 Markdown 全文。新增文章时复制一条对象并使用唯一 slug 即可。
- `contact.ts`：邮箱、交流邀请、个人主页链接。现有社交链接指向平台首页，需要换成自己的账号。
- `i18n.ts`：板块名、界面文案及各设备的返回提示。

双语字段统一使用 `{ en: 'English', zh: '中文' }`，请同时填写。Markdown 支持标题、列表、代码、引用、表格和图片，并经过 HTML 清理。需要保持完全自包含时，配图可在内容中使用内嵌 `data:image/png;base64,...`；阅读器支持点击图片或按钮切换黑金滤镜/原色。默认页面没有外部图片、音频或视频依赖，字体随打包产物本地提供，中文使用系统字体加 Canvas 硬阈值处理。

修改后重新构建，网页标题、SEO 描述及无 JavaScript 的简历降级内容会自动从这些数据生成，无需另外改 `index.html`。

## 交互

- 拖动地面探索；移动端支持单指拖动，超出视口的硬件可通过漫游或 INDEX 访问。方向键也可移动，左下角准星按钮重置视角。
- 点击双目相机扫描、GPU 抽出刀片、VR 悬浮投影或航点旗升旗，打开对应板块。
- 点击四足狗或双臂工作站，都会进入同一个 Projects 页，同时触发两步小跑与夹取举升。点击任一活动设备、返回提示或按 Esc，执行退步与放下松爪。
- Tab 或 INDEX 打开五板块导航，Enter/Space 确认。Esc 依次关闭弹窗、阅读器、硬件或彩蛋。
- 左下方无标签地板暗门：第一次点击打开，第二次进入 Sim2Real 体素走廊；Esc 或 RETURN TO LAB 返回。
- EN/中 切换保留视角、当前设备、筛选与当前文章。优先级为 URL 显式语言 → 手动保存的语言 → 英文；从不读取浏览器语言。SFX 及已完成拖拽提示也会保存。
- 尊重系统“减少动态效果”；音效首次交互后解锁，全部由 Web Audio 合成。

## GitHub Pages

将项目推送到仓库的 `main` 分支，在 **Settings → Pages → Source** 选择 **GitHub Actions**。自带 `.github/workflows/deploy.yml` 会安装依赖、检查类型、构建并发布 `dist/`。

默认 `base: './'` 同时兼容用户主页和仓库子路径。需要固定前缀时设置构建环境变量 `VITE_BASE_PATH=/repo-name/`。路由使用 `#/en/projects/id` 形式，直接刷新详情不会触发静态服务器 404。

## 实现与验收

六个 Milestone 按 SPEC 顺序完成：工程和双语 → 双画布/Bayer/相机 → 硬件与联动状态机 → 内容与阅读器 → 合成音效/彩蛋 → 响应式、测试和部署配置。

`src/engine/LabBoardEngine.ts` 管理独立 Canvas 主循环，通过离散事件通知 React，帧循环不调用 React 状态更新。`entityActions.ts` 定义各动作时序；`sprites.ts` 使用 ASCII 精灵与整数关节绘制；`pixelText.ts` 对文字执行 `alpha >= 115` 的二值化。相机与像素坐标不依赖 devicePixelRatio，画布始终为视口一半分辨率。

`tests/portfolio.spec.ts` 覆盖中文浏览器默认英文、双机入口、滤镜与分类、阅读路由、复制、暗门、键盘、减少动态效果及 1440×900 / 390×844 布局。运行测试会在 `test-results/` 生成截图和失败追踪，该目录不进入版本控制。

本站仓库为 `ebosong/ebosong.github.io`，GitHub Pages 地址为 https://ebosong.github.io/ 。后续修改 `src/content/` 并推送到 `main`，GitHub Actions 会自动重新构建并更新网站。
