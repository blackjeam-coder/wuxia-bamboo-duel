export type BanditAnimState =
  | 'idle'
  | 'idle_low_hp'
  | 'slash_left'
  | 'slash_right'
  | 'slash_down'
  | 'parry'
  | 'hit'
  | 'death';

export type GamePhase = 'walking' | 'combat' | 'victory';

export interface AnimConfig {
  frames: string[];
  durationsMs: number[];
  loop: boolean;
}

export interface EnemyDefinition {
  id: string;
  name: string;
  title: string;
  maxHp: number;
  lowHpThreshold: number;
  animations: Record<BanditAnimState, AnimConfig>;
}

export type CombatDir = 'left' | 'right' | 'up';

export type InputPhase =
  | 'idle'
  | 'pressing'      // 탭인지 홀드인지 슬라이드인지 대기 중
  | 'skillMenu'     // 홀드 유지: 전투 정지 + 좌/우/상 기술 노출
  | 'swipeConsumed'; // 이미 방어/패링 슬라이드가 발동됨

export type EnemyAttackPhase =
  | 'windup'
  | 'block'
  | 'parry'
  | 'active'
  | 'recovery';

export interface ActiveEnemyAttack {
  dir: CombatDir;
  phase: EnemyAttackPhase;
  elapsedMs: number;
  resolved: boolean; // 한 공격당 1회만 판정
}

export interface CombatConfig {
  swipeDistancePx: number;
  holdThresholdMs: number;
  maxSkillPauseMs: number;
  parryWindowMs: [number, number];
  blockWindowMs: [number, number];
  attackTotalMs: number;
  parryPreBlockBufferMs: number; // parry 직전 홀드 정지 꼼수 방지 버퍼
  baseAttackCooldownMs: number;  // 기본 공격 딜레이 (추후 장착 무기에 따라 가변)
}

export const SWIPE_DISTANCE_PX = 44;
export const HOLD_THRESHOLD_MS = 200;
export const MAX_SKILL_PAUSE_MS = 2000;
export const BASE_ATTACK_COOLDOWN_MS = 2000;

export const DEFAULT_COMBAT_CONFIG: CombatConfig = {
  swipeDistancePx: SWIPE_DISTANCE_PX,
  holdThresholdMs: HOLD_THRESHOLD_MS,
  maxSkillPauseMs: MAX_SKILL_PAUSE_MS,
  parryWindowMs: [560, 760],
  blockWindowMs: [390, 840],
  attackTotalMs: 1110,
  parryPreBlockBufferMs: 90,
  baseAttackCooldownMs: BASE_ATTACK_COOLDOWN_MS,
};

export interface SkillSlot {
  id: string;
  dir: CombatDir;
  name: string;
  subtitle: string;
  qiCost: number;
  cooldownMs: number;
  damage: number;
}

export type CombatJudgment = 'none' | 'tap' | 'block' | 'parry' | 'hit' | 'skill';

export interface JudgmentDisplay {
  type: CombatJudgment;
  label: string;
  detail?: string;
  seq: number;
}
