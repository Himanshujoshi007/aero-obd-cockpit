import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  AlertRules,
  BluetoothDeviceInfo,
  DiagnosticCode,
  GpsPoint,
  ObdLiveMetrics,
  VehicleProfile,
} from '../../types/obd';
import {
  calculateFuelMetrics,
  calculatePsi,
  computeGearAndShift,
  ELM_INIT_COMMANDS,
  estimateMafFromMap,
  parseBaroKpa,
  parseCoolantTempC,
  parseDtcResponse,
  parseEngineLoadPct,
  parseFuelTrimPct,
  parseIatC,
  parseMafGs,
  parseMapKpa,
  parseO2Voltage,
  parseRpm,
  parseSpeedKmh,
  parseThrottlePct,
  parseTimingAdvanceDeg,
  parseVoltageV,
  POLL_PIDS,
} from '../obd/elm327';

export interface ObdBluetoothPlugin {
  requestPermissions(): Promise<{ granted: boolean }>;
  getPairedDevices(): Promise<{ devices: BluetoothDeviceInfo[] }>;
  connect(options: { address: string }): Promise<{ connected: boolean; name?: string }>;
  disconnect(): Promise<void>;
  sendCommand(options: { command: string }): Promise<{ response: string }>;
  startForegroundService(options: { title: string; body: string }): Promise<void>;
  stopForegroundService(): Promise<void>;
  setKeepScreenOn(options: { enabled: boolean }): Promise<void>;
}

export const ObdBluetooth = registerPlugin<ObdBluetoothPlugin>('ObdBluetooth');

export class ObdConnectionManager {
  private simTimer: number | null = null;
  private pollActive = false;
  private simTick = 0;
  private simLat = 23.0225;
  private simLng = 72.5714;
  private simSpeed = 0;
  private simTemp = 42;
  private baroKpa = 101.3;
  private mafSupported = true;
  private unsupportedPids = new Set<string>();

  isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  async setKeepScreenOn(enabled: boolean): Promise<void> {
    if (!this.isNative()) return;
    await ObdBluetooth.setKeepScreenOn({ enabled }).catch(() => undefined);
  }

  async listPairedDevices(): Promise<BluetoothDeviceInfo[]> {
    if (!this.isNative()) {
      return [
        { name: 'OBDII (ELM327 v1.5 Tata Nano)', address: '00:1D:A5:00:12:34', bonded: true },
        { name: 'Vgate iCar Pro BT3.0', address: '66:1E:22:9A:BC:01', bonded: true },
      ];
    }
    const perm = await ObdBluetooth.requestPermissions();
    if (!perm.granted) {
      throw new Error('Bluetooth & Location permissions are required to scan OBD-II devices.');
    }
    const res = await ObdBluetooth.getPairedDevices();
    return res.devices ?? [];
  }

  async connectNative(address: string, onLog?: (msg: string) => void): Promise<void> {
    await ObdBluetooth.connect({ address });
    onLog?.(`Connected to ${address}. Initializing ELM327...`);
    for (const cmd of ELM_INIT_COMMANDS) {
      const { response } = await ObdBluetooth.sendCommand({ command: cmd });
      onLog?.(`> ${cmd} -> ${response.trim()}`);
    }
    const baroRes = await ObdBluetooth.sendCommand({ command: POLL_PIDS.BARO });
    const baro = parseBaroKpa(baroRes.response);
    if (baro !== null) this.baroKpa = baro;

    await ObdBluetooth.startForegroundService({
      title: 'AeroOBD Cockpit Active',
      body: 'Logging OBD-II telemetry & GPS route',
    });
  }

  async disconnectNative(): Promise<void> {
    this.pollActive = false;
    if (this.simTimer !== null) {
      window.clearInterval(this.simTimer);
      this.simTimer = null;
    }
    if (this.isNative()) {
      await ObdBluetooth.stopForegroundService().catch(() => undefined);
      await ObdBluetooth.disconnect().catch(() => undefined);
    }
  }

  private async queryPid(pid: string): Promise<string | null> {
    if (this.unsupportedPids.has(pid)) return null;
    const { response } = await ObdBluetooth.sendCommand({ command: pid });
    if (response.toUpperCase().includes('NODATA')) {
      this.unsupportedPids.add(pid);
      return null;
    }
    return response;
  }

