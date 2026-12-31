import type { FuriganaMode, MorphemeToken } from '../../types';

interface InteractiveTextProps {
  tokens: MorphemeToken[];
  furiganaMode: FuriganaMode;
  knownBases?: Set<string>;
  selectedIndex?: number | null;
  onSelectToken?: (token: MorphemeToken, index: number) => void;
  vertical?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const KANJI_REGEX = /[\u4e00-\u9faf\u3400-\u4dbf]/;

export function InteractiveText({
  tokens,
  furiganaMode,
  knownBases,
  selectedIndex = null,
  onSelectToken,
  vertical = false,
  size = 'md',
  className = '',
}: InteractiveTextProps) {
  const sizeClass = {
    sm: 'text-sm leading-8',
    md: 'text-base leading-9',
    lg: 'text-lg md:text-xl leading-10',
    xl: 'text-2xl md:text-3xl leading-[2.1]',
  }[size];

  return (
    <div lang="ja"
      className={`${vertical ? 'tategaki-book' : '[text-wrap:pretty]'} ${sizeClass} font-display text-[var(--ink-primary)] ${className}`}
      style={{ lineBreak: 'strict' }}
    >
      {tokens.map((tok, idx) => {
        const hasKanji = KANJI_REGEX.test(tok.surface);
        const isPunct = tok.pos === 'punct';
        const isKnown = knownBases ? knownBases.has(tok.base) || knownBases.has(tok.surface) : false;

        const showRubyAlways =
          hasKanji &&
          tok.reading &&
          tok.reading !== tok.surface &&
          (furiganaMode === 'all' || (furiganaMode === 'unknown' && !isKnown));

        const showRubyHover =
          hasKanji &&
          tok.reading &&
          tok.reading !== tok.surface &&
          furiganaMode === 'hover';

        const isSelected = selectedIndex === idx;
        const interactive = Boolean(onSelectToken) && !isPunct;

        const content =
          showRubyAlways || showRubyHover ? (
            <ruby className={showRubyHover ? 'furigana-hover' : ''}>
              {tok.surface}
              <rt>{tok.reading}</rt>
            </ruby>
          ) : (
            tok.surface
          );

        if (!interactive) {
          return <span key={`${tok.surface}-${idx}`}>{content}</span>;
        }

        return (
          <button
            key={`${tok.surface}-${idx}`}
            type="button"
            onClick={() => onSelectToken?.(tok, idx)}
            className={`relative inline rounded px-0.5 transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'hover:bg-[var(--accent-secondary-soft)]'
            }`}
            style={{
              borderBottom: isSelected
                ? '1.5px solid var(--accent-primary)'
                : tok.conjugationChain && tok.conjugationChain.length > 1
                  ? '1px dashed var(--accent-secondary)'
                  : '1px solid transparent',
            }}
            title={`${tok.base} (${tok.meaning})`}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
