import React from 'react';
import { motion } from 'framer-motion';

interface Gauge3DProps {
  value: number;
  max: number;
  label: string;
  unit: string;
  sublabel?: string;
  accent?: 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose' | 'white';
  redlineStart?: number;
  size?: number;
  coldStartFlash?: boolean;
  gearBadge?: {
    gear: number;
    recommendedGear: number;
    shiftAlert: boolean;
  };
  shape?: 'round' | 'hex' | 'chrono';
}

const ACCENT_GRADIENTS: Record<NonNullable<Gauge3DProps['accent']>, [string, string]> = {
  cyan: ['#22d3ee', '#3b82f6'],
  violet: ['#38bdf8', '#a855f7'],
  emerald: ['#34d399', '#06b6d4'],
  amber: ['#fbbf24', '#f97316'],
  rose: ['#fb7185', '#ef4444'],
  white: ['#f8fafc', '#94a3b8'],
};

export const Gauge3D: React.FC<Gauge3DProps> = ({
  value,
  max,
  label,
  unit,
  sublabel,
  accent = 'cyan',
  redlineStart,
  size = 176,
  coldStartFlash = false,
  gearBadge,
  shape = 'round',
}) => {
  const clamped = Math.max(0, Math.min(max, value));
  const ratio = clamped / max;
  const startAngle = -220;
  const sweepAngle = 260;
  const currentAngle = startAngle + ratio * sweepAngle;

  const r = 74;
  const cx = 100;
  const cy = 100;
  const circumference = 2 * Math.PI * r;
  const arcLength = (sweepAngle / 360) * circumference;
  const dashOffset = arcLength * (1 - ratio);

  const isRedline = redlineStart !== undefined && value >= redlineStart;
  const gradientId = `gauge-grad-${label.replace(/\s+/g, '-')}-${accent}`;

  const gradColors: [string, string] = isRedline
    ? ['#fb7185', '#ef4444']
    : coldStartFlash
      ? ['#fde047', '#f59e0b']
      : ACCENT_GRADIENTS[accent];

  const rad = ((currentAngle - 90) * Math.PI) / 180;
  const needleX = cx + 56 * Math.cos(rad);
  const needleY = cy + 56 * Math.sin(rad);

  const ticks = Array.from({ length: 9 }, (_, i) => {
    const tickRatio = i / 8;
    const angle = ((startAngle + tickRatio * sweepAngle - 90) * Math.PI) / 180;
    return {
      x1: cx + 63 * Math.cos(angle),
      y1: cy + 63 * Math.sin(angle),
      x2: cx + 70 * Math.cos(angle),
      y2: cy + 70 * Math.sin(angle),
      active: tickRatio <= ratio,
    };
  });

  const bezelShape =
    shape === 'hex'
      ? 'rounded-[28%] rotate-45 scale-90'
      : 'rounded-full';

  return (
    <div
      className="relative flex flex-col items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* 3D Outer Glass Bezel */}
      <div
        className={`glass-3d absolute inset-0 ${bezelShape} ${
          coldStartFlash ? 'cold-start-rpm-flash' : ''
        }`}
      />
      <div
        className={`absolute inset-2.5 ${bezelShape} border ${
          isRedline
            ? 'border-rose-500/60'
            : coldStartFlash
              ? 'border-yellow-400/70'
              : 'border-white/10'
        }`}
        style={{
          background:
            'radial-gradient(circle at 35% 25%, rgba(255,255,255,0.08), rgba(0,0,0,0.95) 72%)',
          boxShadow: 'inset 0 8px 22px rgba(0,0,0,0.9)',
        }}
      />

      <svg viewBox="0 0 200 200" className="relative z-10 w-full h-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={gradColors[0]} />
            <stop offset="100%" stopColor={gradColors[1]} />
          </linearGradient>
          <filter id={`${gradientId}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Track Arc */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={shape === 'chrono' ? '6' : '10'}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          transform={`rotate(${startAngle - 90} ${cx} ${cy})`}
        />

        {/* Active Glowing Arc */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={shape === 'chrono' ? '6' : '10'}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ type: 'spring', stiffness: 650, damping: 38, mass: 0.3 }}
          transform={`rotate(${startAngle - 90} ${cx} ${cy})`}
          filter={`url(#${gradientId}-glow)`}
        />

        {/* Tick Marks */}
        {ticks.map((t, idx) => (
          <line
            key={idx}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.active ? gradColors[0] : 'rgba(255,255,255,0.2)'}
            strokeWidth={idx % 2 === 0 ? 2.2 : 1.3}
            strokeLinecap="round"
          />
        ))}

        {/* 3D Needle */}
        <motion.line
          x1={cx}
          y1={cy}
          animate={{ x2: needleX, y2: needleY }}
          transition={{ type: 'spring', stiffness: 700, damping: 36, mass: 0.25 }}
          stroke={isRedline ? '#fb7185' : coldStartFlash ? '#fde047' : '#ffffff'}
          strokeWidth="2.8"
          strokeLinecap="round"
          filter={`url(#${gradientId}-glow)`}
        />
        <circle cx={cx} cy={cy} r="6" fill="rgba(255,255,255,0.9)" />
        <circle cx={cx} cy={cy} r="3" fill={gradColors[1]} />
      </svg>

      {/* Small Gear & Red Shift-Up Flash on Speedometer */}
      {gearBadge && (
        <div className="absolute top-3.5 z-20 flex items-center gap-1.5 pointer-events-none">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/10 border border-white/20 text-white tabular-nums">
            G{gearBadge.gear === 0 ? 'N' : gearBadge.gear}
          </span>
          {gearBadge.shiftAlert && (
            <span className="gear-shift-red-flash px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600/90 border border-red-300 text-white tracking-wider">
              SHIFT {gearBadge.recommendedGear}▲
            </span>
          )}
        </div>
      )}

      {/* Center Digital Readout */}
      <div className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center text-center pointer-events-none">
        <span className="text-3xl font-bold tracking-tight tabular-nums text-white drop-shadow">
          {Math.round(value)}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-white/60">
          {unit}
        </span>
        <span
          className={`mt-0.5 text-[10px] font-medium ${
            isRedline
              ? 'text-rose-400 font-bold'
              : coldStartFlash
                ? 'text-yellow-300 font-bold'
                : 'text-white/65'
          }`}
        >
          {sublabel ?? label}
        </span>
      </div>
    </div>
  );
};
