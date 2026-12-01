import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  Calendar,
  Download,
  Droplets,
  Gauge,
  MapPin,
  Navigation,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { db } from '../services/db/database';
import type { SavedTrip, TelemetrySample } from '../types/obd';
import { Glass3DCard } from './Glass3DCard';
import { Sparkline } from './Sparkline';

interface TripHistoryProps {
  trips: SavedTrip[];
  onRefresh: () => void;
  fuelPricePerL: number;
  onExportData: () => void;
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

export const TripHistory: React.FC<TripHistoryProps> = ({
  trips,
  onRefresh,
  fuelPricePerL,
  onExportData,
}) => {
  const [selectedTrip, setSelectedTrip] = useState<SavedTrip | null>(null);
  const [points, setPoints] = useState<TelemetrySample[]>([]);
  const [scrubIndex, setScrubIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const totals = useMemo(() => {
    const dist = trips.reduce((acc, t) => acc + t.distanceKm, 0);
    const fuel = trips.reduce((acc, t) => acc + t.fuelUsedL, 0);
    return {
      dist,
      fuel,
      avgKmL: fuel > 0 ? dist / fuel : 0,
    };
  }, [trips]);

  const openTrip = async (trip: SavedTrip) => {
    setSelectedTrip(trip);
    setIsPlaying(false);
    setScrubIndex(0);
    const loaded = await db.getTripTelemetry(trip.id);
    setPoints(loaded);
  };

  const handleDelete = async (e: React.MouseEvent, tripId: string) => {
    e.stopPropagation();
    await db.deleteTrip(tripId);
    if (selectedTrip?.id === tripId) {
      setSelectedTrip(null);
      setPoints([]);
    }
    onRefresh();
  };

  // Initialize Leaflet map when viewing a trip
  useEffect(() => {
    if (!selectedTrip || !mapContainerRef.current) return;

    const gpsPoints = points.filter((p) => p.lat !== null && p.lng !== null);
    const center: [number, number] =
      gpsPoints.length > 0
        ? [gpsPoints[0].lat!, gpsPoints[0].lng!]
        : [37.7749, -122.4194];

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: false,
    }).setView(center, 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      className: 'dark-map-tiles',
      maxZoom: 19,
    }).addTo(map);

    if (gpsPoints.length > 1) {
      const latLngs: [number, number][] = gpsPoints.map((p) => [p.lat!, p.lng!]);
      const polyline = L.polyline(latLngs, {
        color: '#22d3ee',
        weight: 4,
        opacity: 0.9,
      }).addTo(map);

      // Start & End markers
      L.circleMarker(latLngs[0], {
        radius: 6,
        color: '#34d399',
        fillColor: '#34d399',
        fillOpacity: 1,
      }).addTo(map);

      L.circleMarker(latLngs[latLngs.length - 1], {
        radius: 6,
        color: '#fb7185',
        fillColor: '#fb7185',
        fillOpacity: 1,
      }).addTo(map);

      map.fitBounds(polyline.getBounds(), { padding: [24, 24] });
    }

    const activeMarker = L.circleMarker(center, {
      radius: 8,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#38bdf8',
      fillOpacity: 1,
    }).addTo(map);

    mapRef.current = map;
    markerRef.current = activeMarker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [selectedTrip, points]);

