import type { ReactNode } from 'react';
import { useRef } from 'react';
import LiquidGlass from 'liquid-glass-react';

interface LiquidGlassLensProps {
  children: ReactNode;
  className?: string;
  height?: number;
  cornerRadius?: number;
  overLight?: boolean;
  displacementScale?: number;
  onClick?: () => void;
}

/**
 * Safely wraps `liquid-glass-react` inside a measured relative stage so its
 * optical SVG displacement shader & chromatic specular rims bend underlying text
 * cleanly without breaking parent document flow.
 */
export function LiquidGlassLens({
  children,
  className = '',
  height = 84,
  cornerRadius = 24,
  overLight = false,
  displacementScale = 64,
  onClick,
}: LiquidGlassLensProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={stageRef}
      className={`relative flex items-center justify-center ${className}`}
      style={{ minHeight: height }}
    >
      <LiquidGlass
        mouseContainer={stageRef}
        displacementScale={displacementScale}
        blurAmount={0.08}
        saturation={155}
        aberrationIntensity={2.2}
        elasticity={0.14}
        cornerRadius={cornerRadius}
        overLight={overLight}
        padding="14px 24px"
        mode="prominent"
        onClick={onClick}
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
        }}
      >
        {children}
      </LiquidGlass>
    </div>
  );
}
