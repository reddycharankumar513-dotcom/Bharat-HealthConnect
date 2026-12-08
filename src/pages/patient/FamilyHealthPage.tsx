import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Users, UserPlus, ShieldCheck } from 'lucide-react';

export const FamilyHealthPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [members, setMembers] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('PARENT');
  const [ageYears, setAgeYears] = useState('60');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [careName, setCareName] = useState('');
  const [careEmail, setCareEmail] = useState('');

  const load = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/family');
    if (res.success) {
      setMembers(res.members || []);
      setCaregivers(res.caregivers || []);
    }
  };

  useEffect(() => {
    load();
  }, [isAuthenticated]);

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/family/members', { fullName, relationship, ageYears, bloodGroup });
    if (res.success) {
      showToast('Family member profile added!', 'success');
      setFullName('');
      load();
    }
  };

  const addCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/family/caregivers', { caregiverName: careName, caregiverEmail: careEmail, accessScope: 'FULL_CAREGIVER' });
    if (res.success) {
      showToast('Caregiver access consent granted!', 'success');
      setCareName('');
      setCareEmail('');
      load();
    }
  };

  const revokeCaregiver = async (id: string) => {
    await api.patch(`/family/caregivers/${id}/revoke`, {});
    showToast('Caregiver consent revoked', 'info');
    load();
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-teal-600" />
          Family Healthcare Profiles & Caregiver Access
        </h1>
        <p className="text-xs text-slate-500 mt-1">Manage dependent parents & children health records and delegate consent-based caregiver access</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900">Linked Family Members ({members.length})</h2>
          <div className="space-y-2">
            {members.map((m) => (
              <div key={m.id} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <strong className="text-slate-900 text-sm">{m.fullName}</strong>
                  <div className="text-slate-500">{m.relationship} • Age {m.ageYears} • Blood {m.bloodGroup || 'N/A'}</div>
                </div>
                {m.chronicConditions && <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded text-[10px] font-bold">{m.chronicConditions}</span>}
              </div>
            ))}
          </div>

          <form onSubmit={addMember} className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Member Full Name" className="p-2 bg-slate-50 border border-slate-200 rounded-xl col-span-2" />
            <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="p-2 bg-slate-50 border border-slate-200 rounded-xl">
              <option value="PARENT">Parent</option>
              <option value="SPOUSE">Spouse</option>
              <option value="CHILD">Child</option>
              <option value="DEPENDENT">Dependent</option>
            </select>
            <input value={ageYears} onChange={(e) => setAgeYears(e.target.value)} type="number" placeholder="Age" className="p-2 bg-slate-50 border border-slate-200 rounded-xl" />
            <input value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} placeholder="Blood Group" className="p-2 bg-slate-50 border border-slate-200 rounded-xl" />
            <button type="submit" className="p-2 bg-teal-600 text-white rounded-xl font-bold flex items-center justify-center gap-1">
              <UserPlus className="w-3.5 h-3.5" /> Add Dependent
            </button>
          </form>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            Consent-Based Caregiver Delegation
          </h2>
          <div className="space-y-2">
            {caregivers.map((c) => (
              <div key={c.id} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <strong className="text-slate-900">{c.caregiverName}</strong> ({c.caregiverEmail})
                  <div className="text-[10px] text-slate-500">Scope: {c.accessScope} • {c.status}</div>
                </div>
                {c.status === 'ACTIVE' && (
                  <button onClick={() => revokeCaregiver(c.id)} className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded-lg font-bold text-[11px]">
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={addCaregiver} className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <input required value={careName} onChange={(e) => setCareName(e.target.value)} placeholder="Caregiver Name" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl" />
            <input required type="email" value={careEmail} onChange={(e) => setCareEmail(e.target.value)} placeholder="Caregiver Email" className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl" />
            <button type="submit" className="w-full p-2.5 bg-medblue-700 text-white rounded-xl font-bold">Grant Caregiver Access</button>
          </form>
        </div>
      </div>
    </div>
  );
};
