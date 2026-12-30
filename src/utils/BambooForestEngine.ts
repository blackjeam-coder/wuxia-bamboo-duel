interface BambooTierItem {
  tier: 0 | 1 | 2; // 0: 원경, 1: 중경, 2: 근경
  side: -1 | 1;
  progress: number; // 0 -> 1 각 레이어 내 수평 스윕 진행도
  type: 'A' | 'B';
  flipX: boolean;
  scaleVar: number;
  yJitter: number;
  swayPhase: number;
  swaySpeed: number;
}

interface TierSpec {
  countPerSide: number;
  scale: number;
  alpha: number;
  speed: number;
  baseYOffset: number;
  yTravel: number; // 앞쪽(화면 하단)으로 내려오는 이동 거리
  xStart: number;  // 중앙으로부터 시작 거리
  xEnd: number;    // 소폭 바깥으로 빠지는 거리
}

const TIER_SPECS: Record<0 | 1 | 2, TierSpec> = {
  // 원경: 등장 시작점(xStart)을 안쪽으로 30px 당김 + 전체 20px 하향
  0: { countPerSide: 6, scale: 0.36, alpha: 0.62, speed: 0.16, baseYOffset: 32, yTravel: 95, xStart: 148, xEnd: 204 },
  // 중경: 스케일 50% 확대 + 안쪽 침범 방지를 위해 바깥으로 보정 이동 + 전체 20px 하향
  1: { countPerSide: 5, scale: 0.60, alpha: 0.88, speed: 0.28, baseYOffset: 95, yTravel: 155, xStart: 230, xEnd: 272 },
  // 근경: 스케일 50% 확대 + 안쪽 침범 방지 및 바깥쪽 페이드아웃 유지 + 전체 20px 하향
  2: { countPerSide: 3, scale: 0.87, alpha: 0.82, speed: 0.42, baseYOffset: 185, yTravel: 225, xStart: 293, xEnd: 393 },
};

export interface BambooForestOptions {
  width?: number;
  height?: number;
  targetFps?: number;
  floorPlaneEl?: HTMLElement | null;
  floorViewportEl?: HTMLElement | null;
  mistEl?: HTMLElement | null;
}

/**
 * 1인칭 무협 대나무 숲길 2D 레이어 배경 엔진 (원·중·근경 3단계 + 완만한 2D 바닥)
 */
