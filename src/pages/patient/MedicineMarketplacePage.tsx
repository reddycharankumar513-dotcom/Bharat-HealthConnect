import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import {
  Pill,
  Search,
  ShoppingCart,
  Building2,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  X,
  ShieldAlert,
  MapPin,
  CreditCard,
} from 'lucide-react';

interface PharmacyInventoryOffer {
  id: string;
  pharmacyId: string;
  totalQuantity: number;
  reservedQuantity: number;
  availableQuantity?: number;
  unitPrice?: number;
  effectiveUnitPrice?: number;
  distanceKm?: number | null;
  status: string;
  pharmacy: {
    id: string;
    name: string;
    city: string;
    phone: string;
    rating?: number;
    deliveryAvailable: boolean;
    serviceRadiusKm?: number;
  };
}

interface MedicineCatalogItem {
  id: string;
  name: string;
  brandName?: string;
  genericName: string;
  category: string;
  dosageForm: string;
  strength?: string;
  unitPrice: number;
  requiresPrescription: boolean;
  inventories?: PharmacyInventoryOffer[];
}

interface PharmacySummary {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  rating: number;
  deliveryAvailable: boolean;
  distanceKm?: number | null;
  withinDeliveryRadius?: boolean;
}

interface CartItem {
  medicineId: string;
  medicineName: string;
  unitPrice: number;
  quantity: number;
  requiresPrescription: boolean;
  pharmacyId: string;
  pharmacyName: string;
}

