"use client";

import { useEffect, useRef } from "react";

interface CricketFieldCanvasProps {
  /** Use "subtle" on text-heavy hero sections and "normal" on auth backdrops. */
  intensity?: "subtle" | "normal";
  className?: string;
}

interface ShotArc {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  progress: number;
  speed: number;
  isSix: boolean;
  isBoundary: boolean;
  opacity: number;
}

interface BoundaryRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  isSix: boolean;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  isGold: boolean;
}

interface CricketSeamParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  alpha: number;
}

interface CrowdFlash {
  x: number;
  y: number;
  life: number;
  duration: number;
  size: number;
}

/**
 * Cricket-specific ambient broadcast canvas (Hawk-Eye / Wagon Wheel inspired):
 * - Subtle 30-yard oval, boundary rope & central pitch strip overlay
 * - Tracing shot-arc ball trajectories with fading trails & boundary ripples
 * - Drifting floodlight dust motes & subtle drifting cricket-ball seam silhouettes
 * - Pauses on hidden tabs & respects prefers-reduced-motion: reduce
 */
export function CricketFieldCanvas({
  intensity = "normal",
  className = "",
}: CricketFieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    const alphaScale = intensity === "subtle" ? 0.62 : 0.95;

    let rafId: number | null = null;
    let width = 0;
    let height = 0;
    let lastTime = performance.now();
    let spawnTimer = 0.6;
    let isTabHidden = document.hidden;

    let arcs: ShotArc[] = [];
    let ripples: BoundaryRipple[] = [];
    let motes: DustMote[] = [];
    let balls: CricketSeamParticle[] = [];
    let flashes: CrowdFlash[] = [];
    let flashTimer = 0.2;

    const mouse = { x: -9999, y: -9999, active: false };

    const getFieldOrigin = () => ({
      cx: width * (width >= 1024 ? 0.56 : 0.5),
      cy: height * 0.62,
      rx: Math.min(width * 0.44, 520),
      ry: Math.min(height * 0.36, 290),
    });

    const initAmbient = () => {
      const area = width * height;
      const moteCount = Math.min(34, Math.max(14, Math.floor(area / 45000)));
      const ballCount = Math.min(5, Math.max(2, Math.floor(width / 360)));

      motes = Array.from({ length: moteCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.14,
        vy: -(0.12 + Math.random() * 0.22),
        size: 0.9 + Math.random() * 1.6,
        alpha: 0.14 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        isGold: Math.random() < 0.35,
      }));

      // Very subtle floating stitched cricket-ball outlines drifting slowly
      balls = Array.from({ length: ballCount }, (_, idx) => ({
        x: ((idx + 0.5) / ballCount) * width + (Math.random() - 0.5) * 120,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -0.06 - Math.random() * 0.1,
        radius: 10 + Math.random() * 8,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() < 0.5 ? -1 : 1) * (0.004 + Math.random() * 0.006),
        alpha: 0.06 + Math.random() * 0.05,
      }));

      arcs = [];
      ripples = [];
      flashes = [];
    };

    const drawDataWaves = (now: number) => {
      // Faint flowing telemetry sine-waves in upper-right stadium sky
      ctx.save();
      const baseY = height * 0.28;
      for (let w = 0; w < 4; w++) {
        ctx.beginPath();
        const amp = 14 + w * 5;
        const freq = 0.0042 + w * 0.0006;
        const phase = now * (0.00055 + w * 0.00012) + w * 1.1;
        for (let x = width * 0.45; x <= width; x += 18) {
          const y = baseY + w * 12 + Math.sin(x * freq + phase) * amp;
          if (x === width * 0.45) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          w === 0
            ? `rgba(0, 214, 143, ${0.11 * alphaScale})`
            : `rgba(148, 224, 200, ${0.055 * alphaScale})`;
        ctx.lineWidth = w === 0 ? 1.2 : 0.85;
        ctx.stroke();
      }
      ctx.restore();
    };

    const spawnCrowdFlash = () => {
      if (flashes.length >= 6) return;
      // Bias camera flashes to the left/right curved stadium stands
      const leftSide = Math.random() < 0.5;
      const x = leftSide
        ? width * (0.03 + Math.random() * 0.24)
        : width * (0.72 + Math.random() * 0.25);
      const y = height * (0.44 + Math.random() * 0.34);
      flashes.push({
        x,
        y,
        life: 0,
        duration: 0.42 + Math.random() * 0.35,
        size: 3 + Math.random() * 5,
      });
    };

    const spawnShotArc = () => {
      if (arcs.length >= 4) return;
      const { cx, cy, rx, ry } = getFieldOrigin();
      // Slight batter crease offset
      const startX = cx + (Math.random() - 0.5) * 12;
      const startY = cy + (Math.random() - 0.5) * 10;

      // Full 360° wagon-wheel shot direction
      const angle = Math.random() * Math.PI * 2;
      const isSix = Math.random() < 0.32;
      const isBoundary = isSix || Math.random() < 0.55;
      const reach = isSix
        ? 0.98 + Math.random() * 0.14
        : isBoundary
          ? 0.88 + Math.random() * 0.1
          : 0.5 + Math.random() * 0.28;

      const endX = cx + Math.cos(angle) * rx * reach;
      const endY = cy + Math.sin(angle) * ry * reach;

      // Loft height for Sixes vs flatter drive for Fours / singles
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      const loft = isSix ? 110 + Math.random() * 55 : isBoundary ? 42 + Math.random() * 26 : 18 + Math.random() * 14;

      arcs.push({
        startX,
        startY,
        ctrlX: midX + (Math.random() - 0.5) * 28,
        ctrlY: midY - loft,
        endX,
        endY,
        progress: 0,
        speed: isSix ? 0.34 + Math.random() * 0.1 : 0.44 + Math.random() * 0.16,
        isSix,
        isBoundary,
        opacity: isSix ? 0.72 : 0.52,
      });
    };

    const drawFieldOverlay = (now: number) => {
      const { cx, cy, rx, ry } = getFieldOrigin();
      const breath = 0.88 + 0.12 * Math.sin(now * 0.0012);

      ctx.save();
      ctx.translate(cx, cy);

      // Outer boundary rope (soft emerald ellipse)
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 214, 143, ${0.1 * breath * alphaScale})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 30-yard inner fielding circle (subtle dashed ring)
      ctx.beginPath();
      ctx.setLineDash([6, 8]);
      ctx.ellipse(0, 0, rx * 0.52, ry * 0.52, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 185, 66, ${0.09 * alphaScale})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // 22-yard cricket pitch strip in center
      const pitchW = 14;
      const pitchH = 52;
      ctx.fillStyle = `rgba(245, 185, 66, ${0.055 * alphaScale})`;
      ctx.strokeStyle = `rgba(245, 185, 66, ${0.16 * alphaScale})`;
      ctx.lineWidth = 1;
      ctx.fillRect(-pitchW / 2, -pitchH / 2, pitchW, pitchH);
      ctx.strokeRect(-pitchW / 2, -pitchH / 2, pitchW, pitchH);

      // Popping creases at both ends
      ctx.beginPath();
      ctx.moveTo(-pitchW * 0.8, -pitchH / 2 + 8);
      ctx.lineTo(pitchW * 0.8, -pitchH / 2 + 8);
      ctx.moveTo(-pitchW * 0.8, pitchH / 2 - 8);
      ctx.lineTo(pitchW * 0.8, pitchH / 2 - 8);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 * alphaScale})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny glowing 3-stump markers at both creases
      ctx.fillStyle = `rgba(0, 214, 143, ${0.35 * breath * alphaScale})`;
      for (const sy of [-pitchH / 2 + 3, pitchH / 2 - 3]) {
        for (const sx of [-3.5, 0, 3.5]) {
          ctx.beginPath();
          ctx.arc(sx, sy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle compass ticks along boundary (wagon-wheel broadcast feel)
      ctx.strokeStyle = `rgba(0, 214, 143, ${0.08 * alphaScale})`;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rx * 0.94, Math.sin(a) * ry * 0.94);
        ctx.lineTo(Math.cos(a) * rx, Math.sin(a) * ry);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawSeamBall = (b: CricketSeamParticle) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rotation);
      ctx.globalAlpha = b.alpha * alphaScale;

      // Ball body ring
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.strokeStyle = "#00D68F";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Stitched cricket seam curve
      ctx.beginPath();
      ctx.setLineDash([2.2, 2.2]);
      ctx.moveTo(-b.radius * 0.72, -b.radius * 0.65);
      ctx.quadraticCurveTo(0, 0, b.radius * 0.72, b.radius * 0.65);
      ctx.strokeStyle = "#F5B942";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    };

    const drawShotArc = (arc: ShotArc) => {
      const rgb = arc.isSix ? "245, 185, 66" : "0, 214, 143";
      const tEnd = Math.min(arc.progress, 1);
      const tStart = Math.max(0, tEnd - 0.55);
      const steps = 20;

      // Point on quadratic Bézier curve
      const pt = (t: number) => {
        const inv = 1 - t;
        return {
          x: inv * inv * arc.startX + 2 * inv * t * arc.ctrlX + t * t * arc.endX,
          y: inv * inv * arc.startY + 2 * inv * t * arc.ctrlY + t * t * arc.endY,
        };
      };

      // Faint full target arc guide
      ctx.beginPath();
      ctx.moveTo(arc.startX, arc.startY);
      ctx.quadraticCurveTo(arc.ctrlX, arc.ctrlY, arc.endX, arc.endY);
      ctx.strokeStyle = `rgba(${rgb}, ${0.07 * alphaScale})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Bright trailing shot streak
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = tStart + ((tEnd - tStart) * i) / steps;
        const p = pt(t);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = `rgba(${rgb}, ${arc.opacity * alphaScale})`;
      ctx.lineWidth = arc.isSix ? 2.1 : 1.5;
      ctx.stroke();

      // Glowing moving cricket ball head
      const head = pt(tEnd);
      const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 12);
      glow.addColorStop(0, `rgba(${rgb}, ${0.85 * alphaScale})`);
      glow.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * alphaScale})`;
      ctx.beginPath();
      ctx.arc(head.x, head.y, arc.isSix ? 2.4 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      drawFieldOverlay(0);
    };

    const render = (now: number) => {
      rafId = null;
      if (reducedMotion || isTabHidden) return;

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      const frameScale = dt * 60;
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle broadcast field oval + 30-yard circle + pitch strip + telemetry waves
      drawFieldOverlay(now);
      drawDataWaves(now);

      // 1b. Distant camera flashes across tiered crowd stands
      flashTimer -= dt;
      if (flashTimer <= 0) {
        spawnCrowdFlash();
        flashTimer = 0.45 + Math.random() * 0.9;
      }
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.life += dt;
        if (f.life >= f.duration) {
          flashes.splice(i, 1);
          continue;
        }
        const env = Math.sin((f.life / f.duration) * Math.PI);
        const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size * 2.2);
        fg.addColorStop(0, `rgba(255, 255, 255, ${0.75 * env * alphaScale})`);
        fg.addColorStop(0.45, `rgba(180, 245, 225, ${0.28 * env * alphaScale})`);
        fg.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Soft cursor radar spotlight
      if (mouse.active) {
        const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 145);
        g.addColorStop(0, `rgba(0, 214, 143, ${0.075 * alphaScale})`);
        g.addColorStop(0.6, `rgba(245, 185, 66, ${0.025 * alphaScale})`);
        g.addColorStop(1, "rgba(0, 214, 143, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 145, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Drifting stitched cricket-ball outlines
      for (const b of balls) {
        b.x += b.vx * frameScale;
        b.y += b.vy * frameScale;
        b.rotation += b.vRot * frameScale;
        if (b.y < -30) {
          b.y = height + 30;
          b.x = Math.random() * width;
        }
        if (b.x < -30) b.x = width + 30;
        if (b.x > width + 30) b.x = -30;
        drawSeamBall(b);
      }

      // 4. Floodlight bokeh motes rising in night air
      for (const m of motes) {
        m.x += (m.vx + Math.sin(now * 0.0007 + m.phase) * 0.07) * frameScale;
        m.y += m.vy * frameScale;
        if (m.y < -12) {
          m.y = height + 12;
          m.x = Math.random() * width;
        }
        if (m.x < -12) m.x = width + 12;
        if (m.x > width + 12) m.x = -12;

        const twinkle = 0.62 + 0.38 * Math.sin(now * 0.0018 + m.phase);
        const rgb = m.isGold ? "245, 185, 66" : "0, 214, 143";
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${m.alpha * twinkle * alphaScale})`;
        ctx.fill();
      }

      // 5. Spawn wagon-wheel shot trajectories periodically
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnShotArc();
        spawnTimer = 1.6 + Math.random() * 1.4;
      }

      for (let i = arcs.length - 1; i >= 0; i--) {
        const arc = arcs[i];
        arc.progress += arc.speed * dt;
        drawShotArc(arc);
        if (arc.progress >= 1.02) {
          if (arc.isBoundary) {
            ripples.push({
              x: arc.endX,
              y: arc.endY,
              radius: 4,
              maxRadius: arc.isSix ? 42 : 28,
              alpha: arc.isSix ? 0.65 : 0.45,
              isSix: arc.isSix,
            });
          }
          arcs.splice(i, 1);
        }
      }

      // 6. Expanding boundary landing ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += (r.isSix ? 38 : 28) * dt;
        r.alpha -= 0.72 * dt;
        if (r.alpha <= 0 || r.radius >= r.maxRadius) {
          ripples.splice(i, 1);
          continue;
        }
        const rgb = r.isSix ? "245, 185, 66" : "0, 214, 143";
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgb}, ${r.alpha * alphaScale})`;
        ctx.lineWidth = r.isSix ? 1.8 : 1.2;
        ctx.stroke();
      }

      rafId = requestAnimationFrame(render);
    };

    const handleResize = (forceInit = false) => {
      const parent = canvas.parentElement;
      const nextWidth = parent ? parent.clientWidth : window.innerWidth;
      const nextHeight = parent ? parent.clientHeight : window.innerHeight;
      const shouldReinit =
        forceInit ||
        motes.length === 0 ||
        Math.abs(nextWidth - width) > 20 ||
        Math.abs(nextHeight - height) > 100;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (shouldReinit) initAmbient();
      if (reducedMotion) drawStaticFrame();
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active =
        mouse.x >= 0 && mouse.x <= width && mouse.y >= 0 && mouse.y <= height;
    };

    const clearMouse = () => {
      mouse.active = false;
    };

    const startLoop = () => {
      if (rafId !== null || reducedMotion || isTabHidden) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(render);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) stopLoop();
      else startLoop();
    };

    const handleMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        drawStaticFrame();
      } else {
        initAmbient();
        spawnShotArc();
        startLoop();
      }
    };

    const onResize = () => handleResize(false);

    handleResize(true);
    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseleave", clearMouse);
    window.addEventListener("blur", clearMouse);
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotion);

    if (reducedMotion) {
      drawStaticFrame();
    } else {
      // Seed one immediate gentle arc so motion is visible right away
      spawnShotArc();
      startLoop();
    }

    return () => {
      stopLoop();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", clearMouse);
      window.removeEventListener("blur", clearMouse);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotion);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[2] h-full w-full ${className}`}
    />
  );
}
