import React, { useEffect, useState } from 'react';
import { Moon, Thermometer } from 'lucide-react';
import type { ObdLiveMetrics, TripCounter } from '../types/obd';

interface AodOverlayProps {
  metrics: ObdLiveMetrics;
  tripA: TripCounter;
  onExit: () => void;
}

export const AodOverlay: React.FC<AodOverlayProps> = ({ metrics, tripA, onExit }) => {
  // Subtle pixel shift every 30s to protect OLED panel from burn-in
  const [shift, setShift] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const id = window.setInterval(() => {
      setShift({
        x: Math.round((Math.random() - 0.5) * 18),
        y: Math.round((Math.random() - 0.5) * 18),
      });
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      onClick={onExit}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-6 select-none cursor-pointer"
    >
      <div
        className="flex flex-col items-center gap-6 transition-transform duration-1000"
        style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}
      >
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] text-white/35">
          <Moon className="w-3.5 h-3.5" />
          OLED AOD • Tap anywhere to wake
        </div>

        <div className="flex items-baseline gap-4">
          <span className="text-8xl font-black tabular-nums tracking-tighter text-white/85">
            {metrics.speedKmh}
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-white/40">KM/H</span>
            <span className="text-2xl font-bold text-cyan-400/80 tabular-nums">
              G{metrics.gear === 0 ? 'N' : metrics.gear}
            </span>
          </div>
        </div>

        {metrics.shiftAlert && (
          <div className="gear-shift-red-flash px-4 py-1 rounded-full bg-red-600/80 text-xs font-black tracking-widest text-white">
            SHIFT {metrics.recommendedGear}▲
          </div>
        )}

        <div className="flex items-center gap-6 text-sm tabular-nums text-white/55">
          <span>{metrics.rpm} RPM</span>
          <span>•</span>
          <span className="flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-cyan-400/70" />
            {metrics.coolantTempC}°C
          </span>
          <span>•</span>
          <span>{tripA.distanceKm.toFixed(1)} km</span>
        </div>
      </div>
    </div>
  );
};
