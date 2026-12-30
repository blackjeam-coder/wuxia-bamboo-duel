import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  DEFAULT_COMBAT_CONFIG,
  type CombatConfig,
  type CombatDir,
  type InputPhase,
} from '../types/combat';

interface UseCombatInputOptions {
  enabled: boolean;
  config?: CombatConfig;
  canOpenSkillMenu: () => boolean;
  onTapAttack: () => void;
  onSwipeDefense: (dir: CombatDir) => void;
  onSkillMenuChange: (open: boolean) => void;
  onUseSkill: (dir: CombatDir) => void;
}

export interface CombatInputState {
  inputPhase: InputPhase;
  origin: { x: number; y: number } | null;
  hoveredDir: CombatDir | null;
  skillPauseProgress: number; // 0 -> 1 remaining/elapsed ratio
}

function resolveSwipeDir(dx: number, dy: number): CombatDir | null {
  if (dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.75) {
    return 'up';
  }
  if (Math.abs(dx) >= Math.abs(dy) * 0.85) {
    return dx < 0 ? 'left' : 'right';
  }
  return null;
}

export function useCombatInput({
  enabled,
  config = DEFAULT_COMBAT_CONFIG,
  canOpenSkillMenu,
  onTapAttack,
  onSwipeDefense,
  onSkillMenuChange,
  onUseSkill,
}: UseCombatInputOptions) {
  const [state, setState] = useState<CombatInputState>({
    inputPhase: 'idle',
    origin: null,
    hoveredDir: null,
    skillPauseProgress: 0,
  });

  const phaseRef = useRef<InputPhase>('idle');
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const hoveredDirRef = useRef<CombatDir | null>(null);
  const pressElapsedRef = useRef(0);
  const skillPauseElapsedRef = useRef(0);
  const holdBlockedRef = useRef(false);

  const callbacksRef = useRef({
    canOpenSkillMenu,
    onTapAttack,
    onSwipeDefense,
    onSkillMenuChange,
    onUseSkill,
  });
  callbacksRef.current = {
    canOpenSkillMenu,
    onTapAttack,
    onSwipeDefense,
    onSkillMenuChange,
    onUseSkill,
  };

  const resetToIdle = useCallback((notifyClose: boolean) => {
    const wasSkillMenu = phaseRef.current === 'skillMenu';
    phaseRef.current = 'idle';
    pointerIdRef.current = null;
    originRef.current = null;
    hoveredDirRef.current = null;
    pressElapsedRef.current = 0;
    skillPauseElapsedRef.current = 0;
    holdBlockedRef.current = false;
    setState({
      inputPhase: 'idle',
      origin: null,
      hoveredDir: null,
      skillPauseProgress: 0,
    });
    if (notifyClose && wasSkillMenu) {
      callbacksRef.current.onSkillMenuChange(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      resetToIdle(true);
    }
  }, [enabled, resetToIdle]);

  // Real-time dt timer for hold threshold (200ms) and max skill pause (2000ms)
  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const dtMs = Math.min(ts - lastTs, 50);
      lastTs = ts;

      if (phaseRef.current === 'pressing') {
        pressElapsedRef.current += dtMs;
        if (pressElapsedRef.current >= config.holdThresholdMs && !holdBlockedRef.current) {
          if (callbacksRef.current.canOpenSkillMenu()) {
            phaseRef.current = 'skillMenu';
            skillPauseElapsedRef.current = 0;
            hoveredDirRef.current = null;
            setState({
              inputPhase: 'skillMenu',
              origin: originRef.current,
              hoveredDir: null,
              skillPauseProgress: 0,
            });
            callbacksRef.current.onSkillMenuChange(true);
          } else {
            // Anti-cheese: block hold-pause near/during parry or active window
            holdBlockedRef.current = true;
          }
        }
      } else if (phaseRef.current === 'skillMenu') {
        skillPauseElapsedRef.current += dtMs;
        const progress = Math.min(1, skillPauseElapsedRef.current / config.maxSkillPauseMs);
        if (skillPauseElapsedRef.current >= config.maxSkillPauseMs) {
          resetToIdle(true);
        } else {
          setState((prev) =>
            prev.inputPhase === 'skillMenu'
              ? { ...prev, skillPauseProgress: progress }
              : prev
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [enabled, config.holdThresholdMs, config.maxSkillPauseMs, resetToIdle]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (pointerIdRef.current !== null) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      e.currentTarget.setPointerCapture(e.pointerId);
      pointerIdRef.current = e.pointerId;
      originRef.current = { x, y };
      hoveredDirRef.current = null;
      pressElapsedRef.current = 0;
      skillPauseElapsedRef.current = 0;
      holdBlockedRef.current = false;
      phaseRef.current = 'pressing';

      setState({
        inputPhase: 'pressing',
        origin: { x, y },
        hoveredDir: null,
        skillPauseProgress: 0,
      });
    },
    [enabled]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || pointerIdRef.current !== e.pointerId || !originRef.current) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const dx = x - originRef.current.x;
      const dy = y - originRef.current.y;
      const dist = Math.hypot(dx, dy);

      if (phaseRef.current === 'pressing') {
        if (dist >= config.swipeDistancePx) {
          const dir = resolveSwipeDir(dx, dy);
          if (dir) {
            // Rule 1: Immediate defense/parry on swipe threshold without waiting for pointerup
            phaseRef.current = 'swipeConsumed';
            setState((prev) => ({ ...prev, inputPhase: 'swipeConsumed' }));
            callbacksRef.current.onSwipeDefense(dir);
          }
        }
      } else if (phaseRef.current === 'skillMenu') {
        // Rule 4: Highlight skill when swiped >= threshold; return near center to cancel
        let nextDir: CombatDir | null = null;
        if (dist >= config.swipeDistancePx) {
          nextDir = resolveSwipeDir(dx, dy);
        } else if (dist < config.swipeDistancePx * 0.65) {
          nextDir = null;
        } else {
          nextDir = hoveredDirRef.current;
        }

        if (nextDir !== hoveredDirRef.current) {
          hoveredDirRef.current = nextDir;
          setState((prev) =>
            prev.inputPhase === 'skillMenu' ? { ...prev, hoveredDir: nextDir } : prev
          );
        }
      }
    },
    [enabled, config.swipeDistancePx]
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (pointerIdRef.current !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const currentPhase = phaseRef.current;
      const selectedDir = hoveredDirRef.current;

      if (currentPhase === 'pressing') {
        // Rule 2: Tap basic attack if released before hold & under swipe distance
        if (pressElapsedRef.current < config.holdThresholdMs || holdBlockedRef.current) {
          callbacksRef.current.onTapAttack();
        }
        resetToIdle(false);
      } else if (currentPhase === 'skillMenu') {
        resetToIdle(true);
        if (selectedDir) {
          callbacksRef.current.onUseSkill(selectedDir);
        }
      } else {
        resetToIdle(false);
      }
    },
    [config.holdThresholdMs, resetToIdle]
  );

  const handlePointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (pointerIdRef.current !== e.pointerId) return;
      resetToIdle(true);
    },
    [resetToIdle]
  );

  return {
    inputState: state,
    bindPointer: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
    },
  };
}
