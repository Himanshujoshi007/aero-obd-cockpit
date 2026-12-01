import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type {
  AlertRules,
  DtcHistoryEntry,
  SavedTrip,
  TelemetrySample,
  TripCounter,
  VehicleProfile,
} from '../../types/obd';

const DB_NAME = 'aero_obd_db';
const IDB_NAME = 'aero_obd_idb';
const IDB_VERSION = 1;

export const DEFAULT_ALERT_RULES: AlertRules = {
  autoRecordOnConnect: true,
  maxTempC: 105,
  overheatWarnOffsetC: 5,
  overheatFlashSec: 2,
  overheatBreakSec: 10,
  coldStartMaxTempC: 55,
  coldStartRpmLimit: 1200,
  coldStartWindowSec: 180,
  gear2SpeedKmh: 20,
  gear3SpeedKmh: 30,
  gear4SpeedKmh: 50,
  dtcPopupSec: 5,
  aodEnabled: false,
};

export const DEFAULT_VEHICLE_PROFILE: VehicleProfile = {
  name: 'Tata Nano 2013 (624cc Petrol)',
  displacementL: 0.624,
  fuelType: 'petrol',
  volumetricEfficiencyPct: 82,
  tankCapacityL: 15,
  fuelPricePerL: 104.5,
  redlineRpm: 5500,
};

export function createEmptyTripCounter(id: 'A' | 'B'): TripCounter {
  return {
    id,
    distanceKm: 0,
    fuelUsedL: 0,
    avgKmPerL: 0,
    avgLPer100Km: 0,
    durationSec: 0,
    maxSpeedKmh: 0,
    resetAt: Date.now(),
  };
}

class LocalDatabaseService {
  private sqliteConn: SQLiteConnection | null = null;
  private nativeDb: SQLiteDBConnection | null = null;
  private idb: IDBDatabase | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    if (Capacitor.isNativePlatform()) {
      await this.initNativeSqlite();
    } else {
      await this.initIndexedDb();
    }

