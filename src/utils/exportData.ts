import { db } from '../services/db/database';
import type { AlertRules, DtcHistoryEntry, VehicleProfile } from '../types/obd';

export async function exportFullLaptopBundle(
  profile: VehicleProfile,
  rules: AlertRules,
  dtcHistory: DtcHistoryEntry[]
): Promise<void> {
  const trips = await db.getTrips();
  const tripsWithTelemetry = await Promise.all(
    trips.map(async (trip) => ({
      ...trip,
      telemetry: await db.getTripTelemetry(trip.id),
    }))
  );

  const payload = {
    app: 'AeroOBD Cockpit',
    version: 2,
    exportedAt: new Date().toISOString(),
    profile,
    rules,
    dtcHistory,
    trips: tripsWithTelemetry,
  };

  const json = JSON.stringify(payload, null, 2);
  const filename = `tata-nano-obd-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], filename, { type: 'application/json' });

  // Use native share sheet on Android if available so user can send directly to laptop
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        title: 'AeroOBD Trip & Telemetry Export',
        files: [file],
      });
      return;
    } catch {
      // Fall through to standard download if user cancels share
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
