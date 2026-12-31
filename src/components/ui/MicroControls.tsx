import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import NumberFlow from '@number-flow/react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { BEZIER_PRESETS, sampleBezierCurve } from '../../lib/easing';

/* 1. Animate UI-inspired Spring Toggle Switch with tactile bounce & centered icons */
interface SpringSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  iconOn?: React.ReactNode;
  iconOff?: React.ReactNode;
}

export function SpringSwitch({ checked, onChange, label, iconOn, iconOff }: SpringSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="group inline-flex items-center gap-2.5 cursor-pointer select-none focus:outline-none"
    >
      <span
        className="relative inline-flex h-7 w-12 items-center rounded-full p-0.5 transition-colors duration-300"
        style={{
          backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-subtle)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 28, mass: 0.8 }}
          className="flex h-5.5 w-5.5 items-center justify-center rounded-full shadow-sm"
          style={{
            marginLeft: checked ? 'auto' : 0,
            backgroundColor: checked ? 'var(--ink-inverse)' : 'var(--bg-elevated)',
            color: checked ? 'var(--accent-primary)' : 'var(--ink-muted)',
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={checked ? 'on' : 'off'}
              initial={{ scale: 0.5, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.5, opacity: 0, rotate: 30 }}
              transition={{ duration: 0.16 }}
              className="flex items-center justify-center"
            >
              {checked ? iconOn : iconOff}
            </motion.span>
          </AnimatePresence>
        </motion.span>
      </span>
      {label && <span className="text-xs font-medium text-[var(--ink-secondary)]">{label}</span>}
    </button>
  );
}

/* 2. Animate UI-inspired Morphing Action Button (Idle -> Loading -> Done) */
interface MorphButtonProps {
  onClick: () => void | Promise<void>;
  idleLabel: string;
  doneLabel?: string;
  idleIcon?: React.ReactNode;
  variant?: 'primary' | 'subtle' | 'outline';
  size?: 'sm' | 'md';
  className?: string;
}

