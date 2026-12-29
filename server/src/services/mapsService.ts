import { db } from '../db.js';
import { getServerMapsApiKey, maskSecret } from '../config/env.js';
import { calculateEtaMinutes, haversineKm } from './emergencyDispatch.js';

let mapsStats = {
  requestCount: 0,
  errorCount: 0,
  totalLatencyMs: 0,
  lastSuccessAt: null as string | null,
  lastError: null as string | null,
  lastVerifiedConnected: false,
};

export async function discoverNearbyFacilities(params: {
  lat?: number;
  lng?: number;
  type?: 'ALL' | 'HOSPITAL' | 'PHARMACY' | 'LAB' | 'BLOOD_BANK';
  city?: string;
  limit?: number;
}) {
  const targetType = params.type || 'ALL';
  const limit = Math.min(40, Math.max(1, params.limit || 20));
  const hasOrigin = typeof params.lat === 'number' && typeof params.lng === 'number' && !Number.isNaN(params.lat) && !Number.isNaN(params.lng);

  const facilities: any[] = [];

  if (targetType === 'ALL' || targetType === 'HOSPITAL') {
    const hospitals = await db.hospital.findMany({ where: { verificationStatus: 'VERIFIED' } });
    for (const h of hospitals) {
      if (params.city && params.city !== 'All' && h.city.toLowerCase() !== params.city.toLowerCase()) continue;
      const dist = hasOrigin ? haversineKm(params.lat!, params.lng!, h.lat, h.lng) : null;
      facilities.push({
        id: h.id,
        facilityType: 'HOSPITAL',
        name: h.name,
        address: h.address,
        city: h.city,
        state: h.state,
        phone: h.emergencyPhone || h.phone,
        lat: h.lat,
        lng: h.lng,
        distanceKm: dist,
        etaMinutes: dist != null ? Math.max(3, Math.ceil((dist / 32) * 60)) : null,
        metadata: {
          availableBeds: h.availableBeds,
          icuBeds: h.icuBeds,
          emergencyAvailable: h.emergencyAvailable,
          ayushmanEmpanelled: h.ayushmanEmpanelled,
          rating: h.rating,
        },
      });
    }
  }

  if (targetType === 'ALL' || targetType === 'PHARMACY') {
    const pharmacies = await db.pharmacy.findMany({ where: { verificationStatus: 'VERIFIED' } });
    for (const p of pharmacies) {
      if (params.city && params.city !== 'All' && p.city.toLowerCase() !== params.city.toLowerCase()) continue;
      const dist = hasOrigin && p.lat != null && p.lng != null ? haversineKm(params.lat!, params.lng!, p.lat, p.lng) : null;
      facilities.push({
        id: p.id,
        facilityType: 'PHARMACY',
        name: p.name,
        address: p.address,
        city: p.city,
        state: p.state,
        phone: p.phone,
        lat: p.lat,
        lng: p.lng,
        distanceKm: dist,
        etaMinutes: dist != null ? Math.max(3, Math.ceil((dist / 28) * 60)) : null,
        metadata: { deliveryAvailable: p.deliveryAvailable, isOpen24x7: p.isOpen24x7 },
      });
    }
  }

  if (targetType === 'ALL' || targetType === 'LAB') {
    const labs = await db.diagnosticLaboratory.findMany({ where: { verificationStatus: 'VERIFIED' } });
    for (const l of labs) {
      if (params.city && params.city !== 'All' && l.city.toLowerCase() !== params.city.toLowerCase()) continue;
      const dist = hasOrigin && l.lat != null && l.lng != null ? haversineKm(params.lat!, params.lng!, l.lat, l.lng) : null;
      facilities.push({
        id: l.id,
        facilityType: 'LAB',
        name: l.name,
        address: l.address,
        city: l.city,
        state: l.state,
        phone: l.phone,
        lat: l.lat,
        lng: l.lng,
        distanceKm: dist,
        etaMinutes: dist != null ? Math.max(4, Math.ceil((dist / 28) * 60)) : null,
        metadata: { homeCollectionAvailable: l.homeCollectionAvailable, accreditation: l.accreditation },
      });
    }
  }

  if (targetType === 'ALL' || targetType === 'BLOOD_BANK') {
    const banks = await db.bloodBank.findMany({ include: { inventory: true } });
    for (const b of banks) {
      if (params.city && params.city !== 'All' && b.city.toLowerCase() !== params.city.toLowerCase()) continue;
      const dist = hasOrigin && b.lat != null && b.lng != null ? haversineKm(params.lat!, params.lng!, b.lat, b.lng) : null;
      const availableUnits = (b.inventory || []).reduce((s: number, it: any) => s + Number(it.unitsAvailable || 0), 0);
      facilities.push({
        id: b.id,
        facilityType: 'BLOOD_BANK',
        name: b.name,
        address: b.address,
        city: b.city,
        state: b.state,
        phone: b.phone,
        lat: b.lat,
        lng: b.lng,
        distanceKm: dist,
        etaMinutes: dist != null ? Math.max(4, Math.ceil((dist / 30) * 60)) : null,
        metadata: { is24x7: b.is24x7, availableUnits },
      });
    }
  }

  facilities.sort((a, b) => {
    if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
    if (a.distanceKm != null) return -1;
    if (b.distanceKm != null) return 1;
    return String(a.name).localeCompare(String(b.name));
  });

  return {
    googleMapsConfigured: Boolean(getServerMapsApiKey()),
    facilities: facilities.slice(0, limit),
  };
}

