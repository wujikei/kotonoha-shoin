import { motion } from 'motion/react';

interface SplitTextProps {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  bezier?: [number, number, number, number];
}

/**
 * React Bits-inspired character-by-character entrance headline.
 * Preserves CJK/Japanese grapheme clarity while animating with studio-grade easing.
 */
export function SplitText({
  text,
  className = '',
  delay = 0.04,
  stagger = 0.028,
  bezier = [0.22, 1, 0.36, 1],
}: SplitTextProps) {
  const chars = Array.from(text);

  return (
    <span className={`inline-flex flex-wrap ${className}`} aria-label={text}>
      {chars.map((char, idx) => (
        <motion.span
          key={`${char}-${idx}`}
          initial={{ opacity: 0, y: 18, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.55,
            delay: delay + idx * stagger,
            ease: bezier,
          }}
          className="inline-block whitespace-pre"
          aria-hidden="true"
        >
          {char}
        </motion.span>
      ))}
    </span>
  );
}
