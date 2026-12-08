import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { PackageCheck, CheckCircle2 } from 'lucide-react';

export const EquipmentRentalPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [catalog, setCatalog] = useState<any[]>([]);
  const [rentals, setRentals] = useState<any[]>([]);
  const [days, setDays] = useState(7);
  const [address, setAddress] = useState('Plot 42, Jubilee Hills, Hyderabad');

  const load = async () => {
    const [cRes, rRes]: any[] = await Promise.all([
      api.get('/rentals/catalog'),
      isAuthenticated ? api.get('/rentals') : Promise.resolve({ rentals: [] }),
    ]);
    if (cRes.success) setCatalog(cRes.catalog || []);
    if (rRes.success) setRentals(rRes.rentals || []);
  };

  useEffect(() => {
    load();
  }, [isAuthenticated]);

  const handleRent = async (item: any) => {
    const res = await api.post('/rentals', {
      equipmentName: item.name,
      category: item.category,
      dailyRateINR: item.dailyRateINR,
      depositINR: item.depositINR,
      daysRequested: days,
      deliveryAddress: address,
    });
    if (res.success) {
      showToast(`Rental ${res.rental?.rentalRef} requested! Invoice added to Payments.`, 'success');
      load();
    } else {
      showToast(res.message || 'Sign in as Patient to rent equipment', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <PackageCheck className="w-6 h-6 text-teal-600" />
          Home Medical Equipment Rentals
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Oxygen concentrators, ICU hospital beds, wheelchairs & patient monitors delivered home with transparent daily rates
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Rental Duration (Days)</label>
          <input type="number" min={1} max={90} value={days} onChange={(e) => setDays(parseInt(e.target.value, 10) || 7)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Home Delivery Address</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((item) => (
          <div key={item.category} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card flex flex-col justify-between space-y-3">
            <div>
              <span className="px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-600">{item.category}</span>
              <h3 className="text-sm font-bold text-slate-900 mt-2">{item.name}</h3>
              <p className="text-xs text-slate-500 mt-1">Refundable Deposit: ₹{item.depositINR.toLocaleString('en-IN')}</p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div>
                <span className="text-[10px] text-slate-400 block">{days} Days Total</span>
                <strong className="text-base font-black text-teal-700">₹{(item.dailyRateINR * days).toLocaleString('en-IN')}</strong>
              </div>
              <button onClick={() => handleRent(item)} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold">
                Rent Now
              </button>
            </div>
          </div>
        ))}
      </div>

      {rentals.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Active & Requested Rentals</h2>
          {rentals.map((r) => (
            <div key={r.id} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-mono font-bold text-slate-900">{r.rentalRef} — {r.equipmentName}</div>
                <div className="text-slate-500">{r.daysRequested} days • ₹{r.totalAmount} • {r.deliveryAddress}</div>
              </div>
              <span className="px-2.5 py-1 bg-teal-50 text-teal-700 font-bold rounded-lg flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
