import type { DiagnosticCode, VehicleProfile } from '../../types/obd';

export const ELM_INIT_COMMANDS = [
  'ATZ',    // Reset adapter
  'ATE0',   // Echo off
  'ATL0',   // Linefeeds off
  'ATS0',   // Spaces off
  'ATH0',   // Headers off
  'ATAT2',  // Aggressive adaptive timing for lowest latency
  'ATST0A', // Fast 40ms timeout instead of 200ms default
  'ATSP0',  // Auto-detect protocol
] as const;

export const POLL_PIDS = {
  LOAD: '01041',
  COOLANT: '01051',
  STFT: '01061',
  LTFT: '01071',
  MAP: '010B1',
  RPM: '010C1',
  SPEED: '010D1',
  TIMING: '010E1',
  IAT: '010F1',
  MAF: '01101',
  THROTTLE: '01111',
  O2_B1S1: '01141',
  O2_B1S2: '01151',
  BARO: '01331',
} as const;

/**
 * Cleans raw ELM327 response and extracts hex bytes after the mode/PID echo (e.g. 410C...).
 */
export function extractPidBytes(expectedHeader: string, raw: string): number[] | null {
  const cleaned = raw.replace(/[\r\n>\s]/g, '').toUpperCase();

  if (
    !cleaned ||
    cleaned.includes('NODATA') ||
    cleaned.includes('ERROR') ||
    cleaned.includes('UNABLETOCONNECT') ||
    cleaned.includes('?')
  ) {
    return null;
  }

  const idx = cleaned.indexOf(expectedHeader.toUpperCase());
  if (idx === -1) return null;

  const payload = cleaned.slice(idx + expectedHeader.length);
  const bytes: number[] = [];
  for (let i = 0; i + 1 < payload.length; i += 2) {
    const byte = parseInt(payload.slice(i, i + 2), 16);
    if (!Number.isNaN(byte)) {
      bytes.push(byte);
    }
  }
  return bytes.length > 0 ? bytes : null;
}

export function parseSpeedKmh(raw: string): number | null {
  const b = extractPidBytes('410D', raw);
  return b ? b[0] : null;
}

export function parseRpm(raw: string): number | null {
  const b = extractPidBytes('410C', raw);
  return b && b.length >= 2 ? Math.round(((b[0] * 256) + b[1]) / 4) : null;
}

export function parseCoolantTempC(raw: string): number | null {
  const b = extractPidBytes('4105', raw);
  return b ? b[0] - 40 : null;
}

export function parseMapKpa(raw: string): number | null {
  const b = extractPidBytes('410B', raw);
  return b ? b[0] : null;
}

export function parseMafGs(raw: string): number | null {
  const b = extractPidBytes('4110', raw);
  return b && b.length >= 2 ? ((b[0] * 256) + b[1]) / 100 : null;
}

export function parseIatC(raw: string): number | null {
  const b = extractPidBytes('410F', raw);
  return b ? b[0] - 40 : null;
}

export function parseBaroKpa(raw: string): number | null {
  const b = extractPidBytes('4133', raw);
  return b ? b[0] : null;
}

export function parseThrottlePct(raw: string): number | null {
  const b = extractPidBytes('4111', raw);
  return b ? Math.round((b[0] * 100) / 255) : null;
}

export function parseEngineLoadPct(raw: string): number | null {
  const b = extractPidBytes('4104', raw);
  return b ? Math.round((b[0] * 100) / 255) : null;
}

export function parseTimingAdvanceDeg(raw: string): number | null {
  const b = extractPidBytes('410E', raw);
  return b ? Number(((b[0] / 2) - 64).toFixed(1)) : null;
}

export function parseFuelTrimPct(header: '4106' | '4107', raw: string): number | null {
  const b = extractPidBytes(header, raw);
  return b ? Number((((b[0] - 128) * 100) / 128).toFixed(1)) : null;
}

export function parseO2Voltage(header: '4114' | '4115', raw: string): number | null {
  const b = extractPidBytes(header, raw);
  return b ? Number((b[0] / 200).toFixed(3)) : null;
}

export function parseVoltageV(raw: string): number | null {
  const match = raw.match(/(\d+(?:\.\d+)?)\s*V/i);
  return match ? parseFloat(match[1]) : null;
}

/**
 * Calculates manifold boost/vacuum in PSI relative to barometric pressure.
 */
export function calculatePsi(mapKpa: number, baroKpa = 101.325): number {
  return Number(((mapKpa - baroKpa) * 0.145038).toFixed(2));
}

/**
 * Estimates MAF (g/s) using Speed-Density (essential for 2013 Tata Nano 624cc MPFI,
 * which uses MAP + IAT instead of a physical MAF sensor).
 */
export function estimateMafFromMap(
  rpm: number,
  mapKpa: number,
  iatC: number,
  profile: VehicleProfile
): number {
  if (rpm <= 0) return 0;
  const iatKelvin = Math.max(233, iatC + 273.15);
  const imap = (rpm * mapKpa) / iatKelvin;
  const ve = Math.max(0.2, Math.min(1.2, profile.volumetricEfficiencyPct / 100));
  const maf = (imap / 120) * ve * profile.displacementL * (28.97 / 8.314);
  return Math.max(0, Number(maf.toFixed(2)));
}

