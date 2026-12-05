// [REPLACE WITH YOUR INFO] All personal presentation and CV data live here.
export const profile = {
  name: { en: 'Yibo Song', zh: '宋翌博' },
  welcome: { en: 'Welcome to my page.', zh: '欢迎来到我的主页。' },
  role: { en: 'Embodied AI Student', zh: '具身智能研究生' },
  affiliation: { en: 'Example University · Embodied Intelligence Lab', zh: '示例大学 · 具身智能实验室' },
  description: {
    en: 'I build agents that find their way through the world—and learn what to do when they get there. My research connects embodied navigation with vision-language-action models, from spatial representations to real robot behavior.',
    zh: '我研究如何让智能体理解世界、找到方向，并在抵达后完成行动。我的工作连接具身导航与视觉—语言—动作模型，从空间表示出发，走向真实机器人的感知与操作。',
  },
  interests: ['Vision-Language Navigation', 'VLA', '3D Scene Graph', 'Sim2Real', 'Mobile Manipulation'],
  timeline: [
    { period: '2024 — NOW', title: { en: 'Graduate researcher', zh: '研究生 · 具身智能' }, place: { en: 'Example University', zh: '示例大学' } },
    { period: '2025 — 2026', title: { en: 'Robotics research intern', zh: '机器人研究实习' }, place: { en: 'Example Robotics Lab', zh: '示例机器人实验室' } },
    { period: '2020 — 2024', title: { en: 'B.Eng. in Computer Science', zh: '计算机科学学士' }, place: { en: 'Example University', zh: '示例大学' } },
  ],
  // Paste a real PDF URL or a data:application/pdf;base64,... URL here. Null generates a marked example CV.
  cvUrl: null as string | null,
  exampleContent: true,
};
