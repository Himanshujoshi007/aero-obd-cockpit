import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface Glass3DCardProps {
  children: React.ReactNode;
  className?: string;
  accentColor?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';
  interactive?: boolean;
  onClick?: () => void;
}

const RIM_MAP: Record<NonNullable<Glass3DCardProps['accentColor']>, string> = {
  cyan: 'rgba(34, 211, 238, 0.24)',
  emerald: 'rgba(52, 211, 153, 0.24)',
  amber: 'rgba(251, 191, 36, 0.24)',
  rose: 'rgba(251, 113, 133, 0.28)',
  violet: 'rgba(167, 139, 250, 0.24)',
};

export const Glass3DCard: React.FC<Glass3DCardProps> = ({
  children,
  className = '',
  accentColor = 'cyan',
  interactive = true,
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, active: false });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rotateX: (0.5 - y) * 14,
      rotateY: (x - 0.5) * 14,
      glowX: x * 100,
      glowY: y * 100,
      active: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, active: false });
  };

  return (
    <div className="perspective-stage">
      <motion.div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        onClick={onClick}
        animate={{
          rotateX: tilt.rotateX,
          rotateY: tilt.rotateY,
          scale: tilt.active ? 1.015 : 1,
        }}
        whileTap={interactive || onClick ? { scale: 0.965 } : undefined}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        style={{
          transformStyle: 'preserve-3d',
          boxShadow: tilt.active
            ? `0 24px 54px -12px rgba(0,0,0,0.95), 0 0 24px -6px ${RIM_MAP[accentColor]}, inset 0 1px 1px rgba(255,255,255,0.34)`
            : undefined,
        }}
        className={`glass-3d rounded-3xl overflow-hidden ${onClick ? 'cursor-pointer' : ''} ${className}`}
      >
        {/* Dynamic 3D Specular Light Layer */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.95 : 0.45,
            background: `radial-gradient(circle at ${tilt.glowX}% ${tilt.glowY}%, ${RIM_MAP[accentColor]}, transparent 62%)`,
          }}
        />
        <div className="relative z-10" style={{ transform: 'translateZ(16px)' }}>
          {children}
        </div>
      </motion.div>
    </div>
  );
};
