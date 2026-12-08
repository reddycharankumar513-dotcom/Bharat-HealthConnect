import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Building2, Plus, MapPin, IndianRupee } from 'lucide-react';

export const HospitalDepartmentPage: React.FC = () => {
  const { showToast } = useApp();
  const [departments, setDepartments] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);

  const [deptForm, setDeptForm] = useState({ name: '', code: '', headDoctorName: '', floor: '3rd Floor', phone: '' });
  const [serviceForm, setServiceForm] = useState({ department: 'Cardiology', serviceName: '', category: 'OPD', priceINR: '600' });

  const loadData = async () => {
    const [deptRes, branchRes] = await Promise.all([
      api.get('/hospital/departments'),
      api.get('/hospital/branches')
    ]);
    if (deptRes.success) {
      setDepartments(deptRes.departments || []);
      setServices(deptRes.services || []);
    }
    if (branchRes.success) {
      setBranches(branchRes.branches || []);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/hospital/departments', deptForm);
    if (res.success) {
      showToast('Department added', 'success');
      setDeptForm({ name: '', code: '', headDoctorName: '', floor: '3rd Floor', phone: '' });
      loadData();
    } else {
      showToast(res.message || 'Unable to add department', 'error');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/hospital/services', {
      ...serviceForm,
      priceINR: Number(serviceForm.priceINR)
    });
    if (res.success) {
      showToast('Service tariff added', 'success');
      setServiceForm(prev => ({ ...prev, serviceName: '' }));
      loadData();
    } else {
      showToast(res.message || 'Unable to add service tariff', 'error');
    }
  };

  return (
    <div className="space-y-8 pb-12 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Building2 className="w-6 h-6 text-teal-600" />
          Departments, Hospital Branches & Service Tariff Directory
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Configure clinical departments, multi-branch campuses, and transparent OPD/IPD/OT pricing
        </p>
      </div>

      {/* Branches */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-teal-600" />
          Hospital Branches ({branches.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {branches.map(b => (
            <div key={b.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">{b.name}</span>
                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[10px] font-mono font-bold">{b.code}</span>
              </div>
              <p className="text-xs text-slate-600">{b.address}, {b.city}, {b.state}</p>
              <p className="text-[11px] text-slate-500">Hours: {b.operatingHours} &bull; Phone: {b.phone}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Departments & Add Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {departments.map(dept => (
            <div key={dept.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">{dept.code}</span>
                <span className="text-[11px] text-slate-500">{dept.floor}</span>
              </div>
              <h3 className="font-bold text-sm text-slate-900">{dept.name}</h3>
              <p className="text-xs text-slate-600">HOD: <strong>{dept.headDoctorName || 'Assigned'}</strong></p>
              <p className="text-[11px] text-slate-400">{dept.phone}</p>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddDept} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card space-y-3 h-fit">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-teal-600" />
            <span>Register Department</span>
          </h3>
          <input type="text" required placeholder="Department Name" value={deptForm.name} onChange={e => setDeptForm(p => ({ ...p, name: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" required placeholder="Code (e.g. NEUR-05)" value={deptForm.code} onChange={e => setDeptForm(p => ({ ...p, code: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" placeholder="Head Doctor Name" value={deptForm.headDoctorName} onChange={e => setDeptForm(p => ({ ...p, headDoctorName: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" placeholder="Floor / Wing" value={deptForm.floor} onChange={e => setDeptForm(p => ({ ...p, floor: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <button type="submit" className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl">Add Department</button>
        </form>
      </div>

      {/* Service Pricing Tariff */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-teal-600" />
            Hospital Service Tariff Schedule ({services.length})
          </h2>
          <form onSubmit={handleAddService} className="flex flex-wrap gap-2">
            <input type="text" required placeholder="Service name" value={serviceForm.serviceName} onChange={e => setServiceForm(p => ({ ...p, serviceName: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="number" required placeholder="₹ Price" value={serviceForm.priceINR} onChange={e => setServiceForm(p => ({ ...p, priceINR: e.target.value }))} className="w-24 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <button type="submit" className="px-3.5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl">Add Tariff</button>
          </form>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {services.map(s => (
            <div key={s.id} className="py-2.5 flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-900">{s.serviceName}</span>
                <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">{s.department} &bull; {s.category}</span>
              </div>
              <span className="font-extrabold text-teal-700">₹{s.priceINR.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
