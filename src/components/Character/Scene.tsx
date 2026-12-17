import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useLoading } from "../../context/LoadingProvider";
import { setAllTimeline, setCharTimeline } from "../utils/GsapScroll";
import { charScrollState } from "./scrollState";

const HERO_COUNT = 120;
const HERO_W = 440;
const HERO_H = 440;
const HERO_COLS = 8;
const HERO_PER_SHEET = 40;
const HERO_SHEETS = 3;

const SCROLL_W = 380;
const SCROLL_H = 675;
const SCROLL_COLS = 8;
const SCROLL_PER_SHEET = 24;
const SCROLL_SHEETS = 5;

// Directional anchor frames in hero (0..119, sampled every 2nd frame of vid2)
const DIRECTION_STOPS: Array<{ angle: number; frame: number }> = [
  { angle: -Math.PI, frame: 24 },        // Left
  { angle: -0.75 * Math.PI, frame: 102 }, // Up-Left
  { angle: -0.5 * Math.PI, frame: 90 },   // Up
  { angle: -0.25 * Math.PI, frame: 78 },  // Up-Right
  { angle: 0, frame: 60 },                // Right
  { angle: 0.25 * Math.PI, frame: 51 },   // Down-Right
  { angle: 0.5 * Math.PI, frame: 42 },    // Down
  { angle: 0.75 * Math.PI, frame: 33 },   // Down-Left
  { angle: Math.PI, frame: 24 },          // Left (wrap)
];

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function getTargetHeroFrame(curX: number, curY: number): number {
  const dist = Math.hypot(curX, curY);
  if (dist < 0.12) return 0;

  const angle = Math.atan2(curY, curX);
  for (let i = 0; i < DIRECTION_STOPS.length - 1; i++) {
    const a = DIRECTION_STOPS[i];
    const b = DIRECTION_STOPS[i + 1];
    if (angle >= a.angle && angle <= b.angle) {
      const span = b.angle - a.angle || 1;
      const t = clamp((angle - a.angle) / span, 0, 1);
      let diff = b.frame - a.frame;
      if (diff > HERO_COUNT / 2) diff -= HERO_COUNT;
      if (diff < -HERO_COUNT / 2) diff += HERO_COUNT;
      return (a.frame + diff * t + HERO_COUNT) % HERO_COUNT;
    }
  }
  return 0;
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
  yBias = 0.48,
  zoom = 1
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

    let width = 580;
    let height = 700;
    const updateSize = () => {
      const parent = containerRef.current;
      const maxW = parent ? Math.min(parent.clientWidth * 0.56, 620) : 580;
      const maxH = parent ? Math.min(parent.clientHeight * 0.98, 740) : 700;
      width = Math.max(340, Math.round(maxW));
      height = Math.max(420, Math.round(maxH));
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
    let displayHeroFrame = 0;

    const onMouseMove = (e: MouseEvent) => {
      targetX = clamp(
        (e.clientX - window.innerWidth / 2) / (window.innerWidth * 0.34),
        -1,
        1
      );
      targetY = clamp(
        (e.clientY - window.innerHeight / 2) / (window.innerHeight * 0.34),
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
          (t.clientX - window.innerWidth / 2) / (window.innerWidth * 0.34),
          -1,
          1
        );
        targetY = clamp(
          (t.clientY - window.innerHeight / 2) / (window.innerHeight * 0.34),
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

      const smooth = 1 - Math.exp(-dt * 14);
      curX += (targetX - curX) * smooth;
      curY += (targetY - curY) * smooth;

      const scrollP = clamp(charScrollState.progress, 0, 1);

      const targetHeroFrame =
        scrollP > 0.02 ? 0 : getTargetHeroFrame(curX, curY);
      let diff = targetHeroFrame - displayHeroFrame;
      if (diff > HERO_COUNT / 2) diff -= HERO_COUNT;
      if (diff < -HERO_COUNT / 2) diff += HERO_COUNT;
      const maxStep = Math.max(1, dt * 80);
      if (Math.abs(diff) <= maxStep) {
        displayHeroFrame = targetHeroFrame;
      } else {
        displayHeroFrame =
          (displayHeroFrame + Math.sign(diff) * maxStep + HERO_COUNT) %
          HERO_COUNT;
      }

      ctx.clearRect(0, 0, width, height);

      let showingHero = true;

      if (scrollP <= 0.28) {
        showingHero = true;
        const heroFrame = scrollP > 0.04 ? 0 : displayHeroFrame;
        drawSpriteCover(
          ctx,
          heroSheets,
          heroFrame,
          HERO_W,
          HERO_H,
          HERO_COLS,
          HERO_PER_SHEET,
          width,
          height,
          1,
          0.74,
          1.22
        );
      } else if (scrollP < 0.34) {
        const p = (scrollP - 0.28) / 0.06;
        if (p < 0.5) {
          showingHero = true;
          drawSpriteCover(
            ctx,
            heroSheets,
            0,
            HERO_W,
            HERO_H,
            HERO_COLS,
            HERO_PER_SHEET,
            width,
            height,
            1 - p * 2,
            0.74,
            1.22
          );
        } else {
          showingHero = false;
          drawSpriteCover(
            ctx,
            scrollSheets,
            26,
            SCROLL_W,
            SCROLL_H,
            SCROLL_COLS,
            SCROLL_PER_SHEET,
            width,
            height,
            (p - 0.5) * 2,
            0.5,
            1.04
          );
        }
      } else if (scrollP <= 0.72) {
        showingHero = false;
        const t = (scrollP - 0.34) / 0.38;
        const baseIdx = 26 + t * 44;
        const typingOsc = Math.sin(now * 0.008) * 5;
        const idx = clamp(baseIdx + typingOsc, 24, 73);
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
          0.5,
          1.04
        );
      } else {
        showingHero = false;
        const t = (scrollP - 0.72) / 0.28;
        const idx = clamp(78 + t * 30, 78, 108);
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
          0.5,
          1.04
        );
      }

      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      const heroDrawH = width * 1.22;
      const heroOffsetY = (height - heroDrawH) * 0.74;
      const imgBottom = showingHero
        ? Math.min(height, heroOffsetY + heroDrawH)
        : height;
      const fadeStart = Math.max(0, imgBottom - height * 0.16);
      const fadeGrad = ctx.createLinearGradient(0, fadeStart, 0, imgBottom);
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
          alignItems: "center",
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
