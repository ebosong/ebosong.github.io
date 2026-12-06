import type { EntityId, HardwareId, LocalizedText } from '../types/schema';

export const labels: Record<EntityId, LocalizedText> = {
  about: { en: 'About Me', zh: '关于我' },
  publications: { en: 'Publications', zh: '学术论文' },
  projects: { en: 'Projects', zh: '科研项目' },
  notes: { en: 'Blogs & Notes', zh: '博客与笔记' },
  contact: { en: 'Contact', zh: '联系方式' },
};

// 5 completely distinct physical interaction gestures (zero plain single-clicks!)
export const gestureHints: Record<HardwareId, LocalizedText> = {
  sensor: { en: 'HOLD TO WAVE', zh: '长按挥手打招呼' },
  gpu: { en: 'PULL BLADE ↘', zh: '向右下拉出刀片 ↘' },
  dog: { en: 'CLICK TO PET', zh: '点击互动' },
  arms: { en: 'DRAG UP ↑ TO GRASP', zh: '向上拉取方块 ↑' },
  vr: { en: 'SWIPE ← TO TURN PAGE', zh: '向左滑翻开笔记 ←' },
  flag: { en: 'TAP 3× TO HOIST', zh: '连点 3 次升旗' },
};

export const returnHints: Record<EntityId, LocalizedText> = {
  about: { en: 'Return humanoid to standby', zh: '返回实验室待机' },
  publications: { en: 'Dock compute node to go back', zh: '推回节点返回' },
  projects: { en: 'Release grasp to go back', zh: '松开夹爪复位返回' },
  notes: { en: 'Close lab notebook to go back', zh: '合上实验笔记返回' },
  contact: { en: 'Clear waypoint to go back', zh: '收回航点返回' },
};

export const ui = {
  welcome: { en: 'Welcome to my page.', zh: '欢迎来到我的主页。' },
  drag: { en: 'Drag to move around', zh: '拖动棋盘探索' },
  index: { en: 'INDEX', zh: '索引' },
  indexLabel: { en: 'Research index', zh: '研究导航' },
  sound: { en: 'Sound effects', zh: '音效' },
  all: { en: 'All', zh: '全部' },
  navigation: { en: 'Navigation', zh: '导航' },
  vla: { en: 'VLA', zh: 'VLA' },
  back: { en: '← Back', zh: '← 返回' },
  returnLab: { en: 'RETURN TO LAB', zh: '返回实验室' },
  copied: { en: 'Copied!', zh: '已复制' },
  copy: { en: 'Copy', zh: '复制' },
  copyFailed: { en: 'Select and copy the text below.', zh: '请选择下方文本并手动复制。' },
  close: { en: 'Close', zh: '关闭' },
  cv: { en: 'Download CV (PDF)', zh: '下载简历（PDF）' },
  papers: { en: 'View Publications →', zh: '查看学术论文 →' },
  raw: { en: 'RAW COLOR', zh: '原始色彩' },
  gold: { en: 'GOLD FILTER', zh: '黑金滤镜' },
  notFound: { en: 'This entry could not be found.', zh: '未找到这篇内容。' },
  emptyAbout: { en: 'Bio & background coming soon.', zh: '个人简介待更新。' },
  emptyPublications: { en: 'No publications added yet.', zh: '暂无论文记录，敬请期待。' },
  emptyProjects: { en: 'No projects added yet.', zh: '暂无项目记录，敬请期待。' },
  emptyNotes: { en: 'No notes published yet.', zh: '暂无博客与笔记，敬请期待。' },
  emptyContact: { en: 'Contact details coming soon.', zh: '联系方式待更新。' },
  minute: { en: 'min read', zh: '分钟阅读' },
  skip: { en: 'Show all text', zh: '立即显示全文' },
  reset: { en: 'Center the laboratory', zh: '回到实验室中心' },
  coordinate: { en: 'WORLD FRAME', zh: '世界坐标' },
};
