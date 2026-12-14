import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import { Activity, Building2, HeartPulse } from 'lucide-react';

export type TwinMode = 'hospital' | 'dataflow' | 'anatomy';

const HospitalTowerMesh: React.FC = () => {
  const grp = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (grp.current) grp.current.rotation.y = clock.getElapsedTime() * 0.25;
  });
  return (
    <group ref={grp}>
      {/* Base wing */}
      <mesh position={[0, -0.7, 0]}>
        <boxGeometry args={[2.6, 0.5, 1.6]} />
        <meshStandardMaterial color="#071B33" roughness={0.4} metalness={0.3} />
      </mesh>
      {/* Clinical tower */}
      <mesh position={[-0.35, 0.35, 0]}>
        <boxGeometry args={[1.1, 1.8, 1.1]} />
        <meshStandardMaterial color="#0D9488" roughness={0.3} metalness={0.25} />
      </mesh>
      {/* ICU / OT secondary tower */}
      <mesh position={[0.7, 0.05, 0]}>
        <boxGeometry args={[0.85, 1.2, 0.95]} />
        <meshStandardMaterial color="#2563EB" roughness={0.35} metalness={0.25} />
      </mesh>
      {/* Helipad beacon */}
      <mesh position={[-0.35, 1.32, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 0.08, 24]} />
        <meshStandardMaterial color="#22D3EE" emissive="#22D3EE" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
};

const DataFlowMesh: React.FC = () => {
  const grp = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (grp.current) grp.current.rotation.y = clock.getElapsedTime() * 0.4;
  });
  const nodes: [number, number, number][] = [
    [-1.4, 0.7, 0],
    [0, 1.1, 0],
    [1.4, 0.7, 0],
    [-1.1, -0.7, 0.4],
    [1.1, -0.7, 0.4],
    [0, -0.1, -0.5],
  ];
  return (
    <group ref={grp}>
      {nodes.map((pos, i) => (
        <mesh key={i} position={pos}>
          <sphereGeometry args={[0.26, 20, 20]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#22D3EE' : '#0D9488'} emissive="#0D9488" emissiveIntensity={0.45} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.35, 0.03, 12, 64]} />
        <meshStandardMaterial color="#2563EB" emissive="#2563EB" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
};

const AnatomyEducationMesh: React.FC = () => {
  const grp = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (grp.current) {
      const beat = 1 + Math.sin(t * 4) * 0.06;
      grp.current.scale.set(beat, beat, beat);
      grp.current.rotation.y = t * 0.3;
    }
  });
  return (
    <group ref={grp}>
      {/* Educational cardiovascular / thoracic geometric visualization */}
      <mesh position={[0, 0.1, 0]}>
        <torusKnotGeometry args={[0.68, 0.22, 72, 16]} />
        <meshStandardMaterial color="#DC2626" emissive="#0D9488" emissiveIntensity={0.18} roughness={0.3} />
      </mesh>
      <mesh rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[1.45, 0.025, 12, 64]} />
        <meshStandardMaterial color="#22D3EE" transparent opacity={0.6} />
      </mesh>
    </group>
  );
};

export const HospitalTwin3DCanvas: React.FC<{ initialMode?: TwinMode }> = ({ initialMode = 'hospital' }) => {
  const { reducedMotion } = useApp();
  const [mode, setMode] = useState<TwinMode>(initialMode);

  const webglAvailable = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }, []);

  const meta: Record<TwinMode, { title: string; subtitle: string; icon: React.ReactNode }> = {
    hospital: {
      title: 'Digital Hospital Visualization',
      subtitle: 'Multi-wing inpatient block, ICU tower, and emergency arrival bay',
      icon: <Building2 className="w-3.5 h-3.5" />,
    },
    dataflow: {
      title: 'Healthcare Data-Flow Topology',
      subtitle: 'Patient consent -> FHIR interoperability -> Cloud Firestore & AI Gateway',
      icon: <Activity className="w-3.5 h-3.5" />,
    },
    anatomy: {
      title: 'Educational Cardiac Rhythm Model',
      subtitle: 'Procedural 3D educational visual only (not a diagnostic medical scan)',
      icon: <HeartPulse className="w-3.5 h-3.5" />,
    },
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#020617] text-white overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold flex items-center gap-1.5 text-[#22D3EE]">
            {meta[mode].icon}
            <span>{meta[mode].title}</span>
          </div>
          <p className="text-[11px] text-slate-400">{meta[mode].subtitle}</p>
        </div>
        <div className="flex items-center gap-1">
          {(['hospital', 'dataflow', 'anatomy'] as TwinMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                mode === m ? 'bg-[#0D9488] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="h-64 w-full relative">
        {!reducedMotion && webglAvailable ? (
          <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.5, 4.8], fov: 42 }}>
            <ambientLight intensity={0.75} />
            <pointLight position={[4, 5, 4]} intensity={1.5} color="#22D3EE" />
            <pointLight position={[-4, -3, 3]} intensity={1} color="#0D9488" />
            {mode === 'hospital' && <HospitalTowerMesh />}
            {mode === 'dataflow' && <DataFlowMesh />}
            {mode === 'anatomy' && <AnatomyEducationMesh />}
          </Canvas>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-300">
            {meta[mode].icon}
            <p className="mt-2 font-bold text-white">{meta[mode].title}</p>
            <p className="text-[11px] text-slate-400 mt-1">{meta[mode].subtitle}</p>
          </div>
        )}
      </div>
    </div>
  );
};