export function MorphButton({
  onClick,
  idleLabel,
  doneLabel = '完了',
  idleIcon,
  variant = 'primary',
  size = 'md',
  className = '',
}: MorphButtonProps) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done'>('idle');

  const trigger = async () => {
    if (phase !== 'idle') return;
    setPhase('loading');
    try {
      await Promise.resolve(onClick());
    } finally {
      setTimeout(() => {
        setPhase('done');
        setTimeout(() => setPhase('idle'), 1450);
      }, 240);
    }
  };

  const styleMap = {
    primary: {
      background: 'var(--accent-primary)',
      color: '#ffffff',
      border: '1px solid transparent',
    },
    subtle: {
      background: 'var(--bg-subtle)',
      color: 'var(--ink-primary)',
      border: '1px solid var(--border-hairline)',
    },
    outline: {
      background: 'transparent',
      color: 'var(--ink-primary)',
      border: '1px solid var(--border-strong)',
    },
  }[variant];

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      onClick={trigger}
      style={styleMap}
      className={`relative inline-flex items-center justify-center gap-2 overflow-hidden font-medium transition-shadow cursor-pointer ${
        size === 'sm' ? 'px-3 py-1.5 text-xs rounded-md' : 'px-4 py-2.5 text-sm rounded-lg'
      } ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {phase === 'idle' && (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-1.5"
          >
            {idleIcon && <span className="flex items-center justify-center">{idleIcon}</span>}
            <span>{idleLabel}</span>
          </motion.span>
        )}
        {phase === 'loading' && (
          <motion.span
            key="loading"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center justify-center"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
          </motion.span>
        )}
        {phase === 'done' && (
          <motion.span
            key="done"
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.75 }}
            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className="h-4 w-4" />
            <span>{doneLabel}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* 3. Magic UI-inspired Copy Button */
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={handleCopy}
      title="コピー / 复制日语"
      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="ok"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            className="flex items-center gap-1 text-[var(--accent-primary)]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>済</span>
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            className="flex items-center gap-1"
          >
            <Copy className="h-3.5 w-3.5" />
            {label && <span>{label}</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* 4. NumberFlow + SVG Progress Ring with rock-steady % alignment */
interface ProgressRingProps {
  percent: number; // 0..100
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ProgressRing({ percent, size = 112, strokeWidth = 7, label }: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);

  return (
    <div className="relative inline-flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="flex items-baseline font-mono-tech text-xl font-semibold text-[var(--ink-primary)] leading-none">
          <NumberFlow value={clamped} />
          <span className="ml-0.5 text-xs text-[var(--ink-muted)]">%</span>
        </div>
        {label && <span className="mt-1 text-[10px] tracking-wider text-[var(--ink-muted)]">{label}</span>}
      </div>
    </div>
  );
}

/* 5. Interactive Bézier Easing Calibration Widget (powered by bezier-easing) */
interface BezierCurveEditorProps {
  value: [number, number, number, number];
  presetName: string;
  onChange: (points: [number, number, number, number], preset: string) => void;
}

export function BezierCurveEditor({ value, presetName, onChange }: BezierCurveEditorProps) {
  const [x1, y1, x2, y2] = value;
  const [previewKey, setPreviewKey] = useState(0);
  const pts = sampleBezierCurve(value, 32);

  const W = 180;
  const H = 110;
  const pad = 16;
  const mapX = (x: number) => pad + x * (W - pad * 2);
  const mapY = (y: number) => H - pad - y * (H - pad * 2);

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.t).toFixed(1)} ${mapY(p.v).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {Object.values(BEZIER_PRESETS).map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => {
              onChange([preset.x1, preset.y1, preset.x2, preset.y2], preset.name);
              setPreviewKey((k) => k + 1);
            }}
            className={`px-2.5 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
              presetName === preset.name
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-medium'
                : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
            }`}
          >
            {preset.labelJa.split(' ')[0]}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-4">
        <svg
          width={W}
          height={H}
          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shrink-0"
        >
          {/* Baseline diagonal */}
          <line
            x1={mapX(0)}
            y1={mapY(0)}
            x2={mapX(1)}
            y2={mapY(1)}
            stroke="var(--border-hairline)"
            strokeDasharray="3 3"
          />
          {/* Control arms */}
          <line
            x1={mapX(0)}
            y1={mapY(0)}
            x2={mapX(x1)}
            y2={mapY(y1)}
            stroke="var(--accent-secondary)"
            strokeWidth="1"
            opacity="0.7"
          />
          <line
            x1={mapX(1)}
            y1={mapY(1)}
            x2={mapX(x2)}
            y2={mapY(y2)}
            stroke="var(--accent-cool)"
            strokeWidth="1"
            opacity="0.7"
          />
          {/* Actual bezier-easing curve */}
          <path d={pathD} fill="none" stroke="var(--accent-primary)" strokeWidth="2.2" />
          <circle cx={mapX(x1)} cy={mapY(y1)} r="4" fill="var(--accent-secondary)" />
          <circle cx={mapX(x2)} cy={mapY(y2)} r="4" fill="var(--accent-cool)" />
        </svg>

        <div className="flex-1 space-y-2 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="font-mono-tech text-[var(--ink-muted)]">P1.x ({x1.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={x1}
                onChange={(e) => {
                  onChange([Number(e.target.value), y1, x2, y2], 'custom');
                  setPreviewKey((k) => k + 1);
                }}
                className="w-full accent-[var(--accent-primary)]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-mono-tech text-[var(--ink-muted)]">P1.y ({y1.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="1.2"
                step="0.02"
                value={y1}
                onChange={(e) => {
                  onChange([x1, Number(e.target.value), x2, y2], 'custom');
                  setPreviewKey((k) => k + 1);
                }}
                className="w-full accent-[var(--accent-primary)]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-mono-tech text-[var(--ink-muted)]">P2.x ({x2.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={x2}
                onChange={(e) => {
                  onChange([x1, y1, Number(e.target.value), y2], 'custom');
                  setPreviewKey((k) => k + 1);
                }}
                className="w-full accent-[var(--accent-cool)]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-mono-tech text-[var(--ink-muted)]">P2.y ({y2.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="1.2"
                step="0.02"
                value={y2}
                onChange={(e) => {
                  onChange([x1, y1, x2, Number(e.target.value)], 'custom');
                  setPreviewKey((k) => k + 1);
                }}
                className="w-full accent-[var(--accent-cool)]"
              />
            </label>
          </div>
          {/* Live motion test track */}
          <div className="relative h-5 rounded-full bg-[var(--bg-subtle)] px-1 flex items-center overflow-hidden">
            <motion.div
              key={previewKey}
              initial={{ x: 0 }}
              animate={{ x: 118 }}
              transition={{ duration: 0.72, ease: value }}
              className="h-3.5 w-3.5 rounded-full bg-[var(--accent-primary)] shadow-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
