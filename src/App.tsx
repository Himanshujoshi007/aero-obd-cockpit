import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  Bluetooth,
  BluetoothConnected,
  CircleDot,
  Flame,
  Gauge,
  History,
  Moon,
  Play,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { AodOverlay } from './components/AodOverlay';
import { DiagnosticsSettings } from './components/DiagnosticsSettings';
import { Glass3DCard } from './components/Glass3DCard';
import { LiveCockpit } from './components/LiveCockpit';
import { TripHistory } from './components/TripHistory';
import { lookupDtcGuide } from './data/tataNanoDtcCatalog';
import { obdManager } from './services/bluetooth/obdBridge';
import { exportFullLaptopBundle } from './utils/exportData';
import {
  createEmptyTripCounter,
  db,
  DEFAULT_ALERT_RULES,
  DEFAULT_VEHICLE_PROFILE,
} from './services/db/database';
import { computeFusedStep } from './services/gps/locationFusion';
import type {
  AlertRules,
  BluetoothDeviceInfo,
  ConnectionMode,
  DashboardFormatId,
  DtcHistoryEntry,
  GpsPoint,
  ObdLiveMetrics,
  SavedTrip,
  TelemetrySample,
  TripCounter,
  VehicleProfile,
} from './types/obd';

type TabId = 'cockpit' | 'history' | 'diagnostics';

