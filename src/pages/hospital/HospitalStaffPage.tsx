import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Users, Stethoscope, Search, CheckCircle2, Clock } from 'lucide-react';

export const HospitalStaffPage: React.FC = () => {
  const { showToast } = useApp();
  const [staff, setStaff] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const loadRoster = async () => {
    const res = await api.get('/hospital/staff');
    if (res.success) {
      setStaff(res.staff || []);
      setDoctors(res.doctors || []);
      setAttendance(res.attendance || []);
    }
  };

  useEffect(() => {
    loadRoster();
  }, []);

  const handleLogAttendance = async (staffName: string, role: string, department: string, shift: string) => {
    const res = await api.post('/hospital/attendance', {
      staffName,
      role,
      department,
      shift,
      status: 'ON_DUTY'
    });
    if (res.success) {
      showToast(`Attendance marked ON_DUTY for ${staffName}`, 'success');
      loadRoster();
    }
  };

  const combined = [
    ...doctors.map(d => ({
      id: d.id,
      name: d.user?.fullName || 'Doctor',
      role: `Consultant (${d.specialty})`,
      department: d.specialty,
      shift: d.availableDays,
      phone: d.user?.phone || ''
    })),
    ...staff.map(s => ({
      id: s.id,
      name: s.user?.fullName || 'Staff',
      role: s.designation,
      department: s.department,
      shift: s.shift,
      phone: s.user?.phone || ''
    }))
  ].filter(m =>
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-teal-600" />
          Doctors, Nursing & Staff Shift Roster
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Live clinician roster, shift assignments, and hospital staff attendance tracking
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search staff or department..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {combined.map(member => (
          <div key={member.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-card flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-teal-600" />
                <span className="font-bold text-sm text-slate-900">{member.name}</span>
              </div>
              <p className="text-xs text-slate-600">{member.role} &bull; {member.department}</p>
              <p className="text-[11px] text-slate-400">Shift: {member.shift} &bull; {member.phone}</p>
            </div>
            <button
              onClick={() => handleLogAttendance(member.name, member.role, member.department, member.shift)}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] rounded-xl shrink-0 flex items-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark On-Duty</span>
            </button>
          </div>
        ))}
      </div>

      {/* Attendance Log */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Clock className="w-4 h-4 text-teal-600" />
          <span>Recent Duty Check-Ins ({attendance.length})</span>
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {attendance.slice(0, 10).map(a => (
            <div key={a.id} className="py-2 flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-800">{a.staffName}</span>
                <span className="ml-2 text-slate-500">{a.department} &bull; {a.shift}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">{a.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
