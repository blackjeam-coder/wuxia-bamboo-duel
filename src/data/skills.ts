import type { CombatDir, SkillSlot } from '../types/combat';

export const DEFAULT_SKILLS: Record<CombatDir, SkillSlot> = {
  left: {
    id: 'sweep_slash',
    dir: 'left',
    name: '횡베기',
    subtitle: '빠른 측면 참격',
    qiCost: 20,
    cooldownMs: 3200,
    damage: 24,
  },
  up: {
    id: 'heaven_cleave',
    dir: 'up',
    name: '내려베기',
    subtitle: '묵직한 일격',
    qiCost: 35,
    cooldownMs: 4800,
    damage: 38,
  },
  right: {
    id: 'twin_flurry',
    dir: 'right',
    name: '연속베기',
    subtitle: '연환 검기',
    qiCost: 25,
    cooldownMs: 3800,
    damage: 30,
  },
};
