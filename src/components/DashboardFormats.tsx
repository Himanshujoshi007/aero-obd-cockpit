import React from 'react';
import type { DashboardFormatId, ObdLiveMetrics } from '../types/obd';
import { Gauge3D } from './Gauge3D';
import { Sparkline } from './Sparkline';

interface DashboardClusterProps {
  format: DashboardFormatId;
  metrics: ObdLiveMetrics;
  redlineRpm: number;
  historyWindow: {
    temp: number[];
    psi: number[];
    map: number[];
    maf: number[];
    o2: number[];
    rpm: number[];
    speed: number[];
  };
}

const GearPill: React.FC<{ metrics: ObdLiveMetrics; big?: boolean }> = ({ metrics, big }) => (
  <div className="flex items-center gap-2">
    <div
      className={`flex items-center justify-center font-black tabular-nums border ${
        big
          ? 'w-16 h-16 rounded-3xl text-3xl bg-white/10 border-white/25'
          : 'px-3 py-1 rounded-full text-sm bg-white/10 border-white/20'
      }`}
    >
      {metrics.gear === 0 ? 'N' : `G${metrics.gear}`}
    </div>
    {metrics.shiftAlert && (
      <span className="gear-shift-red-flash px-2.5 py-1 rounded-full text-[11px] font-black bg-red-600 border border-red-300 text-white tracking-wider">
        SHIFT {metrics.recommendedGear}▲
      </span>
    )}
  </div>
);

