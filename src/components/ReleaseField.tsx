import { useEffect, useRef } from "react";

const LANE = 34;
const DURATION = 1700;

/** Stable pseudo random number, so the pattern is the same on every visit. */
const noise = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Background of the start view: release lines appear one after the other, then the picture stands still. */
export function ReleaseField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    let frame = 0;
    const draw = (progress: number) => {
      const { clientWidth: width, clientHeight: height } = canvas;
      const scale = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);

      const lanes = Math.ceil(height / LANE);
      const front = width * progress * 1.05;
      for (let lane = 0; lane < lanes; lane++) {
        // Newer release lines sit higher and start later.
        const y = lane * LANE + LANE / 2;
        const start = width * (0.92 - (lane / lanes) * 0.9 - noise(lane, 7) * 0.08);
        const end = Math.min(front, start + width * (0.3 + noise(lane, 3) * 0.45));
        const patched = start + (end - start) * (0.45 + noise(lane, 5) * 0.4);
        if (end <= start) continue;

        context.globalAlpha = 0.16;
        context.fillStyle = "#84b8ff";
        context.fillRect(start, y - 0.75, end - start, 1.5);
        for (let x = start, i = 0; x < end; i++) {
          const affected = x < patched && lane % 3 !== 0;
          context.fillStyle = affected ? "#ff7486" : "#84b8ff";
          context.globalAlpha = (affected ? 0.36 : 0.42) * (0.55 + noise(i, lane) * 0.45);
          context.beginPath();
          context.arc(x, y, i % 9 === 0 ? 5 : 3.4, 0, Math.PI * 2);
          context.fill();
          x += 12 + noise(lane, i + 11) ** 2 * 58;
        }
      }
    };

    let start = 0;
    const animate = (time: number) => {
      start ||= time;
      const progress = Math.min(1, (time - start) / DURATION);
      draw(1 - (1 - progress) ** 3);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) draw(1);
    else frame = requestAnimationFrame(animate);

    const observer = new ResizeObserver(() => start && draw(1));
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
