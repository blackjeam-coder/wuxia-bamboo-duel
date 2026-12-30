import { useCallback, useEffect, useRef, useState } from 'react';
import { Bug, Footprints, Pause, Play, RotateCcw, Swords } from 'lucide-react';
import { BambooBackground } from './components/BambooBackground';
import { BanditSprite } from './components/BanditSprite';
import { CombatOverlays } from './components/CombatOverlays';
import { BANDIT_ENEMY } from './data/banditData';
import { DEFAULT_SKILLS } from './data/skills';
import { useCombatInput } from './hooks/useCombatInput';
import {
  DEFAULT_COMBAT_CONFIG,
  type ActiveEnemyAttack,
  type BanditAnimState,
  type CombatDir,
  type EnemyAttackPhase,
  type GamePhase,
  type JudgmentDisplay,
} from './types/combat';

const PLAYER_MAX_HP = 100;
const PLAYER_MAX_QI = 100;
const DIRS: CombatDir[] = ['left', 'right', 'up'];

function getAttackPhase(elapsedMs: number): EnemyAttackPhase {
  const [blockStart] = DEFAULT_COMBAT_CONFIG.blockWindowMs;
  const [parryStart, parryEnd] = DEFAULT_COMBAT_CONFIG.parryWindowMs;
  const activeEnd = parryEnd + 120;
  if (elapsedMs < blockStart) return 'windup';
  if (elapsedMs < parryStart) return 'block';
  if (elapsedMs < parryEnd) return 'parry';
  if (elapsedMs < activeEnd) return 'active';
  return 'recovery';
}

