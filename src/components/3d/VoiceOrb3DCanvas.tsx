import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import { Bot } from 'lucide-react';

export type VoiceOrbState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error' | 'emergency';

const STATE_CONFIG: Record<
  VoiceOrbState,
  { color: string; emissive: string; speed: number; label: string }
> = {
  idle: { color: '#0D9488', emissive: '#0D9488', speed: 1.1, label: 'Ready' },
  listening: { color: '#22D3EE', emissive: '#22D3EE', speed: 3.4, label: 'Listening' },
  processing: { color: '#2563EB', emissive: '#22D3EE', speed: 4.5, label: 'Orchestrating Agents' },
  speaking: { color: '#16A34A', emissive: '#22D3EE', speed: 2.8, label: 'Speaking' },
  error: { color: '#D97706', emissive: '#D97706', speed: 0.6, label: 'Attention Needed' },
  emergency: { color: '#DC2626', emissive: '#DC2626', speed: 5.0, label: 'Emergency Escalation' },
};

const OrbMesh: React.FC<{ state: VoiceOrbState }> = ({ state }) => {
  const coreRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const cfg = STATE_CONFIG[state];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (coreRef.current) {
      const pulse =
        state === 'listening' || state === 'speaking'
          ? 1 + Math.sin(t * cfg.speed * 2) * 0.09
          : 1 + Math.sin(t * cfg.speed) * 0.04;
      coreRef.current.scale.set(pulse, pulse, pulse);
      coreRef.current.rotation.y = t * 0.35;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * (state === 'processing' ? 1.8 : 0.45);
      ring1Ref.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.8) * 0.25;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * (state === 'processing' ? 1.6 : 0.38);
      ring2Ref.current.rotation.z = Math.cos(t * 0.6) * 0.3;
    }
  });

  return (
    <group>
      <ambientLight intensity={0.8} />
      <pointLight position={[4, 4, 4]} intensity={1.7} color={cfg.emissive} />
      <pointLight position={[-4, -3, 3]} intensity={1.1} color="#22D3EE" />

      <mesh ref={coreRef}>
        <icosahedronGeometry args={[1.05, 3]} />
        <meshStandardMaterial
          color={cfg.color}
          emissive={cfg.emissive}
          emissiveIntensity={0.48}
          roughness={0.22}
          metalness={0.35}
        />
      </mesh>

      <mesh ref={ring1Ref}>
        <torusGeometry args={[1.45, 0.03, 14, 64]} />
        <meshStandardMaterial color={cfg.emissive} emissive={cfg.emissive} emissiveIntensity={0.7} />
      </mesh>

      <mesh ref={ring2Ref}>
        <torusGeometry args={[1.72, 0.02, 12, 64]} />
        <meshStandardMaterial color="#CCFBF1" transparent opacity={0.55} />
      </mesh>
    </group>
  );
};

export const VoiceOrb3DCanvas: React.FC<{
  state?: VoiceOrbState;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ state = 'idle', size = 'md', className = '' }) => {
  const { reducedMotion } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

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
    const obs = new IntersectionObserver((entries) => setInView(Boolean(entries[0]?.isIntersecting)), {
      threshold: 0.1,
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const cfg = STATE_CONFIG[state];
  const dims = size === 'sm' ? 'h-36 w-36' : size === 'lg' ? 'h-64 w-64' : 'h-48 w-48';

  return (
    <div ref={containerRef} className={`relative flex flex-col items-center justify-center ${className}`}>
      <div className={`relative ${dims}`}>
        {!reducedMotion && webglAvailable ? (
          <Canvas frameloop={inView ? 'always' : 'demand'} dpr={[1, 1.5]} camera={{ position: [0, 0, 4.4], fov: 42 }}>
            <OrbMesh state={state} />
          </Canvas>
        ) : (
          <div
            className="w-full h-full rounded-full flex items-center justify-center border-2 shadow-2xl"
            style={{
              borderColor: cfg.emissive,
              background: `radial-gradient(circle, ${cfg.color}66 0%, #020617 75%)`,
            }}
          >
            <Bot className="w-12 h-12 text-white" />
          </div>
        )}
      </div>
      <span
        className="mt-2 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide border"
        style={{
          color: cfg.emissive === '#D97706' ? '#FBBF24' : '#F8FAFC',
          borderColor: `${cfg.color}88`,
          backgroundColor: `${cfg.color}26`,
        }}
      >
        HealthConnect AI • {cfg.label}
      </span>
    </div>
  );
};
