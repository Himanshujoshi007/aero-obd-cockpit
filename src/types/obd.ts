export type FuelType = 'petrol' | 'diesel';

export interface VehicleProfile {
  name: string;
  displacementL: number;
  fuelType: FuelType;
  volumetricEfficiencyPct: number;
  tankCapacityL: number;
  fuelPricePerL: number;
  redlineRpm: number;
}

export interface ObdLiveMetrics {
  speedKmh: number;
  rpm: number;
  coolantTempC: number;
  mapKpa: number;
  mafGs: number;
  iatC: number;
  baroKpa: number;
  psi: number;
  throttlePct: number;
  voltageV: number;
  engineLoadPct: number;
  timingAdvanceDeg: number;
  o2B1S1V: number;
  o2B1S2V: number;
  stftPct: number;
  ltftPct: number;
  gear: number;
  recommendedGear: number;
  shiftAlert: boolean;
  coldStartWarning: boolean;
  isWarmingUp: boolean;
  instantFuelLph: number;
  instantFuelKmPerL: number;
  instantFuelLPer100Km: number;
  mafEstimated: boolean;
  timestamp: number;
}

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracyM: number;
  gpsSpeedKmh: number | null;
  altitudeM: number | null;
  heading: number | null;
  timestamp: number;
}

export interface TelemetrySample {
  id?: number;
  tripId: string;
  timestamp: number;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  speedKmh: number;
  gpsSpeedKmh: number | null;
  rpm: number;
  coolantTempC: number;
  mapKpa: number;
  mafGs: number;
  psi: number;
  o2B1S1V?: number;
  engineLoadPct?: number;
  instantFuelLph: number;
  instantFuelKmPerL: number;
  fusedDistanceDeltaKm: number;
  fuelUsedDeltaL: number;
}

export interface TripCounter {
  id: 'A' | 'B';
  distanceKm: number;
  fuelUsedL: number;
  avgKmPerL: number;
  avgLPer100Km: number;
  durationSec: number;
  maxSpeedKmh: number;
  resetAt: number;
}

export interface SavedTrip {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
  distanceKm: number;
  gpsDistanceKm: number;
  obdDistanceKm: number;
  fuelUsedL: number;
  avgKmPerL: number;
  avgLPer100Km: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  maxRpm: number;
  maxPsi: number;
  maxTempC: number;
  pointCount: number;
  startLat: number | null;
  startLng: number | null;
  endLat: number | null;
  endLng: number | null;
}

export interface BluetoothDeviceInfo {
  name: string;
  address: string;
  bonded: boolean;
}

export type ConnectionMode = 'disconnected' | 'connecting' | 'connected' | 'simulator';

export interface DiagnosticCode {
  code: string;
  description: string;
}

export interface DtcHistoryEntry {
  id: string;
  code: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  detectedAt: number;
  coolantTempC: number;
  rpm: number;
  speedKmh: number;
}

export interface AlertRules {
  autoRecordOnConnect: boolean;
  maxTempC: number;
  overheatWarnOffsetC: number;
  overheatFlashSec: number;
  overheatBreakSec: number;
  coldStartMaxTempC: number;
  coldStartRpmLimit: number;
  coldStartWindowSec: number;
  gear2SpeedKmh: number;
  gear3SpeedKmh: number;
  gear4SpeedKmh: number;
  dtcPopupSec: number;
  aodEnabled: boolean;
}

export type DashboardFormatId =
  | 'aero-glass-3d'
  | 'tata-nano-digital'
  | 'f1-carbon-pit'
  | 'cyber-hud'
  | 'porsche-twin-pod'
  | 'lambo-hex'
  | 'bmw-boomerang'
  | 'gtr-multimeter'
  | 'minimal-zen'
  | 'rally-pacenote'
  | 'retro-vfd'
  | 'fighter-hud'
  | 'tesla-minimal'
  | 'track-telemetry'
  | 'eco-hypermiler'
  | 'crimson-sport'
  | 'emerald-hybrid'
  | 'engineer-scope'
  | 'classic-chrono'
  | 'landscape-pro';

export interface DashboardFormatMeta {
  id: DashboardFormatId;
  num: string;
  name: string;
  tagline: string;
  accent: string;
}

export const DASHBOARD_FORMATS: DashboardFormatMeta[] = [
  { id: 'aero-glass-3d', num: '01', name: 'Aero Glass 3D', tagline: 'iOS 3D dual dials + frosted cards', accent: '#22d3ee' },
  { id: 'tata-nano-digital', num: '02', name: 'Tata Nano Digital', tagline: 'Center-pod amber LCD + gear shift', accent: '#fb923c' },
  { id: 'f1-carbon-pit', num: '03', name: 'F1 Carbon Pit', tagline: 'LED shift strip + giant center gear', accent: '#ef4444' },
  { id: 'cyber-hud', num: '04', name: 'Cyber HUD', tagline: 'Neon vector rings + telemetry matrix', accent: '#e879f9' },
  { id: 'porsche-twin-pod', num: '05', name: 'Porsche Twin-Pod', tagline: 'Overlapping 5-ring motorsport cluster', accent: '#f59e0b' },
  { id: 'lambo-hex', num: '06', name: 'Lambo Hex', tagline: 'Angular hexagonal pods + Y-bar', accent: '#facc15' },
  { id: 'bmw-boomerang', num: '07', name: 'BMW Boomerang', tagline: 'Opposing curved digital wings', accent: '#38bdf8' },
  { id: 'gtr-multimeter', num: '08', name: 'GT-R Multi-Meter', tagline: '6-pack O2, MAP, PSI, Load & Temp', accent: '#fb7185' },
  { id: 'minimal-zen', num: '09', name: 'Minimalist Zen', tagline: 'Ultra-clean speed halo + bottom bar', accent: '#e2e8f0' },
  { id: 'rally-pacenote', num: '10', name: 'Rally Pacenote', tagline: 'Huge gear + shift flash + trip split', accent: '#f97316' },
  { id: 'retro-vfd', num: '11', name: 'Retro 80s VFD', tagline: 'Segmented fluorescent bar graphs', accent: '#34d399' },
  { id: 'fighter-hud', num: '12', name: 'Jet Fighter HUD', tagline: 'Speed/RPM tapes + tactical readout', accent: '#4ade80' },
  { id: 'tesla-minimal', num: '13', name: 'EV Split Console', tagline: 'Left drive status + right KPI cards', accent: '#60a5fa' },
  { id: 'track-telemetry', num: '14', name: 'Track Telemetry', tagline: 'Linear RPM + O2 trim + load bars', accent: '#c084fc' },
  { id: 'eco-hypermiler', num: '15', name: 'Eco Hyper-Miler', tagline: 'Live km/L ring + fuel cost meter', accent: '#10b981' },
  { id: 'crimson-sport', num: '16', name: 'Crimson Sport', tagline: 'Red-glow analog dials + boost', accent: '#f43f5e' },
  { id: 'emerald-hybrid', num: '17', name: 'Emerald Flow', tagline: 'Eco-power arc + alternator health', accent: '#2dd4bf' },
  { id: 'engineer-scope', num: '18', name: 'Engineer Scope', tagline: 'Live O2, MAP, RPM & Speed waveforms', accent: '#818cf8' },
  { id: 'classic-chrono', num: '19', name: 'Classic Chrono', tagline: 'Brushed black mechanical sub-dials', accent: '#cbd5e1' },
  { id: 'landscape-pro', num: '20', name: 'Landscape Pro', tagline: '3-column wide car-mount cockpit', accent: '#06b6d4' },
];