function mapDirToAnim(dir: CombatDir): 'slash_left' | 'slash_right' | 'slash_down' {
  if (dir === 'left') return 'slash_left';
  if (dir === 'right') return 'slash_right';
  return 'slash_down';
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('walking');
  const [bgPaused, setBgPaused] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState(1.0);
  const [showDebug, setShowDebug] = useState(true);

  const [enemyHp, setEnemyHp] = useState(BANDIT_ENEMY.maxHp);
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [playerQi, setPlayerQi] = useState(40);
  const [animState, setAnimState] = useState<BanditAnimState>('idle');

  const [activeAttack, setActiveAttack] = useState<ActiveEnemyAttack | null>(null);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [skillCooldowns, setSkillCooldowns] = useState<Record<CombatDir, number>>({
    left: 0,
    right: 0,
    up: 0,
  });
  const [tapCooldownMs, setTapCooldownMs] = useState(0);

  const [hitVignette, setHitVignette] = useState(0);
  const [parryFlash, setParryFlash] = useState(0);
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const [playerSlash, setPlayerSlash] = useState<{
    dir: CombatDir | 'center';
    kind: 'tap' | 'skill';
    seq: number;
  } | null>(null);
  const [judgment, setJudgment] = useState<JudgmentDisplay>({
    type: 'none',
    label: '대기',
    seq: 0,
  });

  // Mutable simulation refs for dt-driven combat loop
  const phaseRef = useRef<GamePhase>('walking');
  phaseRef.current = phase;
  const enemyHpRef = useRef(BANDIT_ENEMY.maxHp);
  const playerHpRef = useRef(PLAYER_MAX_HP);
  const playerQiRef = useRef(40);
  const activeAttackRef = useRef<ActiveEnemyAttack | null>(null);
  const attackTimerMsRef = useRef(1100);
  const skillMenuOpenRef = useRef(false);
  const hitstopMsRef = useRef(0);
  const shakeMsRef = useRef(0);
  const shakeAmpRef = useRef(0);
  const hitVignetteRef = useRef(0);
  const parryFlashRef = useRef(0);
  const playerSlashMsRef = useRef(0);
  const cooldownsRef = useRef<Record<CombatDir, number>>({ left: 0, right: 0, up: 0 });
  const tapCooldownMsRef = useRef(0);
  const walkSpeedRef = useRef(1.0);
  const seqRef = useRef(0);

  const pushJudgment = useCallback(
    (type: JudgmentDisplay['type'], label: string, detail?: string) => {
      seqRef.current += 1;
      setJudgment({ type, label, detail, seq: seqRef.current });
    },
    []
  );

  const triggerShake = useCallback((amp: number, durationMs: number) => {
    shakeAmpRef.current = amp;
    shakeMsRef.current = durationMs;
  }, []);

  const damageEnemy = useCallback(
    (amount: number, playHitAnim: boolean) => {
      const next = Math.max(0, enemyHpRef.current - amount);
      enemyHpRef.current = next;
      setEnemyHp(next);
      if (next <= 0) {
        activeAttackRef.current = null;
        hitstopMsRef.current = 0;
        skillMenuOpenRef.current = false;
        setActiveAttack(null);
        setSkillMenuOpen(false);
        setAnimState('death');
        setPhase('victory');
      } else if (playHitAnim) {
        const atk = activeAttackRef.current;
        if (!atk || atk.phase === 'recovery') {
          if (atk) {
            activeAttackRef.current = null;
            setActiveAttack(null);
            attackTimerMsRef.current = 1100;
          }
          setAnimState('hit');
        }
      }
    },
    []
  );

  const damagePlayer = useCallback(
    (amount: number, label: string) => {
      const next = Math.max(0, playerHpRef.current - amount);
      playerHpRef.current = next;
      setPlayerHp(next);
      hitVignetteRef.current = 0.9;
      setHitVignette(0.9);
      triggerShake(6, 180);
      pushJudgment('hit', label);
      if (next <= 0) {
        // Auto-recover for continuous testing in prototype
        playerHpRef.current = PLAYER_MAX_HP;
        setPlayerHp(PLAYER_MAX_HP);
      }
    },
    [pushJudgment, triggerShake]
  );

  const handleActionComplete = useCallback((finished: BanditAnimState) => {
    if (finished === 'death') return;
    setAnimState('idle');
  }, []);

  const startEncounter = useCallback(() => {
    enemyHpRef.current = BANDIT_ENEMY.maxHp;
    playerHpRef.current = PLAYER_MAX_HP;
    playerQiRef.current = 40;
    activeAttackRef.current = null;
    attackTimerMsRef.current = 1100;
    cooldownsRef.current = { left: 0, right: 0, up: 0 };
    tapCooldownMsRef.current = 0;
    hitstopMsRef.current = 0;
    skillMenuOpenRef.current = false;

    setEnemyHp(BANDIT_ENEMY.maxHp);
    setPlayerHp(PLAYER_MAX_HP);
    setPlayerQi(40);
    setActiveAttack(null);
    setSkillCooldowns({ left: 0, right: 0, up: 0 });
    setTapCooldownMs(0);
    setSkillMenuOpen(false);
    setAnimState('idle');
    setJudgment({ type: 'none', label: '전투 시작', seq: 0 });
    setPhase('combat');
  }, []);

  const resumeWalking = useCallback(() => {
    activeAttackRef.current = null;
    skillMenuOpenRef.current = false;
    walkSpeedRef.current = 1.0;
    setWalkSpeed(1.0);
    setBgPaused(false);
    setActiveAttack(null);
    setSkillMenuOpen(false);
    setAnimState('idle');
    setPhase('walking');
  }, []);

  const canOpenSkillMenu = useCallback(() => {
    const atk = activeAttackRef.current;
    if (!atk || atk.resolved) return true;
    const [parryStart, parryEnd] = DEFAULT_COMBAT_CONFIG.parryWindowMs;
    const activeEnd = parryEnd + 120;
    const antiCheeseStart = parryStart - DEFAULT_COMBAT_CONFIG.parryPreBlockBufferMs;
    if (atk.elapsedMs >= antiCheeseStart && atk.elapsedMs < activeEnd) {
      return false;
    }
    return true;
  }, []);

  const handleTapAttack = useCallback(() => {
    if (phaseRef.current !== 'combat' || enemyHpRef.current <= 0) return;
    if (tapCooldownMsRef.current > 0) {
      pushJudgment('none', `공격 대기 (${(tapCooldownMsRef.current / 1000).toFixed(1)}s)`);
      return;
    }
    tapCooldownMsRef.current = DEFAULT_COMBAT_CONFIG.baseAttackCooldownMs;
    setTapCooldownMs(DEFAULT_COMBAT_CONFIG.baseAttackCooldownMs);
    const nextQi = Math.min(PLAYER_MAX_QI, playerQiRef.current + 10);
    playerQiRef.current = nextQi;
    setPlayerQi(nextQi);
    damageEnemy(10, true);
    pushJudgment('tap', '기본 공격 (-10)');
  }, [damageEnemy, pushJudgment]);

  const handleSwipeDefense = useCallback(
    (dir: CombatDir) => {
      if (phaseRef.current !== 'combat' || enemyHpRef.current <= 0) return;
      const atk = activeAttackRef.current;
      if (!atk || atk.resolved || atk.phase === 'recovery') {
        return;
      }

      atk.resolved = true;
      setActiveAttack({ ...atk });

      if (dir !== atk.dir) {
        damagePlayer(16, '피격 (방향 실패)');
        return;
      }

      if (atk.phase === 'parry') {
        // Parry success: 0 damage, enemy stagger, 95ms hitstop, shake + gold flash
        hitstopMsRef.current = 95;
        parryFlashRef.current = 1.0;
        setParryFlash(1.0);
        triggerShake(4.5, 160);
        const nextQi = Math.min(PLAYER_MAX_QI, playerQiRef.current + 25);
        playerQiRef.current = nextQi;
        setPlayerQi(nextQi);
        setAnimState('parry');
        activeAttackRef.current = null;
        setActiveAttack(null);
        attackTimerMsRef.current = 1500;
        damageEnemy(12, false);
        pushJudgment('parry', '패링 성공!');
      } else {
        // Block success during windup / block
        const nextQi = Math.min(PLAYER_MAX_QI, playerQiRef.current + 8);
        playerQiRef.current = nextQi;
        setPlayerQi(nextQi);
        const chip = 4;
        const nextHp = Math.max(1, playerHpRef.current - chip);
        playerHpRef.current = nextHp;
        setPlayerHp(nextHp);
        triggerShake(2.5, 100);
        pushJudgment('block', '방어 성공');
      }
    },
    [damageEnemy, damagePlayer, pushJudgment, triggerShake]
  );

  const handleSkillMenuChange = useCallback((open: boolean) => {
    skillMenuOpenRef.current = open;
    setSkillMenuOpen(open);
  }, []);

  const handleUseSkill = useCallback(
    (dir: CombatDir) => {
      if (phaseRef.current !== 'combat' || enemyHpRef.current <= 0) return;
      const skill = DEFAULT_SKILLS[dir];
      if (cooldownsRef.current[dir] > 0 || playerQiRef.current < skill.qiCost) {
        pushJudgment('none', '기력/쿨다운 부족');
        return;
      }

      playerQiRef.current -= skill.qiCost;
      setPlayerQi(playerQiRef.current);

      cooldownsRef.current = {
        ...cooldownsRef.current,
        [dir]: skill.cooldownMs,
      };
      setSkillCooldowns({ ...cooldownsRef.current });

      seqRef.current += 1;
      playerSlashMsRef.current = 180;
      setPlayerSlash({ dir, kind: 'skill', seq: seqRef.current });
      triggerShake(4, 140);
      damageEnemy(skill.damage, true);
      pushJudgment('skill', `${skill.name} (-${skill.damage})`);
    },
    [damageEnemy, pushJudgment, triggerShake]
  );

  const { inputState, bindPointer } = useCombatInput({
    enabled: phase === 'combat',
    canOpenSkillMenu,
    onTapAttack: handleTapAttack,
    onSwipeDefense: handleSwipeDefense,
    onSkillMenuChange: handleSkillMenuChange,
    onUseSkill: handleUseSkill,
  });

  // Unified dt-based simulation loop (no setInterval)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const rawDtSec = Math.min((ts - lastTs) / 1000, 0.05);
      const rawDtMs = rawDtSec * 1000;
      lastTs = ts;

      // Smoothly converge walking speed to 0 on combat entry
      if (phaseRef.current !== 'walking' && walkSpeedRef.current > 0) {
        const nextSpeed = Math.max(0, walkSpeedRef.current - rawDtSec * 2.8);
        walkSpeedRef.current = nextSpeed;
        setWalkSpeed(nextSpeed);
        if (nextSpeed <= 0.01) {
          setBgPaused(true);
        }
      }

      // Visual FX decay (real-time)
      if (hitVignetteRef.current > 0) {
        hitVignetteRef.current = Math.max(0, hitVignetteRef.current - rawDtSec * 2.6);
        setHitVignette(hitVignetteRef.current);
      }
      if (parryFlashRef.current > 0) {
        parryFlashRef.current = Math.max(0, parryFlashRef.current - rawDtSec * 3.8);
        setParryFlash(parryFlashRef.current);
      }
      if (playerSlashMsRef.current > 0) {
        playerSlashMsRef.current = Math.max(0, playerSlashMsRef.current - rawDtMs);
        if (playerSlashMsRef.current <= 0) {
          setPlayerSlash(null);
        }
      }
      if (shakeMsRef.current > 0) {
        shakeMsRef.current = Math.max(0, shakeMsRef.current - rawDtMs);
        const ratio = shakeMsRef.current / 180;
        const amp = shakeAmpRef.current * ratio;
        setShakeOffset({
          x: (Math.random() - 0.5) * 2 * amp,
          y: (Math.random() - 0.5) * 2 * amp,
        });
      } else if (shakeAmpRef.current !== 0) {
        shakeAmpRef.current = 0;
        setShakeOffset({ x: 0, y: 0 });
      }

      if (phaseRef.current === 'combat') {
        if (hitstopMsRef.current > 0) {
          hitstopMsRef.current = Math.max(0, hitstopMsRef.current - rawDtMs);
        } else {
          const timeScale = skillMenuOpenRef.current ? 0.05 : 1.0;
          const combatDtMs = rawDtMs * timeScale;

          // Skill cooldowns & passive Qi regen
          let cdChanged = false;
          const nextCds = { ...cooldownsRef.current };
          for (const d of DIRS) {
            if (nextCds[d] > 0) {
              nextCds[d] = Math.max(0, nextCds[d] - combatDtMs);
              cdChanged = true;
            }
          }
          if (cdChanged) {
            cooldownsRef.current = nextCds;
            setSkillCooldowns(nextCds);
          }

          if (tapCooldownMsRef.current > 0) {
            tapCooldownMsRef.current = Math.max(0, tapCooldownMsRef.current - combatDtMs);
            setTapCooldownMs(tapCooldownMsRef.current);
          }

          if (playerQiRef.current < PLAYER_MAX_QI) {
            playerQiRef.current = Math.min(PLAYER_MAX_QI, playerQiRef.current + combatDtMs * 0.004);
            setPlayerQi(Math.floor(playerQiRef.current));
          }

          // Enemy attack state machine
          const atk = activeAttackRef.current;
          if (atk) {
            atk.elapsedMs += combatDtMs;
            const nextPhase = getAttackPhase(atk.elapsedMs);
            atk.phase = nextPhase;

            if (nextPhase === 'active' && !atk.resolved) {
              atk.resolved = true;
              damagePlayer(16, '피격!');
            }

            if (atk.elapsedMs >= DEFAULT_COMBAT_CONFIG.attackTotalMs) {
              activeAttackRef.current = null;
              setActiveAttack(null);
              attackTimerMsRef.current = 1200 + Math.random() * 650;
            } else {
              setActiveAttack({ ...atk });
            }
          } else {
            attackTimerMsRef.current -= combatDtMs;
            if (attackTimerMsRef.current <= 0) {
              const dir = DIRS[Math.floor(Math.random() * DIRS.length)];
              const newAtk: ActiveEnemyAttack = {
                dir,
                phase: 'windup',
                elapsedMs: 0,
                resolved: false,
              };
              activeAttackRef.current = newAtk;
              setActiveAttack(newAtk);
              setAnimState(mapDirToAnim(dir));
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [damagePlayer]);

  const enemyHpRatio = enemyHp / BANDIT_ENEMY.maxHp;
  const combatTimeScale =
    phase !== 'combat' ? 1.0 : hitstopMsRef.current > 0 ? 0 : skillMenuOpen ? 0.05 : 1.0;

  const statusLabel =
    phase === 'walking'
      ? '전진'
      : phase === 'victory'
      ? '승리'
      : skillMenuOpen
      ? '홀드정지'
      : '전투';

  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-0 sm:p-4 font-sans select-none">
      {/* 360x800 (9:20) Mobile Portrait Game Viewport */}
      <div
        className="game-viewport"
        style={{
          transform: `translate(${shakeOffset.x.toFixed(1)}px, ${shakeOffset.y.toFixed(1)}px)`,
        }}
      >
        <BambooBackground paused={bgPaused} speedMultiplier={walkSpeed} />

        {/* Combat Gesture Capture Layer (z-index: 3, touch-action: none) */}
        {phase === 'combat' && (
          <div
            {...bindPointer}
            className="absolute inset-0 z-[3] touch-none"
          />
        )}

        {/* Enemy Layer (z-index: 3) */}
        {phase !== 'walking' && (
          <div className="enemy-layer">
            <BanditSprite
              state={animState}
              hpRatio={enemyHpRatio}
              timeScale={combatTimeScale}
              onActionComplete={handleActionComplete}
            />
          </div>
        )}

        {/* Combat Overlays: Telegraph, Skill Radial Menu, FX (z-index: 4-5) */}
        {phase === 'combat' && (
          <CombatOverlays
            activeAttack={activeAttack}
            inputPhase={inputState.inputPhase}
            touchOrigin={inputState.origin}
            hoveredDir={inputState.hoveredDir}
            skillPauseProgress={inputState.skillPauseProgress}
            playerQi={playerQi}
            skillCooldowns={skillCooldowns}
            hitVignette={hitVignette}
            parryFlash={parryFlash}
            playerSlash={playerSlash}
            judgment={judgment}
          />
        )}

        {/* Top HUD (Safe Area, z-index: 4) */}
        <div className="hud-top pointer-events-auto">
          <div className="flex items-center justify-between text-xs gap-1.5">
            <span className="px-2 py-0.5 rounded bg-black/65 border border-white/15 font-mono text-amber-200">
              {phase === 'walking' ? '대나무 숲길 전진 중' : phase === 'combat' ? BANDIT_ENEMY.name : '처치 완료'}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowDebug((d) => !d)}
                className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                  showDebug
                    ? 'bg-emerald-950/75 border-emerald-400/40 text-emerald-200'
                    : 'bg-black/60 border-white/15 text-neutral-300'
                }`}
              >
                <Bug size={11} /> 디버그
              </button>
              {phase === 'walking' ? (
                <button
                  onClick={() => setBgPaused((p) => !p)}
                  className="px-2 py-1 rounded bg-black/60 border border-white/15 text-neutral-200 flex items-center gap-1 cursor-pointer"
                >
                  {bgPaused ? <Play size={12} /> : <Pause size={12} />}
                  {bgPaused ? '재개' : '정지'}
                </button>
              ) : (
                <button
                  onClick={resumeWalking}
                  className="px-2 py-1 rounded bg-black/60 border border-white/15 text-neutral-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} /> 복귀
                </button>
              )}
            </div>
          </div>

          {showDebug && (
            <div className="mt-1.5 px-2 py-1 rounded bg-black/70 border border-white/10 text-[10px] font-mono text-neutral-200 flex flex-wrap items-center justify-between gap-x-2">
              <span>상태: {statusLabel}</span>
              <span>
                공격: {activeAttack ? `${activeAttack.dir}·${activeAttack.phase}` : '대기'}
              </span>
              <span>판정: {judgment.label}</span>
            </div>
          )}

          {phase !== 'walking' && (
            <div className="mt-1.5 bg-black/65 border border-white/15 rounded-lg p-2">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-neutral-100">{BANDIT_ENEMY.name}</span>
                <span className="font-mono text-neutral-300">
                  {enemyHp} / {BANDIT_ENEMY.maxHp} {enemyHpRatio <= 0.3 && enemyHp > 0 ? '(빈사)' : ''}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-neutral-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${enemyHpRatio <= 0.3 ? 'bg-red-500' : 'bg-emerald-500'}`}
                  style={{ width: `${enemyHpRatio * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom HUD (z-index: 4) */}
        <div className="hud-bottom">
          {phase === 'walking' ? (
            <button
              onClick={startEncounter}
              className="w-full py-2.5 rounded-lg bg-amber-700/90 hover:bg-amber-600 border border-amber-400/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Swords size={15} /> 산적 조우 테스트 (전투 진입)
            </button>
          ) : phase === 'victory' ? (
            <button
              onClick={resumeWalking}
              className="w-full py-2.5 rounded-lg bg-emerald-700/90 hover:bg-emerald-600 border border-emerald-400/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Footprints size={15} /> 다시 숲길 전진하기
            </button>
          ) : (
            <div className="bg-black/65 border border-white/15 rounded-lg p-2 space-y-1.5 pointer-events-none">
              <div className="flex items-center gap-2 text-[10px]">
                <span className="w-7 font-semibold text-red-300">체력</span>
                <div className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-all duration-100"
                    style={{ width: `${(playerHp / PLAYER_MAX_HP) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-neutral-300">{playerHp}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="w-7 font-semibold text-amber-300">기력</span>
                <div className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-100"
                    style={{ width: `${(playerQi / PLAYER_MAX_QI) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-neutral-300">{playerQi}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="w-7 font-semibold text-sky-300">공격</span>
                <div className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      tapCooldownMs > 0 ? 'bg-sky-500/75' : 'bg-emerald-400'
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          (1 - tapCooldownMs / DEFAULT_COMBAT_CONFIG.baseAttackCooldownMs) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-neutral-300">
                  {tapCooldownMs > 0 ? `${(tapCooldownMs / 1000).toFixed(1)}s` : '준비'}
                </span>
              </div>
              <p className="text-[10px] text-center text-neutral-300/85 pt-0.5">
                탭: 공격 · 좌/우/상 슬라이드: 방어·패링 · 홀드: 기술
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
