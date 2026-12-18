import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useLoading } from "../../context/LoadingProvider";
import { setAllTimeline, setCharTimeline } from "../utils/GsapScroll";
import { charScrollState } from "./scrollState";
import {
  BLINK_FULL_FRAME,
  BLINK_HALF_FRAME,
  HERO_POSES,
  HERO_SHEETS_COUNT,
} from "./heroPoses";

const HERO_W = 680;
const HERO_H = 720;
const HERO_COLS = 5;
const HERO_PER_SHEET = 20;
const HERO_SHEETS = HERO_SHEETS_COUNT;

const SCROLL_W = 640;
const SCROLL_H = 500;
const SCROLL_COLS = 5;
const SCROLL_PER_SHEET = 20;
const SCROLL_SHEETS = 6;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function getNearestHeroPoseFrame(
  curX: number,
  curY: number,
  activeFrame: number
): number {
  if (Math.hypot(curX, curY) < 0.04) return 0;

  let bestFrame = 0;
  let bestDist = Infinity;
  let activeDist = Infinity;
  for (let i = 0; i < HERO_POSES.length; i++) {
    const p = HERO_POSES[i];
    const d = (curX - p.x) * (curX - p.x) + (curY - p.y) * (curY - p.y);
    if (p.frame === activeFrame) activeDist = d;
    if (d < bestDist) {
      bestDist = d;
      bestFrame = p.frame;
    }
  }
  if (activeFrame !== 0 && activeDist !== Infinity && bestDist > activeDist * 0.93) {
    return activeFrame;
  }
  return bestFrame;
}

