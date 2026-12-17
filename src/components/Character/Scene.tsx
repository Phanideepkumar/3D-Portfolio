import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useLoading } from "../../context/LoadingProvider";
import { setAllTimeline, setCharTimeline } from "../utils/GsapScroll";
import { charScrollState } from "./scrollState";

const HERO_COUNT = 80;
const SCROLL_COUNT = 80;

// Directional anchor frames in hero/ (0..79, sampled every 3rd frame of vid2)
// Ordered clockwise by atan2(dy, dx) from -PI to +PI
const DIRECTION_STOPS: Array<{ angle: number; frame: number }> = [
  { angle: -Math.PI, frame: 16 },       // Left
  { angle: -0.75 * Math.PI, frame: 68 }, // Up-Left
  { angle: -0.5 * Math.PI, frame: 60 },  // Up
  { angle: -0.25 * Math.PI, frame: 52 }, // Up-Right
  { angle: 0, frame: 40 },               // Right
  { angle: 0.25 * Math.PI, frame: 34 },  // Down-Right
  { angle: 0.5 * Math.PI, frame: 28 },   // Down
  { angle: 0.75 * Math.PI, frame: 22 },  // Down-Left
  { angle: Math.PI, frame: 16 },         // Left (wrap)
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

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  alpha: number
) {
  if (!img.complete || img.naturalWidth === 0 || alpha <= 0.005) return;
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const canvasAspect = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = 0;
  let offsetY = 0;

  if (imgAspect > canvasAspect) {
    drawH = h;
    drawW = h * imgAspect;
    offsetX = (w - drawW) / 2;
  } else {
    drawW = w;
    drawH = w / imgAspect;
    offsetY = (h - drawH) * 0.35;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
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

    // Preload hero & scroll WebP frames
    const heroFrames: HTMLImageElement[] = new Array(HERO_COUNT);
    const scrollFrames: HTMLImageElement[] = new Array(SCROLL_COUNT);
    const totalFrames = HERO_COUNT + SCROLL_COUNT;
    let loadedFrames = 0;
    let timelineInitialized = false;

    const initTimelinesOnce = () => {
      if (timelineInitialized || disposed) return;
      timelineInitialized = true;
      gsap.to(".character-rim", {
        opacity: 1,
        duration: 1.4,
        ease: "power2.out",
      });
      setCharTimeline(null, null);
      setAllTimeline();
    };

    const onFrameDone = () => {
      if (disposed) return;
      loadedFrames += 1;
      const pct = Math.min(100, Math.round((loadedFrames / totalFrames) * 100));
      setLoading(pct);
      if (loadedFrames >= totalFrames) {
        initTimelinesOnce();
      }
    };

    const loadSeq = (
      arr: HTMLImageElement[],
      count: number,
      basePath: string
    ) => {
      for (let i = 0; i < count; i++) {
        const img = new Image();
        img.decoding = "async";
        img.onload = onFrameDone;
        img.onerror = onFrameDone;
        img.src = `${basePath}/f${String(i).padStart(3, "0")}.webp`;
        arr[i] = img;
      }
    };

    loadSeq(heroFrames, HERO_COUNT, "/frames/hero");
    loadSeq(scrollFrames, SCROLL_COUNT, "/frames/scroll");

    // Safety fallback so loader never stalls on slow connections
    const fallbackTimer = window.setTimeout(() => {
      if (!disposed) {
        setLoading(100);
        initTimelinesOnce();
      }
    }, 3500);

    // Canvas sizing
    let width = 520;
    let height = 640;
    const updateSize = () => {
      const parent = containerRef.current;
      const maxW = parent ? Math.min(parent.clientWidth * 0.48, 540) : 520;
      const maxH = parent ? Math.min(parent.clientHeight * 0.92, 660) : 640;
      width = Math.max(300, Math.round(maxW));
      height = Math.max(360, Math.round(maxH));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    window.addEventListener("resize", updateSize);

    // Spring-damped cursor state
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const onMouseMove = (e: MouseEvent) => {
      targetX = clamp(
        (e.clientX - window.innerWidth / 2) / (window.innerWidth * 0.38),
        -1,
        1
      );
      targetY = clamp(
        (e.clientY - window.innerHeight / 2) / (window.innerHeight * 0.38),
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
          (t.clientX - window.innerWidth / 2) / (window.innerWidth * 0.38),
          -1,
          1
        );
        targetY = clamp(
          (t.clientY - window.innerHeight / 2) / (window.innerHeight * 0.38),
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

      // Smooth exponential spring toward cursor target
      const smooth = 1 - Math.exp(-dt * 8.5);
      curX += (targetX - curX) * smooth;
      curY += (targetY - curY) * smooth;

      ctx.clearRect(0, 0, width, height);

      const scrollP = clamp(charScrollState.progress, 0, 1);

      const drawHeroLayer = (layerAlpha: number) => {
        if (layerAlpha <= 0.005) return;
        const centerImg = heroFrames[0];
        const dist = Math.hypot(curX, curY);
        const dirStrength = clamp((dist - 0.08) / 0.65, 0, 1);

        if (dirStrength <= 0.01) {
          if (centerImg) drawCover(ctx, centerImg, width, height, layerAlpha);
        } else {
          const angle = Math.atan2(curY, curX);
          const { frameA, frameB, t } = getDirectionalFrames(angle);
          if (centerImg) {
            drawCover(
              ctx,
              centerImg,
              width,
              height,
              layerAlpha * (1 - dirStrength)
            );
          }
          const imgA = heroFrames[frameA];
          const imgB = heroFrames[frameB];
          if (imgA) {
            drawCover(
              ctx,
              imgA,
              width,
              height,
              layerAlpha * dirStrength * (1 - t)
            );
          }
          if (imgB && frameB !== frameA) {
            drawCover(ctx, imgB, width, height, layerAlpha * dirStrength * t);
          }
        }
      };

      const drawScrollLayer = (layerAlpha: number, p: number) => {
        if (layerAlpha <= 0.005) return;
        const exactIdx = clamp(p, 0, 1) * (SCROLL_COUNT - 1);
        const idxA = Math.floor(exactIdx);
        const idxB = Math.min(SCROLL_COUNT - 1, idxA + 1);
        const frac = exactIdx - idxA;

        const imgA = scrollFrames[idxA];
        const imgB = scrollFrames[idxB];
        if (imgA) drawCover(ctx, imgA, width, height, layerAlpha * (1 - frac));
        if (imgB && idxB !== idxA) {
          drawCover(ctx, imgB, width, height, layerAlpha * frac);
        }
      };

      if (scrollP <= 0.005) {
        drawHeroLayer(1);
      } else if (scrollP < 0.045) {
        const cross = (scrollP - 0.005) / 0.04;
        drawHeroLayer(1 - cross);
        drawScrollLayer(cross, scrollP);
      } else {
        drawScrollLayer(1, scrollP);
      }

      // Soft elliptical vignette mask so edges melt smoothly into #0b080c
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      const cx = width / 2;
      const cy = height * 0.48;
      const rx = width * 0.5;
      const ry = height * 0.52;
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.46, 0, 0, rx * 0.98);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.65, "rgba(0,0,0,0.88)");
      grad.addColorStop(0.88, "rgba(0,0,0,0.28)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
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
