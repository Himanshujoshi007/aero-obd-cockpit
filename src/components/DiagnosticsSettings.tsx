import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import { lookupDtcGuide } from '../data/tataNanoDtcCatalog';
import { obdManager } from '../services/bluetooth/obdBridge';
import {
  checkForAppUpdate,
  markUpdateDownloaded,
  type AppUpdateInfo,
} from '../services/update/appUpdater';
import { exportFullLaptopBundle } from '../utils/exportData';
import { APP_VERSION } from '../version';
import type {
  AlertRules,
  ConnectionMode,
  DtcHistoryEntry,
  VehicleProfile,
} from '../types/obd';
import { Glass3DCard } from './Glass3DCard';

interface DiagnosticsSettingsProps {
  profile: VehicleProfile;
  onSaveProfile: (next: VehicleProfile) => void;
  rules: AlertRules;
  onSaveRules: (next: AlertRules) => void;
  dtcHistory: DtcHistoryEntry[];
  onDeleteDtc: (id: string) => void;
  onClearDtcHistory: () => void;
  onLogDtcCodes: (codes: string[]) => void;
  onTriggerTestFaultPopup: (code: string) => void;
  onTriggerTestOverheat: () => void;
  connectionMode: ConnectionMode;
}

export const DiagnosticsSettings: React.FC<DiagnosticsSettingsProps> = ({
  profile,
  onSaveProfile,
  rules,
  onSaveRules,
  dtcHistory,
  onDeleteDtc,
  onClearDtcHistory,
  onLogDtcCodes,
  onTriggerTestFaultPopup,
  onTriggerTestOverheat,
  connectionMode,
}) => {
  const [draftProfile, setDraftProfile] = useState<VehicleProfile>(profile);
  const [draftRules, setDraftRules] = useState<AlertRules>(rules);
  const [savedToast, setSavedToast] = useState(false);
  const [rulesSavedToast, setRulesSavedToast] = useState(false);
  const [expandedDtcId, setExpandedDtcId] = useState<string | null>(null);
  const [cmdInput, setCmdInput] = useState('ATI');
  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    'ELM327 Diagnostic Console ready (Tata Nano 2013 MPFI).',
  ]);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const handleCheckUpdate = async () => {
    setUpdateChecking(true);
    setUpdateError(null);
    try {
      const info = await checkForAppUpdate();
      setUpdateInfo(info);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Unable to reach GitHub Releases.');
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleSaveProfile = () => {
    onSaveProfile(draftProfile);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleSaveRules = () => {
    onSaveRules(draftRules);
    setRulesSavedToast(true);
    window.setTimeout(() => setRulesSavedToast(false), 1800);
  };

  const handleScanDtc = async () => {
    const codes = await obdManager.readDtcCodes();
    if (codes.length > 0) {
      onLogDtcCodes(codes.map((c) => c.code));
      onTriggerTestFaultPopup(codes[0].code);
    } else {
      setTerminalLogs((prev) => [...prev.slice(-14), '> 03 -> No active ECU fault codes']);
    }
  };

  const handleClearEcuDtc = async () => {
    await obdManager.clearDtcCodes();
    setTerminalLogs((prev) => [...prev.slice(-14), '> 04 -> ECU Fault Codes Cleared']);
  };

  const handleSendCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim()) return;
    const cmd = cmdInput.trim();
    const res = await obdManager.sendRawAtCommand(cmd);
    setTerminalLogs((prev) => [...prev.slice(-14), `> ${cmd}`, res.trim()]);
    setCmdInput('');
  };

  const handleExportJson = async () => {
    await exportFullLaptopBundle(profile, rules, dtcHistory);
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Fault Code History & Tata Nano 2013 Repair Guides */}
      <Glass3DCard className="p-4" accentColor="rose" interactive={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <div>
              <h2 className="text-sm font-bold">Fault Codes & Tata Nano Repair Guide</h2>
              <p className="text-[11px] text-white/50">
                Tap any code for causes, risks & step-by-step fix
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={connectionMode === 'disconnected'}
              onClick={() => void handleScanDtc()}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/20 border border-amber-400/40 text-amber-100 disabled:opacity-40 active:scale-95 transition"
            >
              Scan ECU
            </button>
            {!Capacitor.isNativePlatform() && (
              <button
                type="button"
                onClick={() => {
                  onLogDtcCodes(['P0106']);
                  onTriggerTestFaultPopup('P0106');
                }}
                className="px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-white/10 hover:bg-white/20 active:scale-95 transition"
              >
                Test 5s Popup
              </button>
            )}
            {dtcHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearDtcHistory}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-rose-500/20 border border-rose-400/35 text-rose-200 active:scale-95 transition"
              >
                <Trash2 className="w-3 h-3" />
                Clear History
              </button>
            )}
          </div>
        </div>

        {dtcHistory.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 text-center text-xs text-white/55">
            No fault codes recorded yet. Tap <strong>Scan ECU</strong> when connected, or{' '}
            <strong>Test 5s Popup</strong> to preview a Tata Nano fault guide.
          </div>
        ) : (
          <div className="space-y-2.5">
            {dtcHistory.map((entry) => {
              const guide = lookupDtcGuide(entry.code);
              const isOpen = expandedDtcId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-white/[0.04] border border-rose-500/30 overflow-hidden"
                >
                  <div
                    onClick={() => setExpandedDtcId(isOpen ? null : entry.id)}
                    className="p-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-white/[0.04]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-rose-500/25 text-rose-200 border border-rose-400/40">
                        {entry.code}
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-white">{guide.title}</div>
                        <div className="text-[10px] text-white/50">
                          {new Date(entry.detectedAt).toLocaleString()} • {entry.coolantTempC}°C •{' '}
                          {entry.rpm} RPM
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDtc(entry.id);
                        }}
                        className="p-1.5 rounded-full bg-white/5 hover:bg-rose-500/25 text-white/50 hover:text-rose-200"
                        aria-label="Delete fault code"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-white/60" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-white/60" />
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-white/10 space-y-2.5 text-xs bg-black/60">
                      <div>
                        <div className="font-bold text-amber-300 flex items-center gap-1 mb-0.5">
                          <BookOpen className="w-3.5 h-3.5" /> Why This Happens (Tata Nano 2013)
                        </div>
                        <p className="text-white/80 leading-relaxed">{guide.whyItHappens}</p>
                      </div>

                      <div>
                        <div className="font-bold text-rose-300 mb-1">Potential Issues & Risks</div>
                        <ul className="list-disc pl-4 space-y-0.5 text-white/75">
                          {guide.potentialIssues.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <div className="font-bold text-emerald-300 mb-1">
                          Step-by-Step How to Solve
                        </div>
                        <div className="space-y-1 text-white/85">
                          {guide.repairGuide.map((step, idx) => (
                            <p key={idx} className="leading-relaxed">
                              {step}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {connectionMode !== 'disconnected' && (
          <button
            type="button"
            onClick={() => void handleClearEcuDtc()}
            className="mt-3 w-full rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 py-2 text-xs font-medium text-white/80"
          >
            Send ECU Clear Command (OBD Mode 04)
          </button>
        )}
      </Glass3DCard>

      {/* Alert & Safety Rules Configuration */}
      <Glass3DCard className="p-4" accentColor="amber" interactive={false}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold">Alert, Cold-Start & Overheat Rules</h2>
              <p className="text-[11px] text-white/50">
                Tata Nano 2013 max temp 105°C (warns 5°C early at 100°C)
              </p>
            </div>
          </div>
          {rulesSavedToast && (
            <span className="text-xs text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="col-span-2 sm:col-span-3 flex items-center justify-between rounded-2xl bg-white/[0.04] border border-white/10 px-3 py-2.5">
            <span>Auto-Record Trip on Connect</span>
            <input
              type="checkbox"
              checked={draftRules.autoRecordOnConnect}
              onChange={(e) =>
                setDraftRules({ ...draftRules, autoRecordOnConnect: e.target.checked })
              }
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Max Temp Limit (°C)</span>
            <input
              type="number"
              value={draftRules.maxTempC}
              onChange={(e) =>
                setDraftRules({ ...draftRules, maxTempC: Number(e.target.value) || 105 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Warn Early (°C away)</span>
            <input
              type="number"
              value={draftRules.overheatWarnOffsetC}
              onChange={(e) =>
                setDraftRules({ ...draftRules, overheatWarnOffsetC: Number(e.target.value) || 5 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Overheat Flash / Break (s)</span>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={draftRules.overheatFlashSec}
                onChange={(e) =>
                  setDraftRules({ ...draftRules, overheatFlashSec: Number(e.target.value) || 2 })
                }
                className="w-1/2 rounded-xl bg-white/5 border border-white/15 px-2.5 py-2 text-white outline-none"
              />
              <input
                type="number"
                value={draftRules.overheatBreakSec}
                onChange={(e) =>
                  setDraftRules({ ...draftRules, overheatBreakSec: Number(e.target.value) || 10 })
                }
                className="w-1/2 rounded-xl bg-white/5 border border-white/15 px-2.5 py-2 text-white outline-none"
              />
            </div>
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Cold Start Max Temp (°C)</span>
            <input
              type="number"
              value={draftRules.coldStartMaxTempC}
              onChange={(e) =>
                setDraftRules({ ...draftRules, coldStartMaxTempC: Number(e.target.value) || 55 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Cold Start RPM Limit</span>
            <input
              type="number"
              step="100"
              value={draftRules.coldStartRpmLimit}
              onChange={(e) =>
                setDraftRules({ ...draftRules, coldStartRpmLimit: Number(e.target.value) || 1200 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Cold Start Window (sec)</span>
            <input
              type="number"
              value={draftRules.coldStartWindowSec}
              onChange={(e) =>
                setDraftRules({ ...draftRules, coldStartWindowSec: Number(e.target.value) || 180 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Gear 2 / 3 / 4 (km/h)</span>
            <div className="flex gap-1">
              <input
                type="number"
                value={draftRules.gear2SpeedKmh}
                onChange={(e) =>
                  setDraftRules({ ...draftRules, gear2SpeedKmh: Number(e.target.value) || 20 })
                }
                className="w-1/3 rounded-xl bg-white/5 border border-white/15 px-2 py-2 text-white outline-none"
              />
              <input
                type="number"
                value={draftRules.gear3SpeedKmh}
                onChange={(e) =>
                  setDraftRules({ ...draftRules, gear3SpeedKmh: Number(e.target.value) || 30 })
                }
                className="w-1/3 rounded-xl bg-white/5 border border-white/15 px-2 py-2 text-white outline-none"
              />
              <input
                type="number"
                value={draftRules.gear4SpeedKmh}
                onChange={(e) =>
                  setDraftRules({ ...draftRules, gear4SpeedKmh: Number(e.target.value) || 50 })
                }
                className="w-1/3 rounded-xl bg-white/5 border border-white/15 px-2 py-2 text-white outline-none"
              />
            </div>
          </label>

          <label className="space-y-1">
            <span className="text-white/60">DTC Flash Popup (sec)</span>
            <input
              type="number"
              value={draftRules.dtcPopupSec}
              onChange={(e) =>
                setDraftRules({ ...draftRules, dtcPopupSec: Number(e.target.value) || 5 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </label>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={handleSaveRules}
            className="flex-1 rounded-2xl bg-amber-500/25 border border-amber-400/45 py-2.5 text-xs font-semibold text-amber-100 active:scale-95 transition"
          >
            Save Alert Rules
          </button>
          {!Capacitor.isNativePlatform() && (
            <button
              type="button"
              onClick={onTriggerTestOverheat}
              className="flex items-center gap-1 rounded-2xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2.5 text-xs font-semibold text-rose-100 active:scale-95 transition"
            >
              <Flame className="w-3.5 h-3.5" />
              Test Overheat
            </button>
          )}
        </div>
      </Glass3DCard>

      {/* Vehicle Profile */}
      <Glass3DCard className="p-4" accentColor="cyan" interactive={false}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-cyan-300" />
            <h2 className="text-sm font-bold">Vehicle & Fuel Calibration</h2>
          </div>
          {savedToast && (
            <span className="text-xs text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="col-span-2 space-y-1">
            <span className="text-white/60">Car Name</span>
            <input
              type="text"
              value={draftProfile.name}
              onChange={(e) => setDraftProfile({ ...draftProfile, name: e.target.value })}
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Displacement (L)</span>
            <input
              type="number"
              step="0.001"
              value={draftProfile.displacementL}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, displacementL: Number(e.target.value) || 0.624 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Fuel Type</span>
            <select
              value={draftProfile.fuelType}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, fuelType: e.target.value as 'petrol' | 'diesel' })
              }
              className="w-full rounded-xl bg-black border border-white/15 px-3 py-2 text-white outline-none focus:border-cyan-400"
            >
              <option value="petrol">Petrol / Gasoline</option>
              <option value="diesel">Diesel</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Volumetric Eff. (%)</span>
            <input
              type="number"
              value={draftProfile.volumetricEfficiencyPct}
              onChange={(e) =>
                setDraftProfile({
                  ...draftProfile,
                  volumetricEfficiencyPct: Number(e.target.value) || 82,
                })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-cyan-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-white/60">Redline RPM Warning</span>
            <input
              type="number"
              step="100"
              value={draftProfile.redlineRpm ?? 5500}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, redlineRpm: Number(e.target.value) || 5500 })
              }
              className="w-full rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-white outline-none focus:border-cyan-400"
            />
          </label>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={handleSaveProfile}
            className="flex-1 rounded-2xl bg-cyan-400/25 border border-cyan-300/40 py-2.5 text-xs font-semibold text-cyan-100 active:scale-95 transition"
          >
            Save Calibration
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="flex items-center gap-1.5 rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-xs font-medium active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </Glass3DCard>

      {/* In-App OTA Update Checker */}
      <Glass3DCard className="p-4" accentColor="emerald" interactive={false}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <RefreshCw className={`w-4 h-4 text-emerald-300 ${updateChecking ? 'animate-spin' : ''}`} />
              In-App APK Update
            </h2>
            <p className="text-[11px] text-white/55">
              Installed: v{APP_VERSION} • Checks GitHub Releases
            </p>
          </div>
          <button
            type="button"
            disabled={updateChecking}
            onClick={() => void handleCheckUpdate()}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 disabled:opacity-50 active:scale-95 transition"
          >
            {updateChecking ? 'Checking…' : 'Check Updates'}
          </button>
        </div>

        {updateError && (
          <p className="mt-2.5 text-xs text-rose-300">{updateError}</p>
        )}

        {updateInfo && (
          <div className="mt-3 rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">{updateInfo.latestName}</span>
              <span className="text-[11px] text-white/55">{updateInfo.sizeMb}</span>
            </div>
            {updateInfo.publishedAt && (
              <div className="text-[11px] text-white/50">
                Released: {new Date(updateInfo.publishedAt).toLocaleString()}
              </div>
            )}
            <a
              href={updateInfo.apkUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => markUpdateDownloaded(updateInfo.publishedAt)}
              className="block w-full text-center rounded-xl bg-emerald-500/30 border border-emerald-400/50 py-2 font-bold text-emerald-100 hover:bg-emerald-500/40 transition"
            >
              Download &amp; Install Latest APK
            </a>
          </div>
        )}
      </Glass3DCard>

      {/* Raw ELM327 Terminal */}
      <Glass3DCard className="p-4" accentColor="violet" interactive={false}>
        <div className="flex items-center gap-2 mb-2">
          <Terminal className="w-4 h-4 text-violet-300" />
          <h2 className="text-sm font-bold">ELM327 AT / PID Console</h2>
        </div>
        <div className="rounded-2xl bg-black border border-white/10 p-3 h-28 overflow-y-auto font-mono text-[11px] text-cyan-200/90 space-y-1">
          {terminalLogs.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
        <form onSubmit={(e) => void handleSendCmd(e)} className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="e.g. ATI, 010C, ATRV"
            className="flex-1 rounded-xl bg-white/5 border border-white/15 px-3 py-2 text-xs font-mono text-white outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={connectionMode === 'disconnected'}
            className="px-3.5 py-2 rounded-xl bg-violet-500/30 border border-violet-400/40 text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </Glass3DCard>
    </div>
  );
};
