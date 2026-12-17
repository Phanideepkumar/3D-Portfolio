import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useLoading } from "../../context/LoadingProvider";
import { setAllTimeline, setCharTimeline } from "../utils/GsapScroll";
import { charScrollState } from "./scrollState";

const HERO_W = 440;
const HERO_H = 440;
const HERO_COLS = 8;
const HERO_PER_SHEET = 40;
const HERO_SHEETS = 3;

const SCROLL_COUNT = 120;
const SCROLL_W = 380;
const SCROLL_H = 675;
const SCROLL_COLS = 8;
const SCROLL_PER_SHEET = 24;
const SCROLL_SHEETS = 5;

// Directional anchor frames in hero (0..119, sampled every 2nd frame of vid2)
// Ordered clockwise by atan2(dy, dx) from -PI to +PI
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

function getDirectionalFrames(angle: number): {
  frameA: number;
  frameB: number;
  t: number;
} {
  for (let i = 0; i < DIRECTION_STOPS.length - 1; i++) {
    const a = DIRECTION_STOPS[i];
    const b = DIRECTION_STOPS[i + 1];
    if (angle >= a.angle && angle <= b.angle) {
      const span = b.angle - a.angle || 1;
      return {
        frameA: a.frame,
        frameB: b.frame,
        t: clamp((angle - a.angle) / span, 0, 1),
      };
    }
  }
  return { frameA: 0, frameB: 0, t: 0 };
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
  yBias = 0.42
) {
  if (alpha <= 0.005) return;
  const sheetIdx = Math.floor(frameIdx / perSheet);
  const sheet = sheets[sheetIdx];
  if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;

  const localIdx = frameIdx % perSheet;
  const row = Math.floor(localIdx / cols);
  const col = localIdx % cols;
  const sx = col * fw;
  const sy = row * fh;

  const imgAspect = fw / fh;
  const canvasAspect = cw / ch;
  let drawW = cw;
  let drawH = ch;
  let offsetX = 0;
  let offsetY = 0;

  if (imgAspect > canvasAspect) {
    drawW = cw;
    drawH = cw / imgAspect;
    offsetY = (ch - drawH) * yBias;
  } else {
    drawH = ch;
    drawW = ch * imgAspect;
    offsetX = (cw - drawW) / 2;
  }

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

    let width = 520;
    let height = 660;
    const updateSize = () => {
      const parent = containerRef.current;
      const maxW = parent ? Math.min(parent.clientWidth * 0.52, 560) : 520;
      const maxH = parent ? Math.min(parent.clientHeight * 0.96, 700) : 660;
      width = Math.max(320, Math.round(maxW));
      height = Math.max(400, Math.round(maxH));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    window.addEventListener("resize", updateSize);

    // Snappy spring-damped cursor state
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const onMouseMove = (e: MouseEvent) => {
      targetX = clamp(
        (e.clientX - window.innerWidth / 2) / (window.innerWidth * 0.35),
        -1,
        1
      );
      targetY = clamp(
        (e.clientY - window.innerHeight / 2) / (window.innerHeight * 0.35),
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
          (t.clientX - window.innerWidth / 2) / (window.innerWidth * 0.35),
          -1,
          1
        );
        targetY = clamp(
          (t.clientY - window.innerHeight / 2) / (window.innerHeight * 0.35),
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

      ctx.clearRect(0, 0, width, height);

      const scrollP = clamp(charScrollState.progress, 0, 1);

      const drawHeroLayer = (layerAlpha: number) => {
        if (layerAlpha <= 0.005) return;
        const dist = Math.hypot(curX, curY);
        const dirStrength = clamp((dist - 0.06) / 0.62, 0, 1);

        if (dirStrength <= 0.01) {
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
            layerAlpha,
            0.48
          );
        } else {
          const angle = Math.atan2(curY, curX);
          const { frameA, frameB, t } = getDirectionalFrames(angle);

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
            layerAlpha * (1 - dirStrength),
            0.48
          );
          drawSpriteCover(
            ctx,
            heroSheets,
            frameA,
            HERO_W,
            HERO_H,
            HERO_COLS,
            HERO_PER_SHEET,
            width,
            height,
            layerAlpha * dirStrength * (1 - t),
            0.48
          );
          if (frameB !== frameA) {
            drawSpriteCover(
              ctx,
              heroSheets,
              frameB,
              HERO_W,
              HERO_H,
              HERO_COLS,
              HERO_PER_SHEET,
              width,
              height,
              layerAlpha * dirStrength * t,
              0.48
            );
          }
        }
      };

      const drawScrollLayer = (layerAlpha: number, p: number) => {
        if (layerAlpha <= 0.005) return;
        let exactIdx = clamp(p, 0, 1) * (SCROLL_COUNT - 1);

        // Live typing motion while resting in the desk-typing range (What I Do)
        if (p >= 0.25 && p <= 0.72) {
          const typingOsc = Math.sin(now * 0.006) * 4;
          exactIdx = clamp(exactIdx + typingOsc, 24, 74);
        }

        const idxA = Math.floor(exactIdx);
        const idxB = Math.min(SCROLL_COUNT - 1, idxA + 1);
        const frac = exactIdx - idxA;

        drawSpriteCover(
          ctx,
          scrollSheets,
          idxA,
          SCROLL_W,
          SCROLL_H,
          SCROLL_COLS,
          SCROLL_PER_SHEET,
          width,
          height,
          layerAlpha * (1 - frac),
          0.5
        );
        if (idxB !== idxA) {
          drawSpriteCover(
            ctx,
            scrollSheets,
            idxB,
            SCROLL_W,
            SCROLL_H,
            SCROLL_COLS,
            SCROLL_PER_SHEET,
            width,
            height,
            layerAlpha * frac,
            0.5
          );
        }
      };

      if (scrollP <= 0.005) {
        drawHeroLayer(1);
      } else if (scrollP < 0.035) {
        // Quick fade-out of hero portrait -> fade-in of desk scene (avoids double-exposure)
        const p = (scrollP - 0.005) / 0.03;
        if (p < 0.5) {
          drawHeroLayer(1 - p * 2);
        } else {
          drawScrollLayer((p - 0.5) * 2, scrollP);
        }
      } else {
        drawScrollLayer(1, scrollP);
      }

      // Soft bottom-edge fade aligned to the drawn portrait/desk bottom
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      const imgBottom = scrollP < 0.02 ? height * 0.48 + width * 0.5 : height;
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