  private evaluateColdStart(
    sessionStartMs: number,
    initialTempC: number | null,
    currentTempC: number,
    rpm: number,
    rules: AlertRules
  ): { isWarmingUp: boolean; coldStartWarning: boolean } {
    const withinWindow = Date.now() - sessionStartMs <= rules.coldStartWindowSec * 1000;
    const startedCold = (initialTempC ?? currentTempC) < rules.coldStartMaxTempC;
    const stillCold = currentTempC < rules.coldStartMaxTempC + 5;
    const isWarmingUp = startedCold && stillCold && withinWindow;
    const coldStartWarning = isWarmingUp && rpm > rules.coldStartRpmLimit;
    return { isWarmingUp, coldStartWarning };
  }

  startNativePolling(
    getProfile: () => VehicleProfile,
    getRules: () => AlertRules,
    onSample: (metrics: ObdLiveMetrics) => void,
    onDtcDetected: (codes: DiagnosticCode[], snapshot: { temp: number; rpm: number; speed: number }) => void,
    onError: (err: string) => void
  ): void {
    this.pollActive = true;
    this.mafSupported = true;
    this.unsupportedPids.clear();
    const sessionStartMs = Date.now();
    let initialTempC: number | null = null;
    let cycle = 0;

    const loop = async () => {
      const latest = {
        speedKmh: 0,
        rpm: 0,
        coolantTempC: 82,
        mapKpa: 42,
        mafGs: 0,
        iatC: 32,
        throttlePct: 0,
        voltageV: 14.0,
        engineLoadPct: 24,
        timingAdvanceDeg: 10,
        o2B1S1V: 0.45,
        o2B1S2V: 0.65,
        stftPct: 0,
        ltftPct: 0,
      };

      // Read initial coolant temp right at ignition/connection start
      try {
        const initTempRaw = await this.queryPid(POLL_PIDS.COOLANT);
        if (initTempRaw) {
          const t = parseCoolantTempC(initTempRaw);
          if (t !== null) {
            initialTempC = t;
            latest.coolantTempC = t;
          }
        }
      } catch {
        // Ignore initial probe error
      }

      while (this.pollActive) {
        try {
          const profile = getProfile();
          const rules = getRules();

          const speedRaw = await ObdBluetooth.sendCommand({ command: POLL_PIDS.SPEED });
          const speed = parseSpeedKmh(speedRaw.response);
          if (speed !== null) latest.speedKmh = speed;

          const rpmRaw = await ObdBluetooth.sendCommand({ command: POLL_PIDS.RPM });
          const rpm = parseRpm(rpmRaw.response);
          if (rpm !== null) latest.rpm = rpm;

          const mapRaw = await ObdBluetooth.sendCommand({ command: POLL_PIDS.MAP });
          const mapKpa = parseMapKpa(mapRaw.response);
          if (mapKpa !== null) latest.mapKpa = mapKpa;

          if (this.mafSupported) {
            const mafRaw = await this.queryPid(POLL_PIDS.MAF);
            if (mafRaw === null) {
              this.mafSupported = false;
            } else {
              const maf = parseMafGs(mafRaw);
              if (maf !== null) latest.mafGs = maf;
            }
          }

          // Round-robin 1 secondary PID per cycle so Speed/RPM/MAP never stall
          const slot = cycle % 9;
          if (slot === 0) {
            const o2_1 = await this.queryPid(POLL_PIDS.O2_B1S1);
            if (o2_1) {
              const v = parseO2Voltage('4114', o2_1);
              if (v !== null) latest.o2B1S1V = v;
            }
          } else if (slot === 1) {
            const loadRaw = await this.queryPid(POLL_PIDS.LOAD);
            if (loadRaw) {
              const ld = parseEngineLoadPct(loadRaw);
              if (ld !== null) latest.engineLoadPct = ld;
            }
          } else if (slot === 2) {
            const thrRaw = await this.queryPid(POLL_PIDS.THROTTLE);
            if (thrRaw) {
              const thr = parseThrottlePct(thrRaw);
              if (thr !== null) latest.throttlePct = thr;
            }
          } else if (slot === 3) {
            const tempRaw = await this.queryPid(POLL_PIDS.COOLANT);
            if (tempRaw) {
              const t = parseCoolantTempC(tempRaw);
              if (t !== null) {
                if (initialTempC === null) initialTempC = t;
                latest.coolantTempC = t;
              }
            }
          } else if (slot === 4) {
            const o2_2 = await this.queryPid(POLL_PIDS.O2_B1S2);
            if (o2_2) {
              const v2 = parseO2Voltage('4115', o2_2);
              if (v2 !== null) latest.o2B1S2V = v2;
            }
          } else if (slot === 5) {
            const stftRaw = await this.queryPid(POLL_PIDS.STFT);
            if (stftRaw) {
              const s = parseFuelTrimPct('4106', stftRaw);
              if (s !== null) latest.stftPct = s;
            }
          } else if (slot === 6) {
            const ltftRaw = await this.queryPid(POLL_PIDS.LTFT);
            if (ltftRaw) {
              const l = parseFuelTrimPct('4107', ltftRaw);
              if (l !== null) latest.ltftPct = l;
            }
          } else if (slot === 7) {
            const timRaw = await this.queryPid(POLL_PIDS.TIMING);
            if (timRaw) {
              const deg = parseTimingAdvanceDeg(timRaw);
              if (deg !== null) latest.timingAdvanceDeg = deg;
            }
          } else if (slot === 8) {
            const iatRaw = await this.queryPid(POLL_PIDS.IAT);
            if (iatRaw) {
              const iat = parseIatC(iatRaw);
              if (iat !== null) latest.iatC = iat;
            }
            const vRaw = await ObdBluetooth.sendCommand({ command: 'ATRV' });
            const v = parseVoltageV(vRaw.response);
            if (v !== null) latest.voltageV = v;
          }

          // Background DTC monitor every 45 cycles (~15s)
          if (cycle > 0 && cycle % 45 === 0) {
            const dtcRes = await ObdBluetooth.sendCommand({ command: '03' });
            const codes = parseDtcResponse(dtcRes.response);
            if (codes.length > 0) {
              onDtcDetected(codes, {
                temp: latest.coolantTempC,
                rpm: latest.rpm,
                speed: latest.speedKmh,
              });
            }
          }

          const mafEstimated = !this.mafSupported;
          const finalMaf = mafEstimated
            ? estimateMafFromMap(latest.rpm, latest.mapKpa, latest.iatC, profile)
            : latest.mafGs;

          const psi = calculatePsi(latest.mapKpa, this.baroKpa);
          const fuel = calculateFuelMetrics(finalMaf, latest.speedKmh, profile);
          const gearInfo = computeGearAndShift(latest.speedKmh, latest.rpm, {
            g2: rules.gear2SpeedKmh,
            g3: rules.gear3SpeedKmh,
            g4: rules.gear4SpeedKmh,
          });
          const cold = this.evaluateColdStart(
            sessionStartMs,
            initialTempC,
            latest.coolantTempC,
            latest.rpm,
            rules
          );

          onSample({
            ...latest,
            mafGs: finalMaf,
            baroKpa: this.baroKpa,
            psi,
            mafEstimated,
            ...cold,
            ...gearInfo,
            ...fuel,
            timestamp: Date.now(),
          });

          cycle++;
        } catch (err) {
          onError(err instanceof Error ? err.message : 'OBD polling error');
          this.pollActive = false;
          break;
        }
      }
    };

    void loop();
  }

