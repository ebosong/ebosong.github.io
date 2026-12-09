import type { LocalizedText } from '../types/schema';

export interface TimelineItem {
  period: string;
  title: LocalizedText;
  place: LocalizedText;
}

export const profile = {
  name: { en: 'Yibo Song', zh: '宋翌博' },
  welcome: { en: 'Welcome to my page.', zh: '欢迎来到我的主页。' },
  role: { en: 'Undergraduate Researcher · Embodied AI', zh: '本科生 · 人工智能与具身智能' },
  affiliation: {
    en: 'Yingcai Honors College, UESTC · B.Eng. in Artificial Intelligence (2024–Present)',
    zh: '电子科技大学 · 英才实验学院 · 人工智能（“成电英才计划”拔尖创新人才实验班，2024 级）',
  },
  description: {
    en: 'I am an undergraduate student in Artificial Intelligence at Yingcai Honors College, University of Electronic Science and Technology of China (GPA 3.99/4.0, Rank 1/61). My research focuses on vision-language navigation (VLN) for quadruped and wheeled robots, robotic manipulation, autonomous driving world models, and full-stack embodied systems from simulation to real-world hardware deployment.',
    zh: '我是电子科技大学英才实验学院 2024 级人工智能专业本科生（专业课均分 92.60，GPA 3.99/4.0，专业排名 1/61）。我的研究聚焦四足与轮式机器人视觉语言导航（VLN）、机械臂操作、自动驾驶世界模型及端到端具身系统，具备无人机、轮式与四足机器人的真机部署与嵌入式开发经验。',
  },
  interests: [
    'Vision-Language Navigation',
    'Robotic Manipulation',
    'End-to-End Autonomous Driving',
    'World Models',
    'Embodied AI Systems',
    'ROS 2 / Embedded',
  ],
  timeline: [
    {
      period: '2024 — NOW',
      title: {
        en: 'B.Eng. in Artificial Intelligence (Yingcai Honors Program)',
        zh: '人工智能（“成电英才计划”拔尖创新人才实验班）',
      },
      place: {
        en: 'Yingcai Honors College, UESTC · GPA 3.99/4.0 · Rank 1/61 · CET-6 591',
        zh: '电子科技大学 · 英才实验学院 · 专业均分 92.60 · GPA 3.99/4.0 · 排名 1/61',
      },
    },
    {
      period: '2026.07 — 2026.10',
      title: {
        en: 'Research · Language-Guided End-to-End Autonomous Driving',
        zh: '科研经历 · 自然语言指令驱动的端到端自动驾驶',
      },
      place: {
        en: 'Closed-loop instruction-following benchmark design & CARLA evaluation',
        zh: '闭环评测基准构建与 CARLA 仿真评测（论文在投）',
      },
    },
    {
      period: '2026.01 — 2026.04',
      title: {
        en: 'Research · Autonomous Driving World Models & Policy Learning',
        zh: '科研经历 · 自动驾驶世界模型与强化学习策略优化',
      },
      place: {
        en: 'Object-relation representation integration & latent-space RL',
        zh: '对象关系表示接入策略学习与稳定性分析（论文在投）',
      },
    },
    {
      period: '2025.12 — 2026.06',
      title: {
        en: 'Research · Active Geo-Localization Target-Belief Navigation',
        zh: '科研经历 · 面向多模态主动地理定位的目标信念导航',
      },
      place: {
        en: 'Target location belief estimation & waypoint navigation execution',
        zh: '目标位置概率分布建模与导航点计算实现（论文在投）',
      },
    },
  ] as TimelineItem[],
  // Optional: host a sanitized public CV PDF (without personal phone number) and set its URL here.
  cvUrl: null as string | null,
};
