import { useEffect, useRef } from 'react';
import { BambooForestEngine } from '../utils/BambooForestEngine';

interface BambooBackgroundProps {
  paused: boolean;
  speedMultiplier?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function BambooBackground({ paused, speedMultiplier = 1.0 }: BambooBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const floorViewportRef = useRef<HTMLDivElement | null>(null);
  const floorPlaneRef = useRef<HTMLDivElement | null>(null);
  const mistRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BambooForestEngine | null>(null);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;

    Promise.all([
      loadImage('/assets/bg/bamboo_a.png'),
      loadImage('/assets/bg/bamboo_b.png'),
    ]).then(([bambooA, bambooB]) => {
      if (cancelled || !canvasRef.current) return;

      const engine = new BambooForestEngine(canvasRef.current, bambooA, bambooB, {
        width: 360,
        height: 800,
        targetFps: 20,
        floorPlaneEl: floorPlaneRef.current,
        floorViewportEl: floorViewportRef.current,
        mistEl: mistRef.current,
      });
      engine.setPaused(paused);
      engine.speedMultiplier = speedMultiplier;
      engineRef.current = engine;
      engine.render();

      let last = performance.now();
      let accum = 0;
      const step = 1 / engine.targetFps;

      const loop = (ts: number) => {
        const dt = (ts - last) / 1000;
        last = ts;
        accum += Math.min(dt, 0.2);
        if (accum >= step) {
          const steps = Math.floor(accum / step);
          accum -= steps * step;
          engine.update(steps * step);
          engine.render();
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setPaused(paused);
    }
  }, [paused]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.speedMultiplier = speedMultiplier;
    }
  }, [speedMultiplier]);

  return (
    <>
      <div className="sky-bg" />
      <div ref={floorViewportRef} className="floor-viewport">
        <div ref={floorPlaneRef} className="floor-plane" />
        <div className="floor-vignette-bottom" />
      </div>
      <div ref={mistRef} className="horizon-mist" />
      <canvas ref={canvasRef} width={360} height={800} className="forest-canvas" />
    </>
  );
}
