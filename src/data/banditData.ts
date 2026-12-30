import type { EnemyDefinition } from '../types/combat';

const BASE = '/assets/characters/bandit';

export const BANDIT_ENEMY: EnemyDefinition = {
  id: 'bandit',
  name: '흑풍 산적',
  title: '대나무 숲의 약탈자',
  maxHp: 100,
  lowHpThreshold: 0.3,
  animations: {
    idle: {
      frames: [`${BASE}/idle.png`],
      durationsMs: [1200],
      loop: true,
    },
    idle_low_hp: {
      frames: [`${BASE}/idle_low_hp.png`],
      durationsMs: [850],
      loop: true,
    },
    slash_left: {
      frames: Array.from({ length: 6 }, (_, i) => `${BASE}/slash_left/frame_${i}.png`),
      durationsMs: [280, 70, 60, 80, 90, 220],
      loop: false,
    },
    slash_right: {
      frames: Array.from({ length: 6 }, (_, i) => `${BASE}/slash_right/frame_${i}.png`),
      durationsMs: [280, 70, 60, 80, 90, 220],
      loop: false,
    },
    slash_down: {
      frames: Array.from({ length: 6 }, (_, i) => `${BASE}/slash_down/frame_${i}_288x512.png`),
      durationsMs: [320, 70, 60, 70, 100, 220],
      loop: false,
    },
    parry: {
      frames: Array.from({ length: 3 }, (_, i) => `${BASE}/parry/frame_${i}.png`),
      durationsMs: [90, 140, 280],
      loop: false,
    },
    hit: {
      frames: [`${BASE}/hit.png`],
      durationsMs: [320],
      loop: false,
    },
    death: {
      frames: Array.from({ length: 2 }, (_, i) => `${BASE}/death/frame_${i}.png`),
      durationsMs: [200, 999999],
      loop: false,
    },
  },
};
