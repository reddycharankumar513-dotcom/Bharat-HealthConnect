import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { ShieldCheck, FileCheck2, CheckCircle2, Clock } from 'lucide-react';

export const InsuranceAdminDashboard: React.FC = () => {
  const { authUser, showToast } = useApp();
  const [claims, setClaims] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);

  const loadClaims = async () => {
    const [clRes, prRes]: any[] = await Promise.all([
      api.get('/insurance/claims'),
      api.get('/insurance/providers'),
    ]);
    if (clRes.success && clRes.claims) setClaims(clRes.claims);
    if (prRes.success && prRes.providers) setProviders(prRes.providers);
  };

  useEffect(() => {
    loadClaims();
  }, []);

  const handleDecision = async (id: string, status: 'APPROVED' | 'REJECTED', claimAmount: number) => {
    const res = await api.patch(`/insurance/claims/${id}/status`, {
      status,
      approvedAmount: status === 'APPROVED' ? claimAmount : 0,
      remarks: status === 'APPROVED' ? 'Adjudicated by Insurance Administrator Console' : 'Rejected by Insurance Administrator'
    });
    if (res.success) {
      showToast(`Claim updated to ${status}`, 'success');
      loadClaims();
    } else {
      showToast(res.message || 'Unable to update claim', 'error');
    }
  };

  const pendingCount = claims.filter(c => c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW').length;
  const approvedTotal = claims.filter(c => c.status === 'APPROVED' || c.status === 'SETTLED').reduce((s, c) => s + (c.approvedAmount || 0), 0);

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-blue-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
            NHCX & TPA Claims Directorate
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Insurance Administrator Console</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Insurance Admin'} &bull; Cashless pre-authorization adjudication, policy verification & claim payouts
          </p>
        </div>
      </div>

      <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
        <span>
          <strong>Verification Disclosure:</strong> Policy verification and pre-authorization run as internal platform workflow until an external insurer/NHCX API credential is configured.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Claims" value={claims.length} subtitle="Submitted across network" icon={<FileCheck2 className="w-5 h-5 text-blue-600" />} iconBgColor="bg-blue-50" />
        <StatCard title="Pending Review" value={pendingCount} subtitle="Awaiting adjudication" icon={<Clock className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Settled Amount" value={`₹${approvedTotal.toLocaleString('en-IN')}`} subtitle="Cashless approved" icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Role Clearance" value="INSURANCE" subtitle="INSURANCE_ADMIN" icon={<ShieldCheck className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
      </div>

      {providers.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Integrated Insurers & Government Schemes</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {providers.map((p) => (
              <div key={p.id} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                <div className="font-bold text-slate-900">{p.name}</div>
                <div className="text-slate-500 mt-0.5">{p.code} • Helpline: {p.helpline}</div>
                <div className="mt-1.5 flex items-center justify-between text-[10px]">
                  <span className="px-2 py-0.5 bg-teal-50 text-teal-800 rounded font-bold">{p.cashlessHospitalsCount.toLocaleString()} Cashless Hospitals</span>
                  <span className="text-amber-700 font-bold">{p.apiConfigured ? 'LIVE NHCX' : 'Internal Workflow'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-card">
        <div className="p-5 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Cashless Pre-Authorization Queue</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-3 px-4">Claim #</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Provider / Policy</th>
                <th className="py-3 px-4">Claimed</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Adjudicate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.map(claim => (
                <tr key={claim.id}>
                  <td className="py-3 px-4 font-bold text-slate-900">{claim.claimNumber}</td>
                  <td className="py-3 px-4">{claim.invoice?.patient?.user?.fullName || 'Beneficiary'}</td>
                  <td className="py-3 px-4">{claim.policy?.providerName} ({claim.policy?.policyNumber})</td>
                  <td className="py-3 px-4 font-bold">₹{claim.claimAmount?.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{claim.status}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {claim.status === 'SUBMITTED' || claim.status === 'UNDER_REVIEW' ? (
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleDecision(claim.id, 'APPROVED', claim.claimAmount)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleDecision(claim.id, 'REJECTED', 0)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold text-[11px]"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400">Settled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
