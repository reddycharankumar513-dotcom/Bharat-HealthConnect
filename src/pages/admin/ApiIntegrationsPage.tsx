import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import {
  KeyRound,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Activity,
  Cpu,
  DollarSign,
  Clock,
  Save,
  Zap,
  Lock,
} from 'lucide-react';

interface ProviderTelemetryItem {
  id: string;
  name: string;
  envVar: string;
  configured: boolean;
  maskedKey: string;
  connectionStatus: string;
  circuitState?: string;
  verifiedModels: string[];
  selectedModel: string | null;
  requestCount: number;
  errorCount: number;
  totalTokens: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export const ApiIntegrationsPage: React.FC = () => {
  const { showToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProviderTelemetryItem[]>([]);
  const [budget, setBudget] = useState<any>(null);
  const [envValidation, setEnvValidation] = useState<any>(null);

  const [primaryProvider, setPrimaryProvider] = useState<'gemini' | 'openai' | 'anthropic' | 'groq'>('gemini');
  const [fallbackProviders, setFallbackProviders] = useState<string[]>(['openai', 'anthropic', 'groq']);
  const [allowPhiFallback, setAllowPhiFallback] = useState(false);
  const [dailyBudget, setDailyBudget] = useState(250000);
  const [monthlyBudget, setMonthlyBudget] = useState(5000000);
  const [modelOverrides, setModelOverrides] = useState<Record<string, string>>({});

  const loadIntegrations = async () => {
    setLoading(true);
    try {
      const res: any = await api.get('/admin/integrations');
      if (res.success) {
        setProviders(res.providers || []);
        setBudget(res.budget || null);
        setEnvValidation(res.envValidation || null);
        if (res.settings) {
          setPrimaryProvider(res.settings.primaryProvider || 'gemini');
          setFallbackProviders(res.settings.fallbackProviders || ['openai', 'anthropic', 'groq']);
          setAllowPhiFallback(Boolean(res.settings.allowPhiFallbackTransfer));
          setDailyBudget(Number(res.settings.dailyTokenBudget || 250000));
          setMonthlyBudget(Number(res.settings.monthlyTokenBudget || 5000000));
          setModelOverrides(res.settings.modelOverrides || {});
        }
      } else {
        showToast(res.message || 'Unable to load API integrations', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIntegrations();
  }, []);

  const handleTestProvider = async (providerId: string) => {
    setTestingId(providerId);
    try {
      const res: any = await api.post(`/admin/integrations/${providerId}/test`, {});
      if (res.success && res.testResult?.ok) {
        showToast(`${providerId.toUpperCase()} verified (${res.testResult.latencyMs ?? 0}ms)`, 'success');
      } else {
        showToast(res.testResult?.error || res.message || `Connection test failed for ${providerId}`, 'error');
      }
      await loadIntegrations();
    } finally {
      setTestingId(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res: any = await api.put('/admin/integrations/config', {
        primaryProvider,
        fallbackProviders: fallbackProviders.filter((p) => p !== primaryProvider),
        allowPhiFallbackTransfer: allowPhiFallback,
        dailyTokenBudget: Number(dailyBudget),
        monthlyTokenBudget: Number(monthlyBudget),
        modelOverrides,
      });
      if (res.success) {
        showToast('AI routing & budget settings saved', 'success');
        await loadIntegrations();
      } else {
        showToast(res.message || 'Failed to save configuration', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleFallback = (id: string) => {
    setFallbackProviders((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const statusBadge = (status: string) => {
    if (status === 'CONNECTED') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (status === 'READY' || status === 'SANDBOX_CONFIGURED') return 'bg-sky-100 text-sky-800 border-sky-200';
    if (status === 'DEGRADED' || status === 'CIRCUIT_OPEN') return 'bg-rose-100 text-rose-800 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const totalRequests = providers.reduce((s, p) => s + p.requestCount, 0);
  const totalTokens = providers.reduce((s, p) => s + p.totalTokens, 0);
  const totalCost = providers.reduce((s, p) => s + p.estimatedCostUsd, 0);

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400/20 text-[#22D3EE] border border-cyan-400/30">
              Super Admin Security & Gateway Control
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">API & Integration Management</h1>
          <p className="text-xs text-slate-300">
            Monitor Firebase Firestore, Multi-Provider AI (Gemini Primary + OpenAI/Anthropic/Groq Fallbacks), SearchApi.io & Google Maps without exposing keys.
          </p>
        </div>

        <button
          type="button"
          onClick={loadIntegrations}
          className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* Zod Env Status + Aggregate Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0b2238] p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Daily Token Budget</span>
            <Cpu className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {(budget?.dailyTokensUsed ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            of {(budget?.dailyTokenBudget ?? dailyBudget).toLocaleString()} daily cap
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-teal-600"
              style={{
                width: `${Math.min(100, Math.round(((budget?.dailyTokensUsed ?? 0) / Math.max(1, budget?.dailyTokenBudget ?? dailyBudget)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0b2238] p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Monthly Token Usage</span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {(budget?.monthlyTokensUsed ?? totalTokens).toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            of {(budget?.monthlyTokenBudget ?? monthlyBudget).toLocaleString()} monthly cap
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-blue-600"
              style={{
                width: `${Math.min(100, Math.round(((budget?.monthlyTokensUsed ?? 0) / Math.max(1, budget?.monthlyTokenBudget ?? monthlyBudget)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0b2238] p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Gateway Requests & Cost</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            ${(budget?.totalEstimatedCostUsd ?? totalCost).toFixed(4)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{totalRequests} total tracked API calls</div>
        </div>

        <div className="bg-white dark:bg-[#0b2238] p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Zod Env Validation</span>
            <Lock className="w-4 h-4 text-purple-600" />
          </div>
          <div className="mt-2 flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
            {envValidation?.valid !== false ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Validated</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <span>Fallback Mode</span>
              </>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">All private keys server-isolated</div>
        </div>
      </div>

      {/* Primary / Fallback Routing & Budget Configuration */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white dark:bg-[#0b2238] rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-card space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Primary & Fallback Provider Policy</h2>
            <p className="text-xs text-slate-500">
              Google Gemini runs as the primary engine. Sensitive patient PHI is never sent to external fallback providers unless explicitly enabled.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Policy'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Primary AI Provider</label>
            <select
              value={primaryProvider}
              onChange={(e) => setPrimaryProvider(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-semibold"
            >
              <option value="gemini">Google Gemini (Recommended Primary)</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="groq">Groq</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Fallback Providers Enabled</label>
            <div className="flex flex-wrap gap-1.5">
              {['gemini', 'openai', 'anthropic', 'groq']
                .filter((id) => id !== primaryProvider)
                .map((id) => {
                  const active = fallbackProviders.includes(id);
                  return (
                    <button
                      type="button"
                      key={id}
                      onClick={() => toggleFallback(id)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold capitalize border text-[11px] ${
                        active ? 'bg-teal-600 text-white border-teal-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {id}
                    </button>
                  );
                })}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Daily Token Cap</label>
            <input
              type="number"
              min={1000}
              value={dailyBudget}
              onChange={(e) => setDailyBudget(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-mono"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Monthly Token Cap</label>
            <input
              type="number"
              min={10000}
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-mono"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={allowPhiFallback}
            onChange={(e) => setAllowPhiFallback(e.target.checked)}
            className="rounded border-slate-300 text-teal-600"
          />
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
          <span>Allow fallback transfer for PHI-containing clinical prompts (keep OFF by default for strict data isolation)</span>
        </label>
      </form>

      {/* Provider Registry & Telemetry Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {providers.map((p) => {
          const errorRate = p.requestCount > 0 ? ((p.errorCount / p.requestCount) * 100).toFixed(1) : '0.0';
          const testable = ['gemini', 'openai', 'anthropic', 'groq', 'search', 'google_maps', 'firebase'].includes(p.id);
          return (
            <div
              key={p.id}
              className="bg-white dark:bg-[#0b2238] rounded-3xl border border-slate-200 dark:border-slate-700 p-5 shadow-card space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{p.name}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(p.connectionStatus)}`}>
                      {p.connectionStatus}
                    </span>
                    {p.circuitState && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-100 text-slate-700">
                        Circuit: {p.circuitState}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {p.envVar}: <strong>{p.maskedKey}</strong>
                    </span>
                  </div>
                </div>

                {testable && (
                  <button
                    type="button"
                    disabled={testingId === p.id}
                    onClick={() => handleTestProvider(p.id)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{testingId === p.id ? 'Testing...' : 'Test Connection'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl text-[11px]">
                <div>
                  <span className="text-slate-400 block">Requests</span>
                  <strong className="text-slate-900 dark:text-white font-mono">{p.requestCount}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Tokens</span>
                  <strong className="text-slate-900 dark:text-white font-mono">{p.totalTokens.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Latency</span>
                  <strong className="text-slate-900 dark:text-white font-mono">{p.avgLatencyMs}ms</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Err / Cost</span>
                  <strong className="text-slate-900 dark:text-white font-mono">
                    {errorRate}% / ${p.estimatedCostUsd.toFixed(4)}
                  </strong>
                </div>
              </div>

              {p.verifiedModels.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      Active / Verified Models ({p.verifiedModels.length})
                    </span>
                    {['gemini', 'openai', 'anthropic', 'groq'].includes(p.id) && (
                      <select
                        value={modelOverrides[p.id] || p.selectedModel || ''}
                        onChange={(e) => setModelOverrides((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-mono"
                      >
                        {p.verifiedModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {p.verifiedModels.slice(0, 6).map((m) => (
                      <span
                        key={m}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                          m === (modelOverrides[p.id] || p.selectedModel)
                            ? 'bg-teal-50 border-teal-300 text-teal-800 font-bold'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Last verified: {p.lastSuccessAt ? new Date(p.lastSuccessAt).toLocaleString() : 'Not tested yet'}
                </span>
                {p.lastError && <span className="text-rose-600 truncate max-w-[220px]">{p.lastError}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
