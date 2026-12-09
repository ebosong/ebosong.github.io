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
    en: 'I am an undergraduate student in Artificial Intelligence at Yingcai Honors College, University of Electronic Science and Technology of China. My research focuses on vision-language navigation (VLN) for quadruped and wheeled robots, robotic manipulation, autonomous driving world models, and full-stack embodied systems from simulation to real-world hardware deployment.',
    zh: '我是电子科技大学英才实验学院 2024 级人工智能专业本科生。我的研究聚焦四足与轮式机器人视觉语言导航（VLN）、机械臂操作、自动驾驶世界模型及端到端具身系统，具备无人机、轮式与四足机器人的真机部署与嵌入式开发经验。',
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
        en: 'Yingcai Honors College, University of Electronic Science and Technology of China (UESTC)',
        zh: '电子科技大学 · 英才实验学院',
      },
    },
  ] as TimelineItem[],
  // Optional: host a sanitized public CV PDF (without personal phone number) and set its URL here.
  cvUrl: null as string | null,
};
