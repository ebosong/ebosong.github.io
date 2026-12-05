import type { PublicationItem } from '../types/schema';

// [REPLACE WITH YOUR INFO] These are illustrative papers, not publication claims. Add real links when available.
export const publications: PublicationItem[] = [
  {
    id: 'geovla', title: { en: 'GeoVLA: Grounding Vision-Language-Action Policies with 3D Metric-Semantic Maps for Long-Horizon Navigation', zh: 'GeoVLA：以三维度量语义地图锚定长程导航中的视觉语言动作策略' },
    authors: ['Alex Chen', 'Jordan Lee', 'Taylor Wang'], highlightAuthor: 'Alex Chen', venue: 'CVPR', year: 2026, category: 'navigation',
    tldr: { en: 'Give language-conditioned agents a persistent spatial memory.', zh: '为语言条件智能体构建持久的空间记忆。' },
    abstract: { en: 'An illustrative research direction connecting metric geometry, open-vocabulary semantics, and long-horizon control. A shared map gives a planner a consistent reference frame for language grounding and revisiting previously observed objects.', zh: '这是一项示例研究方向，连接度量几何、开放词汇语义与长程控制。共享地图为语言锚定和重访物体提供一致的参考坐标系。' },
    detailMarkdown: { en: '## The question\nHow can an embodied agent remember a destination after it leaves the camera view?\n\n## Approach\nFuse calibrated RGB-D observations into a metric-semantic map. Retrieve language-relevant regions, plan a navigable route, and condition a local action policy on the next waypoint.\n\n> Example paper record. No experimental results are claimed.\n\n## Evaluation plan\n- Separate seen and unseen buildings.\n- Report success rate, SPL, collisions, and latency.\n- Ablate map memory and semantic grounding independently.', zh: '## 研究问题\n当目的地离开相机视野后，智能体如何记住它？\n\n## 方法\n将标定后的 RGB-D 观测融合到度量语义地图中，检索语言相关区域，规划可行路径，并用下一个航点条件化局部动作策略。\n\n> 示例论文条目，不包含真实实验结论。\n\n## 评估计划\n- 分离已见与未见建筑。\n- 报告成功率、SPL、碰撞和延迟。\n- 独立消融地图记忆与语义锚定。' },
    links: {}, bibtex: '@inproceedings{chen2026geovla,\n  title={GeoVLA: Grounding Vision-Language-Action Policies with 3D Metric-Semantic Maps for Long-Horizon Navigation},\n  author={Chen, Alex and Lee, Jordan and Wang, Taylor},\n  booktitle={CVPR},\n  year={2026},\n  note={Illustrative placeholder; replace before citing}\n}',
  },
  {
    id: 'navchunk', title: { en: 'NavChunk: Action-Chunked Hierarchical Diffusion for Zero-Shot Vision-Language Navigation', zh: 'NavChunk：面向零样本视觉语言导航的动作分块分层扩散' },
    authors: ['Jordan Lee', 'Alex Chen', 'Taylor Wang'], highlightAuthor: 'Alex Chen', venue: 'RSS', year: 2025, category: 'navigation',
    tldr: { en: 'Plan in language; execute in short, consistent action chunks.', zh: '以语言规划，以连贯的短动作块执行。' },
    abstract: { en: 'This example explores a hierarchy that separates language-level decisions from short motion sequences. Receding-horizon execution lets observations correct a predicted chunk before errors accumulate.', zh: '该示例探索将语言级决策与短运动序列分离的层次结构。滚动执行允许新观测在误差累积之前修正预测动作块。' },
    detailMarkdown: { en: '## Method sketch\nA high-level planner selects a local goal. A diffusion policy predicts a short action horizon, while a collision monitor constrains execution.\n\n## What to measure\nCompare single-step policies and chunked policies at matched observation rates. Include dynamic obstacles and instruction ambiguity.\n\n> Illustrative record; replace with your own method and measured results.', zh: '## 方法草图\n高层规划器选择局部目标，扩散策略预测短时域动作，碰撞监控器约束执行。\n\n## 评估重点\n在相同观测频率下比较单步策略与分块策略，包含动态障碍和指令歧义。\n\n> 示例条目，请替换为自己的方法与实测结果。' },
    links: {}, bibtex: '@inproceedings{lee2025navchunk,\n  title={NavChunk: Action-Chunked Hierarchical Diffusion for Zero-Shot Vision-Language Navigation},\n  author={Lee, Jordan and Chen, Alex and Wang, Taylor},\n  booktitle={RSS},\n  year={2025},\n  note={Illustrative placeholder; replace before citing}\n}',
  },
  {
    id: 'dexaloha-flow', title: { en: 'DexALOHA-Flow: Fast Vision-Language-Action Adaptation for Bimanual Manipulation', zh: 'DexALOHA-Flow：面向双臂操作的快速视觉语言动作适配' },
    authors: ['Alex Chen', 'Taylor Wang'], highlightAuthor: 'Alex Chen', venue: 'CoRL', year: 2025, category: 'vla',
    tldr: { en: 'Adapt a shared visual-language representation to coordinated hands.', zh: '将共享视觉语言表示适配到协调双臂操作。' },
    abstract: { en: 'An illustrative flow-based policy for coordinated bimanual actions. The proposed setup combines synchronized teleoperation demonstrations with language-conditioned action prediction and targeted adaptation.', zh: '一个用于双臂协同动作的示例流策略。实验设想结合同步遥操作示教、语言条件动作预测与针对性适配。' },
    detailMarkdown: { en: '## Data before architecture\nAlign both arms and all cameras on a common clock. Retain failed attempts with explicit outcome labels.\n\n## Adaptation\nKeep the visual representation fixed in the first baseline; adapt the action head and compare against full fine-tuning.\n\n## Evaluation\nMeasure both task completion and inter-arm coordination. Report transfer to new objects separately.\n\n> This is example content, not a published result.', zh: '## 先处理数据，再讨论架构\n将双臂与全部相机对齐到共同时间轴。保留失败尝试并添加明确的结果标签。\n\n## 适配\n首个基线冻结视觉表示，仅调整动作头，并与全量微调比较。\n\n## 评估\n同时测量任务完成和双臂协调，对新物体的迁移单独报告。\n\n> 这是示例内容，并非已发表结论。' },
    links: {}, bibtex: '@inproceedings{chen2025dexaloha,\n  title={DexALOHA-Flow: Fast Vision-Language-Action Adaptation for Bimanual Manipulation},\n  author={Chen, Alex and Wang, Taylor},\n  booktitle={CoRL},\n  year={2025},\n  note={Illustrative placeholder; replace before citing}\n}',
  },
];