export async function testMapsConnection() {
  const key = getServerMapsApiKey();
  if (!key) {
    return { ok: false, provider: 'Google Maps API', configured: false, latencyMs: 0, error: 'GOOGLE_MAPS_SERVER_API_KEY not configured' };
  }

  const started = Date.now();
  mapsStats.requestCount++;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    // Test Routes API / Geocoding compatibility
    const eta = await calculateEtaMinutes(17.4241, 78.4125, 17.4784, 78.7892);
    const geoResp = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent('AIIMS Hyderabad')}&key=${encodeURIComponent(key)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    const geoJson: any = await geoResp.json().catch(() => ({}));
    const latencyMs = Date.now() - started;

    const geoOk = geoJson.status === 'OK' || geoJson.status === 'ZERO_RESULTS';
    const routesOk = eta.etaSource === 'GOOGLE_ROUTES_API';

    if (geoOk || routesOk) {
      mapsStats.totalLatencyMs += latencyMs;
      mapsStats.lastSuccessAt = new Date().toISOString();
      mapsStats.lastError = null;
      mapsStats.lastVerifiedConnected = true;
      return {
        ok: true,
        provider: 'Google Maps Platform (Routes & Geocoding)',
        configured: true,
        latencyMs,
        routesApiActive: routesOk,
        geocodingActive: geoOk,
        statusDetail: geoJson.error_message || eta.etaSource,
      };
    }

    mapsStats.errorCount++;
    mapsStats.lastError = geoJson.error_message || geoJson.status || 'Maps API check failed';
    mapsStats.lastVerifiedConnected = false;
    return {
      ok: false,
      provider: 'Google Maps Platform',
      configured: true,
      latencyMs,
      error: mapsStats.lastError,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    mapsStats.errorCount++;
    mapsStats.lastError = err?.message || 'Maps API connection error';
    mapsStats.lastVerifiedConnected = false;
    return { ok: false, provider: 'Google Maps Platform', configured: true, latencyMs, error: mapsStats.lastError };
  } finally {
    clearTimeout(timer);
  }
}

export function getMapsTelemetrySanitized() {
  const key = getServerMapsApiKey();
  return {
    id: 'google_maps',
    name: 'Google Maps Platform (Discovery & Routes)',
    envVar: 'GOOGLE_MAPS_SERVER_API_KEY / VITE_GOOGLE_MAPS_API_KEY',
    configured: Boolean(key),
    maskedKey: maskSecret(key),
    connectionStatus: !key
      ? 'UNCONFIGURED'
      : mapsStats.lastVerifiedConnected
        ? 'CONNECTED'
        : mapsStats.errorCount > 0
          ? 'DEGRADED'
          : 'READY',
    verifiedModels: ['routes-v2:computeRoutes', 'geocoding-v3', 'maps-embed-v1'],
    selectedModel: 'routes-v2:computeRoutes',
    requestCount: mapsStats.requestCount,
    errorCount: mapsStats.errorCount,
    totalTokens: 0,
    estimatedCostUsd: 0,
    avgLatencyMs: mapsStats.requestCount > 0 ? Math.round(mapsStats.totalLatencyMs / mapsStats.requestCount) : 0,
    lastSuccessAt: mapsStats.lastSuccessAt,
    lastError: mapsStats.lastError,
  };
}
