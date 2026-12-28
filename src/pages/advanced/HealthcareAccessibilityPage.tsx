import React, { useEffect, useState } from 'react';
import { Download, Layers, MapPin, Sliders, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const HealthcareAccessibilityPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [analysis, setAnalysis] = useState<any>(null);
  const [gisFacilities, setGisFacilities] = useState<any[]>([]);
  const [travelW, setTravelW] = useState(30);
  const [serviceW, setServiceW] = useState(25);
  const [workforceW, setWorkforceW] = useState(20);
  const [emergencyW, setEmergencyW] = useState(15);
  const [diagW, setDiagW] = useState(10);

  const loadCoverage = async () => {
    if (!isAuthenticated) return;
    const [covRes, facRes]: any[] = await Promise.all([
      api.get('/v1/accessibility/coverage').catch(() => null),
      api.get('/v1/accessibility/facilities').catch(() => null),
    ]);
    if (covRes?.success) setAnalysis(covRes);
    if (facRes?.success) setGisFacilities(facRes.facilities || []);
  };

  useEffect(() => {
    loadCoverage();
  }, [isAuthenticated]);

  const handleRecalculate = async () => {
    const res: any = await api.post('/v1/accessibility/analysis', {
      weights: {
        travel: travelW / 100,
        serviceAvailability: serviceW / 100,
        workforce: workforceW / 100,
        emergency: emergencyW / 100,
        diagnosticsMedicines: diagW / 100,
      },
    });
    if (res.success) {
      setAnalysis(res);
      showToast('Accessibility Index recalculated with custom engineering weights.', 'success');
    }
  };

  const handleReviewProposal = async (id: string) => {
    const res: any = await api.patch(`/v1/accessibility/recommendations/${id}/review`, {
      reviewStatus: 'APPROVED_FOR_PLANNING',
    });
    if (res.success) {
      showToast('Resource planning proposal approved for district deployment review.', 'success');
      loadCoverage();
    }
  };

  const handleExport = async (format: 'csv' | 'excel' | 'pdf') => {
    const token = localStorage.getItem('bhc_auth_token');
    const base = import.meta.env.VITE_API_URL || '/api';
    const url = `${base}/v1/accessibility/export?format=${format}`;
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      showToast('Export restricted or failed.', 'error');
      return;
    }
    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `bhc-accessibility-report.${format === 'pdf' ? 'pdf' : 'csv'}`;
    link.click();
  };

  // Map Guntur pilot coords into clean normalized SVG coordinates
  const projectPoint = (lat: number, lng: number) => {
    const x = Math.max(15, Math.min(345, ((lng - 80.42) / 0.25) * 320 + 20));
    const y = Math.max(15, Math.min(205, (1 - (lat - 16.22) / 0.3) * 180 + 15));
    return { x, y };
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#071B33] via-[#0E2942] to-[#0D9488] rounded-3xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5EEAD4]">
              Module 4 · GIS &amp; Infrastructure Planning · Zero Individual Patient Home Locations Displayed
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 flex items-center gap-2">
              <MapPin className="w-6 h-6 text-[#5EEAD4]" />
              Healthcare Accessibility Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              Straight-line vs road travel estimation, configurable Accessibility Index (0-100), gap detection, and auditable resource planning.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['csv', 'excel', 'pdf'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleExport(fmt)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold uppercase"
              >
                <Download className="w-3.5 h-3.5" />
                {fmt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* GIS Map SVG */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0D9488]" />
            Pilot GIS Settlement &amp; Facility Catchments
          </h2>
          <svg viewBox="0 0 360 220" className="w-full rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800">
            {gisFacilities
              .filter((f: any) => f.latitude && f.longitude)
              .map((f: any) => {
                const pt = projectPoint(Number(f.latitude), Number(f.longitude));
                return (
                  <g key={f.id}>
                    <circle cx={pt.x} cy={pt.y} r="18" fill="rgba(13,148,136,0.12)" stroke="#0D9488" strokeDasharray="3 2" />
                    <circle cx={pt.x} cy={pt.y} r="4.5" fill="#0D9488" />
                    <text x={pt.x + 6} y={pt.y - 4} fontSize="7" fill="currentColor" className="fill-slate-600 dark:fill-slate-300">
                      {f.facilityType}
                    </text>
                  </g>
                );
              })}
            {(analysis?.villages || []).map((v: any) => {
              const coordMatch = v.villageName?.includes('Koppuravuru')
                ? [16.3652, 80.4914]
                : v.villageName?.includes('Nidamarru')
                  ? [16.4421, 80.5112]
                  : v.villageName?.includes('Nutakki')
                    ? [16.4255, 80.6054]
                    : v.villageName?.includes('Undavalli')
                      ? [16.4892, 80.5818]
                      : v.villageName?.includes('Angalakuduru')
                        ? [16.2564, 80.6251]
                        : [16.4045, 80.5462];
              const pt = projectPoint(coordMatch[0], coordMatch[1]);
              return (
                <g key={v.villageId}>
                  <rect
                    x={pt.x - 4}
                    y={pt.y - 4}
                    width="8"
                    height="8"
                    rx="2"
                    fill={v.isUnderserved ? '#DC2626' : '#2563EB'}
                  />
                  <text x={pt.x + 6} y={pt.y + 8} fontSize="7" fontWeight="bold" className="fill-slate-800 dark:fill-white">
                    {v.villageName} ({v.overallIndex ?? 'N/A'})
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="text-[11px] text-slate-500">
            Green circles = participating PHC/CHC facilities · Blue squares = adequate access · Red squares = underserved gap priority.
          </p>
        </div>

        {/* Configurable Weights */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#0D9488]" />
            Configurable Accessibility Index Weights
          </h2>
          <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
            {analysis?.weightsNotice || 'Provisional engineering weights modifiable by authorized public health reviewers.'}
          </p>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Travel Accessibility', val: travelW, set: setTravelW },
              { label: 'Facility Service Availability', val: serviceW, set: setServiceW },
              { label: 'Workforce Readiness', val: workforceW, set: setWorkforceW },
              { label: 'Emergency Coverage', val: emergencyW, set: setEmergencyW },
              { label: 'Diagnostics & Medicine', val: diagW, set: setDiagW },
            ].map((s) => (
              <div key={s.label}>
                <div className="flex justify-between font-semibold">
                  <span>{s.label}</span>
                  <span>{s.val}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  value={s.val}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="w-full accent-[#0D9488]"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={handleRecalculate}
              className="w-full py-2 rounded-xl bg-[#0D9488] text-white font-bold"
            >
              Recalculate Accessibility Index
            </button>
          </div>
        </div>

        {/* Recommendations */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white">
            Resource Allocation Proposals ({analysis?.recommendations?.length || 0})
          </h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {(analysis?.recommendations || []).map((r: any) => (
              <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span>{r.villageName}</span>
                  <span className="text-[#0D9488]">{r.reviewStatus}</span>
                </div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">{r.recommendationType}</p>
                <p className="text-[11px] text-slate-500">{r.assumptions}</p>
                {r.reviewStatus === 'PENDING_GOVT_REVIEW' ? (
                  <button
                    type="button"
                    onClick={() => handleReviewProposal(r.id)}
                    className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-bold"
                  >
                    Approve for Deployment Planning
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Reviewed
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Village Accessibility Matrix */}
      <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 overflow-x-auto">
        <h3 className="text-sm font-extrabold text-[#071B33] dark:text-white mb-3">
          Village Accessibility Index &amp; Straight vs Road Travel Comparison
        </h3>
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Village</th>
              <th className="py-2 pr-3">Pop. Est.</th>
              <th className="py-2 pr-3">Index (0-100)</th>
              <th className="py-2 pr-3">Straight / Road km</th>
              <th className="py-2 pr-3">Road ETA</th>
              <th className="py-2">Identified Gaps</th>
            </tr>
          </thead>
          <tbody>
            {(analysis?.villages || []).map((v: any) => (
              <tr key={v.villageId} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="py-2 pr-3 font-bold text-[#071B33] dark:text-white">{v.villageName}</td>
                <td className="py-2 pr-3">{v.estimatedPopulation ?? 'Missing'}</td>
                <td className="py-2 pr-3 font-extrabold">
                  {v.isComplete ? `${v.overallIndex}/100` : 'INCOMPLETE'}
                </td>
                <td className="py-2 pr-3">
                  {v.distanceMetrics ? `${v.distanceMetrics.straightLineKm} / ${v.distanceMetrics.estimatedRoadKm} km` : '—'}
                </td>
                <td className="py-2 pr-3">{v.distanceMetrics ? `${v.distanceMetrics.estimatedRoadTravelMinutes} mins` : '—'}</td>
                <td className="py-2">{(v.gaps || []).join(', ') || 'None'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
