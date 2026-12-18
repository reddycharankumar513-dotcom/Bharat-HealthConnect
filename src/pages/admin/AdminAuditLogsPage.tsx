import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Filter
} from 'lucide-react';

export const AdminAuditLogsPage: React.FC = () => {
  const { isAuthenticated } = useApp();
  const [logs, setLogs] = useState<any[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchLogs = async (targetPage = page) => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(targetPage),
        limit: '20',
        action: actionFilter,
        role: roleFilter,
        search
      });
      const res = await api.get(`/admin/audit-logs?${qs.toString()}`);
      if (res.success) {
        setLogs(res.logs || []);
        setTotalPages(res.totalPages || 1);
        setTotal(res.total ?? (res.logs?.length || 0));
        if (Array.isArray(res.distinctActions)) setActions(res.distinctActions);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(1);
    setPage(1);
  }, [isAuthenticated, actionFilter, roleFilter]);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-purple-600" />
            Security Audit Trails & Data Governance Logs
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live Firestore audit log of logins, RBAC changes, prescriptions, FHIR exchanges, and ABHA access ({total} matching events)
          </p>
        </div>

        <button
          onClick={() => fetchLogs(page)}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <Filter className="w-4 h-4 text-purple-600" />
          <span>Filters:</span>
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
        >
          <option value="ALL">All Actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
        >
          <option value="ALL">All Roles</option>
          {['CENTRAL_ADMIN', 'DOCTOR', 'PATIENT', 'PHARMACIST', 'PHARMACY_ADMIN', 'LAB_ADMIN', 'LAB_STAFF', 'HOSPITAL_ADMIN', 'AMBULANCE_OPERATOR'].map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchLogs(1)}
            placeholder="Search actor, resource or details..."
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
          />
          <button
            onClick={() => { setPage(1); fetchLogs(1); }}
            className="px-3 py-2 bg-purple-600 text-white rounded-xl text-xs font-bold"
          >
            Apply
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="p-4">Timestamp</th>
                <th className="p-4">Actor</th>
                <th className="p-4">Role</th>
                <th className="p-4">Action</th>
                <th className="p-4">Resource</th>
                <th className="p-4">IP / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    {loading ? 'Loading live security audit events...' : 'No audit log events matched the current filters.'}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp || log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="p-4 font-bold text-slate-900">{log.user?.fullName || log.userId || 'System'}</td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                        {log.userRole || log.user?.role || 'SYSTEM'}
                      </span>
                    </td>
                    <td className="p-4 font-mono font-bold text-slate-800">{log.action}</td>
                    <td className="p-4 text-slate-600">{log.resource}</td>
                    <td className="p-4 text-slate-500 max-w-xs truncate" title={log.details || ''}>
                      {log.ipAddress ? `${log.ipAddress} • ` : ''}{log.details || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Page {page} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => { const next = page - 1; setPage(next); fetchLogs(next); }}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg disabled:opacity-40 flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => { const next = page + 1; setPage(next); fetchLogs(next); }}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg disabled:opacity-40 flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
