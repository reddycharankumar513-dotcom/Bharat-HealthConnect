import React from 'react';
import { MapPin, Navigation, ExternalLink, Lock, Clock } from 'lucide-react';

interface MapProps {
  pickupLat?: number | null;
  pickupLng?: number | null;
  ambulanceLat?: number | null;
  ambulanceLng?: number | null;
  ambulanceLabel?: string;
  hospitalName?: string | null;
  gpsAccuracyM?: number | null;
  lastUpdatedAt?: string | null;
  locationSharingActive: boolean;
  locationSource?: string;
}

/**
 * Lightweight 2D Emergency Map without heavy 3D rendering.
 * Renders a Google Maps link / embed when VITE_GOOGLE_MAPS_API_KEY is configured,
 * alongside a clean 2D coordinate vector plot showing relative ambulance-to-pickup bearing.
 */
export const LightweightEmergencyMap: React.FC<MapProps> = ({
  pickupLat,
  pickupLng,
  ambulanceLat,
  ambulanceLng,
  ambulanceLabel,
  hospitalName,
  gpsAccuracyM,
  lastUpdatedAt,
  locationSharingActive,
  locationSource,
}) => {
  const googleMapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!locationSharingActive && (pickupLat == null || ambulanceLat == null)) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-100 p-6 text-center space-y-2">
        <Lock className="w-6 h-6 text-slate-500 mx-auto" />
        <h4 className="text-sm font-bold text-slate-800">Live Location Sharing Stopped</h4>
        <p className="text-xs text-slate-500">
          In accordance with patient privacy rules, live ambulance & pickup GPS tracking stops automatically once the emergency workflow ends or is cancelled.
        </p>
      </div>
    );
  }

  // Normalize coordinates onto a clean 360x190 2D SVG canvas
  const pts: Array<{ lat: number; lng: number }> = [];
  if (pickupLat != null && pickupLng != null) pts.push({ lat: pickupLat, lng: pickupLng });
  if (ambulanceLat != null && ambulanceLng != null) pts.push({ lat: ambulanceLat, lng: ambulanceLng });

  let ambX = 270;
  let ambY = 60;
  let pickX = 95;
  let pickY = 135;

  if (pts.length === 2 && pickupLat != null && pickupLng != null && ambulanceLat != null && ambulanceLng != null) {
    const dLat = ambulanceLat - pickupLat;
    const dLng = ambulanceLng - pickupLng;
    const mag = Math.sqrt(dLat * dLat + dLng * dLng) || 0.001;
    ambX = Math.max(40, Math.min(320, 180 + (dLng / mag) * 90));
    ambY = Math.max(35, Math.min(155, 95 - (dLat / mag) * 55));
    pickX = Math.max(40, Math.min(320, 180 - (dLng / mag) * 90));
    pickY = Math.max(35, Math.min(155, 95 + (dLat / mag) * 55));
  }

  const directionsUrl =
    pickupLat != null && pickupLng != null
      ? ambulanceLat != null && ambulanceLng != null
        ? `https://www.google.com/maps/dir/?api=1&origin=${ambulanceLat},${ambulanceLng}&destination=${pickupLat},${pickupLng}&travelmode=driving`
        : `https://www.google.com/maps/search/?api=1&query=${pickupLat},${pickupLng}`
      : 'https://www.google.com/maps';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold">
          <MapPin className="w-4 h-4 text-rose-400" />
          <span>Live Emergency Map</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
            {googleMapsKey ? 'Google Maps API' : '2D Coordinate View'}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-300">
          {gpsAccuracyM != null && <span>Accuracy: ±{Math.round(gpsAccuracyM)}m</span>}
          {lastUpdatedAt && (
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(lastUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Optional Google Maps Embed when explicitly enabled via VITE_GOOGLE_MAPS_EMBED_ENABLED */}
      {googleMapsKey && import.meta.env.VITE_GOOGLE_MAPS_EMBED_ENABLED === 'true' && pickupLat != null && pickupLng != null ? (
        <iframe
          title="Google Maps Emergency View"
          className="w-full h-56 border-0"
          loading="lazy"
          src={
            ambulanceLat != null && ambulanceLng != null
              ? `https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(googleMapsKey)}&origin=${ambulanceLat},${ambulanceLng}&destination=${pickupLat},${pickupLng}&mode=driving`
              : `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleMapsKey)}&q=${pickupLat},${pickupLng}`
          }
        />
      ) : (
        <div className="bg-slate-50 p-3">
          <svg viewBox="0 0 360 190" className="w-full h-44 rounded-xl border border-slate-200 bg-white" role="img" aria-label="2D Ambulance Pickup Coordinate Plot">
            {/* Subtle lightweight grid */}
            <defs>
              <pattern id="emGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e2e8f0" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="360" height="190" fill="url(#emGrid)" />

            {/* Route connector */}
            {ambulanceLat != null && pickupLat != null && (
              <line
                x1={ambX}
                y1={ambY}
                x2={pickX}
                y2={pickY}
                stroke="#e11d48"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
            )}

            {/* Pickup Pin */}
            {pickupLat != null && (
              <g transform={`translate(${pickX}, ${pickY})`}>
                <circle r="14" fill="#ffe4e6" />
                <circle r="6" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
                <text x="12" y="4" fontSize="10" fontWeight="700" fill="#881337">
                  Pickup ({pickupLat.toFixed(4)}, {pickupLng?.toFixed(4)})
                </text>
              </g>
            )}

            {/* Ambulance Live Pin */}
            {ambulanceLat != null && ambulanceLng != null && (
              <g transform={`translate(${ambX}, ${ambY})`}>
                <circle r="14" fill="#d1fae5" />
                <circle r="7" fill="#059669" stroke="#ffffff" strokeWidth="2" />
                <text x="-40" y="-13" fontSize="10" fontWeight="700" fill="#065f46">
                  {ambulanceLabel || 'Ambulance'} ({locationSource || 'GPS'})
                </text>
              </g>
            )}

            {hospitalName && (
              <text x="12" y="178" fontSize="9.5" fontWeight="600" fill="#334155">
                Receiving ED: {hospitalName}
              </text>
            )}
          </svg>
        </div>
      )}

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 font-medium">
          {ambulanceLat != null
            ? `Ambulance GPS: ${ambulanceLat.toFixed(5)}, ${ambulanceLng?.toFixed(5)}`
            : 'Pickup coordinates locked — waiting for operator acceptance to begin ambulance GPS sharing.'}
        </span>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Open Google Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};
