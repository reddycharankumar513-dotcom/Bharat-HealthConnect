import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import { BedDouble, Layers } from 'lucide-react';

export interface SpatialBedNode {
  id: string;
  bedNumber: string;
  status: string;
  bedCategory: string;
  wardName?: string;
}

const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: '#10B981',
  OCCUPIED: '#DC2626',
  RESERVED: '#F59E0B',
  CLEANING_REQUIRED: '#FB923C',
  UNDER_MAINTENANCE: '#64748B',
  BLOCKED: '#334155',
};

const BedMesh: React.FC<{
  bed: SpatialBedNode;
  position: [number, number, number];
  onSelect: (b: SpatialBedNode) => void;
  selected: boolean;
}> = ({ bed, position, onSelect, selected }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = STATUS_COLORS[bed.status] || '#0D9488';

  useFrame(({ clock }) => {
    if (meshRef.current && selected) {
      meshRef.current.position.y = position[1] + Math.sin(clock.getElapsedTime() * 3) * 0.08;
    } else if (meshRef.current) {
      meshRef.current.position.y = position[1];
    }
  });

  return (
    <group position={position}>
      {/* Bed frame */}
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(bed);
        }}
      >
        <boxGeometry args={[1.35, 0.35, 2.0]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />
      </mesh>
      {/* Pillow / Headboard marker */}
      <mesh position={[0, 0.25, -0.75]}>
        <boxGeometry args={[1.2, 0.3, 0.3]} />
        <meshStandardMaterial color={selected ? '#22D3EE' : '#FFFFFF'} />
      </mesh>
    </group>
  );
};

export const HospitalWard3DCanvas: React.FC<{
  beds: SpatialBedNode[];
  onSelectBed?: (bed: SpatialBedNode) => void;
}> = ({ beds, onSelectBed }) => {
  const { reducedMotion } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(beds[0]?.id || null);
  const [force2D, setForce2D] = useState(false);

  const webglAvailable = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }, []);

  const visibleBeds = beds.slice(0, 24);
  const selectedBed = visibleBeds.find((b) => b.id === selectedId) || visibleBeds[0] || null;

  const handleSelect = (b: SpatialBedNode) => {
    setSelectedId(b.id);
    onSelectBed?.(b);
  };

  const useStaticFallback = reducedMotion || force2D || !webglAvailable;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d253d] overflow-hidden shadow-card">
      <div className="px-4 py-3 bg-[#071A2B] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold">
          <BedDouble className="w-4 h-4 text-[#22D3EE]" />
          <span>3D Spatial Ward & Bed Occupancy View</span>
          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px]">
            {useStaticFallback ? 'Static 2D Accessibility Mode' : 'Three.js / R3F WebGL'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setForce2D((p) => !p)}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold flex items-center gap-1"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{useStaticFallback ? 'Try 3D View' : 'Static 2D View'}</span>
          </button>
        </div>
      </div>

      {useStaticFallback ? (
        <div className="p-4 grid grid-cols-3 sm:grid-cols-6 gap-2.5 bg-[#F4F8FC] dark:bg-[#071A2B]">
          {visibleBeds.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelect(b)}
              className="p-2.5 rounded-xl border text-left text-xs font-bold transition-colors bg-white dark:bg-[#0d253d]"
              style={{ borderColor: STATUS_COLORS[b.status] || '#0D9488' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[#071A2B] dark:text-white">{b.bedNumber}</span>
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[b.status] || '#0D9488' }} />
              </div>
              <div className="text-[10px] text-slate-500 mt-1">{b.bedCategory}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="h-64 w-full bg-gradient-to-b from-[#071A2B] to-[#0e2942]">
          <Canvas camera={{ position: [0, 7.5, 9], fov: 46 }}>
            <ambientLight intensity={0.75} />
            <directionalLight position={[6, 12, 6]} intensity={0.9} />
            <gridHelper args={[18, 18, '#22D3EE', '#163B5C']} position={[0, -0.25, 0]} />
            {visibleBeds.map((b, i) => {
              const col = i % 6;
              const row = Math.floor(i / 6);
              const x = (col - 2.5) * 2.1;
              const z = (row - 1.5) * 3.0;
              return (
                <BedMesh
                  key={b.id}
                  bed={b}
                  position={[x, 0, z]}
                  selected={b.id === selectedBed?.id}
                  onSelect={handleSelect}
                />
              );
            })}
          </Canvas>
        </div>
      )}

      <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0b2238] border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {Object.entries(STATUS_COLORS).map(([status, hex]) => (
            <span key={status} className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: hex }} />
              {status.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
        {selectedBed && (
          <div className="text-[11px] font-bold text-[#0D9488]">
            Selected: {selectedBed.bedNumber} ({selectedBed.status}) &bull; {selectedBed.bedCategory}
          </div>
        )}
      </div>
    </div>
  );
};
