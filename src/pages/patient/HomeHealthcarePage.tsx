import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { HeartHandshake, Calendar, Home, CheckCircle2 } from 'lucide-react';

export const HomeHealthcarePage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [offerings, setOfferings] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [selectedOffering, setSelectedOffering] = useState<any | null>(null);
  const [date, setDate] = useState(() => new Date(Date.now() + 86400_000).toISOString().split('T')[0]);
  const [time, setTime] = useState('09:00 AM');
  const [address, setAddress] = useState('Plot 42, Jubilee Hills, Hyderabad');

  const load = async () => {
    const [oRes, bRes]: any[] = await Promise.all([
      api.get('/home-care/offerings'),
      isAuthenticated ? api.get('/home-care/bookings') : Promise.resolve({ bookings: [] }),
    ]);
    if (oRes.success) setOfferings(oRes.offerings || []);
    if (bRes.success) setBookings(bRes.bookings || []);
  };

  useEffect(() => {
    load();
  }, [isAuthenticated]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffering) return;
    const res = await api.post('/home-care/bookings', {
      offeringId: selectedOffering.id,
      scheduledDate: date,
      scheduledTime: time,
      address,
    });
    if (res.success) {
      showToast('Home visit booked & invoice added to Payments!', 'success');
      setSelectedOffering(null);
      load();
    } else {
      showToast(res.message || 'Please sign in as Patient to book', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <HeartHandshake className="w-6 h-6 text-teal-600" />
          Home Healthcare, Nursing & Physiotherapy
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Book certified ICU nurses, post-surgery wound care, and elderly doctor visits at home
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {offerings.map((o) => (
          <div key={o.id} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card flex flex-col justify-between space-y-3">
            <div>
              <span className="px-2.5 py-0.5 bg-teal-50 text-teal-800 rounded-lg text-[10px] font-bold uppercase">{o.category.replace(/_/g, ' ')}</span>
              <h3 className="text-base font-bold text-slate-900 mt-2">{o.title}</h3>
              <p className="text-xs text-slate-500">{o.providerOrg} • {o.city}</p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <strong className="text-lg font-black text-teal-700">₹{o.pricePerVisitINR}/visit</strong>
              <button onClick={() => setSelectedOffering(o)} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold">
                Schedule Visit
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedOffering && (
        <form onSubmit={handleBook} className="bg-white rounded-3xl border-2 border-teal-500 p-6 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Confirm Visit: {selectedOffering.title}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input value={time} onChange={(e) => setTime(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input value={address} onChange={(e) => setAddress(e.target.value)} required placeholder="Home address" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold">Confirm Booking (₹{selectedOffering.pricePerVisitINR})</button>
            <button type="button" onClick={() => setSelectedOffering(null)} className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold">Cancel</button>
          </div>
        </form>
      )}

      {bookings.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">My Home Care Bookings</h2>
          {bookings.map((b) => (
            <div key={b.id} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-slate-900"><Home className="w-3.5 h-3.5 inline mr-1 text-teal-600" />{b.offeringTitle}</div>
                <div className="text-slate-500"><Calendar className="w-3 h-3 inline mr-1" />{b.scheduledDate} at {b.scheduledTime} • {b.address}</div>
              </div>
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-lg flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {b.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