  // Update active replay marker when scrubbing
  useEffect(() => {
    const pt = points[scrubIndex];
    if (!pt || pt.lat === null || pt.lng === null || !markerRef.current || !mapRef.current) {
      return;
    }
    markerRef.current.setLatLng([pt.lat, pt.lng]);
  }, [scrubIndex, points]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || points.length <= 1) return;
    const id = window.setInterval(() => {
      setScrubIndex((prev) => {
        if (prev >= points.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [isPlaying, points.length]);

  if (selectedTrip) {
    const activePoint = points[scrubIndex] ?? points[0];

    return (
      <div className="space-y-4 pb-28">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setSelectedTrip(null);
            }}
            className="glass-3d-subtle flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            All Trips
          </button>
          <span className="text-xs text-white/60">
            {formatDateTime(selectedTrip.startTime)}
          </span>
        </div>

        <Glass3DCard className="p-4" accentColor="cyan" interactive={false}>
          <h2 className="text-base font-bold">{selectedTrip.name}</h2>
          <p className="text-xs text-white/55 mt-0.5">
            Duration {formatDurationMs(selectedTrip.endTime - selectedTrip.startTime)} •{' '}
            {selectedTrip.pointCount} logged points
          </p>

          {/* Interactive GPS Route Map */}
          <div className="mt-3 relative h-56 w-full rounded-2xl overflow-hidden border border-white/15">
            <div ref={mapContainerRef} className="h-full w-full" />
            {activePoint?.lat != null && activePoint?.lng != null && (
              <div className="absolute bottom-2 left-2 z-[400] glass-pill px-2.5 py-1 rounded-full text-[10px] font-mono text-cyan-200">
                {activePoint.lat.toFixed(5)}, {activePoint.lng.toFixed(5)}
              </div>
            )}
          </div>

          {/* Time-Travel Scrubber */}
          {points.length > 0 && activePoint && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (scrubIndex >= points.length - 1) setScrubIndex(0);
                    setIsPlaying((p) => !p);
                  }}
                  className="w-9 h-9 rounded-full bg-cyan-400/25 border border-cyan-300/40 flex items-center justify-center text-cyan-200 active:scale-95 transition"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <div className="flex-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, points.length - 1)}
                    value={scrubIndex}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setScrubIndex(Number(e.target.value));
                    }}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-white/50 tabular-nums">
                    <span>{new Date(activePoint.timestamp).toLocaleTimeString()}</span>
                    <span>
                      Point {scrubIndex + 1} / {points.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exact Metrics at Selected Timestamp */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-2xl bg-white/5 p-2 border border-white/10">
                  <div className="text-[10px] text-white/50">Speed</div>
                  <div className="text-sm font-bold tabular-nums">{activePoint.speedKmh} km/h</div>
                </div>
                <div className="rounded-2xl bg-white/5 p-2 border border-white/10">
                  <div className="text-[10px] text-white/50">RPM</div>
                  <div className="text-sm font-bold tabular-nums">{activePoint.rpm}</div>
                </div>
                <div className="rounded-2xl bg-white/5 p-2 border border-white/10">
                  <div className="text-[10px] text-white/50">Boost</div>
                  <div className="text-sm font-bold tabular-nums">{activePoint.psi.toFixed(1)} PSI</div>
                </div>
                <div className="rounded-2xl bg-white/5 p-2 border border-white/10">
                  <div className="text-[10px] text-white/50">Econ</div>
                  <div className="text-sm font-bold tabular-nums text-emerald-300">
                    {activePoint.instantFuelKmPerL > 0
                      ? `${activePoint.instantFuelKmPerL.toFixed(1)} km/L`
                      : 'Idle'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Glass3DCard>

        {/* Detailed Trip Summary */}
        <div className="grid grid-cols-2 gap-3">
          <Glass3DCard className="p-3.5" accentColor="emerald">
            <div className="text-xs text-white/60">Fused Distance</div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {selectedTrip.distanceKm.toFixed(2)} km
            </div>
            <div className="text-[11px] text-white/45 mt-1">
              GPS: {selectedTrip.gpsDistanceKm.toFixed(2)} km • OBD: {selectedTrip.obdDistanceKm.toFixed(2)} km
            </div>
          </Glass3DCard>

          <Glass3DCard className="p-3.5" accentColor="amber">
            <div className="text-xs text-white/60">Fuel & Cost</div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {selectedTrip.fuelUsedL.toFixed(2)} L
            </div>
            <div className="text-[11px] text-white/45 mt-1">
              Avg {selectedTrip.avgKmPerL.toFixed(1)} km/L • Est. $
              {(selectedTrip.fuelUsedL * fuelPricePerL).toFixed(2)}
            </div>
          </Glass3DCard>
        </div>

        {/* Trip Speed & Fuel Curves */}
        {points.length > 2 && (
          <Glass3DCard className="p-4" accentColor="violet">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-white/65 mb-1">
                  Speed Profile (Max {selectedTrip.maxSpeedKmh} km/h)
                </div>
                <Sparkline data={points.map((p) => p.speedKmh)} color="#22d3ee" height={42} />
              </div>
              <div>
                <div className="text-xs text-white/65 mb-1">
                  Boost / Temp (Max {selectedTrip.maxTempC}°C)
                </div>
                <Sparkline data={points.map((p) => p.psi)} color="#34d399" height={42} />
              </div>
            </div>
          </Glass3DCard>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28">
      {/* Overall Saved Stats */}
      <Glass3DCard className="p-4" accentColor="emerald">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold">Saved Drives & Telemetry</h2>
            <p className="text-xs text-white/55">Stored locally on your phone (SQLite)</p>
          </div>
          <button
            type="button"
            onClick={onExportData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export to Laptop
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10">
            <div className="text-[10px] text-white/50 uppercase">Total Dist</div>
            <div className="text-sm font-bold tabular-nums mt-0.5">{totals.dist.toFixed(1)} km</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10">
            <div className="text-[10px] text-white/50 uppercase">Total Fuel</div>
            <div className="text-sm font-bold tabular-nums mt-0.5">{totals.fuel.toFixed(2)} L</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10">
            <div className="text-[10px] text-white/50 uppercase">Overall Avg</div>
            <div className="text-sm font-bold tabular-nums text-emerald-300 mt-0.5">
              {totals.avgKmL > 0 ? totals.avgKmL.toFixed(1) : '—'} km/L
            </div>
          </div>
        </div>
      </Glass3DCard>

      {/* Trips List */}
      {trips.length === 0 ? (
        <Glass3DCard className="p-8 text-center">
          <MapPin className="w-8 h-8 text-white/30 mx-auto mb-2" />
          <p className="text-sm font-medium text-white/80">No trips recorded yet</p>
          <p className="text-xs text-white/50 mt-1">
            Connect to your OBD-II scanner (or start Simulator) and tap Record Trip.
          </p>
        </Glass3DCard>
      ) : (
        <div className="space-y-3">
          {trips.map((trip) => (
            <Glass3DCard
              key={trip.id}
              className="p-4"
              accentColor="cyan"
              onClick={() => void openTrip(trip)}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{trip.name}</h3>
                  <div className="flex items-center gap-2 text-[11px] text-white/55 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDateTime(trip.startTime)}
                    </span>
                    <span>•</span>
                    <span>{formatDurationMs(trip.endTime - trip.startTime)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => void handleDelete(e, trip.id)}
                  className="p-1.5 rounded-full bg-white/5 hover:bg-rose-500/20 text-white/50 hover:text-rose-300 transition"
                  aria-label="Delete trip"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
                <div className="flex items-center gap-1 text-white/80">
                  <Navigation className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="tabular-nums font-semibold">{trip.distanceKm.toFixed(1)} km</span>
                </div>
                <div className="flex items-center gap-1 text-white/80">
                  <Droplets className="w-3.5 h-3.5 text-amber-300" />
                  <span className="tabular-nums font-semibold">{trip.fuelUsedL.toFixed(2)} L</span>
                </div>
                <div className="flex items-center gap-1 text-emerald-300">
                  <Gauge className="w-3.5 h-3.5" />
                  <span className="tabular-nums font-semibold">{trip.avgKmPerL.toFixed(1)} km/L</span>
                </div>
                <div className="text-right text-[11px] text-cyan-300 font-medium">
                  Inspect →
                </div>
              </div>
            </Glass3DCard>
          ))}
        </div>
      )}
    </div>
  );
};