export class BambooForestEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bambooA: HTMLImageElement;
  private bambooB: HTMLImageElement;
  private floorPlaneEl: HTMLElement | null;
  private floorViewportEl: HTMLElement | null;
  private mistEl: HTMLElement | null;

  readonly width: number;
  readonly height: number;
  readonly horizonY: number;
  readonly targetFps: number;

  paused = false;
  speedMultiplier = 1.0;
  enableBob = false;

  private floorOffsetY = 0;
  private stepPhase = 0;
  private readonly stepDuration = 0.9;

  private pool: BambooTierItem[] = [];
  private lastType: Record<string, 'A' | 'B' | null> = { '-1': null, '1': null };
  private streakCount: Record<string, number> = { '-1': 0, '1': 0 };

  constructor(
    canvas: HTMLCanvasElement,
    bambooA: HTMLImageElement,
    bambooB: HTMLImageElement,
    options: BambooForestOptions = {}
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D context unavailable');
    this.ctx = context;

    this.bambooA = bambooA;
    this.bambooB = bambooB;
    this.floorPlaneEl = options.floorPlaneEl ?? null;
    this.floorViewportEl = options.floorViewportEl ?? null;
    this.mistEl = options.mistEl ?? null;

    this.width = options.width ?? 360;
    this.height = options.height ?? 800;
    this.horizonY = Math.round(this.height * 0.6);
    this.targetFps = options.targetFps ?? 20;

    this.initPool();
  }

  private pickType(side: -1 | 1): 'A' | 'B' {
    const key = String(side);
    let candidate: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
    if (this.lastType[key] === candidate && this.streakCount[key] >= 2) {
      candidate = candidate === 'A' ? 'B' : 'A';
    }
    if (this.lastType[key] === candidate) {
      this.streakCount[key]++;
    } else {
      this.lastType[key] = candidate;
      this.streakCount[key] = 1;
    }
    return candidate;
  }

  private randomizeItem(item: BambooTierItem, tier: 0 | 1 | 2, side: -1 | 1, progress: number): void {
    item.tier = tier;
    item.side = side;
    item.progress = progress;
    item.type = this.pickType(side);
    item.flipX = Math.random() < 0.5;
    item.scaleVar = 0.9 + Math.random() * 0.2;
    item.yJitter = (Math.random() - 0.5) * 26;
    item.swayPhase = Math.random() * Math.PI * 2;
    item.swaySpeed = 0.8 + Math.random() * 0.5;
  }

  private initPool(): void {
    this.pool = [];
    const tiers: Array<0 | 1 | 2> = [0, 1, 2];
    for (const tier of tiers) {
      const spec = TIER_SPECS[tier];
      for (let i = 0; i < spec.countPerSide; i++) {
        const pL = (i / spec.countPerSide + Math.random() * 0.08) % 1;
        const pR = ((i + 0.5) / spec.countPerSide + Math.random() * 0.08) % 1;

        const leftItem = {} as BambooTierItem;
        this.randomizeItem(leftItem, tier, -1, pL);
        this.pool.push(leftItem);

        const rightItem = {} as BambooTierItem;
        this.randomizeItem(rightItem, tier, 1, pR);
        this.pool.push(rightItem);
      }
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  update(dt: number): void {
    if (this.paused) return;

    const effDt = Math.min(dt, 0.05) * this.speedMultiplier;
    this.stepPhase = (this.stepPhase + (effDt * Math.PI * 2) / this.stepDuration) % (Math.PI * 2);
    const p = this.stepPhase / (Math.PI * 2);

    const stride = p < 0.58 ? Math.sin((p / 0.58) * Math.PI) : 0;
    const speedFactor = 0.22 + 1.08 * stride;

    if (this.floorPlaneEl) {
      const planeW = this.floorPlaneEl.clientWidth || this.width;
      const tileH = planeW * (768 / 1024);
      const currentPxSpeed = 36 * this.speedMultiplier * speedFactor;
      this.floorOffsetY = (this.floorOffsetY + currentPxSpeed * effDt) % tileH;
      this.floorPlaneEl.style.backgroundPositionY = `${this.floorOffsetY.toFixed(2)}px`;
    }

    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i];
      const spec = TIER_SPECS[item.tier];
      item.progress += spec.speed * speedFactor * effDt;
      item.swayPhase += effDt * item.swaySpeed;

      if (item.progress >= 1.0) {
        this.randomizeItem(item, item.tier, item.side, item.progress - 1.0);
      }
    }
  }

  render(): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    let bobY = 0;
    if (this.enableBob) {
      const p = this.stepPhase / (Math.PI * 2);
      const lift = p < 0.58 ? -Math.sin((p / 0.58) * Math.PI) * 1.2 : 0;
      const thud = Math.exp(-Math.pow((p - 0.63) / 0.09, 2)) * 1.0;
      bobY = lift + thud;
    }

    if (this.floorViewportEl) {
      this.floorViewportEl.style.transform = `translateY(${bobY.toFixed(2)}px)`;
    }
    if (this.mistEl) {
      this.mistEl.style.transform = `translateY(${bobY.toFixed(2)}px)`;
    }

    const hy = this.horizonY + bobY;
    ctx.clearRect(0, 0, W, H);

    // 원경(0) -> 중경(1) -> 근경(2) 순으로 2D 레이어 합성
    const centerX = W * 0.5;
    for (let tier = 0 as 0 | 1 | 2; tier <= 2; tier = (tier + 1) as 0 | 1 | 2) {
      const spec = TIER_SPECS[tier];
      for (let i = 0; i < this.pool.length; i++) {
        const item = this.pool[i];
        if (item.tier !== tier) continue;

        const img = item.type === 'A' ? this.bambooA : this.bambooB;
        const t = item.progress;

        // 2D 레이어 고정 스케일 + 극미세 전진감(1.0 -> 1.12)만 적용
        const scale = spec.scale * item.scaleVar * (1.0 + 0.12 * t);
        const drawW = img.width * scale;
        const drawH = img.height * scale;

        const distFromCenter = spec.xStart + (spec.xEnd - spec.xStart) * t;
        const screenX = centerX + item.side * distFromCenter;
        const groundY = hy + spec.baseYOffset + item.yJitter + t * spec.yTravel;

        // 양 끝 페이드 (근경 티어 2는 t=0.58부터 일찍 투명해지며 시야 확보)
        const fadeOutStart = tier === 2 ? 0.58 : 0.8;
        let fade = 1.0;
        if (t < 0.18) fade = t / 0.18;
        else if (t > fadeOutStart) fade = (1.0 - t) / (1.0 - fadeOutStart);

        const alpha = spec.alpha * Math.max(0, Math.min(1, fade));
        if (alpha <= 0.01) continue;

        const sway = Math.sin(item.swayPhase) * 0.012;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(screenX, groundY);
        ctx.rotate(sway);
        if (item.flipX) ctx.scale(-1, 1);
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.96, drawW, drawH);
        ctx.restore();
      }
    }
  }
}
