import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  UserRole,
  AuthSessionUser,
  BACKEND_TO_FRONTEND_ROLE,
  Language,
  PatientProfile,
  Appointment,
  AppointmentStatus,
  Medicine,
  PurchaseOrder,
  PurchaseOrderStatus,
  DiagnosticBooking,
  SampleStatus,
  NotificationItem,
  VerificationRequest
} from '../types';
import { api } from '../services/api';
import { initialAppointments } from '../data/mockAppointments';
import { mockPatientProfile } from '../data/mockRecords';
import { initialMedicines, initialPurchaseOrders, mockSuppliers } from '../data/mockMedicines';
import { initialDiagnosticBookings } from '../data/mockLabTests';
import { initialNotifications } from '../data/mockNotifications';
import { mockVerificationRequests } from '../data/mockAdmin';

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

interface AppContextType {
  currentRole: UserRole;
  setRole: (role: UserRole) => void;
  authUser: AuthSessionUser | null;
  isAuthenticated: boolean;
  permissions: string[];
  setAuthSession: (user: AuthSessionUser, permissions?: string[]) => void;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  
  // Patient Profile
  patientProfile: PatientProfile;
  updatePatientProfile: (updated: Partial<PatientProfile>) => void;
  
  // Appointments
  appointments: Appointment[];
  bookAppointment: (data: Omit<Appointment, 'id' | 'bookedAt' | 'status' | 'paymentStatus'>) => { success: boolean; message: string; appointment?: Appointment };
  rescheduleAppointment: (appointmentId: string, newDate: string, newTimeSlot: string) => { success: boolean; message: string };
  cancelAppointment: (appointmentId: string, reason?: string) => void;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus, notes?: string) => void;
  
  // Pharmacy
  medicines: Medicine[];
  purchaseOrders: PurchaseOrder[];
  adjustStock: (medicineId: string, newQuantity: number) => void;
  createPurchaseOrder: (medicineId: string, quantity: number, supplierId: string, notes?: string) => { success: boolean; message: string; order?: PurchaseOrder };
  updatePOStatus: (orderId: string, status: PurchaseOrderStatus) => void;
  receiveGoods: (orderId: string) => void;
  
  // Diagnostics
  diagnosticBookings: DiagnosticBooking[];
  createLabBooking: (testId: string, testName: string, priceINR: number, collectionType: 'Home Collection' | 'Lab Visit', scheduledDate: string, scheduledTime: string) => void;
  updateSampleStatus: (bookingId: string, status: SampleStatus, technicianName?: string) => void;
  uploadReport: (bookingId: string, reportUrl: string, verifiedBy: string) => void;
  
  // Notifications
  notifications: NotificationItem[];
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  addNotification: (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => void;
  
  // Central Admin
  verificationRequests: VerificationRequest[];
  updateVerificationStatus: (id: string, status: 'Verified' | 'Rejected') => void;
  
  // Toast notifications
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  removeToast: (id: string) => void;

  // AI Assistant Modal
  isAiModalOpen: boolean;
  setIsAiModalOpen: (open: boolean) => void;

  // Unified Design System Controls: Dark Mode, Reduced Motion & Global Search
  darkMode: boolean;
  toggleDarkMode: () => void;
  reducedMotion: boolean;
  toggleReducedMotion: () => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  userRoles: string[];
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Role & Authenticated Session
  const [currentRole, setRoleState] = useState<UserRole>(() => {
    return (localStorage.getItem('bhc_current_role') as UserRole) || 'patient';
  });

  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(() => {
    try {
      const saved = localStorage.getItem('bhc_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [permissions, setPermissions] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('bhc_permissions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const isAuthenticated = Boolean(authUser && localStorage.getItem('bhc_auth_token'));

  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('bhc_dark_mode') === '1');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    const saved = localStorage.getItem('bhc_reduce_motion');
    if (saved !== null) return saved === '1';
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('bhc_dark_mode', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion);
    localStorage.setItem('bhc_reduce_motion', reducedMotion ? '1' : '0');
  }, [reducedMotion]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);
  const toggleReducedMotion = () => setReducedMotion((prev) => !prev);

  const userRoles: string[] = Array.from(
    new Set(
      [authUser?.role, ...((authUser as any)?.additionalRoles || [])].filter((r): r is string => Boolean(r))
    )
  );

  const setAuthSession = (user: AuthSessionUser, perms: string[] = []) => {
    setAuthUser(user);
    setPermissions(perms);
    localStorage.setItem('bhc_user', JSON.stringify(user));
    localStorage.setItem('bhc_permissions', JSON.stringify(perms));
    const mappedRole = BACKEND_TO_FRONTEND_ROLE[user.role] || 'patient';
    setRoleState(mappedRole);
    localStorage.setItem('bhc_current_role', mappedRole);
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('bhc_auth_token')) {
        await api.post('/auth/logout', {});
      }
    } catch {
      // Ignore network errors during logout cleanup
    }
    localStorage.removeItem('bhc_auth_token');
    localStorage.removeItem('bhc_user');
    localStorage.removeItem('bhc_permissions');
    setAuthUser(null);
    setPermissions([]);
    setRoleState('patient');
    localStorage.setItem('bhc_current_role', 'patient');
    showToast('Signed out securely', 'info');
  };

  const hasPermission = (permission: string) => permissions.includes(permission);

  useEffect(() => {
    const token = localStorage.getItem('bhc_auth_token');
    if (!token) return;
    api.get('/auth/me').then(res => {
      if (res.success && res.user) {
        setAuthSession(res.user, res.permissions || []);
      } else if (res.message && (res.message.includes('Invalid') || res.message.includes('revoked') || res.message.includes('Authentication'))) {
        localStorage.removeItem('bhc_auth_token');
        localStorage.removeItem('bhc_user');
        localStorage.removeItem('bhc_permissions');
        setAuthUser(null);
        setPermissions([]);
      }
    });
  }, []);

  const setRole = (role: UserRole) => {
    setRoleState(role);
    localStorage.setItem('bhc_current_role', role);
    showToast(`Switched view to ${role.replace('_', ' ').toUpperCase()} portal`, 'info');
  };

  // Language
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('bhc_language') as Language) || 'en';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('bhc_language', lang);
    const langNames: Record<Language, string> = {
      en: 'English',
      hi: 'हिन्दी',
      te: 'తెలుగు',
      ta: 'தமிழ்',
      kn: 'ಕನ್ನಡ'
    };
    showToast(`Language set to ${langNames[lang]}`, 'info');
  };

  // Patient Profile
  const [patientProfile, setPatientProfile] = useState<PatientProfile>(() => {
    const saved = localStorage.getItem('bhc_patient_profile');
    return saved ? JSON.parse(saved) : mockPatientProfile;
  });

  const updatePatientProfile = (updated: Partial<PatientProfile>) => {
    setPatientProfile(prev => {
      const next = { ...prev, ...updated };
      localStorage.setItem('bhc_patient_profile', JSON.stringify(next));
      return next;
    });
    showToast('Profile updated successfully', 'success');
  };

  // Appointments
  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    const saved = localStorage.getItem('bhc_appointments');
    return saved ? JSON.parse(saved) : initialAppointments;
  });

  useEffect(() => {
    localStorage.setItem('bhc_appointments', JSON.stringify(appointments));
  }, [appointments]);

  // Medicines & Pharmacy
  const [medicines, setMedicines] = useState<Medicine[]>(() => {
    const saved = localStorage.getItem('bhc_medicines');
    return saved ? JSON.parse(saved) : initialMedicines;
  });

  useEffect(() => {
    localStorage.setItem('bhc_medicines', JSON.stringify(medicines));
  }, [medicines]);

  // Purchase Orders
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => {
    const saved = localStorage.getItem('bhc_purchase_orders');
    return saved ? JSON.parse(saved) : initialPurchaseOrders;
  });

  useEffect(() => {
    localStorage.setItem('bhc_purchase_orders', JSON.stringify(purchaseOrders));
  }, [purchaseOrders]);

  // Diagnostics
  const [diagnosticBookings, setDiagnosticBookings] = useState<DiagnosticBooking[]>(() => {
    const saved = localStorage.getItem('bhc_diagnostic_bookings');
    return saved ? JSON.parse(saved) : initialDiagnosticBookings;
  });

  useEffect(() => {
    localStorage.setItem('bhc_diagnostic_bookings', JSON.stringify(diagnosticBookings));
  }, [diagnosticBookings]);

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    const saved = localStorage.getItem('bhc_notifications');
    return saved ? JSON.parse(saved) : initialNotifications;
  });

  useEffect(() => {
    localStorage.setItem('bhc_notifications', JSON.stringify(notifications));
  }, [notifications]);

  // Verifications
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>(() => {
    const saved = localStorage.getItem('bhc_verifications');
    return saved ? JSON.parse(saved) : mockVerificationRequests;
  });

  useEffect(() => {
    localStorage.setItem('bhc_verifications', JSON.stringify(verificationRequests));
  }, [verificationRequests]);

  // Toasts
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // AI Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  // Appointment Actions
  const bookAppointment = (data: Omit<Appointment, 'id' | 'bookedAt' | 'status' | 'paymentStatus'>) => {
    // Check for duplicate booking
    const duplicate = appointments.find(
      apt => apt.doctorId === data.doctorId && 
             apt.date === data.date && 
             apt.timeSlot === data.timeSlot &&
             apt.status !== 'Cancelled'
    );

    if (duplicate) {
      showToast(`Slot ${data.timeSlot} on ${data.date} is already booked. Please choose another time.`, 'error');
      return { success: false, message: 'Time slot conflict' };
    }

    const newApt: Appointment = {
      ...data,
      id: 'apt-' + Date.now(),
      status: 'Scheduled',
      paymentStatus: 'Paid',
      bookedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    };

    setAppointments(prev => [newApt, ...prev]);

    // Send notification
    addNotification({
      title: 'Appointment Confirmed',
      message: `Your appointment with ${data.doctorName} at ${data.hospitalName} on ${data.date} at ${data.timeSlot} is confirmed.`,
      category: 'appointment',
      targetRole: 'patient',
      actionUrl: '/patient/appointments',
    });

    showToast(`Appointment booked successfully with ${data.doctorName}!`, 'success');
    return { success: true, message: 'Booked successfully', appointment: newApt };
  };

  const rescheduleAppointment = (appointmentId: string, newDate: string, newTimeSlot: string) => {
    const target = appointments.find(a => a.id === appointmentId);
    if (!target) return { success: false, message: 'Appointment not found' };

    // Check slot availability for that doctor
    const conflict = appointments.find(
      a => a.id !== appointmentId && 
           a.doctorId === target.doctorId && 
           a.date === newDate && 
           a.timeSlot === newTimeSlot &&
           a.status !== 'Cancelled'
    );

    if (conflict) {
      showToast(`Selected slot ${newTimeSlot} on ${newDate} is unavailable. Please pick another.`, 'error');
      return { success: false, message: 'Slot unavailable' };
    }

    // Reserve new slot in demo state before releasing old slot
    setAppointments(prev => prev.map(apt => {
      if (apt.id === appointmentId) {
        return {
          ...apt,
          date: newDate,
          timeSlot: newTimeSlot,
          status: 'Rescheduled'
        };
      }
      return apt;
    }));

    addNotification({
      title: 'Appointment Rescheduled',
      message: `Your appointment with ${target.doctorName} has been moved to ${newDate} at ${newTimeSlot}.`,
      category: 'appointment',
      targetRole: 'patient',
      actionUrl: '/patient/appointments'
    });

    showToast(`Appointment rescheduled to ${newDate} at ${newTimeSlot}`, 'success');
    return { success: true, message: 'Appointment rescheduled' };
  };

  const cancelAppointment = (appointmentId: string, reason?: string) => {
    setAppointments(prev => prev.map(apt => {
      if (apt.id === appointmentId) {
        return {
          ...apt,
          status: 'Cancelled',
          paymentStatus: 'Refunded',
          consultationNotes: reason ? `Cancelled by patient: ${reason}` : apt.consultationNotes
        };
      }
      return apt;
    }));

    showToast('Appointment cancelled and refund initiated', 'info');
  };

  const updateAppointmentStatus = (appointmentId: string, status: AppointmentStatus, notes?: string) => {
    setAppointments(prev => prev.map(apt => {
      if (apt.id === appointmentId) {
        return {
          ...apt,
          status,
          consultationNotes: notes ? (apt.consultationNotes ? `${apt.consultationNotes}\n${notes}` : notes) : apt.consultationNotes
        };
      }
      return apt;
    }));
    showToast(`Appointment status updated to ${status}`, 'success');
  };

  // Pharmacy Stock Adjustment
  const adjustStock = (medicineId: string, newQuantity: number) => {
    setMedicines(prev => prev.map(med => {
      if (med.id === medicineId) {
        const status = newQuantity <= 0 ? 'Out of Stock' : (newQuantity <= med.minThreshold ? 'Low Stock' : 'In Stock');
        return {
          ...med,
          quantity: newQuantity,
          status
        };
      }
      return med;
    }));
    showToast('Stock quantity updated in demo inventory', 'success');
  };

  // Pharmacy PO Creation with duplicate prevention for unresolved orders
  const createPurchaseOrder = (medicineId: string, quantity: number, supplierId: string, notes?: string) => {
    const med = medicines.find(m => m.id === medicineId);
    if (!med) return { success: false, message: 'Medicine not found' };

    const supplier = mockSuppliers.find(s => s.id === supplierId) || mockSuppliers[0];

    // Prevent duplicate unresolved orders for same medicine
    const unresolved = purchaseOrders.find(
      po => po.medicineId === medicineId && 
            ['Pending Approval', 'Approved', 'Ordered', 'Dispatched'].includes(po.status)
    );

    if (unresolved) {
      showToast(`An active purchase order (${unresolved.poNumber}) already exists for ${med.name}.`, 'warning');
      return { success: false, message: 'Duplicate active order exists' };
    }

    const newPO: PurchaseOrder = {
      id: 'po-' + Date.now(),
      poNumber: `PO-BHC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      medicineId,
      medicineName: med.name,
      supplierId: supplier.id,
      supplierName: supplier.name,
      quantity,
      unitPrice: Math.round(med.unitPrice * 0.85),
      totalAmount: Math.round(med.unitPrice * 0.85 * quantity),
      status: 'Pending Approval',
      createdAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      estimatedDelivery: new Date(Date.now() + supplier.leadTimeDays * 86400000).toISOString().split('T')[0],
      notes: notes || 'Procurement replenishment order'
    };

    setPurchaseOrders(prev => [newPO, ...prev]);

    addNotification({
      title: 'New Purchase Order Created',
      message: `${newPO.poNumber} created for ${quantity} units of ${med.name}. Awaiting review.`,
      category: 'pharmacy',
      targetRole: 'pharmacy',
      actionUrl: '/pharmacy/orders'
    });

    showToast(`Purchase Order ${newPO.poNumber} created successfully!`, 'success');
    return { success: true, message: 'Order created', order: newPO };
  };

  const updatePOStatus = (orderId: string, status: PurchaseOrderStatus) => {
    setPurchaseOrders(prev => prev.map(po => {
      if (po.id === orderId) {
        return {
          ...po,
          status,
          approvedBy: status === 'Approved' ? 'Pharmacist V. Satyanarayana' : po.approvedBy
        };
      }
      return po;
    }));
    showToast(`Purchase order status updated to: ${status}`, 'info');
  };

  // Goods Received Action: Updates medicine stock only when goods received is confirmed
  const receiveGoods = (orderId: string) => {
    const order = purchaseOrders.find(po => po.id === orderId);
    if (!order) return;

    // Mark PO as Delivered
    setPurchaseOrders(prev => prev.map(po => {
      if (po.id === orderId) {
        return {
          ...po,
          status: 'Delivered',
          receivedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
        };
      }
      return po;
    }));

    // Update Medicine inventory
    setMedicines(prev => prev.map(med => {
      if (med.id === order.medicineId) {
        const newQty = med.quantity + order.quantity;
        return {
          ...med,
          quantity: newQty,
          status: newQty > med.minThreshold ? 'In Stock' : 'Low Stock'
        };
      }
      return med;
    }));

    addNotification({
      title: 'Goods Received & Stock Restocked',
      message: `${order.quantity} units of ${order.medicineName} received from ${order.supplierName}. Inventory replenished.`,
      category: 'pharmacy',
      targetRole: 'pharmacy',
      actionUrl: '/pharmacy/inventory'
    });

    showToast(`Goods received for ${order.poNumber}. ${order.quantity} units added to inventory!`, 'success');
  };

  // Diagnostics actions
  const createLabBooking = (
    testId: string, 
    testName: string, 
    priceINR: number, 
    collectionType: 'Home Collection' | 'Lab Visit', 
    scheduledDate: string, 
    scheduledTime: string
  ) => {
    const newBooking: DiagnosticBooking = {
      id: 'diag-book-' + Date.now(),
      bookingRef: `BHC-LAB-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      patientId: patientProfile.id,
      patientName: patientProfile.name,
      patientPhone: patientProfile.phone,
      testId,
      testName,
      priceINR,
      collectionType,
      scheduledDate,
      scheduledTime,
      status: 'Order Placed',
      isDemo: true
    };

    setDiagnosticBookings(prev => [newBooking, ...prev]);

    addNotification({
      title: 'Diagnostic Test Booked',
      message: `${testName} booked for ${scheduledDate} (${collectionType}). Ref: ${newBooking.bookingRef}`,
      category: 'diagnostic',
      targetRole: 'patient',
      actionUrl: '/laboratory/samples'
    });

    showToast(`Test ${testName} booked successfully! Ref: ${newBooking.bookingRef}`, 'success');
  };

  const updateSampleStatus = (bookingId: string, status: SampleStatus, technicianName?: string) => {
    setDiagnosticBookings(prev => prev.map(b => {
      if (b.id === bookingId) {
        return {
          ...b,
          status,
          technicianName: technicianName || b.technicianName,
          sampleBarcode: b.sampleBarcode || `BAR-${Math.floor(100000 + Math.random() * 900000)}`
        };
      }
      return b;
    }));
    showToast(`Sample status updated: ${status}`, 'info');
  };

  const uploadReport = (bookingId: string, reportUrl: string, verifiedBy: string) => {
    setDiagnosticBookings(prev => prev.map(b => {
      if (b.id === bookingId) {
        return {
          ...b,
          status: 'Delivered to Patient',
          reportUrl,
          verifiedBy,
          verifiedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
        };
      }
      return b;
    }));

    addNotification({
      title: 'Lab Report Verified & Delivered',
      message: `Diagnostic report for sample ${bookingId} has been verified by ${verifiedBy} and sent to the patient.`,
      category: 'diagnostic',
      targetRole: 'patient',
      actionUrl: '/patient/records'
    });

    showToast('Mock diagnostic report verified and delivered to patient!', 'success');
  };

  // Notifications actions
  const markAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    showToast('All notifications marked as read', 'info');
  };

  const addNotification = (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => {
    const newNotif: NotificationItem = {
      ...item,
      id: 'notif-' + Date.now(),
      timestamp: 'Just now',
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  // Central Admin Verification Action
  const updateVerificationStatus = (id: string, status: 'Verified' | 'Rejected') => {
    setVerificationRequests(prev => prev.map(req => req.id === id ? { ...req, status } : req));
    showToast(`Provider status marked as ${status}`, status === 'Verified' ? 'success' : 'warning');
  };

  return (
    <AppContext.Provider
      value={{
        currentRole,
        setRole,
        authUser,
        isAuthenticated,
        permissions,
        setAuthSession,
        logout,
        hasPermission,
        language,
        setLanguage,
        patientProfile,
        updatePatientProfile,
        appointments,
        bookAppointment,
        rescheduleAppointment,
        cancelAppointment,
        updateAppointmentStatus,
        medicines,
        purchaseOrders,
        adjustStock,
        createPurchaseOrder,
        updatePOStatus,
        receiveGoods,
        diagnosticBookings,
        createLabBooking,
        updateSampleStatus,
        uploadReport,
        notifications,
        markAsRead,
        markAllAsRead,
        addNotification,
        verificationRequests,
        updateVerificationStatus,
        toasts,
        showToast,
        removeToast,
        isAiModalOpen,
        setIsAiModalOpen,
        darkMode,
        toggleDarkMode,
        reducedMotion,
        toggleReducedMotion,
        isSearchOpen,
        setIsSearchOpen,
        userRoles,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
