export interface ContactLink {
  label: string;
  url: string;
}

export const contact = {
  invitation: {
    en: 'Open to research discussions and collaborations in Embodied AI, Vision-Language Navigation (VLN), Robotic Manipulation, and Autonomous Driving World Models.',
    zh: '欢迎交流具身智能、视觉语言导航（VLN）、机械臂操作与自动驾驶世界模型相关的研究与合作机会。',
  },
  email: 'yibo_song@std.uestc.edu.cn',
  links: [
    { label: 'GitHub', url: 'https://github.com/ebosong' },
    // Add more public profiles when ready:
    // { label: 'Google Scholar', url: 'https://scholar.google.com/citations?user=...' },
    // { label: 'ORCID', url: 'https://orcid.org/...' },
  ] as ContactLink[],
};
