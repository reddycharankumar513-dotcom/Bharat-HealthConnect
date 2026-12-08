import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { BrainCircuit, RefreshCw } from 'lucide-react';

export const AIInsightsHubPage: React.FC = () => {
  const { isAuthenticated } = useApp();
  const [modules, setModules] = useState<any[]>([]);
  const [selectedKey, setSelectedKey] = useState('bed-demand-prediction');
  const [payload, setPayload] = useState<any | null>(null);
  const [engineMode, setEngineMode] = useState('DETERMINISTIC_OPERATIONAL_MODELS');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.get('/ai/modules').then((res) => {
      if (res.success && res.modules) {
        setModules(res.modules);
        if (res.engineMode) setEngineMode(res.engineMode);
      }
    });
  }, [isAuthenticated]);

  const loadModule = async (key: string) => {
    setSelectedKey(key);
    setLoading(true);
    try {
      const res = await api.get(`/ai/modules/${key}`);
      setPayload(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) loadModule(selectedKey);
  }, [isAuthenticated]);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <BrainCircuit className="w-6 h-6 text-teal-600" />
            AI Clinical & Operational Intelligence Hub (9 Modules)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Engine Mode: <span className="font-mono font-bold text-teal-700">{engineMode}</span> • Separately governed role modules
          </p>
        </div>

        <button onClick={() => loadModule(selectedKey)} className="px-3.5 py-2 bg-slate-100 rounded-xl text-xs font-bold flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Run Evaluation</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {modules.map((m) => (
          <button
            key={m.key}
            onClick={() => loadModule(m.key)}
            className={`p-3 rounded-2xl border text-left text-xs transition-all ${
              selectedKey === m.key ? 'bg-teal-600 text-white border-teal-600 font-bold' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="text-[10px] uppercase opacity-75">{m.scope}</div>
            <div className="mt-0.5 line-clamp-2">{m.name}</div>
          </button>
        ))}
      </div>

      {payload && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">{selectedKey.replace(/-/g, ' ')} Output</h2>
          <pre className="p-4 bg-slate-900 text-teal-200 rounded-2xl text-xs overflow-x-auto max-h-96">
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
