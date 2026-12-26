import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Voxel } from '../../lib/voxel';

interface InstancedVoxelsProps {
  voxels: Voxel[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  roughness?: number;
  metalness?: number;
}

interface VoxelGroup {
  key: string;
  color: string;
  opacity: number;
  items: Voxel[];
}

/**
 * Renders any number of axis-aligned voxels using one InstancedMesh per colour.
 * Keeps the QR sculpture (2000+ blocks) and the gift bouquet smooth on mobile.
 */
export function InstancedVoxels({ voxels, castShadow = false, receiveShadow = false, roughness = 0.8, metalness = 0.02 }: InstancedVoxelsProps) {
  const groups = useMemo<VoxelGroup[]>(() => {
    const map = new Map<string, VoxelGroup>();
    for (const v of voxels) {
      const opacity = v.opacity ?? 1;
      const key = `${v.color}|${opacity}`;
      let g = map.get(key);
      if (!g) {
        g = { key, color: v.color, opacity, items: [] };
        map.set(key, g);
      }
      g.items.push(v);
    }
    return Array.from(map.values()).map((g) => ({ ...g, key: `${g.key}|${g.items.length}` }));
  }, [voxels]);

  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const meshRefs = useRef<Record<string, THREE.InstancedMesh | null>>({});

  // The geometry is passed via `args`, so R3F does not auto-dispose it on unmount.
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const matrix = new THREE.Matrix4();
    for (const group of groups) {
      const mesh = meshRefs.current[group.key];
      if (!mesh) continue;
      group.items.forEach((v, i) => {
        if (v.rot) {
          // Rigid orientation: rotate the scaled local box by the 3×3 basis,
          // then translate to the voxel centre.
          const r = v.rot;
          matrix.set(
            r[0] * v.w, r[1] * v.h, r[2] * v.d, v.x,
            r[3] * v.w, r[4] * v.h, r[5] * v.d, v.y,
            r[6] * v.w, r[7] * v.h, r[8] * v.d, v.z,
            0, 0, 0, 1,
          );
          mesh.setMatrixAt(i, matrix);
        } else {
          dummy.position.set(v.x, v.y, v.z);
          dummy.rotation.set(0, v.ry ?? 0, 0);
          dummy.scale.set(v.w, v.h, v.d);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [groups]);

  return (
    <>
      {groups.map((g) => (
        <instancedMesh
          key={g.key}
          ref={(mesh) => {
            meshRefs.current[g.key] = mesh;
          }}
          args={[geometry, undefined, g.items.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
        >
          <meshStandardMaterial
            color={g.color}
            roughness={roughness}
            metalness={metalness}
            transparent={g.opacity < 1}
            opacity={g.opacity}
            depthWrite={g.opacity >= 1}
          />
        </instancedMesh>
      ))}
    </>
  );
}
