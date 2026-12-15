"use client";

import { useEffect, useRef } from "react";
// A folded ribbon sampled in rows. The spacing follows the fold, so the
// silhouette stays legible even with a single ink color.
const ribbon = Array.from({ length: 53 * 12 }, (_, i) => {
  const t = (i % 53) / 52;
  const row = Math.floor(i / 53) / 11 - 0.5;
  const phase = t * Math.PI * 1.65;
  const taper = Math.sin(Math.PI * t) ** 0.65;
  return {
    x: 10 + 600 * t + row * 39 * Math.sin(phase) * taper,
    y: 105 - 48 * Math.sin(phase) + row * (72 * Math.cos(phase) + 20) * taper,
    radius: 0.7 + taper * (0.75 + (row + 0.5) * 0.45),
    ink: `rgba(0, 113, 227, ${0.07 + taper * (0.14 + (row + 0.5) * 0.17)})`,
  };
});

// Sample the cards front to back so hidden edges do not show through the deck.
function drawDeck() {
  const cards = [
    { cx: 148, cy: 62, angle: 0.21 },
    { cx: 113, cy: 64, angle: -0.06 },
    { cx: 79, cy: 68, angle: -0.34 },
  ];
  const dots = [];
  for (let y = 4; y < 128; y += 4) {
    for (let x = 4; x < 220; x += 4) {
      for (const [layer, card] of cards.entries()) {
        const dx = x - card.cx, dy = y - card.cy;
        const u = dx * Math.cos(card.angle) + dy * Math.sin(card.angle);
        const v = dy * Math.cos(card.angle) - dx * Math.sin(card.angle);
        const edge = Math.max(Math.abs(u) / 31, Math.abs(v) / 42);
        if (edge > 1) continue;
        const diamond = Math.abs(u) / 9 + Math.abs(v) / 14 < 1;
        const corner = Math.abs(u + 20) + Math.abs(v + 29) < 5;
        if (edge > 0.87 || diamond || corner) {
          dots.push({ x, y, radius: diamond ? 1.7 : 1.35, ink: `rgba(0, 101, 205, ${0.55 - layer * 0.12})` });
        }
        break;
      }
    }
  }
  return dots;
}

const motifs = {
  ribbon: { width: 620, height: 206, dots: ribbon },
  deck: { width: 220, height: 128, dots: drawDeck() },
};

export default function SiteDotWave({ library }: { library: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const motif = library ? motifs.deck : motifs.ribbon;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const desktop = window.matchMedia("(min-width: 1021px) and (hover: hover) and (pointer: fine)");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let dispose: (() => void) | undefined;

    function configure() {
      dispose?.();
      dispose = undefined;
      if (!canvas || !desktop.matches) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const { width, height, dots } = motif;
      const points = dots.map(dot => ({ ...dot, dx: 0, dy: 0 }));
      let cursor: { x: number; y: number } | null = null;
      let frame = 0;

      function paint() {
        if (!ctx) return;
        ctx.clearRect(0, 0, width, height);
        let moving = false;
        for (const dot of points) {
          const x = cursor ? dot.x - cursor.x : 0;
          const y = cursor ? dot.y - cursor.y : 0;
          const distance = Math.hypot(x, y);
          const force = cursor ? 20 * Math.max(0, 1 - distance / 58) ** 2 : 0;
          const targetX = distance ? x / distance * force : force;
          const targetY = distance ? y / distance * force : 0;
          const settling = Math.abs(targetX - dot.dx) + Math.abs(targetY - dot.dy) > 0.07;
          dot.dx = settling ? dot.dx + (targetX - dot.dx) * 0.18 : targetX;
          dot.dy = settling ? dot.dy + (targetY - dot.dy) * 0.18 : targetY;
          moving ||= settling;
          ctx.fillStyle = dot.ink;
          ctx.beginPath();
          ctx.arc(dot.x + dot.dx, dot.y + dot.dy, dot.radius, 0, 2 * Math.PI);
          ctx.fill();
        }
        frame = moving ? requestAnimationFrame(paint) : 0;
      }

      function refresh() {
        if (!frame) frame = requestAnimationFrame(paint);
      }
      function track(event: PointerEvent) {
        if (!canvas || event.pointerType === "touch") return;
        const box = canvas.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
          release();
          return;
        }
        cursor = { x: (event.clientX - box.left) * width / box.width, y: (event.clientY - box.top) * height / box.height };
        refresh();
      }
      function release() {
        if (cursor) {
          cursor = null;
          refresh();
        }
      }
      const resize = new ResizeObserver(() => {
        const ratio = Math.min(window.devicePixelRatio || 1, 3);
        canvas.width = Math.round(canvas.clientWidth * ratio);
        canvas.height = Math.round(canvas.clientHeight * ratio);
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        refresh();
      });
      resize.observe(canvas);
      if (motion.matches) {
        window.addEventListener("pointermove", track);
        window.addEventListener("pointerleave", release);
        window.addEventListener("pointercancel", release);
        window.addEventListener("blur", release);
        window.addEventListener("scroll", release, { passive: true });
      }
      dispose = () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        window.removeEventListener("pointermove", track);
        window.removeEventListener("pointerleave", release);
        window.removeEventListener("pointercancel", release);
        window.removeEventListener("blur", release);
        window.removeEventListener("scroll", release);
      };
    }
    configure();
    desktop.addEventListener("change", configure);
    motion.addEventListener("change", configure);
    return () => {
      dispose?.();
      desktop.removeEventListener("change", configure);
      motion.removeEventListener("change", configure);
    };
  }, [motif]);

  return <canvas ref={ref} className="siteDotWave" data-motif={library ? "deck" : "ribbon"}
    aria-hidden="true" width={motif.width} height={motif.height} />;
}
