import { ArrowLeft, ArrowRight, ArrowUp, Shield, Sparkles, Swords } from 'lucide-react';
import { DEFAULT_SKILLS } from '../data/skills';
import type { ActiveEnemyAttack, CombatDir, InputPhase, JudgmentDisplay } from '../types/combat';

interface CombatOverlaysProps {
  activeAttack: ActiveEnemyAttack | null;
  inputPhase: InputPhase;
  touchOrigin: { x: number; y: number } | null;
  hoveredDir: CombatDir | null;
  skillPauseProgress: number;
  playerQi: number;
  skillCooldowns: Record<CombatDir, number>;
  hitVignette: number;
  parryFlash: number;
  playerSlash: { dir: CombatDir | 'center'; kind: 'tap' | 'skill'; seq: number } | null;
  judgment: JudgmentDisplay;
}

const DIR_LABELS: Record<CombatDir, string> = {
  left: '좌측 공격',
  right: '우측 공격',
  up: '상단 내려베기',
};

export function CombatOverlays({
  activeAttack,
  inputPhase,
  touchOrigin,
  hoveredDir,
  skillPauseProgress,
  playerQi,
  skillCooldowns,
  hitVignette,
  parryFlash,
  playerSlash,
  judgment,
}: CombatOverlaysProps) {
  // Clamp radial menu center so left/right/up nodes stay inside 360x800
  const menuX = Math.max(92, Math.min(268, touchOrigin?.x ?? 180));
  const menuY = Math.max(150, Math.min(640, touchOrigin?.y ?? 460));

  const renderAttackTelegraph = () => {
    if (!activeAttack || activeAttack.phase === 'recovery') return null;

    const { dir, phase } = activeAttack;
    const isParry = phase === 'parry';
    const isBlock = phase === 'block';
    const isActive = phase === 'active';

    const posClass =
      dir === 'left'
        ? 'left-4 top-[42%] -translate-y-1/2'
        : dir === 'right'
        ? 'right-4 top-[42%] -translate-y-1/2'
        : 'left-1/2 top-[22%] -translate-x-1/2';

    const toneClass = isParry
      ? 'bg-amber-400/30 border-amber-300 text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.75)] scale-110'
      : isBlock
      ? 'bg-sky-500/25 border-sky-300/80 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
      : isActive
      ? 'bg-red-600/45 border-red-400 text-red-100 shadow-[0_0_22px_rgba(239,68,68,0.75)]'
      : 'bg-neutral-900/65 border-amber-200/50 text-amber-100/90';

    const phaseText = isParry
      ? '패링!'
      : isBlock
      ? '방어'
      : isActive
      ? '타격!'
      : '예고';

    const ArrowIcon = dir === 'left' ? ArrowLeft : dir === 'right' ? ArrowRight : ArrowUp;

    return (
      <div
        className={`absolute z-[4] pointer-events-none flex flex-col items-center gap-1 px-3 py-2 rounded-xl border-2 backdrop-blur-xs transition-transform duration-75 ${posClass} ${toneClass}`}
      >
        <div className="flex items-center gap-1 text-xs font-bold tracking-wide">
          <ArrowIcon size={16} />
          <span>{DIR_LABELS[dir]}</span>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/50">
          {phaseText}
        </span>
      </div>
    );
  };

  const renderSkillNode = (dir: CombatDir, offsetX: number, offsetY: number) => {
    const skill = DEFAULT_SKILLS[dir];
    const cdMs = skillCooldowns[dir] ?? 0;
    const enoughQi = playerQi >= skill.qiCost;
    const available = cdMs <= 0 && enoughQi;
    const isHovered = hoveredDir === dir;

    return (
      <div
        key={dir}
        style={{
          transform: `translate(${offsetX}px, ${offsetY}px) translate(-50%, -50%) scale(${isHovered ? 1.14 : 1})`,
        }}
        className={`absolute left-0 top-0 w-[84px] h-[84px] rounded-full border-2 flex flex-col items-center justify-center text-center px-1 transition-transform duration-100 backdrop-blur-md ${
          !available
            ? 'bg-neutral-900/75 border-white/15 text-neutral-400 opacity-65'
            : isHovered
            ? 'bg-amber-500/40 border-amber-300 text-white shadow-[0_0_24px_rgba(251,191,36,0.75)]'
            : 'bg-neutral-950/75 border-amber-200/45 text-neutral-100 shadow-lg'
        }`}
      >
        <span className="text-[11px] font-bold leading-tight">{skill.name}</span>
        <span className="text-[9px] text-amber-200/90 mt-0.5">기력 {skill.qiCost}</span>
        {cdMs > 0 ? (
          <span className="text-[10px] font-mono text-red-300 mt-0.5">
            {(cdMs / 1000).toFixed(1)}s
          </span>
        ) : (
          <span className="text-[9px] text-emerald-300/90 mt-0.5">DMG {skill.damage}</span>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Hit Red Vignette */}
      {hitVignette > 0 && (
        <div
          className="absolute inset-0 z-[4] pointer-events-none"
          style={{
            opacity: hitVignette,
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(220, 38, 38, 0.72) 100%)',
          }}
        />
      )}

      {/* Parry Gold Flash */}
      {parryFlash > 0 && (
        <div
          className="absolute inset-0 z-[4] pointer-events-none flex items-center justify-center"
          style={{ opacity: parryFlash }}
        >
          <div className="w-40 h-40 rounded-full border-4 border-amber-300/90 bg-amber-300/20 shadow-[0_0_50px_rgba(251,191,36,0.9)] flex items-center justify-center">
            <Sparkles size={38} className="text-amber-200" />
          </div>
        </div>
      )}

      {/* Player Skill Visual Arc (tap white line removed) */}
      {playerSlash && playerSlash.kind === 'skill' && (
        <div
          key={playerSlash.seq}
          className="absolute inset-0 z-[4] pointer-events-none flex items-center justify-center"
        >
          <div
            className="w-44 h-1 rounded-full transition-opacity duration-150 bg-amber-300/90 shadow-[0_0_18px_rgba(251,191,36,0.9)]"
            style={{
              transform:
                playerSlash.dir === 'left'
                  ? 'rotate(-24deg)'
                  : playerSlash.dir === 'right'
                  ? 'rotate(24deg)'
                  : playerSlash.dir === 'up'
                  ? 'rotate(90deg)'
                  : 'rotate(-36deg)',
            }}
          />
        </div>
      )}

      {/* Enemy Attack Telegraph (temporarily hidden) */}
      {false && renderAttackTelegraph()}

      {/* Top-Right Judgment Toast (below enemy HP bar) */}
      {judgment.type !== 'none' && (
        <div
          key={judgment.seq}
          className="absolute right-3 top-[19%] z-[4] pointer-events-none"
        >
          <div
            className={`px-3 py-1 rounded-full border text-xs font-bold shadow-lg flex items-center gap-1.5 ${
              judgment.type === 'parry'
                ? 'bg-amber-500/85 border-amber-200 text-neutral-950'
                : judgment.type === 'block'
                ? 'bg-sky-600/85 border-sky-200 text-white'
                : judgment.type === 'hit'
                ? 'bg-red-600/85 border-red-200 text-white'
                : judgment.type === 'skill'
                ? 'bg-emerald-600/85 border-emerald-200 text-white'
                : 'bg-neutral-900/80 border-white/25 text-neutral-100'
            }`}
          >
            {judgment.type === 'parry' || judgment.type === 'block' ? (
              <Shield size={13} />
            ) : (
              <Swords size={13} />
            )}
            <span>{judgment.label}</span>
          </div>
        </div>
      )}

      {/* Hold Skill Radial Menu (Left / Up / Right) */}
      {inputPhase === 'skillMenu' && (
        <div className="absolute inset-0 z-[5] pointer-events-none bg-black/35">
          <div className="absolute" style={{ left: `${menuX}px`, top: `${menuY}px` }}>
            {/* Center Anchor + Remaining Hold Timer */}
            <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border border-white/35 bg-neutral-900/75 flex flex-col items-center justify-center">
              <span className="text-[9px] text-neutral-200 font-semibold">기술</span>
              <div className="w-7 h-1 rounded-full bg-neutral-700 overflow-hidden mt-0.5">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.max(0, (1 - skillPauseProgress) * 100)}%` }}
                />
              </div>
            </div>

            {renderSkillNode('left', -86, -8)}
            {renderSkillNode('up', 0, -94)}
            {renderSkillNode('right', 86, -8)}
          </div>
        </div>
      )}
    </>
  );
}