/**
 * Computes fuel flow rate (L/h) and efficiency (km/L, L/100km) from MAF and speed.
 */
export function calculateFuelMetrics(
  mafGs: number,
  speedKmh: number,
  profile: VehicleProfile
): {
  instantFuelLph: number;
  instantFuelKmPerL: number;
  instantFuelLPer100Km: number;
} {
  const afr = profile.fuelType === 'diesel' ? 18.0 : 14.7;
  const densityGPerL = profile.fuelType === 'diesel' ? 832 : 745;

  const instantFuelLph = mafGs > 0 ? (mafGs * 3600) / (afr * densityGPerL) : 0;

  if (speedKmh < 2 || instantFuelLph <= 0) {
    return {
      instantFuelLph: Number(instantFuelLph.toFixed(2)),
      instantFuelKmPerL: 0,
      instantFuelLPer100Km: 0,
    };
  }

  const instantFuelKmPerL = Math.min(99.9, speedKmh / instantFuelLph);
  const instantFuelLPer100Km = Math.min(99.9, (instantFuelLph / speedKmh) * 100);

  return {
    instantFuelLph: Number(instantFuelLph.toFixed(2)),
    instantFuelKmPerL: Number(instantFuelKmPerL.toFixed(2)),
    instantFuelLPer100Km: Number(instantFuelLPer100Km.toFixed(2)),
  };
}

/**
 * 4-Speed Manual Gear Estimation (Tata Nano 2013):
 * - 0 km/h: Neutral (0)
 * - <20 km/h: 1st gear
 * - 20+ km/h: 2nd gear
 * - 30+ km/h: 3rd gear
 * - 50+ km/h: 4th gear
 * Triggers red shift flash on speedometer when approaching upshift or RPM >= 2800 in gears 1-3.
 */
export function computeGearAndShift(
  speedKmh: number,
  rpm: number,
  thresholds: { g2: number; g3: number; g4: number } = { g2: 20, g3: 30, g4: 50 }
): {
  gear: number;
  recommendedGear: number;
  shiftAlert: boolean;
} {
  if (speedKmh < 2 && rpm < 1200) {
    return { gear: 0, recommendedGear: 0, shiftAlert: false };
  }

  let gear = 1;
  if (speedKmh >= thresholds.g4) gear = 4;
  else if (speedKmh >= thresholds.g3) gear = 3;
  else if (speedKmh >= thresholds.g2) gear = 2;
  else gear = 1;

  let recommendedGear = gear;
  let shiftAlert = false;

  if (gear === 1 && (speedKmh >= thresholds.g2 - 3 || rpm >= 2900)) {
    recommendedGear = 2;
    shiftAlert = true;
  } else if (gear === 2 && (speedKmh >= thresholds.g3 - 3 || rpm >= 2900)) {
    recommendedGear = 3;
    shiftAlert = true;
  } else if (gear === 3 && (speedKmh >= thresholds.g4 - 3 || rpm >= 3100)) {
    recommendedGear = 4;
    shiftAlert = true;
  }

  return { gear, recommendedGear, shiftAlert };
}

const COMMON_DTC_DESCRIPTIONS: Record<string, string> = {
  P0101: 'Mass or Volume Air Flow Circuit Range/Performance',
  P0106: 'Manifold Absolute Pressure/Barometric Pressure Range/Performance',
  P0113: 'Intake Air Temperature Sensor 1 Circuit High',
  P0118: 'Engine Coolant Temperature Sensor 1 Circuit High',
  P0128: 'Coolant Thermostat (Coolant Temp Below Thermostat Regulating Temp)',
  P0130: 'O2 Sensor Circuit (Bank 1 Sensor 1)',
  P0136: 'O2 Sensor Circuit (Bank 1 Sensor 2)',
  P0171: 'System Too Lean (Bank 1)',
  P0172: 'System Too Rich (Bank 1)',
  P0300: 'Random/Multiple Cylinder Misfire Detected',
  P0420: 'Catalyst System Efficiency Below Threshold (Bank 1)',
};

export function parseDtcResponse(raw: string): DiagnosticCode[] {
  const cleaned = raw.replace(/[\r\n>\s]/g, '').toUpperCase();
  const idx = cleaned.indexOf('43');
  if (idx === -1) return [];

  const payload = cleaned.slice(idx + 2);
  const codes: DiagnosticCode[] = [];
  const prefixMap = ['P', 'C', 'B', 'U'];

  for (let i = 0; i + 3 < payload.length; i += 4) {
    const chunk = payload.slice(i, i + 4);
    if (chunk === '0000') continue;
    const firstNibble = parseInt(chunk[0], 16);
    if (Number.isNaN(firstNibble)) continue;

    const letter = prefixMap[(firstNibble >> 2) & 0x03];
    const secondDigit = (firstNibble & 0x03).toString();
    const code = `${letter}${secondDigit}${chunk.slice(1)}`;
    codes.push({
      code,
      description: COMMON_DTC_DESCRIPTIONS[code] ?? 'Manufacturer / Generic OBD-II Fault Code',
    });
  }

  return codes;
}