function drawSpriteCover(
  ctx: CanvasRenderingContext2D,
  sheets: HTMLImageElement[],
  frameIdx: number,
  fw: number,
  fh: number,
  cols: number,
  perSheet: number,
  cw: number,
  ch: number,
  alpha: number,
  yBias = 1.0,
  zoom = 1.0
) {
  if (alpha <= 0.005) return;
  const total = perSheet * sheets.length;
  const idx = ((Math.round(frameIdx) % total) + total) % total;
  const sheetIdx = Math.floor(idx / perSheet);
  const sheet = sheets[sheetIdx];
  if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;

  const localIdx = idx % perSheet;
  const row = Math.floor(localIdx / cols);
  const col = localIdx % cols;
  const sx = col * fw;
  const sy = row * fh;

  const imgAspect = fw / fh;
  const canvasAspect = cw / ch;
  let drawW = cw;
  let drawH = ch;

  if (imgAspect > canvasAspect) {
    drawW = cw * zoom;
    drawH = (cw / imgAspect) * zoom;
  } else {
    drawH = ch * zoom;
    drawW = ch * imgAspect * zoom;
  }
  const offsetX = (cw - drawW) / 2;
  const offsetY = (ch - drawH) * yBias;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sheet, sx, sy, fw, fh, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

const Scene = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverDivRef = useRef<HTMLDivElement>(null);
  const { setLoading } = useLoading();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;

    const heroSheets: HTMLImageElement[] = new Array(HERO_SHEETS);
    const scrollSheets: HTMLImageElement[] = new Array(SCROLL_SHEETS);
    const totalSheets = HERO_SHEETS + SCROLL_SHEETS;
    let loadedSheets = 0;
    let timelineInitialized = false;

    const initTimelinesOnce = () => {
      if (timelineInitialized || disposed) return;
      timelineInitialized = true;
      gsap.to(".character-rim", {
        opacity: 1,
        duration: 1.2,
        ease: "power2.out",
      });
      setCharTimeline(null, null);
      setAllTimeline();
    };

    const onSheetDone = () => {
      if (disposed) return;
      loadedSheets += 1;
      const pct = Math.min(
        100,
        Math.round((loadedSheets / totalSheets) * 100)
      );
      setLoading(pct);
      if (loadedSheets >= totalSheets) {
        initTimelinesOnce();
      }
    };

    for (let i = 0; i < HERO_SHEETS; i++) {
      const img = new Image();
      img.decoding = "async";
      img.onload = onSheetDone;
      img.onerror = onSheetDone;
      img.src = `/frames/hero_${i}.webp`;
      heroSheets[i] = img;
    }

    for (let i = 0; i < SCROLL_SHEETS; i++) {
      const img = new Image();
      img.decoding = "async";
      img.onload = onSheetDone;
      img.onerror = onSheetDone;
      img.src = `/frames/scroll_${i}.webp`;
      scrollSheets[i] = img;
    }

    const fallbackTimer = window.setTimeout(() => {
      if (!disposed) {
        setLoading(100);
        initTimelinesOnce();
      }
    }, 3500);

    let width = 620;
    let height = 720;
    const updateSize = () => {
      const parent = containerRef.current;
      const parentH = parent ? parent.clientHeight : Math.round(window.innerHeight * 0.8);
      const parentW = parent ? parent.clientWidth : window.innerWidth;
      height = Math.max(420, Math.round(parentH));
      width = Math.max(360, Math.min(Math.round(parentW * 0.56), 740));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    window.addEventListener("resize", updateSize);

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let activeHeroFrame = 0;
    let prevHeroFrame = 0;
    let heroBlend = 1;

    const onMouseMove = (e: MouseEvent) => {
      targetX = clamp(
        (e.clientX - window.innerWidth / 2) / (window.innerWidth * 0.36),
        -1,
        1
      );
      targetY = clamp(
        (e.clientY - window.innerHeight / 2) / (window.innerHeight * 0.36),
        -1,
        1
      );
    };

    const onMouseLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        const t = e.touches[0];
        targetX = clamp(
          (t.clientX - window.innerWidth / 2) / (window.innerWidth * 0.36),
          -1,
          1
        );
        targetY = clamp(
          (t.clientY - window.innerHeight / 2) / (window.innerHeight * 0.36),
          -1,
          1
        );
      }
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    let lastTime = performance.now();

    const render = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const smooth = 1 - Math.exp(-dt * 15.0);
      curX += (targetX - curX) * smooth;
      curY += (targetY - curY) * smooth;

      const scrollP = clamp(charScrollState.progress, 0, 1);

      ctx.clearRect(0, 0, width, height);

      if (scrollP <= 0.24) {
        const nextFrame =
          scrollP > 0.04 ? 0 : getNearestHeroPoseFrame(curX, curY, activeHeroFrame);

        if (nextFrame !== activeHeroFrame) {
          prevHeroFrame = activeHeroFrame;
          activeHeroFrame = nextFrame;
          heroBlend = 0;
        }
        heroBlend = Math.min(1, heroBlend + dt * 18); // ~55ms smooth 60fps micro-blend

        // Slow natural eye blink every 2 seconds when looking forward/about
        let drawFrame = activeHeroFrame;
        let isBlinking = false;
        if (activeHeroFrame === 0) {
          const blinkPhase = now % 2200;
          if (blinkPhase < 80) { drawFrame = BLINK_HALF_FRAME; isBlinking = true; }
          else if (blinkPhase < 200) { drawFrame = BLINK_FULL_FRAME; isBlinking = true; }
          else if (blinkPhase < 290) { drawFrame = BLINK_HALF_FRAME; isBlinking = true; }
        }

        if (!isBlinking && heroBlend < 0.98 && prevHeroFrame !== activeHeroFrame) {
          drawSpriteCover(
            ctx,
            heroSheets,
            prevHeroFrame,
            HERO_W,
            HERO_H,
            HERO_COLS,
            HERO_PER_SHEET,
            width,
            height,
            1 - heroBlend,
            1.0,
            1.02
          );
          drawSpriteCover(
            ctx,
            heroSheets,
            drawFrame,
            HERO_W,
            HERO_H,
            HERO_COLS,
            HERO_PER_SHEET,
            width,
            height,
            heroBlend,
            1.0,
            1.02
          );
        } else {
          drawSpriteCover(
            ctx,
            heroSheets,
            drawFrame,
            HERO_W,
            HERO_H,
            HERO_COLS,
            HERO_PER_SHEET,
            width,
            height,
            1,
            1.0,
            1.02
          );
        }
      } else if (scrollP <= 0.36) {
        // Seamless pull-back morph from front portrait to desk setup (frames 8..36)
        const t = (scrollP - 0.24) / 0.12;
        const idx = 8 + t * 28;
        drawSpriteCover(
          ctx,
          scrollSheets,
          idx,
          SCROLL_W,
          SCROLL_H,
          SCROLL_COLS,
          SCROLL_PER_SHEET,
          width,
          height,
          1,
          0.58,
          0.56
        );
      } else if (scrollP <= 0.72) {
        // Continuous constant-speed ping-pong typing (never pauses at endpoints)
        const periodMs = 4600;
        const phase = ((now % periodMs) / periodMs) * 2; // 0..2
        const tri = phase <= 1 ? phase : 2 - phase;     // 0..1..0 constant speed
        const idx = 36 + tri * 54;                      // frames 36..90
        drawSpriteCover(
          ctx,
          scrollSheets,
          idx,
          SCROLL_W,
          SCROLL_H,
          SCROLL_COLS,
          SCROLL_PER_SHEET,
          width,
          height,
          1,
          0.58,
          0.56
        );
      } else {
        const t = (scrollP - 0.72) / 0.28;
        const idx = clamp(94 + t * 25, 94, 119); // frames 94..119 (wave goodbye)
        drawSpriteCover(
          ctx,
          scrollSheets,
          idx,
          SCROLL_W,
          SCROLL_H,
          SCROLL_COLS,
          SCROLL_PER_SHEET,
          width,
          height,
          1,
          0.58,
          0.56
        );
      }

      // Subtle bright purple rim highlight without dulling the character
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      const rimTint = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.18,
        width * 0.5,
        height * 0.5,
        width * 0.68
      );
      rimTint.addColorStop(0, "rgba(194, 164, 255, 0)");
      rimTint.addColorStop(1, "rgba(194, 164, 255, 0.14)");
      ctx.fillStyle = rimTint;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Soft bottom-edge fade into #0b080c
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      const isDesk = scrollP > 0.24;
      const deskDrawH = (width / (SCROLL_W / SCROLL_H)) * 0.56;
      const imgBottom = isDesk
        ? Math.min(height, (height - deskDrawH) * 0.58 + deskDrawH)
        : height;
      const fadeGrad = ctx.createLinearGradient(0, Math.max(0, imgBottom - height * 0.14), 0, imgBottom);
      fadeGrad.addColorStop(0, "rgba(0,0,0,1)");
      fadeGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      window.clearTimeout(fallbackTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateSize);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [setLoading]);

  return (
    <div className="character-container">
      <div
        className="character-model"
        ref={containerRef}
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
        }}
      >
        <div className="character-rim"></div>
        <canvas ref={canvasRef} />
        <div className="character-hover" ref={hoverDivRef}></div>
      </div>
    </div>
  );
};

export default Scene;
