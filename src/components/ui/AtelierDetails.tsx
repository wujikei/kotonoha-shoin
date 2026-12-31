import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { getTodaySaijiki } from '../../lib/saijiki';

/**
 * Gallery Spotlight Card:
 * Tracks pointer subtly to cast a museum-calibrated grazing light sheen
 * across exhibition cards without harsh neon glare.
 */
export function SpotlightCard({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const [pos, setPos] = useState({ x: 50, y: 50, active: false });

  return (
    <div
      onClick={onClick}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
          active: true,
        });
      }}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(360px circle at ${pos.x}% ${pos.y}%, color-mix(in srgb, var(--accent-secondary) 13%, transparent), transparent 65%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Architectural Japanese Kamon Section Divider
 */
export function KamonDivider({ code, labelJa }: { code: string; labelJa: string }) {
  return (
    <div className="flex items-center gap-4 py-1 select-none" aria-hidden="true">
      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      <div className="inline-flex items-center gap-2.5 text-[10px] font-mono-tech tracking-[0.24em] text-[var(--ink-muted)]">
        <span>{code}</span>
        <svg width="14" height="14" viewBox="0 0 16 16" className="text-[var(--accent-primary)] opacity-80">
          <rect
            x="8"
            y="1.5"
            width="9.2"
            height="9.2"
            transform="rotate(45 8 1.5)"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" />
        </svg>
        <span className="font-display tracking-[0.18em]">{labelJa}</span>
      </div>
      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
    </div>
  );
}

/**
 * Live Japanese 72-Micro-Season Saijiki Micro-Colophon (歳時記・七十二候)
 */
export function SaijikiColophon() {
  const s = getTodaySaijiki();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] tracking-[0.2em] uppercase text-[var(--ink-muted)]">
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
            style={{ backgroundColor: s.colorHex }}
            title={`日本の伝統色：${s.colorNameJa}`}
          />
          <span>歳時記 · {s.colorNameJa}</span>
        </span>
        <span className="h-3 w-px bg-[var(--border-hairline)] hidden sm:inline" />
        <span className="font-display font-semibold text-[var(--ink-primary)]">
          {s.dateLabelJa} · {s.sekki}「{s.kou}」
        </span>
        <span className="text-[11px] text-[var(--ink-muted)] hidden md:inline">
          ({s.kouReading} — {s.kouMeaningZh})
        </span>
      </div>
      <span className="font-display text-xs text-[var(--accent-secondary)] italic">
        {s.greetingJa}
      </span>
    </div>
  );
}

/**
 * Physical Bunkobon Silk Bookmark Ribbon (文庫の栞)
 * Hangs delicately from the top of the book frame and sways with spring physics on toggle.
 */
export function BunkoRibbon({
  bookmarked,
  onToggle,
}: {
  bookmarked: boolean;
  onToggle: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      title={bookmarked ? '已夹入书签（点击取下）' : '在此篇夹入文库丝带书签'}
      initial={false}
      animate={{ y: bookmarked ? 0 : -14 }}
      whileHover={{ y: 2 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      className="group absolute top-0 right-7 z-20 flex flex-col items-center cursor-pointer focus:outline-none"
    >
      <div
        className="w-7 pt-3 pb-4 flex flex-col items-center justify-end shadow-md transition-colors"
        style={{
          background: bookmarked ? 'var(--accent-primary)' : 'var(--bg-inverse)',
          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
        }}
      >
        <span className="tategaki font-display text-[10px] tracking-widest text-white/95">
          {bookmarked ? '栞済' : '栞'}
        </span>
      </div>
    </motion.button>
  );
}
