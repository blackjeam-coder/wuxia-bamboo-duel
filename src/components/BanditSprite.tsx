import { useEffect, useRef } from 'react';
import { BANDIT_ENEMY } from '../data/banditData';
import type { BanditAnimState } from '../types/combat';

interface BanditSpriteProps {
  state: BanditAnimState;
  hpRatio: number;
  timeScale?: number;
  onActionComplete?: (finishedState: BanditAnimState) => void;
}

const IMG_W = 288;
const IMG_H = 320;
const ANCHOR_X = 144;
const ANCHOR_Y = 307;
const NECK_Y = 64;

export function BanditSprite({ state, hpRatio, timeScale = 1, onActionComplete }: BanditSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const stateRef = useRef(state);
  stateRef.current = state;
  const timeScaleRef = useRef(timeScale);
  timeScaleRef.current = timeScale;

  useEffect(() => {
    const urls = new Set<string>();
    Object.values(BANDIT_ENEMY.animations).forEach((cfg) => {
      cfg.frames.forEach((src) => urls.add(src));
    });
    urls.forEach((src) => {
      if (!cacheRef.current.has(src)) {
        const img = new Image();
        img.src = src;
        cacheRef.current.set(src, img);
      }
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
    canvas.width = IMG_W * dpr;
    canvas.height = IMG_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const activeState: BanditAnimState =
      state === 'idle' && hpRatio <= BANDIT_ENEMY.lowHpThreshold ? 'idle_low_hp' : state;
    const cfg = BANDIT_ENEMY.animations[activeState];

    let frameIdx = 0;
    let lastTs = performance.now();
    let simStateMs = 0;
    let simFrameMs = 0;
    let notified = false;
    let rafId = 0;

    const render = (ts: number) => {
      const dtMs = Math.max(0, Math.min(ts - lastTs, 50)) * timeScaleRef.current;
      lastTs = ts;
      simStateMs += dtMs;
      simFrameMs += dtMs;

      ctx.clearRect(0, 0, IMG_W, IMG_H);

      // Ground shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ANCHOR_X, ANCHOR_Y - 1, activeState === 'death' && frameIdx === 1 ? 68 : 54, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const elapsedFrame = simFrameMs;
      const dur = cfg.durationsMs[frameIdx] ?? 120;

      if (activeState === 'idle' || activeState === 'idle_low_hp') {
        const img = cacheRef.current.get(cfg.frames[0]);
        if (img?.complete) {
          const cycle = activeState === 'idle_low_hp' ? 0.85 : 1.2;
          const amp = activeState === 'idle_low_hp' ? 0.0085 : 0.006;
          const phase = (simStateMs / 1000 / cycle) * Math.PI * 2;
          const s = Math.sin(phase);
          const scaleY = 1 + amp * s;
          const scaleX = 1 - amp * 0.25 * s;
          const dyNeck = (NECK_Y - ANCHOR_Y) * (scaleY - 1);

          // Normalize any source resolution (e.g. 576x1024 idle_low_hp) to IMG_H height
          const heightScale = IMG_H / img.height;
          const dw = img.width * heightScale;
          const dx = (IMG_W - dw) * 0.5;
          const srcNeckY = NECK_Y / heightScale;

          ctx.save();
          ctx.translate(ANCHOR_X, ANCHOR_Y);
          ctx.scale(scaleX, scaleY);
          ctx.translate(-ANCHOR_X, -ANCHOR_Y);
          ctx.drawImage(
            img,
            0,
            srcNeckY,
            img.width,
            img.height - srcNeckY,
            dx,
            NECK_Y,
            dw,
            IMG_H - NECK_Y
          );
          ctx.restore();

          ctx.drawImage(img, 0, 0, img.width, srcNeckY + 1, dx, dyNeck, dw, NECK_Y + 1);
        }
      } else {
        if (elapsedFrame >= dur) {
          if (frameIdx < cfg.frames.length - 1) {
            frameIdx++;
            simFrameMs = 0;
          } else if (cfg.loop) {
            frameIdx = 0;
            simFrameMs = 0;
          } else if (!notified && activeState !== 'death') {
            notified = true;
            onActionComplete?.(activeState);
          }
        }

        const img = cacheRef.current.get(cfg.frames[frameIdx]);
        if (img?.complete) {
          let shakeX = 0;
          if (activeState === 'hit') {
            const age = simStateMs;
            const rem = Math.max(0, 1 - age / 320);
            shakeX = Math.sin(age * 0.14) * 5 * rem;
          } else if (activeState === 'parry' && frameIdx === 0) {
            shakeX = Math.sin(simFrameMs * 0.18) * 2.5;
          }

          // Normalize by height (IMG_H) so wider slash canvases (768x1024, 576x1024) stay crisp and match idle scale
          const baseScale = IMG_H / img.height;
          const isSlashLeft = activeState === 'slash_left';
          const isSlashRight = activeState === 'slash_right';
          const scale = isSlashLeft
            ? baseScale * 0.95
            : isSlashRight
            ? baseScale * 0.985
            : baseScale;
          const dw = img.width * scale;
          const dh = img.height * scale;
          const dx = (IMG_W - dw) * 0.5 + shakeX;
          const isDeathKneel = activeState === 'death' && frameIdx === 1;
          const dy = isDeathKneel
            ? ANCHOR_Y - 941 * scale
            : isSlashLeft || isSlashRight
            ? ANCHOR_Y - 311 * (scale / baseScale)
            : IMG_H - dh;
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [state, hpRatio, onActionComplete]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '447px', height: '497px' }}
      className="pointer-events-none select-none shrink-0 drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
    />
  );
}
