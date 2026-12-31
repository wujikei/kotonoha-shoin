import type { PitchAccent } from '../../types';

interface PitchAccentViewProps {
  pitch: PitchAccent;
  compact?: boolean;
  showParticle?: boolean;
}

const TYPE_META: Record<
  PitchAccent['type'],
  { ja: string; zh: string; colorVar: string }
> = {
  heiban: { ja: '平板型', zh: '平板', colorVar: 'var(--accent-cool)' },
  atamadaka: { ja: '頭高型', zh: '头高', colorVar: 'var(--accent-primary)' },
  nakadaka: { ja: '中高型', zh: '中高', colorVar: 'var(--accent-secondary)' },
  odaka: { ja: '尾高型', zh: '尾高', colorVar: 'var(--accent-secondary)' },
};

/**
 * Computes Tokyo-standard high (1) / low (0) level for each mora + trailing particle.
 */
function computePitchLevels(moraCount: number, pattern: number): number[] {
  const levels: number[] = [];
  for (let i = 0; i < moraCount; i++) {
    if (pattern === 0) {
      // Heiban: L H H H ... (particle H)
      levels.push(i === 0 ? 0 : 1);
    } else if (pattern === 1) {
      // Atamadaka: H L L ... (particle L)
      levels.push(i === 0 ? 1 : 0);
    } else {
      // Nakadaka / Odaka: L H ... H(at pattern-1) L ...
      levels.push(i === 0 ? 0 : i < pattern ? 1 : 0);
    }
  }
  // Trailing particle (が) pitch level
  const particleLevel = pattern === 0 ? 1 : 0;
  levels.push(particleLevel);
  return levels;
}

export function PitchAccentView({
  pitch,
  compact = false,
  showParticle = true,
}: PitchAccentViewProps) {
  const meta = TYPE_META[pitch.type];
  const morae = pitch.morae;
  const levels = computePitchLevels(morae.length, pitch.pattern);
  const displayCount = showParticle ? morae.length + 1 : morae.length;

  const stepX = compact ? 22 : 30;
  const highY = compact ? 10 : 12;
  const lowY = compact ? 26 : 32;
  const padX = compact ? 12 : 16;
  const svgW = padX * 2 + (displayCount - 1) * stepX;
  const svgH = compact ? 44 : 56;

  const points = levels.slice(0, displayCount).map((lvl, idx) => ({
    x: padX + idx * stepX,
    y: lvl === 1 ? highY : lowY,
    isParticle: idx === morae.length,
    isDownstepKernel: pitch.pattern > 0 && idx === pitch.pattern - 1,
    mora: idx < morae.length ? morae[idx] : 'が',
  }));

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="pitch-accent inline-flex items-center gap-2.5">
      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="overflow-visible select-none"
        aria-label={`音调 ${pitch.pattern} (${meta.ja})`}
      >
        <polyline
          fill="none"
          stroke={meta.colorVar}
          strokeWidth={compact ? 1.8 : 2.1}
          strokeLinejoin="round"
          points={polyline}
          opacity={0.9}
        />
        {points.map((pt, idx) => (
          <g key={`${pt.mora}-${idx}`}>
            {pt.isParticle ? (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={compact ? 3 : 3.6}
                fill="var(--bg-elevated)"
                stroke={meta.colorVar}
                strokeWidth="1.6"
                strokeDasharray="2 1"
              />
            ) : (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isDownstepKernel ? (compact ? 4 : 4.8) : compact ? 3 : 3.5}
                fill={meta.colorVar}
              />
            )}
            {/* Downstep drop mark ┐ */}
            {pt.isDownstepKernel && (
              <path
                d={`M ${pt.x + 5} ${pt.y - 5} h 5 v 7`}
                fill="none"
                stroke={meta.colorVar}
                strokeWidth="1.4"
              />
            )}
            <text
              x={pt.x}
              y={svgH - 2}
              textAnchor="middle"
              fontSize={compact ? 10.5 : 12}
              fill={pt.isParticle ? 'var(--ink-muted)' : 'var(--ink-primary)'}
              fontFamily="var(--font-sans-jp)"
              fontWeight={pt.isDownstepKernel ? 700 : 400}
            >
              {pt.mora}
            </text>
          </g>
        ))}
      </svg>

      <span
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-mono-tech font-medium border"
        style={{
          color: meta.colorVar,
          borderColor: `color-mix(in srgb, ${meta.colorVar} 35%, transparent)`,
          background: `color-mix(in srgb, ${meta.colorVar} 10%, transparent)`,
        }}
      >
        <span>[{pitch.pattern}]</span>
        {!compact && <span className="font-sans">{meta.ja}</span>}
      </span>
    </div>
  );
}
