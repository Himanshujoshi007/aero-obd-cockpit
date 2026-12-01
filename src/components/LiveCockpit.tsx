import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Droplets,
  Flame,
  Gauge,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Thermometer,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  DASHBOARD_FORMATS,
  type DashboardFormatId,
  type GpsPoint,
  type ObdLiveMetrics,
  type TripCounter,
} from '../types/obd';
import { DashboardCluster } from './DashboardFormats';
import { Glass3DCard } from './Glass3DCard';
import { Sparkline } from './Sparkline';

interface LiveCockpitProps {
  metrics: ObdLiveMetrics;
  gps: GpsPoint | null;
  gpsSource: 'gps' | 'obd';
  tripA: TripCounter;
  tripB: TripCounter;
  onResetTrip: (id: 'A' | 'B') => void;
  redlineRpm: number;
  selectedFormat: DashboardFormatId;
  onSelectFormat: (id: DashboardFormatId) => void;
  historyWindow: {
    temp: number[];
    psi: number[];
    map: number[];
    maf: number[];
    fuelKmL: number[];
    fuelLph: number[];
    o2: number[];
    rpm: number[];
    speed: number[];
  };
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export const LiveCockpit: React.FC<LiveCockpitProps> = ({
  metrics,
  gps,
  gpsSource,
  tripA,
  tripB,
  onResetTrip,
  redlineRpm,
  selectedFormat,
  onSelectFormat,
  historyWindow,
}) => {
  const [galleryOpen, setGalleryOpen] = useState(false);

  const currentIdx = DASHBOARD_FORMATS.findIndex((f) => f.id === selectedFormat);
  const activeMeta = DASHBOARD_FORMATS[currentIdx] ?? DASHBOARD_FORMATS[0];

  const cycleFormat = (dir: -1 | 1) => {
    const nextIdx =
      (currentIdx + dir + DASHBOARD_FORMATS.length) % DASHBOARD_FORMATS.length;
    onSelectFormat(DASHBOARD_FORMATS[nextIdx].id);
  };

  const tempAccent =
    metrics.coolantTempC >= 103 ? 'rose' : metrics.coolantTempC >= 95 ? 'amber' : 'cyan';

  return (
    <div className="space-y-3.5 pb-28">
      {/* Cold Start Pop-up (Only visible while coolant < 65°C AND RPM > 1200) */}
      <AnimatePresence>
        {metrics.coldStartWarning && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            className="rounded-2xl bg-yellow-500/20 border border-yellow-400/70 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-[0_0_24px_rgba(250,204,21,0.35)]"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-yellow-300 shrink-0 animate-pulse" />
              <div>
                <div className="text-xs font-bold text-yellow-200">
                  Cold Start in Progress ({metrics.coolantTempC}°C)
                </div>
                <div className="text-[11px] text-yellow-100/80">
                  RPM above 1.2k — ease off throttle until engine warms up
                </div>
              </div>
            </div>
            <span className="text-xs font-black tabular-nums text-yellow-300">
              {metrics.rpm} RPM
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Cluster + Format Switcher */}
      <Glass3DCard className="p-4" accentColor="cyan" interactive={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs text-white/70">
            <MapPin className={`w-3.5 h-3.5 ${gps ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span>
              {gps
                ? `GPS ${gpsSource === 'gps' ? 'Fused' : 'OBD Backup'} (±${Math.round(gps.accuracyM)}m)`
                : 'Waiting for GPS…'}
            </span>
          </div>

          {/* 20-Format Switcher Pill */}
          <div className="flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/15 px-1.5 py-1">
            <button
              type="button"
              onClick={() => cycleFormat(-1)}
              className="p-1 rounded-full hover:bg-white/15"
              aria-label="Previous meter style"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="flex items-center gap-1.5 px-2 text-[11px] font-semibold text-white/90"
            >
              <LayoutGrid className="w-3 h-3 text-cyan-300" />
              <span>
                {activeMeta.num}/20 · {activeMeta.name}
              </span>
            </button>
            <button
              type="button"
              onClick={() => cycleFormat(1)}
              className="p-1 rounded-full hover:bg-white/15"
              aria-label="Next meter style"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <DashboardCluster
          format={selectedFormat}
          metrics={metrics}
          redlineRpm={redlineRpm}
          historyWindow={historyWindow}
        />

        {/* Quick Status Strip */}
        <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65">
          <span className="flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <strong className="text-white tabular-nums">{metrics.voltageV.toFixed(1)}V</strong>
          </span>
          <span>
            THR <strong className="text-white tabular-nums">{metrics.throttlePct}%</strong>
          </span>
          <span>
            LOAD <strong className="text-white tabular-nums">{metrics.engineLoadPct}%</strong>
          </span>
          <span>
            TIMING <strong className="text-white tabular-nums">{metrics.timingAdvanceDeg}°</strong>
          </span>
          <span>
            IAT <strong className="text-white tabular-nums">{metrics.iatC}°C</strong>
          </span>
        </div>
      </Glass3DCard>

      {/* Primary KPI Grid (Responsive for Portrait & Landscape Car-Mount) */}
      <div className="grid grid-cols-2 landscape:grid-cols-4 md:grid-cols-4 gap-3">
        <Glass3DCard className="p-3.5" accentColor={tempAccent}>
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5 text-cyan-300" />
              Coolant
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10">
              {metrics.coolantTempC >= 102 ? 'HOT' : metrics.isWarmingUp ? 'WARMING' : 'OK'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">{metrics.coolantTempC}</span>
            <span className="text-xs text-white/60">°C</span>
          </div>
          <Sparkline data={historyWindow.temp} color="#38bdf8" />
        </Glass3DCard>

        <Glass3DCard className="p-3.5" accentColor={metrics.psi > 0 ? 'emerald' : 'cyan'}>
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-emerald-300" />
              Manifold PSI
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10">
              {metrics.psi >= 0 ? 'ATM+' : 'VAC'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">
              {metrics.psi > 0 ? `+${metrics.psi.toFixed(1)}` : metrics.psi.toFixed(1)}
            </span>
            <span className="text-xs text-white/60">PSI</span>
          </div>
          <Sparkline data={historyWindow.psi} color="#34d399" />
        </Glass3DCard>

        <Glass3DCard className="p-3.5" accentColor="violet">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-violet-300" />
              MAP
            </span>
            <span className="text-[10px] text-white/45">PID 010B</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">{metrics.mapKpa}</span>
            <span className="text-xs text-white/60">kPa</span>
          </div>
          <Sparkline data={historyWindow.map} color="#a78bfa" />
        </Glass3DCard>

        <Glass3DCard className="p-3.5" accentColor="cyan">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-sky-300" />
              MAF
            </span>
            <span className="text-[10px] text-white/45">
              {metrics.mafEstimated ? 'Speed-Dens' : 'PID 0110'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">{metrics.mafGs.toFixed(1)}</span>
            <span className="text-xs text-white/60">g/s</span>
          </div>
          <Sparkline data={historyWindow.maf} color="#22d3ee" />
        </Glass3DCard>

        <Glass3DCard className="p-3.5" accentColor="emerald">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-emerald-300" />
              Instant Avg
            </span>
            <span className="text-[10px] text-white/50 tabular-nums">
              {metrics.instantFuelLPer100Km > 0 ? `${metrics.instantFuelLPer100Km.toFixed(1)} L/100` : 'Idle'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">
              {metrics.instantFuelKmPerL > 0 ? metrics.instantFuelKmPerL.toFixed(1) : '—'}
            </span>
            <span className="text-xs text-white/60">km/L</span>
          </div>
          <Sparkline data={historyWindow.fuelKmL} color="#10b981" />
        </Glass3DCard>

        <Glass3DCard className="p-3.5" accentColor="amber">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              Fuel Burn
            </span>
            <span className="text-[10px] text-white/50">L/hr</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">{metrics.instantFuelLph.toFixed(2)}</span>
            <span className="text-xs text-white/60">L/h</span>
          </div>
          <Sparkline data={historyWindow.fuelLph} color="#f59e0b" />
        </Glass3DCard>

        {/* Dedicated O2 Sensor & Fuel Trim Card (Not mixed with other metrics) */}
        <Glass3DCard className="p-3.5 col-span-2" accentColor="violet" interactive={false}>
          <div className="flex items-center justify-between text-xs text-white/70 mb-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <Cpu className="w-3.5 h-3.5 text-indigo-300" />
              O2 Sensors & Fuel Trims (AFR Health)
            </span>
            <span className="text-[10px] text-white/45">PID 0114 / 0115 / 0106</span>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2">
              <div className="text-[10px] text-white/50">O2 B1S1</div>
              <div className="text-sm font-bold tabular-nums text-indigo-300 mt-0.5">
                {metrics.o2B1S1V.toFixed(2)}V
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2">
              <div className="text-[10px] text-white/50">O2 B1S2</div>
              <div className="text-sm font-bold tabular-nums text-cyan-300 mt-0.5">
                {metrics.o2B1S2V.toFixed(2)}V
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2">
              <div className="text-[10px] text-white/50">STFT</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">
                {metrics.stftPct > 0 ? `+${metrics.stftPct}` : metrics.stftPct}%
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2">
              <div className="text-[10px] text-white/50">LTFT</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">
                {metrics.ltftPct > 0 ? `+${metrics.ltftPct}` : metrics.ltftPct}%
              </div>
            </div>
          </div>
        </Glass3DCard>
      </div>

      {/* Trip A & Trip B Dual Computers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[tripA, tripB].map((trip) => (
          <Glass3DCard
            key={trip.id}
            className="p-4"
            accentColor={trip.id === 'A' ? 'cyan' : 'violet'}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                    trip.id === 'A'
                      ? 'bg-cyan-400/25 text-cyan-200 border border-cyan-400/40'
                      : 'bg-violet-400/25 text-violet-200 border border-violet-400/40'
                  }`}
                >
                  {trip.id}
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Trip {trip.id}</h3>
                  <p className="text-[11px] text-white/50">{formatDuration(trip.durationSec)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onResetTrip(trip.id)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white/10 hover:bg-white/20 active:scale-95 transition"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/[0.04] p-2 border border-white/10">
                <div className="text-[10px] text-white/55 uppercase">Distance</div>
                <div className="text-sm font-bold tabular-nums mt-0.5">
                  {trip.distanceKm.toFixed(2)} <span className="text-[10px] font-normal">km</span>
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.04] p-2 border border-white/10">
                <div className="text-[10px] text-white/55 uppercase">Fuel Used</div>
                <div className="text-sm font-bold tabular-nums mt-0.5">
                  {trip.fuelUsedL.toFixed(2)} <span className="text-[10px] font-normal">L</span>
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.04] p-2 border border-white/10">
                <div className="text-[10px] text-white/55 uppercase">Average</div>
                <div className="text-sm font-bold tabular-nums text-emerald-300 mt-0.5">
                  {trip.avgKmPerL > 0 ? trip.avgKmPerL.toFixed(1) : '—'}{' '}
                  <span className="text-[10px] font-normal text-white/60">km/L</span>
                </div>
              </div>
            </div>
          </Glass3DCard>
        ))}
      </div>

      {/* 20-Format Dashboard Gallery Modal */}
      <AnimatePresence>
        {galleryOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="w-full max-w-lg"
            >
              <Glass3DCard className="p-5" accentColor="cyan" interactive={false}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-base font-bold">20 Meter & Dashboard Formats</h2>
                    <p className="text-xs text-white/55">Tap any layout to switch live</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGalleryOpen(false)}
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto pr-1">
                  {DASHBOARD_FORMATS.map((fmt) => {
                    const active = fmt.id === selectedFormat;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => {
                          onSelectFormat(fmt.id);
                          setGalleryOpen(false);
                        }}
                        className={`rounded-2xl p-3 text-left border transition ${
                          active
                            ? 'bg-white/15 border-cyan-400/70'
                            : 'bg-white/[0.04] border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded-md"
                            style={{ backgroundColor: `${fmt.accent}25`, color: fmt.accent }}
                          >
                            #{fmt.num}
                          </span>
                          {active && (
                            <span className="text-[10px] text-cyan-300 font-semibold">Active</span>
                          )}
                        </div>
                        <div className="text-xs font-bold mt-1.5">{fmt.name}</div>
                        <div className="text-[10px] text-white/50 mt-0.5 line-clamp-1">
                          {fmt.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Glass3DCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
