import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import {
  Activity,
  Bot,
  Building2,
  FlaskConical,
  HeartPulse,
  Lock,
  Pill,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';

export interface EcosystemNodeSpec {
  id: string;
  label: string;
  role: string;
  description: string;
  color: string;
  position: [number, number, number];
  route: string;
}

export const ECOSYSTEM_NODES: EcosystemNodeSpec[] = [
  {
    id: 'hospital',
    label: 'Floating 3D Hospital',
    role: 'Beds, ICU & Smart Queues',
    description: 'Real-time bed readiness grid, ICU equipment telemetry, OT scheduling, and multi-wing queue displays.',
    color: '#0D9488',
    position: [-2.4, 1.35, 0.5],
    route: '/hospitals',
  },
  {
    id: 'doctor',
    label: 'Doctor Node',
    role: 'Three-Panel Clinical Console',
    description: 'Authorized EHR history, e-prescriptions, diagnostic referrals, and clinician-approved AI insights.',
    color: '#2563EB',
    position: [2.35, 1.4, 0.45],
    route: '/doctor',
  },
  {
    id: 'patient',
    label: 'Patient Node',
    role: 'Unified PHR & Care Journey',
    description: 'ABHA health timeline, appointment booking, digital tokens, reports, medicines, and family access.',
    color: '#22D3EE',
    position: [-2.55, -0.5, 0.95],
    route: '/patient',
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy Node',
    role: 'QR Stock & Verified Orders',
    description: 'Batch expiry alerts, atomic stock deduction on QR counter sales, and participating pharmacy marketplace.',
    color: '#16A34A',
    position: [2.5, -0.45, 0.9],
    route: '/pharmacy/inventory',
  },
  {
    id: 'lab',
    label: 'Diagnostic Lab Node',
    role: 'Sample Lifecycle & Reports',
    description: 'Barcoded collection, analyzer stages, structured analytes, and private authenticated PDF reports.',
    color: '#D97706',
    position: [-1.5, -1.85, -0.45],
    route: '/laboratory/catalog',
  },
  {
    id: 'ai',
    label: 'AI Assistant Node',
    role: 'HealthConnect Multi-Agent',
    description: 'Multilingual symptom assessment, medical report explanation, and clinician-gated vision pipelines.',
    color: '#06B6D4',
    position: [1.55, -1.8, -0.45],
    route: '/assistant',
  },
  {
    id: 'security',
    label: 'Secure Medical Data',
    role: 'Consent, RBAC & Audit Ledger',
    description: 'Firebase ID token verification, deny-by-default Firestore rules, and role-isolated PHI boundaries.',
    color: '#6366F1',
    position: [0, 2.35, -0.75],
    route: '/experience',
  },
];

const NODE_ICONS: Record<string, React.ReactNode> = {
  hospital: <Building2 className="w-3.5 h-3.5" />,
  doctor: <Stethoscope className="w-3.5 h-3.5" />,
  patient: <Users className="w-3.5 h-3.5" />,
  pharmacy: <Pill className="w-3.5 h-3.5" />,
  lab: <FlaskConical className="w-3.5 h-3.5" />,
  ai: <Bot className="w-3.5 h-3.5" />,
  security: <Lock className="w-3.5 h-3.5" />,
};

const SceneContent: React.FC<{
  selectedId: string;
  onSelect: (id: string) => void;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ selectedId, onSelect, mouseRef }) => {
  const rootRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ecgRingRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const particlePositions = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = 2.8 + (i % 7) * 0.45;
      const theta = (i * 0.72) % (Math.PI * 2);
      const y = ((i % 11) - 5) * 0.42;
      arr[i * 3] = Math.cos(theta) * radius;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(theta) * radius * 0.75;
    }
    return arr;
  }, []);

  const lineObjects = useMemo(() => {
    return ECOSYSTEM_NODES.map((node) => {
      const geom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(...node.position),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: node.color,
        transparent: true,
        opacity: 0.55,
      });
      return new THREE.Line(geom, mat);
    });
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (rootRef.current) {
      rootRef.current.rotation.y += (mouseRef.current.x * 0.35 + Math.sin(t * 0.25) * 0.14 - rootRef.current.rotation.y) * 0.04;
      rootRef.current.rotation.x += (-mouseRef.current.y * 0.18 - rootRef.current.rotation.x) * 0.04;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.35;
      ringRef.current.rotation.x = Math.PI / 2.6 + Math.sin(t * 0.5) * 0.08;
    }
    if (ecgRingRef.current) {
      const pulse = 1 + Math.sin(t * 3.1) * 0.05;
      ecgRingRef.current.scale.set(pulse, pulse, pulse);
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.06;
    }
  });

  return (
    <group ref={rootRef}>
      <ambientLight intensity={0.75} />
      <pointLight position={[5, 5, 5]} intensity={1.6} color="#22D3EE" />
      <pointLight position={[-5, -4, 4]} intensity={1.1} color="#0D9488" />

      {/* Gentle bio-particle field */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particlePositions, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.055} color="#22D3EE" transparent opacity={0.65} />
      </points>

      {/* Connection beams from Core to each ecosystem node */}
      {lineObjects.map((lineObj, idx) => (
        <primitive key={ECOSYSTEM_NODES[idx].id} object={lineObj} />
      ))}

      {/* Central Intelligent Core */}
      <group>
        <mesh>
          <icosahedronGeometry args={[0.72, 2]} />
          <meshStandardMaterial color="#0D9488" emissive="#0D9488" emissiveIntensity={0.4} roughness={0.25} metalness={0.35} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.92, 1]} />
          <meshStandardMaterial color="#22D3EE" wireframe transparent opacity={0.38} />
        </mesh>
        <mesh ref={ringRef}>
          <torusGeometry args={[1.28, 0.025, 16, 72]} />
          <meshStandardMaterial color="#22D3EE" emissive="#22D3EE" emissiveIntensity={0.65} />
        </mesh>
        <mesh ref={ecgRingRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.55, 0.014, 12, 72]} />
          <meshStandardMaterial color="#CCFBF1" transparent opacity={0.45} />
        </mesh>
      </group>

      {/* 7 Interactive Ecosystem Nodes */}
      {ECOSYSTEM_NODES.map((node, index) => {
        const isSelected = node.id === selectedId;
        return (
          <group
            key={node.id}
            position={node.position}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(node.id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              onSelect(node.id);
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            {index === 0 ? (
              /* Floating miniature 3D hospital block */
              <group scale={isSelected ? 1.2 : 1}>
                <mesh>
                  <boxGeometry args={[0.56, 0.42, 0.42]} />
                  <meshStandardMaterial color={node.color} emissive={node.color} emissiveIntensity={isSelected ? 0.45 : 0.2} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.25, 0]}>
                  <boxGeometry args={[0.24, 0.14, 0.24]} />
                  <meshStandardMaterial color="#F8FAFC" />
                </mesh>
              </group>
            ) : (
              <mesh scale={isSelected ? 1.25 : 1}>
                <sphereGeometry args={[0.31, 24, 24]} />
                <meshStandardMaterial
                  color={node.color}
                  emissive={node.color}
                  emissiveIntensity={isSelected ? 0.5 : 0.22}
                  roughness={0.25}
                  metalness={0.25}
                />
              </mesh>
            )}
            <mesh rotation={[Math.PI / 2.2, 0, 0]}>
              <torusGeometry args={[isSelected ? 0.46 : 0.38, 0.015, 10, 32]} />
              <meshStandardMaterial color={isSelected ? '#FFFFFF' : node.color} transparent opacity={isSelected ? 0.95 : 0.45} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export const ConnectedEcosystem3DCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { reducedMotion } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState<string>('hospital');
  const [forceStatic, setForceStatic] = useState(false);
  const [isInView, setIsInView] = useState(true);

  const webglAvailable = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setIsInView(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const selectedNode = ECOSYSTEM_NODES.find((n) => n.id === selectedId) || ECOSYSTEM_NODES[0];
  const showStatic = reducedMotion || forceStatic || !webglAvailable;

  return (
    <div
      ref={containerRef}
      onMouseMove={(e) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        mouseRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      className={`relative rounded-[24px] overflow-hidden bg-gradient-to-br from-[#020617] via-[#071B33] to-[#0b2b45] border border-cyan-500/25 shadow-2xl min-h-[430px] flex flex-col justify-between ${className}`}
    >
      {/* Top Status HUD */}
      <div className="relative z-20 p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-bold text-[#CCFBF1]">
          <Activity className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>{showStatic ? 'Interactive Ecosystem Map' : '3D Connected Healthcare Core'}</span>
        </div>

        <button
          type="button"
          onClick={() => setForceStatic((prev) => !prev)}
          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-200 transition-colors"
        >
          {showStatic ? 'Enable 3D' : 'Static View'}
        </button>
      </div>

      {/* 3D Scene or Lightweight Static Fallback */}
      <div className="relative flex-1 min-h-[260px]">
        {!showStatic ? (
          <Canvas
            frameloop={isInView ? 'always' : 'demand'}
            dpr={[1, 1.75]}
            camera={{ position: [0, 0.3, 6.2], fov: 45 }}
            aria-label="Interactive 3D Bharat HealthConnect Ecosystem"
          >
            <SceneContent selectedId={selectedId} onSelect={setSelectedId} mouseRef={mouseRef} />
          </Canvas>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="relative w-32 h-32 rounded-full bg-[#0D9488]/20 border border-[#22D3EE]/40 flex items-center justify-center">
              <HeartPulse className="w-12 h-12 text-[#22D3EE]" />
            </div>
            <p className="mt-3 text-xs text-slate-300 max-w-xs">
              Select any node below to inspect how hospitals, clinicians, diagnostics, pharmacies, and consent controls connect.
            </p>
          </div>
        )}
      </div>

      {/* Interactive Node Selector & Detail Card */}
      <div className="relative z-20 p-4 bg-[#020617]/80 backdrop-blur-md border-t border-white/10 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {ECOSYSTEM_NODES.map((node) => {
            const active = node.id === selectedId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedId(node.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-[#0D9488] text-white shadow-xs'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white'
                }`}
              >
                {NODE_ICONS[node.id]}
                <span>{node.label.replace(' Node', '').replace('Floating 3D ', '')}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-start justify-between gap-3 pt-1">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">{selectedNode.label}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#22D3EE]/15 text-[#22D3EE] text-[10px] font-bold">
                {selectedNode.role}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{selectedNode.description}</p>
          </div>
          <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
        </div>
      </div>
    </div>
  );
};
