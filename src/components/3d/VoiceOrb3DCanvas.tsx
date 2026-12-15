import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import { Bot } from 'lucide-react';

export type VoiceOrbState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'muted'
  | 'error'
  | 'emergency';

const STATE_CONFIG: Record<
  VoiceOrbState,
  { color: string; emissive: string; speed: number; label: string }
> = {
  idle: { color: '#00D084', emissive: '#00D084', speed: 1.0, label: 'Ready' },
  connecting: { color: '#22D3EE', emissive: '#2563EB', speed: 2.0, label: 'Connecting Audio' },
  listening: { color: '#22D3EE', emissive: '#22D3EE', speed: 3.2, label: 'Listening (Live Mic)' },
  processing: { color: '#2563EB', emissive: '#22D3EE', speed: 4.8, label: 'Orchestrating Agents' },
  speaking: { color: '#00D084', emissive: '#22D3EE', speed: 2.8, label: 'Speaking Response' },
  muted: { color: '#475569', emissive: '#64748B', speed: 0.4, label: 'Microphone Muted' },
  error: { color: '#D97706', emissive: '#D97706', speed: 0.6, label: 'Mic / Network Notice' },
  emergency: { color: '#DC2626', emissive: '#DC2626', speed: 0.5, label: 'Emergency Escalation' },
};

const OrbMesh: React.FC<{ state: VoiceOrbState; audioLevel: number }> = ({ state, audioLevel }) => {
  const coreRef = useRef<THREE.Mesh>(null);
  const plasmaRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const cfg = STATE_CONFIG[state];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // React strictly to genuine microphone/speech energy level when active, else gentle idle breathing
    const audioBoost = state === 'listening' ? Math.min(0.28, audioLevel * 0.45) : 0;
    const idleBreath = state === 'emergency' ? 0 : Math.sin(t * cfg.speed) * 0.035;
    const scale = 1 + idleBreath + audioBoost;

    if (coreRef.current) {
      coreRef.current.scale.set(scale, scale, scale);
      coreRef.current.rotation.y = t * (state === 'processing' ? 0.9 : 0.3);
    }
    if (plasmaRef.current) {
      const plasmaScale = scale * 1.18;
      plasmaRef.current.scale.set(plasmaScale, plasmaScale, plasmaScale);
      plasmaRef.current.rotation.y = -t * 0.5;
      plasmaRef.current.rotation.z = t * 0.35;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * (state === 'processing' ? 2.1 : 0.5);
      ring1Ref.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.7) * 0.22;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * (state === 'processing' ? 1.8 : 0.4);
      ring2Ref.current.rotation.z = Math.cos(t * 0.55) * 0.28;
    }
  });

  return (
    <group>
      <ambientLight intensity={0.75} />
      <pointLight position={[4, 4, 4]} intensity={1.8} color={cfg.emissive} />
      <pointLight position={[-4, -3, 3]} intensity={1.2} color="#00D084" />

      {/* Central Energy Core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[1.0, 3]} />
        <meshStandardMaterial
          color={cfg.color}
          emissive={cfg.emissive}
          emissiveIntensity={0.55}
          roughness={0.2}
          metalness={0.4}
        />
      </mesh>

      {/* Electric Plasma Outer Wireframe Mesh */}
      <mesh ref={plasmaRef}>
        <icosahedronGeometry args={[1.05, 2]} />
        <meshStandardMaterial color="#22D3EE" wireframe transparent opacity={0.42} />
      </mesh>

      <mesh ref={ring1Ref}>
        <torusGeometry args={[1.52, 0.028, 14, 72]} />
        <meshStandardMaterial color={cfg.emissive} emissive={cfg.emissive} emissiveIntensity={0.75} />
      </mesh>

      <mesh ref={ring2Ref}>
        <torusGeometry args={[1.8, 0.018, 12, 72]} />
        <meshStandardMaterial color="#00D084" transparent opacity={0.5} />
      </mesh>
    </group>
  );
};

export const VoiceOrb3DCanvas: React.FC<{
  state?: VoiceOrbState;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  audioLevel?: number;
  className?: string;
}> = ({ state = 'idle', size = 'md', audioLevel = 0, className = '' }) => {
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
  const dims =
    size === 'sm'
      ? 'h-36 w-36'
      : size === 'xl'
        ? 'h-72 w-72 sm:h-80 sm:w-80'
        : size === 'lg'
          ? 'h-60 w-60'
          : 'h-48 w-48';

  return (
    <div ref={containerRef} className={`relative flex flex-col items-center justify-center ${className}`}>
      <div className={`relative ${dims}`}>
        {!reducedMotion && webglAvailable ? (
          <Canvas frameloop={inView ? 'always' : 'demand'} dpr={[1, 1.5]} camera={{ position: [0, 0, 4.5], fov: 42 }}>
            <OrbMesh state={state} audioLevel={audioLevel} />
          </Canvas>
        ) : (
          <div
            className="w-full h-full rounded-full flex items-center justify-center border-2 shadow-2xl"
            style={{
              borderColor: cfg.emissive,
              background: `radial-gradient(circle, ${cfg.color}55 0%, #03090C 75%)`,
            }}
          >
            <Bot className="w-12 h-12 text-white" />
          </div>
        )}
      </div>
      <span
        className="mt-2 px-3 py-1 rounded-full text-[11px] font-mono font-bold tracking-wide border"
        style={{
          color: '#FFFFFF',
          borderColor: `${cfg.color}88`,
          backgroundColor: `${cfg.color}26`,
        }}
      >
        HealthConnect AI &bull; {cfg.label}
      </span>
    </div>
  );
};