export const DashboardCluster: React.FC<DashboardClusterProps> = ({
  format,
  metrics,
  redlineRpm,
  historyWindow,
}) => {
  const rpmPct = Math.min(100, (metrics.rpm / 7000) * 100);
  const speedPct = Math.min(100, (metrics.speedKmh / 140) * 100);
  const isRedline = metrics.rpm >= redlineRpm;
  const gearBadge = {
    gear: metrics.gear,
    recommendedGear: metrics.recommendedGear,
    shiftAlert: metrics.shiftAlert,
  };

  // 1. Aero Glass 3D (Default Dual 3D Dials)
  if (format === 'aero-glass-3d') {
    return (
      <div className="flex flex-wrap items-center justify-around gap-4 py-1">
        <Gauge3D
          value={metrics.speedKmh}
          max={140}
          label="Speed"
          unit="km/h"
          accent="cyan"
          size={168}
          gearBadge={gearBadge}
        />
        <Gauge3D
          value={metrics.rpm}
          max={7000}
          label="Engine"
          unit="RPM"
          sublabel={metrics.coldStartWarning ? 'COLD >1.2K' : isRedline ? 'REDLINE' : 'Tachometer'}
          accent="violet"
          redlineStart={redlineRpm}
          coldStartFlash={metrics.coldStartWarning}
          size={168}
        />
      </div>
    );
  }

  // 2. Tata Nano Digital (Center-pod Amber LCD)
  if (format === 'tata-nano-digital') {
    return (
      <div className="rounded-3xl bg-black border border-orange-500/35 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.22em] text-orange-400 uppercase">
            TATA NANO 624CC • DIGITAL POD
          </span>
          <GearPill metrics={metrics} />
        </div>
        <div className="grid grid-cols-2 gap-3 items-center">
          <div className="rounded-2xl bg-orange-950/20 border border-orange-500/25 p-3 text-center">
            <div className="text-5xl font-black tabular-nums text-orange-400 tracking-tighter">
              {metrics.speedKmh}
            </div>
            <div className="text-[11px] font-bold text-orange-200/70 tracking-widest">KM/H</div>
            {metrics.shiftAlert && (
              <div className="gear-shift-red-flash mt-1 inline-block px-2 py-0.5 rounded bg-red-600 text-[10px] font-black text-white">
                SHIFT {metrics.recommendedGear}▲
              </div>
            )}
          </div>
          <div
            className={`rounded-2xl bg-orange-950/20 border border-orange-500/25 p-3 text-center ${
              metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''
            }`}
          >
            <div className={`text-4xl font-black tabular-nums ${isRedline ? 'text-red-400' : 'text-amber-300'}`}>
              {metrics.rpm}
            </div>
            <div className="text-[11px] font-bold text-amber-200/70 tracking-widest">RPM</div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  isRedline ? 'bg-red-500' : metrics.coldStartWarning ? 'bg-yellow-400' : 'bg-orange-400'
                }`}
                style={{ width: `${rpmPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. F1 Carbon Pit (LED Rev Strip + Giant Center Gear)
  if (format === 'f1-carbon-pit') {
    const leds = Array.from({ length: 15 }, (_, i) => i);
    const activeCount = Math.round((rpmPct / 100) * 15);
    return (
      <div className="space-y-4 py-1">
        <div
          className={`flex justify-between gap-1 p-2 rounded-2xl border border-white/10 bg-black ${
            metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''
          }`}
        >
          {leds.map((i) => {
            const on = i < activeCount;
            const color = i < 5 ? 'bg-emerald-400' : i < 10 ? 'bg-red-500' : 'bg-fuchsia-500';
            return (
              <div
                key={i}
                className={`h-4 flex-1 rounded-sm transition-opacity ${
                  on ? color : 'bg-white/10'
                }`}
              />
            );
          })}
        </div>
        <div className="grid grid-cols-3 items-center text-center gap-2">
          <div>
            <div className="text-4xl font-black tabular-nums">{metrics.speedKmh}</div>
            <div className="text-[10px] text-white/50 uppercase">KM/H</div>
            {metrics.shiftAlert && (
              <span className="gear-shift-red-flash mt-1 inline-block px-2 py-0.5 rounded bg-red-600 text-[10px] font-bold">
                SHIFT ▲
              </span>
            )}
          </div>
          <div className="flex flex-col items-center">
            <GearPill metrics={metrics} big />
          </div>
          <div className={`rounded-2xl p-2 border border-transparent ${metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''}`}>
            <div className={`text-3xl font-black tabular-nums ${isRedline ? 'text-rose-400' : 'text-white'}`}>
              {metrics.rpm}
            </div>
            <div className="text-[10px] text-white/50 uppercase">RPM</div>
          </div>
        </div>
      </div>
    );
  }

  // 4. Cyber HUD / 5. Porsche / 6. Lambo Hex / 19. Classic Chrono (Specialized Gauge3D Geometries)
  if (
    format === 'cyber-hud' ||
    format === 'porsche-twin-pod' ||
    format === 'lambo-hex' ||
    format === 'crimson-sport' ||
    format === 'emerald-hybrid' ||
    format === 'classic-chrono'
  ) {
    const accentMap = {
      'cyber-hud': 'violet' as const,
      'porsche-twin-pod': 'amber' as const,
      'lambo-hex': 'amber' as const,
      'crimson-sport': 'rose' as const,
      'emerald-hybrid': 'emerald' as const,
      'classic-chrono': 'white' as const,
    };
    const shape = format === 'lambo-hex' ? 'hex' : format === 'classic-chrono' ? 'chrono' : 'round';
    return (
      <div className="flex flex-wrap items-center justify-around gap-4 py-1">
        <Gauge3D
          value={metrics.speedKmh}
          max={140}
          label="Velocity"
          unit="km/h"
          accent={accentMap[format]}
          shape={shape}
          size={168}
          gearBadge={gearBadge}
        />
        <Gauge3D
          value={metrics.rpm}
          max={7000}
          label="Tach"
          unit="RPM"
          accent={accentMap[format]}
          shape={shape}
          redlineStart={redlineRpm}
          coldStartFlash={metrics.coldStartWarning}
          size={168}
        />
      </div>
    );
  }

  // 7. BMW Boomerang / 14. Track Telemetry (Dual Opposing Bars)
  if (format === 'bmw-boomerang' || format === 'track-telemetry') {
    const barColor = format === 'bmw-boomerang' ? 'from-sky-500 to-cyan-300' : 'from-purple-500 to-pink-400';
    return (
      <div className="space-y-3 py-1">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-5xl font-black tabular-nums tracking-tight">
              {metrics.speedKmh} <span className="text-sm font-medium text-white/50">km/h</span>
            </div>
            <div className="h-3 w-48 rounded-full bg-white/10 mt-1.5 overflow-hidden">
              <div className={`h-full bg-gradient-to-r ${barColor}`} style={{ width: `${speedPct}%` }} />
            </div>
          </div>
          <GearPill metrics={metrics} big />
        </div>
        <div
          className={`rounded-2xl p-3 border border-white/10 bg-white/[0.02] ${
            metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''
          }`}
        >
          <div className="flex justify-between text-xs mb-1">
            <span className="text-white/60">ENGINE RPM</span>
            <span className={`font-bold tabular-nums ${isRedline ? 'text-rose-400' : 'text-white'}`}>
              {metrics.rpm} RPM
            </span>
          </div>
          <div className="h-4 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                isRedline ? 'bg-rose-500' : metrics.coldStartWarning ? 'bg-yellow-400' : `bg-gradient-to-r ${barColor}`
              }`}
              style={{ width: `${rpmPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 8. GT-R Multi-Meter (6-Pack Engineering Readout)
  if (format === 'gtr-multimeter') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-black tabular-nums">{metrics.speedKmh}</span>
            <span className="text-xs text-white/50">km/h</span>
          </div>
          <GearPill metrics={metrics} />
          <div className={`px-3 py-1 rounded-xl border border-white/15 ${metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''}`}>
            <span className={`text-xl font-bold tabular-nums ${isRedline ? 'text-rose-400' : 'text-rose-200'}`}>
              {metrics.rpm}
            </span>
            <span className="text-[10px] text-white/50 ml-1">RPM</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { k: 'O2 B1S1', v: `${metrics.o2B1S1V.toFixed(2)}V` },
            { k: 'STFT', v: `${metrics.stftPct > 0 ? '+' : ''}${metrics.stftPct}%` },
            { k: 'LOAD', v: `${metrics.engineLoadPct}%` },
            { k: 'TIMING', v: `${metrics.timingAdvanceDeg}°` },
            { k: 'MAP', v: `${metrics.mapKpa} kPa` },
            { k: 'BOOST', v: `${metrics.psi.toFixed(1)} PSI` },
          ].map((item) => (
            <div key={item.k} className="rounded-2xl bg-white/[0.04] border border-white/10 p-2">
              <div className="text-[10px] text-rose-300/80 font-semibold">{item.k}</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">{item.v}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 9. Minimalist Zen / 15. Eco Hyper-Miler
  if (format === 'minimal-zen' || format === 'eco-hypermiler') {
    const isEco = format === 'eco-hypermiler';
    return (
      <div className="flex flex-col items-center py-2 space-y-3">
        <div className="flex items-center gap-5">
          <Gauge3D
            value={isEco ? metrics.instantFuelKmPerL : metrics.speedKmh}
            max={isEco ? 35 : 140}
            label={isEco ? 'Economy' : 'Speed'}
            unit={isEco ? 'km/L' : 'km/h'}
            sublabel={isEco ? `${metrics.speedKmh} km/h` : `${metrics.instantFuelKmPerL.toFixed(1)} km/L`}
            accent={isEco ? 'emerald' : 'white'}
            size={182}
            gearBadge={gearBadge}
          />
          <div
            className={`rounded-3xl bg-white/[0.03] border border-white/15 p-4 text-center min-w-[118px] ${
              metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''
            }`}
          >
            <div className="text-[10px] text-white/50 uppercase">RPM</div>
            <div className={`text-2xl font-black tabular-nums mt-0.5 ${isRedline ? 'text-rose-400' : 'text-white'}`}>
              {metrics.rpm}
            </div>
            <div className="text-[10px] text-white/45 mt-2 uppercase">Coolant</div>
            <div className="text-sm font-bold tabular-nums">{metrics.coolantTempC}°C</div>
          </div>
        </div>
      </div>
    );
  }

  // 10. Rally Pacenote
  if (format === 'rally-pacenote') {
    return (
      <div className="grid grid-cols-3 gap-3 items-center py-1">
        <div className="col-span-1 flex flex-col items-center justify-center rounded-3xl bg-orange-500/10 border border-orange-400/35 p-4">
          <span className="text-[10px] uppercase tracking-widest text-orange-300">GEAR</span>
          <span className="text-5xl font-black tabular-nums text-white mt-1">
            {metrics.gear === 0 ? 'N' : metrics.gear}
          </span>
          {metrics.shiftAlert && (
            <span className="gear-shift-red-flash mt-2 px-2 py-0.5 rounded bg-red-600 text-[10px] font-black">
              SHIFT {metrics.recommendedGear}▲
            </span>
          )}
        </div>
        <div className="col-span-2 space-y-2.5">
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex justify-between items-baseline">
            <span className="text-xs text-white/60">SPEED</span>
            <span className="text-3xl font-black tabular-nums">{metrics.speedKmh} km/h</span>
          </div>
          <div
            className={`rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex justify-between items-baseline ${
              metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''
            }`}
          >
            <span className="text-xs text-white/60">RPM</span>
            <span className={`text-2xl font-black tabular-nums ${isRedline ? 'text-rose-400' : 'text-orange-300'}`}>
              {metrics.rpm}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 11. Retro 80s VFD / 12. Jet Fighter HUD
  if (format === 'retro-vfd' || format === 'fighter-hud') {
    const segs = 16;
    const activeSegs = Math.round((rpmPct / 100) * segs);
    const tone = format === 'retro-vfd' ? 'text-emerald-300' : 'text-green-400';
    return (
      <div className="font-mono space-y-3 py-1">
        <div className="flex items-center justify-between border-b border-emerald-500/25 pb-2">
          <div>
            <div className={`text-4xl font-bold tabular-nums ${tone}`}>
              {metrics.speedKmh.toString().padStart(3, '0')}
            </div>
            <div className="text-[10px] text-emerald-400/70">SPD KM/H</div>
          </div>
          <GearPill metrics={metrics} />
          <div className={`text-right rounded-xl p-1.5 ${metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''}`}>
            <div className={`text-2xl font-bold tabular-nums ${isRedline ? 'text-rose-400' : tone}`}>
              {metrics.rpm.toString().padStart(4, '0')}
            </div>
            <div className="text-[10px] text-emerald-400/70">REV/MIN</div>
          </div>
        </div>
        <div className="flex gap-1">
          {Array.from({ length: segs }, (_, i) => (
            <div
              key={i}
              className={`h-5 flex-1 rounded-xs ${
                i < activeSegs
                  ? i > 12
                    ? 'bg-rose-500'
                    : 'bg-emerald-400'
                  : 'bg-emerald-950/50'
              }`}
            />
          ))}
        </div>
      </div>
    );
  }

  // 13. EV Split Console
  if (format === 'tesla-minimal') {
    return (
      <div className="grid grid-cols-5 gap-3 items-center py-1">
        <div className="col-span-2 rounded-3xl bg-white/[0.03] border border-white/10 p-3 flex flex-col items-center justify-center text-center">
          <div className="text-4xl font-bold tabular-nums">{metrics.speedKmh}</div>
          <div className="text-[10px] text-white/50 uppercase">KM/H</div>
          <div className="mt-2">
            <GearPill metrics={metrics} />
          </div>
        </div>
        <div className="col-span-3 space-y-2">
          <div className={`rounded-2xl bg-white/[0.03] border border-white/10 p-2.5 flex justify-between ${metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''}`}>
            <span className="text-xs text-white/60">RPM</span>
            <span className="text-sm font-bold tabular-nums">{metrics.rpm}</span>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-2.5 flex justify-between">
            <span className="text-xs text-white/60">O2 Sensor</span>
            <span className="text-sm font-bold tabular-nums text-sky-300">{metrics.o2B1S1V.toFixed(2)} V</span>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-2.5 flex justify-between">
            <span className="text-xs text-white/60">Economy</span>
            <span className="text-sm font-bold tabular-nums text-emerald-300">
              {metrics.instantFuelKmPerL.toFixed(1)} km/L
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 18. Engineer Oscilloscope
  if (format === 'engineer-scope') {
    return (
      <div className="space-y-3 py-1">
        <div className="flex items-center justify-between">
          <div className="text-2xl font-bold tabular-nums">
            {metrics.speedKmh} <span className="text-xs text-white/50">km/h</span>
          </div>
          <GearPill metrics={metrics} />
          <div className={`px-2.5 py-1 rounded-xl border border-white/15 ${metrics.coldStartWarning ? 'cold-start-rpm-flash' : ''}`}>
            <span className="text-lg font-bold tabular-nums text-indigo-300">{metrics.rpm} RPM</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-black border border-indigo-500/30 p-2.5">
            <div className="text-[10px] text-indigo-300">O2 B1S1 ({metrics.o2B1S1V.toFixed(2)}V)</div>
            <Sparkline data={historyWindow.o2} color="#818cf8" height={34} />
          </div>
          <div className="rounded-2xl bg-black border border-cyan-500/30 p-2.5">
            <div className="text-[10px] text-cyan-300">RPM Trace ({metrics.rpm})</div>
            <Sparkline data={historyWindow.rpm} color="#22d3ee" height={34} />
          </div>
        </div>
      </div>
    );
  }

  // 20. Wide Landscape Pro (3-Column Car-Mount Cockpit)
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 landscape:grid-cols-3 gap-3 items-center py-1">
      <div className="flex justify-center">
        <Gauge3D
          value={metrics.speedKmh}
          max={140}
          label="Speed"
          unit="km/h"
          accent="cyan"
          size={156}
          gearBadge={gearBadge}
        />
      </div>
      <div className="flex flex-col items-center justify-center space-y-2 text-center">
        <GearPill metrics={metrics} big />
        <div className="text-xs text-white/65 tabular-nums">
          {metrics.instantFuelKmPerL.toFixed(1)} km/L • {metrics.coolantTempC}°C
        </div>
        <div className="text-[11px] text-cyan-300/80 tabular-nums">
          O2: {metrics.o2B1S1V.toFixed(2)}V • Load: {metrics.engineLoadPct}%
        </div>
      </div>
      <div className="flex justify-center">
        <Gauge3D
          value={metrics.rpm}
          max={7000}
          label="RPM"
          unit="RPM"
          accent="violet"
          redlineStart={redlineRpm}
          coldStartFlash={metrics.coldStartWarning}
          size={156}
        />
      </div>
    </div>
  );
};
