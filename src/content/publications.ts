import type { PublicationItem } from '../types/schema';

// Kept strictly minimal (one-sentence topic summary + Under Review) to comply with double-blind review.
export const publications: PublicationItem[] = [
  {
    id: 'language-guided-e2e-driving',
    title: {
      en: 'Language-Guided End-to-End Autonomous Driving',
      zh: '自然语言指令驱动的端到端自动驾驶',
    },
    authors: ['Yibo Song (Co-First Author)', 'et al.'],
    highlightAuthor: 'Yibo Song (Co-First Author)',
    venue: 'Under Review',
    year: 2026,
    category: 'vla',
    tldr: {
      en: 'Built a closed-loop instruction-following benchmark and CARLA evaluation for decomposing language commands into lateral/longitudinal driving intents (Under Review).',
      zh: '将自然语言指令分解为横向与纵向意图以控制轨迹选择，负责闭环评测基准构建与 CARLA 仿真评测（审稿中）。',
    },
    abstract: {
      en: 'Built a closed-loop instruction-following benchmark and CARLA evaluation for decomposing natural-language commands into lateral and longitudinal driving intents. Currently under review.',
      zh: '将自然语言指令分解为横向与纵向意图以显式控制轨迹选择，负责闭环评测基准构建与 CARLA 仿真评测。目前处于审稿阶段。',
    },
    links: {},
    bibtex: '',
  },
  {
    id: 'object-relation-world-model',
    title: {
      en: 'Object-Relation World Model for Autonomous Driving',
      zh: '基于对象与关系表示的自动驾驶世界模型',
    },
    authors: ['Yibo Song (Third Author)', 'et al.'],
    highlightAuthor: 'Yibo Song (Third Author)',
    venue: 'Under Review',
    year: 2026,
    category: 'vla',
    tldr: {
      en: 'Integrated compact object-relation world model representations into latent-space reinforcement learning for driving policy optimization (Under Review).',
      zh: '将紧凑对象与关系表示接入潜空间强化学习以优化驾驶策略，并开展策略对比与稳定性分析（审稿中）。',
    },
    abstract: {
      en: 'Integrated compact object-relation world model representations into latent-space reinforcement learning for driving policy optimization. Currently under review.',
      zh: '将紧凑对象与关系表示接入潜空间强化学习以优化驾驶策略，并开展策略对比与稳定性分析。目前处于审稿阶段。',
    },
    links: {},
    bibtex: '',
  },
  {
    id: 'active-geoloc-belief-nav',
    title: {
      en: 'Target-Belief Navigation for Active Geo-Localization',
      zh: '面向多模态主动地理定位的目标信念导航',
    },
    authors: ['Yibo Song (Third Author)', 'et al.'],
    highlightAuthor: 'Yibo Song (Third Author)',
    venue: 'Under Review',
    year: 2026,
    category: 'navigation',
    tldr: {
      en: 'Implemented spatial target-location belief distribution modeling and waypoint generation for multimodal active geo-localization navigation (Under Review).',
      zh: '实现目标位置概率信念图建模与导航点计算，衔接主动地理定位与导航执行（审稿中）。',
    },
    abstract: {
      en: 'Implemented spatial target-location belief distribution modeling and waypoint generation for multimodal active geo-localization navigation. Currently under review.',
      zh: '实现目标位置概率信念图建模与导航点计算，衔接主动地理定位与导航执行。目前处于审稿阶段。',
    },
    links: {},
    bibtex: '',
  },
];