export const MedicineMarketplacePage: React.FC = () => {
  const { showToast, isAuthenticated } = useApp();

  const [medicines, setMedicines] = useState<MedicineCatalogItem[]>([]);
  const [pharmacies, setPharmacies] = useState<PharmacySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filterPharmacyId, setFilterPharmacyId] = useState('ALL');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 17.4156, lng: 78.4347 });
  const [usingGps, setUsingGps] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [deliveryType, setDeliveryType] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [deliveryAddress, setDeliveryAddress] = useState('Plot 42, Jubilee Hills Road No. 36, Hyderabad');
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: string;
    invoiceId?: string;
    settlementNote?: string;
  } | null>(null);

  const categories = ['All', 'Antibiotic', 'Cardiovascular', 'Anti-Diabetic', 'Gastrointestinal', 'Analgesic & Antipyretic'];

  const fetchMarketplace = async (lat = coords.lat, lng = coords.lng) => {
    setLoading(true);
    try {
      const [phRes, medRes] = await Promise.all([
        api.get(`/marketplace/pharmacies?lat=${lat}&lng=${lng}`),
        api.get(`/marketplace/medicines?lat=${lat}&lng=${lng}`),
      ]);
      if (phRes.success && phRes.pharmacies) {
        setPharmacies(phRes.pharmacies);
      }
      if (medRes.success && medRes.medicines) {
        setMedicines(medRes.medicines);
      }
    } catch {
      showToast('Failed to load live pharmacy catalog.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMarketplace(coords.lat, coords.lng);
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation not supported in this browser. Using Hyderabad city center.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(next);
        setUsingGps(true);
        fetchMarketplace(next.lat, next.lng);
        showToast('Updated pharmacy distances using your GPS coordinates.', 'success');
      },
      () => {
        showToast('Location permission denied. Using Hyderabad reference coordinates.', 'info');
      }
    );
  };

  const addToCart = (med: MedicineCatalogItem, offer?: PharmacyInventoryOffer) => {
    const chosenOffer = offer || med.inventories?.find((i) => (i.availableQuantity ?? i.totalQuantity - i.reservedQuantity) > 0) || med.inventories?.[0];
    if (!chosenOffer) {
      showToast(`${med.name} is currently out of stock across verified pharmacies.`, 'error');
      return;
    }

    const avail = chosenOffer.availableQuantity ?? chosenOffer.totalQuantity - chosenOffer.reservedQuantity;
    if (avail <= 0) {
      showToast(`Out of stock at ${chosenOffer.pharmacy.name}. Select another pharmacy.`, 'error');
      return;
    }

    const existingPharmacyId = cart[0]?.pharmacyId;
    if (existingPharmacyId && existingPharmacyId !== chosenOffer.pharmacy.id) {
      showToast(
        `Cart is scoped to ${cart[0].pharmacyName}. Clear cart first to order from ${chosenOffer.pharmacy.name} (multi-pharmacy checkout splits separately).`,
        'warning'
      );
      return;
    }

    const price = chosenOffer.effectiveUnitPrice ?? (chosenOffer.unitPrice && chosenOffer.unitPrice > 0 ? chosenOffer.unitPrice : med.unitPrice);

    setCart((prev) => {
      const existing = prev.find((i) => i.medicineId === med.id);
      if (existing) {
        return prev.map((i) => (i.medicineId === med.id ? { ...i, quantity: Math.min(avail, i.quantity + 1) } : i));
      }
      return [
        ...prev,
        {
          medicineId: med.id,
          medicineName: med.name,
          unitPrice: price,
          quantity: 1,
          requiresPrescription: med.requiresPrescription,
          pharmacyId: chosenOffer.pharmacy.id,
          pharmacyName: chosenOffer.pharmacy.name,
        },
      ];
    });
    showToast(`Added ${med.name} from ${chosenOffer.pharmacy.name} (₹${price.toFixed(2)})`, 'success');
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.medicineId === id) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : item;
        }
        return item;
      })
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((i) => i.medicineId !== id));
  };

  const totalCartAmount = cart.reduce((acc, curr) => acc + curr.unitPrice * curr.quantity, 0);
  const hasPrescriptionItems = cart.some((i) => i.requiresPrescription);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (!isAuthenticated) {
      showToast('Please sign in as a Patient to place live pharmacy orders.', 'error');
      return;
    }

    if (hasPrescriptionItems && !prescriptionFile) {
      showToast('Prescription upload is required for Schedule H / Rx medications', 'error');
      return;
    }

    setOrderSubmitting(true);
    try {
      const res = await api.post('/marketplace/orders', {
        pharmacyId: cart[0].pharmacyId,
        items: cart.map((i) => ({ medicineId: i.medicineId, quantity: i.quantity })),
        deliveryType,
        deliveryAddress,
        prescriptionUrl: prescriptionFile ? `rx-verified://${encodeURIComponent(prescriptionFile.name)}` : null,
      });

      if (res.success && res.order) {
        setCreatedOrder({
          orderNumber: res.order.orderNumber,
          invoiceId: res.invoice?.id,
          settlementNote: res.settlementNote,
        });
        setCart([]);
        fetchMarketplace(coords.lat, coords.lng);
        showToast(`Order ${res.order.orderNumber} placed & stock reserved!`, 'success');
      } else {
        showToast(res.message || 'Unable to place medicine order', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to place medicine order', 'error');
    } finally {
      setOrderSubmitting(false);
    }
  };

  const filteredMedicines = medicines.filter((med) => {
    const matchesSearch =
      med.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      med.genericName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      med.category.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || med.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const matchesPharmacy =
      filterPharmacyId === 'ALL' || Boolean(med.inventories?.some((inv) => inv.pharmacy.id === filterPharmacyId));
    return matchesSearch && matchesCategory && matchesPharmacy;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Pill className="w-6 h-6 text-teal-600" />
            Bharat Medicine Marketplace & Pharmacy Network
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Compare live verified pharmacy prices, distances, and atomic batch stock across registered pharmacies
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={detectLocation}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <MapPin className="w-3.5 h-3.5 text-teal-600" />
            <span>{usingGps ? 'GPS Active' : 'Use My Location'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="relative px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-2 transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>My Cart</span>
            {cart.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center text-[10px] font-bold">
                {cart.reduce((a, b) => a + b.quantity, 0)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by brand name (Augmentin, Telma) or generic salt..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>

        <div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-teal-500"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Medical Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={filterPharmacyId}
            onChange={(e) => setFilterPharmacyId(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-teal-500"
          >
            <option value="ALL">All Verified Pharmacies ({pharmacies.length})</option>
            {pharmacies.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name} {ph.distanceKm != null ? `(${ph.distanceKm} km)` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="text-center py-8 text-xs font-semibold text-slate-500">Loading verified pharmacy prices & stock...</div>
      )}

      {/* Medicines Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMedicines.map((med) => {
          const offers = (med.inventories || []).filter((inv) => filterPharmacyId === 'ALL' || inv.pharmacy.id === filterPharmacyId);
          return (
            <div
              key={med.id}
              className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card hover:shadow-lg transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <span className="px-2.5 py-0.5 bg-teal-50 text-teal-800 text-[10px] font-bold rounded-lg uppercase">
                    {med.category}
                  </span>
                  {med.requiresPrescription ? (
                    <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded-lg uppercase">
                      Prescription (Rx)
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold rounded-lg uppercase">
                      OTC Available
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{med.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{med.genericName}</p>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    {med.dosageForm} • {med.strength || 'Standard Dosage'}
                  </span>
                </div>

                {/* Pharmacy-wise Price & Distance Comparison */}
                <div className="space-y-2 pt-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Compare Pharmacies ({offers.length})
                  </span>
                  {offers.length === 0 ? (
                    <div className="p-2.5 bg-slate-50 rounded-xl text-[11px] text-slate-400">
                      Currently unstocked in filtered pharmacies (MRP ₹{med.unitPrice.toFixed(2)})
                    </div>
                  ) : (
                    offers.map((offer) => {
                      const avail = offer.availableQuantity ?? Math.max(0, offer.totalQuantity - offer.reservedQuantity);
                      const price = offer.effectiveUnitPrice ?? (offer.unitPrice && offer.unitPrice > 0 ? offer.unitPrice : med.unitPrice);
                      return (
                        <div
                          key={offer.id}
                          className="p-2.5 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span className="text-xs font-bold text-slate-800 truncate">{offer.pharmacy.name}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span>{avail} avail</span>
                              {offer.distanceKm != null && <span>• {offer.distanceKm} km away</span>}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-sm font-black text-teal-700">₹{price.toFixed(2)}</span>
                            <button
                              type="button"
                              disabled={avail <= 0}
                              onClick={() => addToCart(med, offer)}
                              className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-xl text-[11px] font-bold transition-colors"
                            >
                              {avail > 0 ? 'Add' : 'Empty'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Cart & Checkout Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 bg-gradient-to-r from-teal-700 to-medblue-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-5 h-5 text-teal-300" />
                <h3 className="text-base font-bold">
                  Medicine Cart {cart[0] ? `— ${cart[0].pharmacyName}` : ''}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsCartOpen(false);
                  setCreatedOrder(null);
                }}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {createdOrder ? (
                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-3xl text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h4 className="text-base font-bold text-slate-900">Order Placed & Stock Reserved!</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Order Reference: <strong>{createdOrder.orderNumber}</strong>. Inventory has been atomically reserved and a linked pharmacy invoice generated.
                  </p>
                  {createdOrder.settlementNote && (
                    <p className="text-[10px] text-slate-500 bg-white p-2 rounded-xl border border-emerald-100">
                      Settlement Mode: {createdOrder.settlementNote}
                    </p>
                  )}
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <Link
                      to="/patient/payments"
                      className="px-4 py-2 bg-medblue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pay Online via Razorpay</span>
                    </Link>
                    <Link
                      to="/patient/orders"
                      className="px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold"
                    >
                      Track Order
                    </Link>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <Pill className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Your cart is currently empty</p>
                  <p className="text-xs text-slate-400">Select a pharmacy offer from any medicine card to start an order</p>
                </div>
              ) : (
                <form onSubmit={handleCheckout} className="space-y-4">
                  <div className="space-y-2 divide-y divide-slate-100">
                    {cart.map((item) => (
                      <div key={item.medicineId} className="pt-2 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-slate-900">{item.medicineName}</div>
                          <div className="text-[10px] text-teal-700 font-bold">₹{item.unitPrice.toFixed(2)} each</div>
                          {item.requiresPrescription && (
                            <span className="text-[9px] text-rose-600 font-bold uppercase">Prescription Required</span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.medicineId, -1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-bold w-6 text-center">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.medicineId, 1)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.medicineId)}
                            className="p-1 text-slate-400 hover:text-rose-600 ml-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Fulfillment Method</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryType('DELIVERY')}
                        className={`p-2 rounded-xl text-xs font-bold border transition-all ${
                          deliveryType === 'DELIVERY' ? 'bg-teal-600 text-white border-teal-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Home Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryType('PICKUP')}
                        className={`p-2 rounded-xl text-xs font-bold border transition-all ${
                          deliveryType === 'PICKUP' ? 'bg-teal-600 text-white border-teal-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Self Pickup at Pharmacy
                      </button>
                    </div>

                    {deliveryType === 'DELIVERY' && (
                      <div className="pt-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Delivery Address</label>
                        <input
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    )}
                  </div>

                  {hasPrescriptionItems && (
                    <div className="p-3.5 bg-rose-50/60 border border-rose-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                        <span>Prescription Upload Mandatory (Schedule H)</span>
                      </div>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => setPrescriptionFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-slate-600"
                      />
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Order Total</span>
                      <span className="text-lg font-black text-slate-900">₹{totalCartAmount.toFixed(2)}</span>
                    </div>

                    <button
                      type="submit"
                      disabled={orderSubmitting}
                      className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md"
                    >
                      {orderSubmitting ? 'Reserving Stock...' : 'Reserve & Place Order'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
