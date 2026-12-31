import { useEffect, useRef } from 'react';
import type { ThemeId } from '../../types';

interface AmbientBackdropProps {
  theme: ThemeId;
}

/**
 * React Bits-inspired serene low-velocity ambient background canvas.
 * Calibrated per aesthetic theme so reading contrast stays crisp and calm.
 */
export function AmbientBackdrop({ theme }: AmbientBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    // Theme-tuned particle/orb field
    const count = theme === 'yozakura' ? 28 : theme === 'glass' ? 7 : theme === 'washi' ? 6 : 5;
    const items = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: theme === 'yozakura' ? 1.8 + Math.random() * 3.2 : 120 + Math.random() * 240,
      vx: (Math.random() - 0.5) * (theme === 'yozakura' ? 0.25 : 0.14),
      vy: theme === 'yozakura' ? 0.12 + Math.random() * 0.25 : (Math.random() - 0.5) * 0.12,
      phase: i * 1.17 + Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      if (theme === 'washi') {
        // Ultra-soft sumi ink & warm morning light washes
        items.forEach((p, idx) => {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -p.r) p.x = width + p.r;
          if (p.x > width + p.r) p.x = -p.r;
          if (p.y < -p.r) p.y = height + p.r;
          if (p.y > height + p.r) p.y = -p.r;

          const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.r * 1.4);
          if (idx % 2 === 0) {
            grad.addColorStop(0, 'rgba(184, 51, 36, 0.032)');
            grad.addColorStop(1, 'rgba(184, 51, 36, 0)');
          } else {
            grad.addColorStop(0, 'rgba(140, 109, 63, 0.042)');
            grad.addColorStop(1, 'rgba(140, 109, 63, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 1.4, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (theme === 'glass') {
        // Luminous glacial refracting caustic orbs
        items.forEach((p, idx) => {
          p.x += p.vx * 1.3;
          p.y += p.vy * 1.3;
          if (p.x < -p.r) p.x = width + p.r;
          if (p.x > width + p.r) p.x = -p.r;
          if (p.y < -p.r) p.y = height + p.r;
          if (p.y > height + p.r) p.y = -p.r;

          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 1.6);
          const color =
            idx % 3 === 0
              ? 'rgba(59, 130, 246, 0.09)'
              : idx % 3 === 1
                ? 'rgba(20, 184, 166, 0.07)'
                : 'rgba(129, 140, 248, 0.08)';
          grad.addColorStop(0, color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (theme === 'ukiyo') {
        // Subtle architectural concentric seigaiha / compass arcs in faint Prussian indigo
        ctx.strokeStyle = 'rgba(20, 43, 82, 0.045)';
        ctx.lineWidth = 1;
        const cx = width * 0.85;
        const cy = height * 0.22;
        for (let r = 80; r < 680; r += 68) {
          ctx.beginPath();
          ctx.arc(cx, cy, r + Math.sin(t * 0.0004 + r * 0.01) * 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (theme === 'yozakura') {
        // Serene slow drifting cherry-blossom petals & champagne dust
        items.forEach((p, idx) => {
          p.x += p.vx + Math.sin(t * 0.0006 + p.phase) * 0.18;
          p.y += p.vy;
          p.rot += 0.004;
          if (p.y > height + 20) {
            p.y = -15;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle =
            idx % 3 === 0 ? 'rgba(212, 176, 106, 0.22)' : 'rgba(224, 145, 159, 0.24)';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      if (!prefersReduced) {
        animId = requestAnimationFrame(draw);
      }
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
