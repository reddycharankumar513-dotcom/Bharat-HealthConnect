import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useApp } from '../../context/AppContext';
import { Activity, HeartPulse } from 'lucide-react';

const AnatomicalHeartMesh: React.FC<{
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ mouseRef }) => {
  const heartGroupRef = useRef<THREE.Group>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);

  const particlePositions = useMemo(() => {
    const count = 80;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.1 + (i % 5) * 0.35;
      const a = (i * 0.65) % (Math.PI * 2);
      const y = ((i % 9) - 4) * 0.4;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    return arr;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // Rhythmic ECG-like double-beat systolic pulse
    const beatCycle = t % 1.2;
    const systole =
      beatCycle < 0.18
        ? Math.sin((beatCycle / 0.18) * Math.PI) * 0.08
        : beatCycle > 0.24 && beatCycle < 0.42
          ? Math.sin(((beatCycle - 0.24) / 0.18) * Math.PI) * 0.045
          : 0;
    const scale = 1 + systole;

    if (heartGroupRef.current) {
      heartGroupRef.current.scale.set(scale, scale, scale);
      heartGroupRef.current.rotation.y +=
        (mouseRef.current.x * 0.4 + Math.sin(t * 0.4) * 0.25 - heartGroupRef.current.rotation.y) * 0.05;
      heartGroupRef.current.rotation.x += (-mouseRef.current.y * 0.2 - heartGroupRef.current.rotation.x) * 0.05;
    }
    if (pulseRingRef.current) {
      pulseRingRef.current.rotation.z = t * 0.45;
      pulseRingRef.current.scale.set(1 + systole * 0.6, 1 + systole * 0.6, 1);
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.y = -t * 0.28;
    }
  });

  return (
    <group>
      <ambientLight intensity={0.7} />
      <pointLight position={[4, 5, 5]} intensity={1.8} color="#00D084" />
      <pointLight position={[-4, -3, 4]} intensity={1.3} color="#22D3EE" />

      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particlePositions, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.045} color="#00D084" transparent opacity={0.6} />
      </points>

      <group ref={heartGroupRef}>
        {/* Left & Right Ventricular Chambers (sculpted anatomical silhouette) */}
        <mesh position={[-0.22, -0.18, 0]} rotation={[0, 0, -0.22]} scale={[0.92, 1.25, 0.85]}>
          <sphereGeometry args={[0.78, 28, 28]} />
          <meshStandardMaterial
            color="#00D084"
            emissive="#00D084"
            emissiveIntensity={0.45}
            wireframe
            transparent
            opacity={0.78}
          />
        </mesh>
        <mesh position={[0.28, -0.05, 0.05]} rotation={[0, 0, 0.28]} scale={[0.8, 1.1, 0.78]}>
          <sphereGeometry args={[0.68, 24, 24]} />
          <meshStandardMaterial
            color="#22D3EE"
            emissive="#22D3EE"
            emissiveIntensity={0.35}
            transparent
            opacity={0.42}
            roughness={0.2}
          />
        </mesh>

        {/* Left & Right Atria */}
        <mesh position={[-0.45, 0.55, 0.08]}>
          <sphereGeometry args={[0.42, 20, 20]} />
          <meshStandardMaterial color="#00D084" emissive="#00D084" emissiveIntensity={0.45} wireframe />
        </mesh>
        <mesh position={[0.42, 0.52, -0.04]}>
          <sphereGeometry args={[0.38, 20, 20]} />
          <meshStandardMaterial color="#22D3EE" emissive="#22D3EE" emissiveIntensity={0.4} transparent opacity={0.55} />
        </mesh>

        {/* Ascending Aorta & Superior Vena Cava Conduits */}
        <mesh position={[0.02, 1.05, 0.06]} rotation={[0, 0, -0.18]}>
          <cylinderGeometry args={[0.16, 0.22, 0.72, 18]} />
          <meshStandardMaterial color="#22D3EE" emissive="#22D3EE" emissiveIntensity={0.55} />
        </mesh>
        <mesh position={[-0.42, 0.96, -0.06]} rotation={[0, 0, 0.14]}>
          <cylinderGeometry args={[0.12, 0.14, 0.65, 16]} />
          <meshStandardMaterial color="#00D084" emissive="#00D084" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0.32, 0.98, 0.1]} rotation={[0.15, 0, -0.45]}>
          <cylinderGeometry args={[0.1, 0.12, 0.55, 14]} />
          <meshStandardMaterial color="#22D3EE" transparent opacity={0.75} />
        </mesh>
      </group>

      {/* Holographic Telemetry Rings */}
      <mesh ref={pulseRingRef} rotation={[Math.PI / 2.2, 0.2, 0]}>
        <torusGeometry args={[1.65, 0.02, 12, 72]} />
        <meshStandardMaterial color="#00D084" emissive="#00D084" emissiveIntensity={0.8} />
      </mesh>
      <mesh ref={outerRingRef} rotation={[Math.PI / 3, -0.3, 0]}>
        <torusGeometry args={[1.95, 0.014, 10, 72]} />
        <meshStandardMaterial color="#22D3EE" transparent opacity={0.45} />
      </mesh>
    </group>
  );
};

export const HolographicHeart3DCanvas: React.FC<{ className?: string; compact?: boolean }> = ({
  className = '',
  compact = false,
}) => {
  const { reducedMotion } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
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
      className={`relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#03090C] via-[#080F20] to-[#101C26] border border-[#00D084]/25 ${
        compact ? 'h-56' : 'h-72 sm:h-80'
      } ${className}`}
    >
      <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#03090C]/80 border border-[#00D084]/35 text-[10px] font-mono font-bold text-[#00D084]">
        <Activity className="w-3 h-3" />
        <span>HOLOGRAPHIC CARDIAC CORE • DEMO VISUAL</span>
      </div>

      {!reducedMotion && webglAvailable ? (
        <Canvas
          frameloop={inView ? 'always' : 'demand'}
          dpr={[1, 1.6]}
          camera={{ position: [0, 0.25, 4.9], fov: 42 }}
          role="img"
          aria-label="Holographic 3D Anatomical Heart Visualization"
        >
          <AnatomicalHeartMesh mouseRef={mouseRef} />
        </Canvas>
      ) : (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center">
          <div className="w-24 h-24 rounded-full bg-[#00D084]/15 border border-[#00D084]/45 flex items-center justify-center">
            <HeartPulse className="w-10 h-10 text-[#00D084]" />
          </div>
          <span className="mt-3 text-xs font-semibold text-slate-300">
            Static Anatomical Telemetry Preview
          </span>
        </div>
      )}
    </div>
  );
};
