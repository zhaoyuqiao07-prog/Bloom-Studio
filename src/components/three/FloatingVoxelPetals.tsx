import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface FloatingVoxelPetalsProps {
  count?: number;
  /** Ring mode keeps petals outside a QR board; cloud mode surrounds a bouquet. */
  mode?: 'ring' | 'cloud';
  ringRadius?: number;
  palette?: string[];
}

interface PetalConfig {
  color: string;
  size: number;
  radius: number;
  angle: number;
  speed: number;
  y: number;
  bob: number;
  bobSpeed: number;
  phase: number;
  spin: number;
}

const DEFAULT_PALETTE = ['#EAC8D5', '#C8BCEB', '#B7D3C0', '#F4C9D6', '#F7D9C4', '#FFFDF9', '#A8B8D7'];

function hash(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Slowly drifting voxel petals — purely decorative, never blocks pointer input. */
export function FloatingVoxelPetals({ count = 20, mode = 'ring', ringRadius = 7.4, palette = DEFAULT_PALETTE }: FloatingVoxelPetalsProps) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);

  const configs = useMemo<PetalConfig[]>(() => {
    return Array.from({ length: count }, (_, i) => {
      const baseAngle = (i / count) * Math.PI * 2 + hash(i, 1) * 0.4;
      if (mode === 'ring') {
        return {
          color: palette[i % palette.length],
          size: 0.14 + hash(i, 2) * 0.1,
          radius: ringRadius + hash(i, 3) * 0.42,
          angle: baseAngle,
          speed: (i % 2 === 0 ? 1 : -1) * (0.035 + hash(i, 4) * 0.04),
          y: 0.22 + hash(i, 5) * 0.55,
          bob: 0.1 + hash(i, 6) * 0.08,
          bobSpeed: 0.5 + hash(i, 7) * 0.5,
          phase: hash(i, 8) * Math.PI * 2,
          spin: (hash(i, 9) - 0.5) * 0.5,
        };
      }
      return {
        color: palette[i % palette.length],
        size: 0.11 + hash(i, 2) * 0.09,
        radius: 2.35 + hash(i, 3) * 1.15,
        angle: baseAngle,
        speed: (i % 2 === 0 ? 1 : -1) * (0.05 + hash(i, 4) * 0.06),
        y: -1.45 + hash(i, 5) * 3.9,
        bob: 0.14 + hash(i, 6) * 0.12,
        bobSpeed: 0.45 + hash(i, 7) * 0.5,
        phase: hash(i, 8) * Math.PI * 2,
        spin: (hash(i, 9) - 0.5) * 0.7,
      };
    });
  }, [count, mode, ringRadius, palette]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    configs.forEach((c, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      const a = c.angle + t * c.speed;
      mesh.position.set(Math.cos(a) * c.radius, c.y + Math.sin(t * c.bobSpeed + c.phase) * c.bob, Math.sin(a) * c.radius);
      mesh.rotation.set(t * c.spin * 0.8 + c.phase, t * c.spin + c.phase * 0.5, Math.sin(t * 0.4 + c.phase) * 0.4);
    });
  });

  return (
    <group>
      {configs.map((c, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            refs.current[i] = mesh;
          }}
          position={[Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius]}
        >
          <boxGeometry args={[c.size, c.size * 0.5, c.size * 0.82]} />
          <meshStandardMaterial color={c.color} roughness={0.62} metalness={0} emissive={c.color} emissiveIntensity={0.16} />
        </mesh>
      ))}
    </group>
  );
}
