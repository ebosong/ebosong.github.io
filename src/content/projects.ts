import type { ProjectItem } from '../types/schema';

export const projects: ProjectItem[] = [
  {
    id: 'harness-multi-robot-cinematography',
    domain: 'vla',
    title: {
      en: 'Fast-Slow Brain Harness Multi-Robot Cinematography System',
      zh: '基于快慢脑 Harness 架构的多机协同智能摄影系统',
    },
    year: '2026',
    tags: ['Multi-Robot', 'Fast-Slow Harness', 'VLM', 'ESP32', 'Visual Servoing', 'National 2nd Prize'],
    tagline: {
      en: 'Turning natural-language filming briefs into structured scripts to coordinate a camera rover, robotic arm, and lighting rigs in closed loop with < 100 ms multi-device synchronization error.',
      zh: '将自然语言拍摄需求转化为结构化脚本，基于快慢脑 Harness 架构协同控制摄影车、机械臂与灯光设备并结合视觉反馈动态修正构图，多设备同步误差 < 100 ms。',
    },
    detailMarkdown: {
      en: `## Award & Highlights
> **National Second Prize** — 2026 National College Embedded Chip & System Design Competition (Chip Application Track)

| Metric / Capability | Outcome |
| --- | --- |
| Multi-device synchronization error | **< 100 ms** across rover, arm & lighting nodes |
| Control paradigm | Dual-rate **Fast-Slow Brain Harness** closed loop |
| End-to-end input | Natural-language shooting brief → structured multi-device execution |

## Motivation
In small-team video production, coordinated camera tracking, robotic arm framing, and synchronized fill-light movement usually require multiple human operators working in tight choreography. Off-the-shelf single-device gimbals lack cross-device coordination, while pure LLM planners operate too slowly to handle real-time subject motion and framing drift.

## Fast-Slow Brain Harness Architecture
To bridge semantic filming intent with deterministic hardware execution, we designed a dual-rate **Fast-Slow Brain Harness** architecture separating semantic planning from reactive visual feedback and real-time node actuation:

\`\`\`text
[Natural-Language Filming Brief]
              │
              ▼
  ┌──────────────────────────┐
  │   Slow Brain (VLM/LLM)   │  → Structured shooting script & shot timeline
  └────────────┬─────────────┘
               ▼
  ┌──────────────────────────┐     Real-time person detection,
  │  Harness Orchestrator    │◄─── tracking & framing error feedback
  │  (Scheduling & Sync)     │     (Fast Visual Loop)
  └───────┬──────────┬───────┘
          │          │  Unified command dispatch + execution state ack
          ▼          ▼
   [ESP32 Nodes: Camera Rover · Robotic Arm · Lighting Units]
\`\`\`

- **Slow Brain (High-Level Semantic Planning):** Parses natural-language filming requests into structured shooting scripts defining shot phases, camera trajectories, framing targets, and lighting cues.
- **Fast Loop (Visual Perception & Reactive Correction):** Runs continuous person detection and tracking to measure framing deviations and inject low-latency composition corrections without waiting for slow re-planning.
- **Harness Orchestrator & Sync Layer:** Coordinates task dispatch across heterogeneous actuators and monitors real-time execution feedback from each ESP32 node to maintain **< 100 ms** cross-device synchronization.

## My Technical Contributions
1. **Multimodal Model to Embedded Hardware Bridge:** Built the protocol translation layer mapping high-level structured scripts from the multimodal model into deterministic ESP32 control packets for the rover, robotic arm, and lighting controllers.
2. **Fast-Slow Brain Harness Implementation:** Architected and implemented the core Harness scheduler uniting high-level shot planning, real-time visual framing feedback, and low-level motion execution into a closed-loop multi-robot pipeline.
3. **Closed-Loop Multi-Device Synchronization:** Implemented task scheduling and execution-state feedback loops so motion phases across all devices stay aligned within 100 ms even under live visual framing adjustments.

## Hardware & Software Stack
- **Control & Embedded:** ESP32 distributed control nodes, camera rover chassis, multi-DOF robotic arm, controllable lighting rigs.
- **AI & Vision:** Multimodal LLM script generation, real-time person detection & tracking, visual framing servoing.`,
      zh: `## 奖项与核心指标
> **全国总决赛二等奖** — 2026 全国大学生嵌入式芯片与系统设计竞赛（芯片应用赛道）

| 核心能力 / 指标 | 实测表现 |
| --- | --- |
| 多设备动作同步误差 | **< 100 毫秒**（摄影车 / 机械臂 / 灯光协同） |
| 系统控制范式 | **快慢脑 Harness** 双频闭环调度架构 |
| 端到端交互方式 | 自然语言拍摄意图 → 结构化脚本 → 多机协同执行 |

## 项目背景
小团队拍摄场景中，运镜跟拍、机位姿态调整与灯光跟随通常高度依赖多人协同配合。单一云台设备缺乏跨设备联动能力，而直接由大模型生成底层控制信号又面临延迟高、难以实时跟踪运动人物的瓶颈。

## 快慢脑 Harness 架构设计
为兼顾高层语义理解与底层实时响应，系统设计了**快慢脑 Harness 架构**，将高层拍摄规划、中频视觉反馈修正与底层硬件协同执行解耦并闭环衔接：

\`\`\`text
[自然语言拍摄需求]
        │
        ▼
┌──────────────────────────┐
│  慢脑：多模态大模型规划   │  → 输出结构化拍摄脚本与分镜时序
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐    实时人物检测、目标跟踪与
│   Harness 协同调度层      │◄── 画面构图误差反馈（快环）
│  (任务编排与状态闭环)     │
└───────┬──────────┬───────┘
        │          │  统一指令下发 + 节点状态回传
        ▼          ▼
  [ESP32 底层控制节点：摄影车 · 机械臂 · 灯光设备]
\`\`\`

- **慢脑规划层：** 将自然语言描述的运镜、构图与布光需求拆解为结构化拍摄脚本，定义各阶段目标与多设备时序约束。
- **快环视觉修正：** 结合实时人物检测与跟踪算法，根据画面中主体偏移持续修正构图与机位姿态，弥补高层规划频率不足。
- **多机协同闭环：** 通过统一任务调度与执行状态反馈机制，实现摄影车、机械臂与灯光节点的紧密同步，多设备动作同步误差控制在 **100 毫秒以内**。

## 个人技术贡献
1. **多模态模型与底层控制对接：** 负责打通高层多模态大模型与底层硬件节点之间的指令链路，将结构化拍摄脚本稳定转换为 ESP32 控制指令。
2. **快慢脑 Harness 架构设计与实现：** 主导设计并实现核心 Harness 调度框架，有机串联高层拍摄规划、实时视觉反馈与底层动作执行。
3. **多设备任务调度与闭环联调：** 构建任务分发与执行状态回传机制，完成多机协同闭环控制与实景拍摄验证。

## 硬件与技术栈
- **硬件与嵌入式：** ESP32 分布式控制节点、电动摄影车、多自由度机械臂、可控灯光模组。
- **算法与软件：** 多模态大模型脚本生成、实时人物检测与跟踪、视觉反馈构图控制、异步任务调度。`,
    },
  },
  {
    id: 'uav-edge-vln-perception',
    domain: 'navigation',
    title: {
      en: 'Real-Time Edge Perception & VLN Reasoning System for UAV Payloads',
      zh: '高性能无人机载荷图像实时智能感知与智能推理系统',
    },
    year: '2025',
    tags: ['UAV', 'VLN', 'Edge Deployment', 'Real-Time Vision', 'Onboard Autonomy', 'National 2nd Prize'],
    tagline: {
      en: 'End-to-end onboard UAV system uniting real-time payload visual perception, natural-language instruction grounding, and vision-language navigation (VLN) for aerial target search.',
      zh: '面向无人机载荷图像的端到端机载智能系统，融合实时视觉识别、语言指令理解与视觉语言导航（VLN），打通机载感知、任务推理与飞行导航闭环。',
    },
    detailMarkdown: {
      en: `## Award & Highlights
> **National Second Prize** — 2025 China Youth Science and Technology Innovation "Open Competition" Challenge (揭榜挂帅擂台赛)

| Subsystem | Scope |
| --- | --- |
| Aerial platform | Custom-integrated UAV payload & onboard edge compute |
| Perception | Edge-deployed real-time visual recognition on live payload imagery |
| Decision & control | Language-grounded target search & Vision-Language Navigation (VLN) |

## Motivation
Aerial inspection and search scenarios demand more than passive video streaming: a UAV must interpret live payload imagery under strict onboard compute and power budgets, understand high-level natural-language task goals, and translate semantic targets directly into safe navigation decisions.

## System Pipeline
The system links onboard hardware sensing, edge visual perception, language-conditioned reasoning, and flight navigation into a single deployable loop:

\`\`\`text
[UAV Optical Payload] ──► [Onboard Edge Vision Model]
                                     │
                                     ▼  Visual observations
[Natural-Language Task] ──► [VLN Reasoning & Decision Module]
                                     │
                                     ▼  Target search / navigation commands
                        [Flight Controller & UAV Actuation]
\`\`\`

- **Onboard Edge Perception:** Deployed visual detection and recognition models directly onto the UAV's onboard compute module to process payload imagery with low latency and reduced reliance on ground links.
- **Vision-Language Navigation (VLN):** Combined live aerial visual observations with natural-language instructions to support semantic target search and step-by-step navigation decision-making.
- **Hardware-Algorithm Co-Integration:** Bridged perception outputs, VLN decisions, and flight platform interfaces to validate full closed-loop execution on real UAV hardware.

## My Technical Contributions
1. **UAV Hardware Integration & Edge Deployment:** Built and integrated the UAV hardware platform, configured onboard sensor/compute interfaces, and deployed visual perception models to the edge device.
2. **VLN Algorithm Implementation:** Developed the later-stage Vision-Language Navigation module connecting onboard visual observations, natural-language instructions, and navigation decisions.
3. **Full-Stack System Bring-Up:** Led hardware-algorithm joint debugging to close the loop from payload image acquisition to autonomous navigation execution.

## Hardware & Software Stack
- **Platform:** Multi-rotor UAV platform, optical imaging payload, onboard edge inference compute.
- **Software & Algorithms:** PyTorch, edge inference deployment, visual recognition, Vision-Language Navigation (VLN) decision pipeline.`,
      zh: `## 奖项与系统亮点
> **国家级二等奖** — 2025 年度中国青年科技创新“揭榜挂帅”擂台赛

| 核心模块 | 技术内容 |
| --- | --- |
| 飞行与硬件平台 | 无人机载荷平台搭建与机载边缘计算集成 |
| 机载视觉感知 | 面向载荷图像的实时视觉识别与边缘端部署 |
| 导航决策闭环 | 融合自然语言指令的目标搜索与视觉语言导航（VLN） |

## 项目背景
无人机在巡检与主动搜索等任务中，不仅需要回传高清载荷图像，更需要在受限的机载算力与功耗条件下完成实时感知、理解自然语言任务意图，并将语义目标直接转化为可靠的飞行导航决策。

## 系统链路与架构
系统将机载载荷采集、边缘视觉识别、语言任务推理与无人机导航执行整合为一体化机载闭环：

\`\`\`text
[无人机光学载荷图像] ──► [机载边缘视觉感知模型]
                                  │
                                  ▼  实时视觉观测
[自然语言任务指令]   ──► [VLN 任务推理与导航决策]
                                  │
                                  ▼  目标搜索与航向指令
                        [飞控接口与无人机执行]
\`\`\`

- **机载实时感知：** 将视觉感知算法直接部署至无人机边缘计算平台，面向载荷图像流进行低延迟目标识别，降低对地面站链路的依赖。
- **视觉语言导航（VLN）：** 融合机载视觉观测与自然语言指令，实现语义理解驱动的目标搜索与导航决策规划。
- **软硬件协同联调：** 打通图像感知、任务推理与底层飞行平台接口，完成真机环境下的端到端闭环验证。

## 个人技术贡献
1. **无人机平台搭建与边缘部署：** 负责无人机硬件平台组装与系统集成，完成视觉感知算法在机载边缘端的优化与部署。
2. **视觉语言导航（VLN）算法实现：** 负责项目后期 VLN 核心算法实现，将机载视觉观测、语言指令解析与导航决策有效衔接。
3. **算法与硬件平台联调：** 负责全链路接口对接与系统联调，确保感知推理与飞行导航在真机平台稳定协同运行。

## 硬件与技术栈
- **硬件平台：** 多旋翼无人机平台、机载光学载荷、边缘端推理计算单元。
- **算法与框架：** PyTorch、边缘视觉部署、实时目标识别、视觉语言导航（VLN）决策流程。`,
    },
  },
  {
    id: 'volcengine-smart-file-cabinet',
    domain: 'vla',
    title: {
      en: 'Edge-Cloud Intelligent Paper Document Management System',
      zh: '基于火山引擎的智能纸质文件管理系统',
    },
    year: '2025',
    tags: ['Edge-Cloud', 'LLM Fine-Tuning', 'IoT Mechatronics', 'Agent & Web UI', 'National 1st Prize'],
    tagline: {
      en: 'Automating physical paper filing with edge capture, fine-tuned cloud semantics, AI agent/web search, and actuated cabinet storage — 96.7% accuracy and ~1 s capture-to-upload latency.',
      zh: '融合边缘图像采集、云端大模型微调语义理解、智能体/网页检索与柜体机电存取联动，实现 96.7% 识别准确率与约 1 秒拍摄上传响应。',
    },
    detailMarkdown: {
      en: `## Award & Highlights
> **National First Prize** — 2025 National College IoT Design Competition

| Metric | Measured Result |
| --- | --- |
| Document content recognition accuracy | **96.7%** |
| Capture-to-upload processing latency | **~1 second** |
| Interaction & actuation | AI Agent + Web UI ↔ Physical motorized cabinet storage/retrieval |

## Motivation
Managing physical paper archives in offices and laboratories remains slow and error-prone: manual sorting, misfiling, and tedious retrieval create significant overhead. We built an end-to-end cyber-physical document system that bridges automated visual cataloging, semantic search, and motorized physical cabinet access.

## Edge-Cloud System Architecture
The platform unites local embedded mechatronics with fine-tuned cloud intelligence in an integrated edge-cloud loop:

\`\`\`text
[Edge Camera & Sensors] ──(~1s)──► [Cloud Fine-Tuned LLM & Semantic Index]
          ▲                                         │
          │ Local actuation                         ▼ Metadata & slot routing
[Cabinet Actuators & Firmware] ◄──── [AI Agent & Web Management Console]
\`\`\`

- **Edge Capture & Mechatronic Control:** Integrates local imaging hardware, slot sensors, and cabinet actuators to automatically guide physical deposit and retrieval.
- **Fine-Tuned Cloud Semantic Engine:** Applies fine-tuned large-model understanding over Volcengine cloud services to extract document content, auto-categorize records, and support natural-language semantic retrieval at **96.7%** accuracy.
- **Agent & Web Interaction:** Lets users search by meaning rather than exact filenames via an interactive web dashboard or AI agent, triggering physical cabinet localization automatically.

## My Technical Contributions
1. **Embedded Electronic Control Development:** Designed and implemented the cabinet electronic control subsystem, integrating sensors, motorized cabinet actuators, and deterministic control firmware.
2. **LLM Fine-Tuning & Edge-Cloud Collaboration:** Led model fine-tuning and built the edge-cloud architecture connecting edge image capture, cloud semantic recognition, and local hardware actuation.
3. **End-to-End Cyber-Physical Integration:** Unified document recognition, structured information management, and physical cabinet storage/retrieval into a responsive ~1-second workflow.

## Hardware & Software Stack
- **Embedded & Mechatronics:** Sensor array, motorized cabinet actuators, embedded control firmware, edge image acquisition module.
- **Cloud & AI:** Volcengine platform, LLM fine-tuning, image recognition & semantic retrieval, AI agent & web interface.`,
      zh: `## 奖项与核心指标
> **全国总决赛一等奖** — 2025 全国大学生物联网设计竞赛

| 核心指标 | 实测表现 |
| --- | --- |
| 文件内容识别准确率 | **96.7%** |
| 拍摄上传处理耗时 | **约 1 秒** |
| 软硬件交互方式 | 智能体 + 网页端语义检索 ↔ 柜体机电存取联动 |

## 项目背景
日常办公与实验室场景中，纸质文件归档繁琐、人工分类易出错、事后查找效率低。系统以“让物理文件像数字文件一样可语义检索”为目标，打通图像识别、大模型语义理解与智能柜体机电执行全链路。

## 边云协同系统架构
系统将本地嵌入式电控与火山引擎云端语义服务深度耦合，构建端到端信息物理闭环：

\`\`\`text
[边缘端图像采集与传感器] ──(约 1s)──► [云端微调大模型与语义索引]
          ▲                                       │
          │ 本地存取控制                           ▼ 分类标签与柜位映射
[柜体执行机构与电控程序] ◄────────── [智能体交互 & 网页管理平台]
\`\`\`

- **边缘采集与电控执行：** 集成边缘端摄像头、状态传感器与柜体执行机构，实现文件放入检测与精准柜位存取联动。
- **云端微调与语义检索：** 基于火山引擎云平台进行大模型微调与边云协同编排，完成文件内容识别、自动归类与自然语言语义检索，识别准确率达 **96.7%**，拍摄上传处理仅需 **约 1 秒**。
- **智能体与网页双入口：** 支持用户通过网页端或智能体直接以自然语言检索目标文件，并同步触发本地柜体存取动作。

## 个人技术贡献
1. **系统电控开发：** 负责柜体电控系统整体开发，集成传感器、柜体执行机构与底层控制程序。
2. **大模型微调与边云协同框架：** 负责大模型微调及边云协同框架设计与实现，高效衔接边缘端图像采集、云端语义识别与本地控制执行。
3. **全流程业务与硬件闭环打通：** 完整打通文件识别、结构化信息管理与物理柜体存取执行流程，保证系统低延迟稳定运行。

## 硬件与技术栈
- **嵌入式与机电：** 传感器阵列、柜体执行机构、嵌入式电控固件、边缘图像采集模块。
- **云端与 AI：** 火山引擎平台、大模型微调、图像识别与语义理解、智能体与网页交互系统。`,
    },
  },
];
