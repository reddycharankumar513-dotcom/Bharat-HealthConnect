import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Clock, Calendar, Save, Plus, Trash2 } from 'lucide-react';

export const DoctorAvailabilityPage: React.FC = () => {
  const { showToast } = useApp();
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [slots, setSlots] = useState<string[]>(['09:30 AM', '10:30 AM', '11:30 AM', '02:30 PM', '04:00 PM']);
  const [newSlot, setNewSlot] = useState('');
  const [doctorName, setDoctorName] = useState('Doctor OPD Schedule');

  useEffect(() => {
    api.get('/appointments/doctors/me').then(res => {
      if (res.success && res.doctor) {
        setDoctorName(`${res.doctor.user?.fullName} • ${res.doctor.hospital?.name || 'Hospital'}`);
        if (res.doctor.availableDays) {
          setSelectedDays(res.doctor.availableDays.split(',').map((s: string) => s.trim()).filter(Boolean));
        }
        if (res.doctor.availableSlots) {
          setSlots(res.doctor.availableSlots.split(',').map((s: string) => s.trim()).filter(Boolean));
        }
      }
    });
  }, []);

  const toggleDay = (d: string) => {
    setSelectedDays(prev => (prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]));
  };

  const handleAddSlot = () => {
    if (!newSlot.trim()) return;
    if (!slots.includes(newSlot.trim())) {
      setSlots(prev => [...prev, newSlot.trim()]);
      setNewSlot('');
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.patch('/appointments/doctors/availability', {
      availableDays: selectedDays,
      availableSlots: slots
    });
    if (res.success) {
      showToast('OPD slot availability saved to database!', 'success');
    } else {
      showToast(res.message || 'Sign in as Doctor to persist availability changes.', 'warning');
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Clock className="w-6 h-6 text-teal-600" />
          OPD Slot & Availability Management
        </h1>
        <p className="text-xs text-slate-500 mt-1">{doctorName}</p>
      </div>

      <form onSubmit={handleSaveSchedule} className="space-y-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal-600" />
            Weekly OPD Working Days
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
            {days.map(day => {
              const active = selectedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`p-3 rounded-2xl border text-center transition-all ${
                    active ? 'bg-teal-50 border-teal-500 text-teal-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <span className="block text-xs">{day}</span>
                  <span className="text-[10px] block mt-1">{active ? 'Open' : 'Off'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-base font-bold text-slate-900">Consultation Time Slots</h2>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. 05:30 PM"
                value={newSlot}
                onChange={e => setNewSlot(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
              <button type="button" onClick={handleAddSlot} className="px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {slots.map(slot => (
              <div key={slot} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-2">
                <span>{slot}</span>
                <button type="button" onClick={() => setSlots(prev => prev.filter(s => s !== slot))} className="text-slate-400 hover:text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" className="px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-2">
          <Save className="w-4 h-4" />
          <span>Save Schedule</span>
        </button>
      </form>
    </div>
  );
};