  startSimulator(
    getProfile: () => VehicleProfile,
    getRules: () => AlertRules,
    onSample: (metrics: ObdLiveMetrics, simGps: GpsPoint) => void
  ): void {
    if (this.simTimer !== null) window.clearInterval(this.simTimer);
    this.simTick = 0;
    this.simTemp = 42;
    const sessionStartMs = Date.now();
    const initialTempC = this.simTemp;

    this.simTimer = window.setInterval(() => {
      this.simTick += 1;
      const t = this.simTick * 0.033;
      const profile = getProfile();
      const rules = getRules();

      const targetSpeed = Math.max(
        0,
        36 + 26 * Math.sin(t * 0.42) + 12 * Math.cos(t * 0.95)
      );
      this.simSpeed = this.simSpeed + (targetSpeed - this.simSpeed) * 0.06;
      const speedKmh = Math.round(this.simSpeed);

      const gearInfo = computeGearAndShift(speedKmh, 2200, {
        g2: rules.gear2SpeedKmh,
        g3: rules.gear3SpeedKmh,
        g4: rules.gear4SpeedKmh,
      });
      const ratioMap = [0, 3.6, 2.25, 1.5, 1.05];
      const gearRatio = gearInfo.gear === 0 ? 1 : ratioMap[gearInfo.gear];
      const rpm = Math.min(
        6000,
        Math.round(850 + this.simSpeed * 34 * gearRatio + Math.abs(Math.sin(t * 1.4)) * 280)
      );

      this.simTemp = Math.min(91, this.simTemp + 0.015);
      const throttlePct = Math.min(
        95,
        Math.max(10, Math.round(14 + (targetSpeed - this.simSpeed) * 2.1 + (speedKmh / 90) * 42))
      );
      const mapKpa = Math.round(32 + (throttlePct / 100) * 68);
      const psi = calculatePsi(mapKpa, 101.3);
      const iatC = 34;
      const mafGs = estimateMafFromMap(rpm, mapKpa, iatC, profile);
      const fuel = calculateFuelMetrics(mafGs, speedKmh, profile);

      const o2B1S1V = Number((0.48 + 0.36 * Math.sin(t * 2.2)).toFixed(3));
      const o2B1S2V = Number((0.68 + 0.04 * Math.cos(t * 0.6)).toFixed(3));
      const stftPct = Number((2.4 * Math.sin(t * 0.9)).toFixed(1));
      const ltftPct = 1.6;
      const engineLoadPct = Math.min(98, Math.round(18 + throttlePct * 0.72));
      const timingAdvanceDeg = Number((8 + (rpm / 5500) * 24 - (engineLoadPct / 100) * 6).toFixed(1));

      const finalGear = computeGearAndShift(speedKmh, rpm, {
        g2: rules.gear2SpeedKmh,
        g3: rules.gear3SpeedKmh,
        g4: rules.gear4SpeedKmh,
      });
      const cold = this.evaluateColdStart(
        sessionStartMs,
        initialTempC,
        Math.round(this.simTemp),
        rpm,
        rules
      );

      const distKm = (speedKmh * 0.033) / 3600;
      const headingRad = t * 0.12;
      this.simLat += (distKm / 111.32) * Math.cos(headingRad);
      this.simLng += (distKm / (111.32 * Math.cos((this.simLat * Math.PI) / 180))) * Math.sin(headingRad);

      const now = Date.now();
      onSample(
        {
          speedKmh,
          rpm,
          coolantTempC: Math.round(this.simTemp),
          mapKpa,
          mafGs,
          iatC,
          baroKpa: 101.3,
          psi,
          throttlePct,
          voltageV: 14.1,
          engineLoadPct,
          timingAdvanceDeg,
          o2B1S1V,
          o2B1S2V,
          stftPct,
          ltftPct,
          ...cold,
          ...finalGear,
          ...fuel,
          mafEstimated: true,
          timestamp: now,
        },
        {
          lat: Number(this.simLat.toFixed(6)),
          lng: Number(this.simLng.toFixed(6)),
          accuracyM: 5.2,
          gpsSpeedKmh: speedKmh,
          altitudeM: 52 + Math.sin(t * 0.2) * 4,
          heading: ((headingRad * 180) / Math.PI) % 360,
          timestamp: now,
        }
      );
    }, 33);
  }

  async readDtcCodes(): Promise<DiagnosticCode[]> {
    if (!this.isNative()) {
      return [
        { code: 'P0106', description: 'MAP / Barometric Pressure Circuit Range/Performance' },
        { code: 'P0118', description: 'Engine Coolant Temperature (ECT) Sensor Circuit High' },
      ];
    }
    const { response } = await ObdBluetooth.sendCommand({ command: '03' });
    return parseDtcResponse(response);
  }

  async clearDtcCodes(): Promise<void> {
    if (!this.isNative()) return;
    await ObdBluetooth.sendCommand({ command: '04' });
  }

  async sendRawAtCommand(command: string): Promise<string> {
    if (!this.isNative()) {
      return `SIM> ${command.toUpperCase()} -> OK`;
    }
    const { response } = await ObdBluetooth.sendCommand({ command });
    return response;
  }
}

export const obdManager = new ObdConnectionManager();