const INITIAL_METRICS: ObdLiveMetrics = {
  speedKmh: 0,
  rpm: 0,
  coolantTempC: 42,
  mapKpa: 101,
  mafGs: 0,
  iatC: 30,
  baroKpa: 101.3,
  psi: 0,
  throttlePct: 0,
  voltageV: 12.6,
  engineLoadPct: 0,
  timingAdvanceDeg: 8,
  o2B1S1V: 0.45,
  o2B1S2V: 0.65,
  stftPct: 0,
  ltftPct: 0,
  gear: 0,
  recommendedGear: 0,
  shiftAlert: false,
  coldStartWarning: false,
  isWarmingUp: true,
  instantFuelLph: 0,
  instantFuelKmPerL: 0,
  instantFuelLPer100Km: 0,
  mafEstimated: true,
  timestamp: Date.now(),
};

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('cockpit');
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('disconnected');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ObdLiveMetrics>(INITIAL_METRICS);
  const [gps, setGps] = useState<GpsPoint | null>(null);
  const [gpsSource, setGpsSource] = useState<'gps' | 'obd'>('obd');

  const [profile, setProfile] = useState<VehicleProfile>(DEFAULT_VEHICLE_PROFILE);
  const [rules, setRules] = useState<AlertRules>(DEFAULT_ALERT_RULES);
  const profileRef = useRef<VehicleProfile>(DEFAULT_VEHICLE_PROFILE);
  const rulesRef = useRef<AlertRules>(DEFAULT_ALERT_RULES);

  const [tripA, setTripA] = useState<TripCounter>(() => createEmptyTripCounter('A'));
  const [tripB, setTripB] = useState<TripCounter>(() => createEmptyTripCounter('B'));
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [dtcHistory, setDtcHistory] = useState<DtcHistoryEntry[]>([]);
  const [selectedFormat, setSelectedFormat] = useState<DashboardFormatId>('aero-glass-3d');

  // AOD & Safety Popups
  const [aodActive, setAodActive] = useState(false);
  const [liveFaultPopup, setLiveFaultPopup] = useState<string | null>(null);
  const [overheatFlashVisible, setOverheatFlashVisible] = useState(false);
  const [testOverheatActive, setTestOverheatActive] = useState(false);

  // Device Picker Modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pairedDevices, setPairedDevices] = useState<BluetoothDeviceInfo[]>([]);

  // Active Recording State
  const [isRecording, setIsRecording] = useState(false);
  const activeTripRef = useRef<{
    id: string;
    startTime: number;
    distanceKm: number;
    gpsDistanceKm: number;
    obdDistanceKm: number;
    fuelUsedL: number;
    maxSpeedKmh: number;
    maxRpm: number;
    maxPsi: number;
    maxTempC: number;
    pointCount: number;
    startLat: number | null;
    startLng: number | null;
    endLat: number | null;
    endLng: number | null;
    buffer: TelemetrySample[];
  } | null>(null);

  const prevSampleTimeRef = useRef<number | null>(null);
  const prevGpsRef = useRef<GpsPoint | null>(null);
  const latestGpsRef = useRef<GpsPoint | null>(null);
  const gpsWatchIdRef = useRef<string | number | null>(null);
  const seenSessionDtcsRef = useRef<Set<string>>(new Set());

  const [historyWindow, setHistoryWindow] = useState({
    temp: [] as number[],
    psi: [] as number[],
    map: [] as number[],
    maf: [] as number[],
    fuelKmL: [] as number[],
    fuelLph: [] as number[],
    o2: [] as number[],
    rpm: [] as number[],
    speed: [] as number[],
  });

  const refreshTrips = useCallback(async () => {
    const list = await db.getTrips();
    setSavedTrips(list);
  }, []);

  useEffect(() => {
    void (async () => {
      await db.init();
      const [loadedProfile, loadedRules, counters, savedFmt, loadedDtcs] = await Promise.all([
        db.getVehicleProfile(),
        db.getAlertRules(),
        db.getTripCounters(),
        db.getKv<DashboardFormatId>('dashboard_format', 'aero-glass-3d'),
        db.getDtcHistory(),
      ]);
      setProfile(loadedProfile);
      profileRef.current = loadedProfile;
      setRules(loadedRules);
      rulesRef.current = loadedRules;
      setTripA(counters.A);
      setTripB(counters.B);
      setSelectedFormat(savedFmt);
      setDtcHistory(loadedDtcs);
      await refreshTrips();
    })();
  }, [refreshTrips]);

  // Keep Android screen awake when AOD is active
  useEffect(() => {
    void obdManager.setKeepScreenOn(aodActive);
  }, [aodActive]);

  // Overheat Warning Cycle: 5°C before maxTempC -> flash 2s, break 10s, repeat
  const overheatThreshold = rules.maxTempC - rules.overheatWarnOffsetC;
  const isOverheating = metrics.coolantTempC >= overheatThreshold || testOverheatActive;

  useEffect(() => {
    if (!isOverheating) {
      setOverheatFlashVisible(false);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const runCycle = () => {
      if (cancelled) return;
      setOverheatFlashVisible(true);
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setOverheatFlashVisible(false);
        timerId = window.setTimeout(() => {
          if (!cancelled) runCycle();
        }, Math.max(2, rules.overheatBreakSec) * 1000);
      }, Math.max(1, rules.overheatFlashSec) * 1000);
    };

    runCycle();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isOverheating, rules.overheatFlashSec, rules.overheatBreakSec]);

  const triggerFaultPopup = useCallback(
    (code: string) => {
      setLiveFaultPopup(code);
      window.setTimeout(() => {
        setLiveFaultPopup((curr) => (curr === code ? null : curr));
      }, Math.max(2, rulesRef.current.dtcPopupSec) * 1000);
    },
    []
  );

  const logDtcCodes = useCallback(
    async (codes: string[], snapshot?: { temp: number; rpm: number; speed: number }) => {
      for (const code of codes) {
        const guide = lookupDtcGuide(code);
        const entry: DtcHistoryEntry = {
          id: `${code}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: guide.code,
          title: guide.title,
          severity: guide.severity,
          detectedAt: Date.now(),
          coolantTempC: snapshot?.temp ?? metrics.coolantTempC,
          rpm: snapshot?.rpm ?? metrics.rpm,
          speedKmh: snapshot?.speed ?? metrics.speedKmh,
        };
        const updated = await db.addDtcHistory(entry);
        setDtcHistory(updated);
      }
    },
    [metrics.coolantTempC, metrics.rpm, metrics.speedKmh]
  );

  const startGpsWatch = useCallback(async () => {
    if (gpsWatchIdRef.current !== null) return;
    try {
      if (Capacitor.isNativePlatform()) {
        await Geolocation.requestPermissions();
        const id = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 },
          (pos) => {
            if (!pos) return;
            const pt: GpsPoint = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyM: pos.coords.accuracy ?? 15,
              gpsSpeedKmh:
                pos.coords.speed != null ? Math.max(0, pos.coords.speed * 3.6) : null,
              altitudeM: pos.coords.altitude,
              heading: pos.coords.heading,
              timestamp: pos.timestamp,
            };
            latestGpsRef.current = pt;
            setGps(pt);
          }
        );
        gpsWatchIdRef.current = id;
      } else if ('geolocation' in navigator) {
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            const pt: GpsPoint = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyM: pos.coords.accuracy,
              gpsSpeedKmh:
                pos.coords.speed != null ? Math.max(0, pos.coords.speed * 3.6) : null,
              altitudeM: pos.coords.altitude,
              heading: pos.coords.heading,
              timestamp: pos.timestamp,
            };
            latestGpsRef.current = pt;
            setGps(pt);
          },
          () => undefined,
          { enableHighAccuracy: true, maximumAge: 2000 }
        );
        gpsWatchIdRef.current = id;
      }
    } catch {
      // OBD speed fallback remains active
    }
  }, []);

  const stopGpsWatch = useCallback(async () => {
    if (gpsWatchIdRef.current === null) return;
    if (Capacitor.isNativePlatform() && typeof gpsWatchIdRef.current === 'string') {
      await Geolocation.clearWatch({ id: gpsWatchIdRef.current }).catch(() => undefined);
    } else if (typeof gpsWatchIdRef.current === 'number' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
    }
    gpsWatchIdRef.current = null;
  }, []);

  const startTripRecording = useCallback(() => {
    if (activeTripRef.current) return;
    activeTripRef.current = {
      id: `trip-${Date.now()}`,
      startTime: Date.now(),
      distanceKm: 0,
      gpsDistanceKm: 0,
      obdDistanceKm: 0,
      fuelUsedL: 0,
      maxSpeedKmh: 0,
      maxRpm: 0,
      maxPsi: -15,
      maxTempC: 0,
      pointCount: 0,
      startLat: latestGpsRef.current?.lat ?? null,
      startLng: latestGpsRef.current?.lng ?? null,
      endLat: latestGpsRef.current?.lat ?? null,
      endLng: latestGpsRef.current?.lng ?? null,
      buffer: [],
    };
    setIsRecording(true);
  }, []);

  const stopTripRecording = useCallback(async () => {
    const rec = activeTripRef.current;
    if (!rec) return;
    activeTripRef.current = null;
    setIsRecording(false);

    if (rec.buffer.length > 0) {
      await db.appendTelemetryBatch(rec.buffer);
    }

    const endTime = Date.now();
    const hours = Math.max(0.0005, (endTime - rec.startTime) / 3_600_000);
    const saved: SavedTrip = {
      id: rec.id,
      name: `Nano Drive ${new Date(rec.startTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      startTime: rec.startTime,
      endTime,
      distanceKm: Number(rec.distanceKm.toFixed(2)),
      gpsDistanceKm: Number(rec.gpsDistanceKm.toFixed(2)),
      obdDistanceKm: Number(rec.obdDistanceKm.toFixed(2)),
      fuelUsedL: Number(rec.fuelUsedL.toFixed(3)),
      avgKmPerL: rec.fuelUsedL > 0.001 ? Number((rec.distanceKm / rec.fuelUsedL).toFixed(2)) : 0,
      avgLPer100Km:
        rec.distanceKm > 0.01 ? Number(((rec.fuelUsedL / rec.distanceKm) * 100).toFixed(2)) : 0,
      avgSpeedKmh: Number((rec.distanceKm / hours).toFixed(1)),
      maxSpeedKmh: rec.maxSpeedKmh,
      maxRpm: rec.maxRpm,
      maxPsi: rec.maxPsi,
      maxTempC: rec.maxTempC,
      pointCount: rec.pointCount,
      startLat: rec.startLat,
      startLng: rec.startLng,
      endLat: rec.endLat,
      endLng: rec.endLng,
    };

    await db.saveTrip(saved);
    await refreshTrips();
    setStatusMessage(`Saved "${saved.name}" (${saved.distanceKm.toFixed(2)} km)`);
  }, [refreshTrips]);

  const handleIncomingSample = useCallback(
    (nextMetrics: ObdLiveMetrics, overrideGps?: GpsPoint) => {
      setMetrics(nextMetrics);
      if (overrideGps) {
        latestGpsRef.current = overrideGps;
        setGps(overrideGps);
      }

      setHistoryWindow((prev) => ({
        temp: [...prev.temp.slice(-24), nextMetrics.coolantTempC],
        psi: [...prev.psi.slice(-24), nextMetrics.psi],
        map: [...prev.map.slice(-24), nextMetrics.mapKpa],
        maf: [...prev.maf.slice(-24), nextMetrics.mafGs],
        fuelKmL: [...prev.fuelKmL.slice(-24), nextMetrics.instantFuelKmPerL],
        fuelLph: [...prev.fuelLph.slice(-24), nextMetrics.instantFuelLph],
        o2: [...prev.o2.slice(-24), nextMetrics.o2B1S1V],
        rpm: [...prev.rpm.slice(-24), nextMetrics.rpm],
        speed: [...prev.speed.slice(-24), nextMetrics.speedKmh],
      }));

      const now = nextMetrics.timestamp;
      const prevTime = prevSampleTimeRef.current;
      prevSampleTimeRef.current = now;
      if (prevTime === null) {
        prevGpsRef.current = latestGpsRef.current;
        return;
      }

      const dtMs = Math.min(5000, Math.max(0, now - prevTime));
      const dtSec = dtMs / 1000;
      const currGps = latestGpsRef.current;
      const step = computeFusedStep(prevGpsRef.current, currGps, nextMetrics.speedKmh, dtMs);
      prevGpsRef.current = currGps;
      setGpsSource(step.source);

      const fuelDeltaL = (nextMetrics.instantFuelLph * dtSec) / 3600;

      const updateCounter = (c: TripCounter): TripCounter => {
        const distanceKm = c.distanceKm + step.fusedDistanceKm;
        const fuelUsedL = c.fuelUsedL + fuelDeltaL;
        const avgKmPerL = fuelUsedL > 0.0001 ? distanceKm / fuelUsedL : 0;
        const avgLPer100Km = distanceKm > 0.01 ? (fuelUsedL / distanceKm) * 100 : 0;
        return {
          ...c,
          distanceKm,
          fuelUsedL,
          avgKmPerL,
          avgLPer100Km,
          durationSec: c.durationSec + dtSec,
          maxSpeedKmh: Math.max(c.maxSpeedKmh, nextMetrics.speedKmh),
        };
      };

      setTripA((prev) => {
        const next = updateCounter(prev);
        setTripB((prevB) => {
          const nextB = updateCounter(prevB);
          if (Math.random() < 0.2) {
            void db.saveTripCounters({ A: next, B: nextB });
          }
          return nextB;
        });
        return next;
      });

      const rec = activeTripRef.current;
      if (rec) {
        rec.distanceKm += step.fusedDistanceKm;
        rec.gpsDistanceKm += step.gpsDistanceKm;
        rec.obdDistanceKm += step.obdDistanceKm;
        rec.fuelUsedL += fuelDeltaL;
        rec.maxSpeedKmh = Math.max(rec.maxSpeedKmh, nextMetrics.speedKmh);
        rec.maxRpm = Math.max(rec.maxRpm, nextMetrics.rpm);
        rec.maxPsi = Math.max(rec.maxPsi, nextMetrics.psi);
        rec.maxTempC = Math.max(rec.maxTempC, nextMetrics.coolantTempC);
        rec.pointCount += 1;

        if (currGps) {
          if (rec.startLat === null) {
            rec.startLat = currGps.lat;
            rec.startLng = currGps.lng;
          }
          rec.endLat = currGps.lat;
          rec.endLng = currGps.lng;
        }

        rec.buffer.push({
          tripId: rec.id,
          timestamp: now,
          lat: currGps?.lat ?? null,
          lng: currGps?.lng ?? null,
          accuracyM: currGps?.accuracyM ?? null,
          speedKmh: nextMetrics.speedKmh,
          gpsSpeedKmh: currGps?.gpsSpeedKmh ?? null,
          rpm: nextMetrics.rpm,
          coolantTempC: nextMetrics.coolantTempC,
          mapKpa: nextMetrics.mapKpa,
          mafGs: nextMetrics.mafGs,
          psi: nextMetrics.psi,
          o2B1S1V: nextMetrics.o2B1S1V,
          engineLoadPct: nextMetrics.engineLoadPct,
          instantFuelLph: nextMetrics.instantFuelLph,
          instantFuelKmPerL: nextMetrics.instantFuelKmPerL,
          fusedDistanceDeltaKm: step.fusedDistanceKm,
          fuelUsedDeltaL: fuelDeltaL,
        });

        if (rec.buffer.length >= 10) {
          const batch = rec.buffer.splice(0, rec.buffer.length);
          void db.appendTelemetryBatch(batch);
        }
      }
    },
    []
  );

  const openBluetoothPicker = async () => {
    setStatusMessage(null);
    try {
      const devices = await obdManager.listPairedDevices();
      setPairedDevices(devices);
      setPickerOpen(true);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to list Bluetooth devices');
    }
  };

  const startSimulator = useCallback(() => {
    setPickerOpen(false);
    prevSampleTimeRef.current = null;
    setConnectionMode('simulator');
    setStatusMessage('Simulator Active (Auto-Recording)');
    if (rulesRef.current.autoRecordOnConnect) {
      startTripRecording();
    }
    obdManager.startSimulator(
      () => profileRef.current,
      () => rulesRef.current,
      (m, simGps) => {
        handleIncomingSample(m, simGps);
      }
    );
  }, [handleIncomingSample, startTripRecording]);

  const connectDevice = async (device: BluetoothDeviceInfo) => {
    setPickerOpen(false);
    setConnectionMode('connecting');
    setStatusMessage(`Connecting to ${device.name}…`);
    prevSampleTimeRef.current = null;
    seenSessionDtcsRef.current.clear();

    if (!obdManager.isNative()) {
      startSimulator();
      return;
    }

    try {
      await obdManager.connectNative(device.address);
      setConnectionMode('connected');
      setStatusMessage(`Connected: ${device.name}`);
      await startGpsWatch();
      if (rulesRef.current.autoRecordOnConnect) {
        startTripRecording();
      }
      obdManager.startNativePolling(
        () => profileRef.current,
        () => rulesRef.current,
        (m) => handleIncomingSample(m),
        (codes, snapshot) => {
          const fresh = codes.filter((c) => !seenSessionDtcsRef.current.has(c.code));
          if (fresh.length > 0) {
            fresh.forEach((c) => seenSessionDtcsRef.current.add(c.code));
            void logDtcCodes(
              fresh.map((c) => c.code),
              snapshot
            );
            triggerFaultPopup(fresh[0].code);
          }
        },
        (errMsg) => {
          setStatusMessage(errMsg);
          setConnectionMode('disconnected');
        }
      );
    } catch (err) {
      setConnectionMode('disconnected');
      setStatusMessage(err instanceof Error ? err.message : 'Bluetooth connection failed');
    }
  };

  const disconnect = async () => {
    if (isRecording) {
      await stopTripRecording();
    }
    await obdManager.disconnectNative();
    await stopGpsWatch();
    setConnectionMode('disconnected');
    setStatusMessage('Disconnected');
  };

  const toggleRecording = () => {
    if (isRecording) {
      void stopTripRecording();
      return;
    }
    if (connectionMode === 'disconnected') {
      if (Capacitor.isNativePlatform()) {
        void openBluetoothPicker();
      } else {
        startSimulator();
      }
    } else {
      startTripRecording();
      setStatusMessage('Recording GPS & OBD telemetry…');
    }
  };

  const handleResetTrip = (id: 'A' | 'B') => {
    const fresh = createEmptyTripCounter(id);
    if (id === 'A') {
      setTripA(fresh);
      void db.saveTripCounters({ A: fresh, B: tripB });
    } else {
      setTripB(fresh);
      void db.saveTripCounters({ A: tripA, B: fresh });
    }
  };

  const handleSaveProfile = (next: VehicleProfile) => {
    setProfile(next);
    profileRef.current = next;
    void db.saveVehicleProfile(next);
  };

  const handleSaveRules = (next: AlertRules) => {
    setRules(next);
    rulesRef.current = next;
    void db.saveAlertRules(next);
  };

  const handleSelectFormat = (id: DashboardFormatId) => {
    setSelectedFormat(id);
    void db.setKv('dashboard_format', id);
  };

  const faultGuide = liveFaultPopup ? lookupDtcGuide(liveFaultPopup) : null;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-black text-white">
      {/* AOD Low-Power OLED Mode */}
      {aodActive && (
        <AodOverlay metrics={metrics} tripA={tripA} onExit={() => setAodActive(false)} />
      )}

      {/* Full-Screen Overheat Red Flash Alarm (2s ON, 10s Break, Repeat) */}
      <AnimatePresence>
        {overheatFlashVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-red-600/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center pointer-events-auto"
          >
            <motion.div
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ repeat: Infinity, duration: 0.55 }}
              className="rounded-3xl bg-black/85 border-2 border-red-300 p-6 max-w-sm shadow-[0_0_60px_rgba(239,68,68,0.95)]"
            >
              <Flame className="w-14 h-14 text-red-400 mx-auto mb-3 animate-bounce" />
              <h2 className="text-2xl font-black text-white tracking-wide">
                CAR OVERHEATING!
              </h2>
              <p className="text-4xl font-black tabular-nums text-red-300 mt-2">
                {testOverheatActive ? overheatThreshold : metrics.coolantTempC}°C
              </p>
              <p className="text-xs text-white/85 mt-2">
                Near Tata Nano {rules.maxTempC}°C limit! Pull over safely, turn off AC, and check
                radiator fan & coolant level.
              </p>
              {testOverheatActive && (
                <button
                  type="button"
                  onClick={() => setTestOverheatActive(false)}
                  className="mt-4 px-4 py-2 rounded-full bg-white text-black text-xs font-bold"
                >
                  Stop Overheat Test
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mid-Size 5-Second Red Flashing Live Fault Code Popup */}
      <AnimatePresence>
        {faultGuide && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -20 }}
            className="fixed top-20 inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
          >
            <div
              onClick={() => {
                setLiveFaultPopup(null);
                setActiveTab('diagnostics');
              }}
              className="pointer-events-auto gear-shift-red-flash max-w-md w-full rounded-3xl bg-red-950/95 border-2 border-red-400 p-4 shadow-2xl cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertOctagon className="w-7 h-7 text-red-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-red-300">
                      ECU Fault Code Detected • {faultGuide.code}
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5">{faultGuide.title}</div>
                    <div className="text-[11px] text-red-100/80 mt-1">
                      Tap to open Diagnostics & Tata Nano Repair Guide →
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLiveFaultPopup(null);
                  }}
                  className="p-1 rounded-full bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container (expands cleanly in Landscape Car-Mount mode) */}
      <div className="relative z-10 mx-auto max-w-xl landscape:max-w-5xl md:max-w-5xl px-4 safe-top">
        {/* iOS Dynamic Island Header Pill */}
        <header className="sticky top-2 z-30 mb-3.5">
          <div className="glass-pill rounded-full px-3.5 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                connectionMode === 'disconnected'
                  ? void openBluetoothPicker()
                  : void disconnect()
              }
              className="flex items-center gap-2 text-left"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  connectionMode === 'connected'
                    ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                    : connectionMode === 'simulator'
                      ? 'bg-cyan-400 shadow-[0_0_10px_#22d3ee]'
                      : connectionMode === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-white/30'
                }`}
              />
              <div>
                <div className="text-xs font-semibold leading-tight flex items-center gap-1">
                  {connectionMode === 'disconnected' ? (
                    <>
                      <Bluetooth className="w-3.5 h-3.5 text-cyan-300" /> Connect OBD
                    </>
                  ) : connectionMode === 'simulator' ? (
                    <>
                      <BluetoothConnected className="w-3.5 h-3.5 text-cyan-300" /> Simulator
                    </>
                  ) : (
                    <>
                      <BluetoothConnected className="w-3.5 h-3.5 text-emerald-300" /> OBD Live
                    </>
                  )}
                </div>
                {statusMessage && (
                  <div className="text-[10px] text-white/55 truncate max-w-[160px]">
                    {statusMessage}
                  </div>
                )}
              </div>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAodActive(true)}
                title="OLED Always-On Display"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 active:scale-95 transition"
              >
                <Moon className="w-3.5 h-3.5" />
              </button>

              {connectionMode === 'disconnected' && !Capacitor.isNativePlatform() && (
                <button
                  type="button"
                  onClick={startSimulator}
                  className="px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-white/10 hover:bg-white/20 flex items-center gap-1 active:scale-95 transition"
                >
                  <Play className="w-3 h-3 text-cyan-300" />
                  Demo
                </button>
              )}

              <button
                type="button"
                onClick={toggleRecording}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition ${
                  isRecording
                    ? 'bg-rose-500/30 border border-rose-400/50 text-rose-100'
                    : 'bg-cyan-500/25 border border-cyan-300/40 text-cyan-100'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    Recording • Save
                  </>
                ) : (
                  <>
                    <CircleDot className="w-3.5 h-3.5 text-rose-400" />
                    Record Trip
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Active Tab Content */}
        <main>
          {activeTab === 'cockpit' && (
            <LiveCockpit
              metrics={metrics}
              gps={gps}
              gpsSource={gpsSource}
              tripA={tripA}
              tripB={tripB}
              onResetTrip={handleResetTrip}
              redlineRpm={profile.redlineRpm ?? 5500}
              selectedFormat={selectedFormat}
              onSelectFormat={handleSelectFormat}
              historyWindow={historyWindow}
            />
          )}

          {activeTab === 'history' && (
            <TripHistory
              trips={savedTrips}
              onRefresh={() => void refreshTrips()}
              fuelPricePerL={profile.fuelPricePerL}
              onExportData={() => void exportFullLaptopBundle(profile, rules, dtcHistory)}
            />
          )}

          {activeTab === 'diagnostics' && (
            <DiagnosticsSettings
              profile={profile}
              onSaveProfile={handleSaveProfile}
              rules={rules}
              onSaveRules={handleSaveRules}
              dtcHistory={dtcHistory}
              onDeleteDtc={(id) => {
                void db.deleteDtcHistory(id).then(setDtcHistory);
              }}
              onClearDtcHistory={() => {
                void db.clearDtcHistory().then(() => setDtcHistory([]));
              }}
              onLogDtcCodes={(codes) => {
                void logDtcCodes(codes);
              }}
              onTriggerTestFaultPopup={triggerFaultPopup}
              onTriggerTestOverheat={() => setTestOverheatActive(true)}
              connectionMode={connectionMode}
            />
          )}
        </main>
      </div>

      {/* Floating iOS Glassmorphic Bottom Tab Bar */}
      <nav className="fixed bottom-3 inset-x-0 z-30 flex justify-center px-4 safe-bottom pointer-events-none">
        <div className="glass-pill pointer-events-auto flex items-center gap-1 rounded-full p-1.5">
          {[
            { id: 'cockpit' as const, label: 'Cockpit', icon: Gauge },
            { id: 'history' as const, label: 'History', icon: History },
            {
              id: 'diagnostics' as const,
              label: dtcHistory.length > 0 ? `Diagnostics (${dtcHistory.length})` : 'Diagnostics',
              icon: SlidersHorizontal,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-4 sm:px-5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                  active ? 'text-white' : 'text-white/55 hover:text-white/85'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="tab-pill"
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-white/15 border border-white/20 shadow-inner"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4" />
                <span className="relative z-10">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>

      {/* Bluetooth Device Picker Modal */}
      <AnimatePresence>
        {pickerOpen && (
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
              className="w-full max-w-md"
            >
              <Glass3DCard className="p-5" accentColor="cyan" interactive={false}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-base font-bold">Select OBD-II Scanner</h2>
                    <p className="text-xs text-white/55">
                      Pair your ELM327 in Android Bluetooth settings first
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {pairedDevices.length === 0 ? (
                    <p className="text-xs text-white/50 py-4 text-center">
                      No paired Bluetooth devices found.
                    </p>
                  ) : (
                    pairedDevices.map((d) => (
                      <button
                        key={d.address}
                        type="button"
                        onClick={() => void connectDevice(d)}
                        className="w-full flex items-center justify-between rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 px-3.5 py-3 text-left transition"
                      >
                        <div>
                          <div className="text-sm font-semibold">{d.name || 'Unknown Device'}</div>
                          <div className="text-[11px] font-mono text-white/50">{d.address}</div>
                        </div>
                        <span className="text-xs font-semibold text-cyan-300">Connect</span>
                      </button>
                    ))
                  )}
                </div>

                {!Capacitor.isNativePlatform() && (
                  <button
                    type="button"
                    onClick={startSimulator}
                    className="mt-3 w-full rounded-2xl bg-cyan-500/20 border border-cyan-300/35 py-2.5 text-xs font-semibold text-cyan-100"
                  >
                    Run Driving Simulator Instead
                  </button>
                )}
              </Glass3DCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