    this.initialized = true;
    await this.seedDemoTripIfEmpty();
  }

  private async initNativeSqlite(): Promise<void> {
    this.sqliteConn = new SQLiteConnection(CapacitorSQLite);
    const ret = await this.sqliteConn.checkConnectionsConsistency();
    const isConn = (await this.sqliteConn.isConnection(DB_NAME, false)).result;
    if (ret.result && isConn) {
      this.nativeDb = await this.sqliteConn.retrieveConnection(DB_NAME, false);
    } else {
      this.nativeDb = await this.sqliteConn.createConnection(DB_NAME, false, 'no-encryption', 1, false);
    }
    await this.nativeDb.open();

    await this.nativeDb.execute(`
      CREATE TABLE IF NOT EXISTS trips (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        startTime INTEGER NOT NULL,
        endTime INTEGER NOT NULL,
        distanceKm REAL NOT NULL,
        gpsDistanceKm REAL NOT NULL,
        obdDistanceKm REAL NOT NULL,
        fuelUsedL REAL NOT NULL,
        avgKmPerL REAL NOT NULL,
        avgLPer100Km REAL NOT NULL,
        avgSpeedKmh REAL NOT NULL,
        maxSpeedKmh REAL NOT NULL,
        maxRpm INTEGER NOT NULL,
        maxPsi REAL NOT NULL,
        maxTempC REAL NOT NULL,
        pointCount INTEGER NOT NULL,
        startLat REAL,
        startLng REAL,
        endLat REAL,
        endLng REAL
      );
      CREATE TABLE IF NOT EXISTS telemetry_points (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tripId TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        lat REAL,
        lng REAL,
        accuracyM REAL,
        speedKmh REAL NOT NULL,
        gpsSpeedKmh REAL,
        rpm INTEGER NOT NULL,
        coolantTempC REAL NOT NULL,
        mapKpa REAL NOT NULL,
        mafGs REAL NOT NULL,
        psi REAL NOT NULL,
        instantFuelLph REAL NOT NULL,
        instantFuelKmPerL REAL NOT NULL,
        fusedDistanceDeltaKm REAL NOT NULL,
        fuelUsedDeltaL REAL NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_telemetry_trip ON telemetry_points(tripId, timestamp);
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  private async initIndexedDb(): Promise<void> {
    this.idb = await new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('trips')) {
          db.createObjectStore('trips', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('telemetry_points')) {
          const store = db.createObjectStore('telemetry_points', {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('tripId', 'tripId', { unique: false });
        }
        if (!db.objectStoreNames.contains('kv_store')) {
          db.createObjectStore('kv_store', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async idbTransaction<T>(
    storeName: string,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    if (!this.idb) throw new Error('IndexedDB not initialized');
    return new Promise((resolve, reject) => {
      const tx = this.idb!.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async saveTrip(trip: SavedTrip): Promise<void> {
    await this.init();
    if (this.nativeDb) {
      await this.nativeDb.run(
        `INSERT OR REPLACE INTO trips (
          id, name, startTime, endTime, distanceKm, gpsDistanceKm, obdDistanceKm,
          fuelUsedL, avgKmPerL, avgLPer100Km, avgSpeedKmh, maxSpeedKmh, maxRpm,
          maxPsi, maxTempC, pointCount, startLat, startLng, endLat, endLng
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          trip.id, trip.name, trip.startTime, trip.endTime, trip.distanceKm,
          trip.gpsDistanceKm, trip.obdDistanceKm, trip.fuelUsedL, trip.avgKmPerL,
          trip.avgLPer100Km, trip.avgSpeedKmh, trip.maxSpeedKmh, trip.maxRpm,
          trip.maxPsi, trip.maxTempC, trip.pointCount, trip.startLat, trip.startLng,
          trip.endLat, trip.endLng,
        ]
      );
      return;
    }
    await this.idbTransaction('trips', 'readwrite', (s) => s.put(trip));
  }

  async appendTelemetryBatch(samples: TelemetrySample[]): Promise<void> {
    if (samples.length === 0) return;
    await this.init();

    if (this.nativeDb) {
      const stmt = `INSERT INTO telemetry_points (
        tripId, timestamp, lat, lng, accuracyM, speedKmh, gpsSpeedKmh,
        rpm, coolantTempC, mapKpa, mafGs, psi, instantFuelLph,
        instantFuelKmPerL, fusedDistanceDeltaKm, fuelUsedDeltaL
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      const set = samples.map((s) => ({
        statement: stmt,
        values: [
          s.tripId, s.timestamp, s.lat, s.lng, s.accuracyM, s.speedKmh,
          s.gpsSpeedKmh, s.rpm, s.coolantTempC, s.mapKpa, s.mafGs, s.psi,
          s.instantFuelLph, s.instantFuelKmPerL, s.fusedDistanceDeltaKm, s.fuelUsedDeltaL,
        ],
      }));
      await this.nativeDb.executeSet(set);
      return;
    }

    if (!this.idb) return;
    await new Promise<void>((resolve, reject) => {
      const tx = this.idb!.transaction('telemetry_points', 'readwrite');
      const store = tx.objectStore('telemetry_points');
      for (const s of samples) {
        store.add(s);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getTrips(): Promise<SavedTrip[]> {
    await this.init();
    if (this.nativeDb) {
      const res = await this.nativeDb.query('SELECT * FROM trips ORDER BY startTime DESC');
      return (res.values as SavedTrip[]) ?? [];
    }
    const all = await this.idbTransaction<SavedTrip[]>('trips', 'readonly', (s) => s.getAll());
    return (all ?? []).sort((a, b) => b.startTime - a.startTime);
  }

  async getTripTelemetry(tripId: string): Promise<TelemetrySample[]> {
    await this.init();
    if (this.nativeDb) {
      const res = await this.nativeDb.query(
        'SELECT * FROM telemetry_points WHERE tripId = ? ORDER BY timestamp ASC',
        [tripId]
      );
      return (res.values as TelemetrySample[]) ?? [];
    }
    if (!this.idb) return [];
    return new Promise((resolve, reject) => {
      const tx = this.idb!.transaction('telemetry_points', 'readonly');
      const index = tx.objectStore('telemetry_points').index('tripId');
      const req = index.getAll(IDBKeyRange.only(tripId));
      req.onsuccess = () => {
        const list = (req.result as TelemetrySample[]) ?? [];
        resolve(list.sort((a, b) => a.timestamp - b.timestamp));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async deleteTrip(tripId: string): Promise<void> {
    await this.init();
    if (this.nativeDb) {
      await this.nativeDb.run('DELETE FROM telemetry_points WHERE tripId = ?', [tripId]);
      await this.nativeDb.run('DELETE FROM trips WHERE id = ?', [tripId]);
      return;
    }
    await this.idbTransaction('trips', 'readwrite', (s) => s.delete(tripId));
    const points = await this.getTripTelemetry(tripId);
    if (!this.idb || points.length === 0) return;
    await new Promise<void>((resolve, reject) => {
      const tx = this.idb!.transaction('telemetry_points', 'readwrite');
      const store = tx.objectStore('telemetry_points');
      for (const p of points) {
        if (p.id !== undefined) store.delete(p.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getKv<T>(key: string, fallback: T): Promise<T> {
    await this.init();
    if (this.nativeDb) {
      const res = await this.nativeDb.query('SELECT value FROM kv_store WHERE key = ?', [key]);
      const row = res.values?.[0] as { value?: string } | undefined;
      return row?.value ? (JSON.parse(row.value) as T) : fallback;
    }
    const row = await this.idbTransaction<{ key: string; value: T } | undefined>(
      'kv_store',
      'readonly',
      (s) => s.get(key)
    );
    return row ? row.value : fallback;
  }

  async setKv<T>(key: string, value: T): Promise<void> {
    await this.init();
    if (this.nativeDb) {
      await this.nativeDb.run(
        'INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)',
        [key, JSON.stringify(value)]
      );
      return;
    }
    await this.idbTransaction('kv_store', 'readwrite', (s) => s.put({ key, value }));
  }

  async getVehicleProfile(): Promise<VehicleProfile> {
    return this.getKv<VehicleProfile>('vehicle_profile', DEFAULT_VEHICLE_PROFILE);
  }

  async saveVehicleProfile(profile: VehicleProfile): Promise<void> {
    await this.setKv('vehicle_profile', profile);
  }

  async getTripCounters(): Promise<{ A: TripCounter; B: TripCounter }> {
    const A = await this.getKv<TripCounter>('trip_counter_A', createEmptyTripCounter('A'));
    const B = await this.getKv<TripCounter>('trip_counter_B', createEmptyTripCounter('B'));
    return { A, B };
  }

  async saveTripCounters(counters: { A: TripCounter; B: TripCounter }): Promise<void> {
    await this.setKv('trip_counter_A', counters.A);
    await this.setKv('trip_counter_B', counters.B);
  }

  async getAlertRules(): Promise<AlertRules> {
    const saved = await this.getKv<Partial<AlertRules>>('alert_rules', {});
    return { ...DEFAULT_ALERT_RULES, ...saved };
  }

  async saveAlertRules(rules: AlertRules): Promise<void> {
    await this.setKv('alert_rules', rules);
  }

  async getDtcHistory(): Promise<DtcHistoryEntry[]> {
    return this.getKv<DtcHistoryEntry[]>('dtc_history', []);
  }

  async addDtcHistory(entry: DtcHistoryEntry): Promise<DtcHistoryEntry[]> {
    const current = await this.getDtcHistory();
    const next = [entry, ...current].slice(0, 100);
    await this.setKv('dtc_history', next);
    return next;
  }

  async deleteDtcHistory(id: string): Promise<DtcHistoryEntry[]> {
    const current = await this.getDtcHistory();
    const next = current.filter((d) => d.id !== id);
    await this.setKv('dtc_history', next);
    return next;
  }

  async clearDtcHistory(): Promise<void> {
    await this.setKv('dtc_history', []);
  }

  private async seedDemoTripIfEmpty(): Promise<void> {
    // Never seed demo/sample trips on the real Android APK
    if (Capacitor.isNativePlatform()) return;
    const seeded = await this.getKv<boolean>('demo_seeded_v1', false);
    if (seeded) return;

    const existing = await this.getTrips();
    if (existing.length > 0) {
      await this.setKv('demo_seeded_v1', true);
      return;
    }

    const tripId = 'demo-morning-commute';
    const now = Date.now();
    const startTime = now - 35 * 60 * 1000;
    const points: TelemetrySample[] = [];
    let lat = 37.7749;
    let lng = -122.4194;
    let totalDist = 0;
    let totalFuel = 0;
    let maxSpeed = 0;
    let maxRpm = 0;
    let maxPsi = -10;
    let maxTemp = 0;

    for (let i = 0; i < 120; i++) {
      const progress = i / 119;
      const speed = Math.round(
        Math.max(0, 48 + 34 * Math.sin(progress * Math.PI * 2.5) + 10 * Math.cos(i * 0.4))
      );
      const rpm = Math.round(850 + speed * 32 + Math.abs(Math.sin(i * 0.35)) * 650);
      const temp = Math.min(92, Math.round(64 + progress * 28));
      const mapKpa = Math.round(35 + (rpm / 4500) * 95);
      const psi = Number(((mapKpa - 101.3) * 0.145038).toFixed(2));
      const maf = Number((2.2 + (rpm / 1000) * 6.8).toFixed(2));
      const lph = Number(((maf * 3600) / (14.7 * 745)).toFixed(2));
      const kmPerL = speed > 3 ? Number((speed / lph).toFixed(2)) : 0;

      const dtSec = 15;
      const distDelta = (speed * dtSec) / 3600;
      const fuelDelta = (lph * dtSec) / 3600;

      lat += 0.00045 * Math.cos(progress * 1.4);
      lng += 0.00062 * Math.sin(progress * 1.8 + 0.5);

      totalDist += distDelta;
      totalFuel += fuelDelta;
      maxSpeed = Math.max(maxSpeed, speed);
      maxRpm = Math.max(maxRpm, rpm);
      maxPsi = Math.max(maxPsi, psi);
      maxTemp = Math.max(maxTemp, temp);

      points.push({
        tripId,
        timestamp: startTime + i * dtSec * 1000,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        accuracyM: 6.5,
        speedKmh: speed,
        gpsSpeedKmh: speed + (i % 3 === 0 ? 1 : -1),
        rpm,
        coolantTempC: temp,
        mapKpa,
        mafGs: maf,
        psi,
        instantFuelLph: lph,
        instantFuelKmPerL: kmPerL,
        fusedDistanceDeltaKm: distDelta,
        fuelUsedDeltaL: fuelDelta,
      });
    }

    const demoTrip: SavedTrip = {
      id: tripId,
      name: 'Morning Highway Run (Sample)',
      startTime,
      endTime: startTime + 119 * 15 * 1000,
      distanceKm: Number(totalDist.toFixed(2)),
      gpsDistanceKm: Number((totalDist * 1.01).toFixed(2)),
      obdDistanceKm: Number((totalDist * 0.98).toFixed(2)),
      fuelUsedL: Number(totalFuel.toFixed(3)),
      avgKmPerL: Number((totalDist / Math.max(0.001, totalFuel)).toFixed(2)),
      avgLPer100Km: Number(((totalFuel / Math.max(0.001, totalDist)) * 100).toFixed(2)),
      avgSpeedKmh: Number((totalDist / ((119 * 15) / 3600)).toFixed(1)),
      maxSpeedKmh: maxSpeed,
      maxRpm,
      maxPsi,
      maxTempC: maxTemp,
      pointCount: points.length,
      startLat: points[0].lat,
      startLng: points[0].lng,
      endLat: points[points.length - 1].lat,
      endLng: points[points.length - 1].lng,
    };

    await this.saveTrip(demoTrip);
    await this.appendTelemetryBatch(points);
    await this.setKv('demo_seeded_v1', true);
  }
}

export const db = new LocalDatabaseService();
