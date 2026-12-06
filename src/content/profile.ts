import type { LocalizedText } from '../types/schema';

export interface TimelineItem {
  period: string;
  title: LocalizedText;
  place: LocalizedText;
}

export const profile = {
  name: { en: 'Yibo Song', zh: '宋翌博' },
  welcome: { en: 'Welcome to my page.', zh: '欢迎来到我的主页。' },
  role: { en: 'Personal Page', zh: '个人主页' },

  // Fill in your affiliation, bio, research interests, timeline, and CV URL below.
  affiliation: { en: '', zh: '' },
  description: { en: '', zh: '' },
  interests: [] as string[],
  timeline: [] as TimelineItem[],
  // Example:
  // affiliation: { en: 'University · Lab', zh: '学校 · 实验室' },
  // description: { en: 'Short bio...', zh: '简短个人介绍……' },
  // interests: ['Embodied AI', 'VLA'],
  // timeline: [
  //   { period: '2024 — NOW', title: { en: 'M.S. Student', zh: '硕士研究生' }, place: { en: 'University', zh: '学校' } },
  // ],
  cvUrl: null as string | null,
};
