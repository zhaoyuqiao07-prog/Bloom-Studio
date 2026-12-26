import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { BouquetDesign } from '../../lib/types';
import { buildGiftVoxelScene } from '../../lib/bouquet3d';
import { InstancedVoxels } from './InstancedVoxels';
import { FloatingVoxelPetals } from './FloatingVoxelPetals';
import type { ZoomRequest } from './QrSculpture';

export interface GiftCameraRequest {
  mode: 'home' | 'front' | 'top';
  nonce: number;
}

interface GiftCameraRigProps {
  fitHeight: number;
  fitWidth: number;
  targetPos: [number, number, number];
  cameraRequest: GiftCameraRequest;
  zoomRequest: ZoomRequest;
  autoRotate: boolean;
  onOrbitStart?: () => void;
}

function GiftCameraRig({ fitHeight, fitWidth, targetPos, cameraRequest, zoomRequest, autoRotate, onOrbitStart }: GiftCameraRigProps) {
  const { camera, size } = useThree();
  const controlsRef = useRef<any>(null);
  const aspect = Math.max(0.52, size.width / Math.max(1, size.height));
  const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
  const fitDistance = Math.max(fitHeight, fitWidth / aspect) / (2 * Math.tan(fov / 2));
  const fitRef = useRef(fitDistance);
  fitRef.current = fitDistance;
  const lastReq = useRef(-1);
  const lastZoom = useRef(-1);
  const lastFit = useRef(fitDistance);
  const target = useMemo(() => new THREE.Vector3(...targetPos), [targetPos]);

  const applyView = (mode: GiftCameraRequest['mode']) => {
    const cam = camera as THREE.PerspectiveCamera;
    const d = fitRef.current;
    if (mode === 'top') cam.position.set(target.x, target.y + d + 1.1, target.z + 0.02);
    else if (mode === 'front') cam.position.set(target.x, target.y + 0.14, target.z + d);
    else {
      // A three-quarter elevated angle so the dome depth and open paper cone
      // read as real 3D volume on first load, not a flat frontal arrangement.
      const dir = new THREE.Vector3(0.42, 0.34, 0.84).normalize();
      cam.position.set(target.x + dir.x * d, target.y + dir.y * d, target.z + dir.z * d);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  };

  useEffect(() => {
    if (lastReq.current === cameraRequest.nonce) return;
    lastReq.current = cameraRequest.nonce;
    applyView(cameraRequest.mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraRequest, camera, target]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  }, [target]);

  useEffect(() => {
    if (lastZoom.current === zoomRequest.nonce) return;
    lastZoom.current = zoomRequest.nonce;
    if (zoomRequest.type === 'reset') return;
    const cam = camera as THREE.PerspectiveCamera;
    const offset = cam.position.clone().sub(target);
    const factor = zoomRequest.type === 'in' ? 0.84 : 1 / 0.84;
    const next = THREE.MathUtils.clamp(offset.length() * factor, fitRef.current * 0.55, fitRef.current * 1.65);
    offset.setLength(next);
    cam.position.copy(target).add(offset);
    cam.updateProjectionMatrix();
    controlsRef.current?.update();
  }, [zoomRequest, camera, target]);

  useEffect(() => {
    if (lastFit.current === fitDistance) return;
    const ratio = fitDistance / lastFit.current;
    lastFit.current = fitDistance;
    const cam = camera as THREE.PerspectiveCamera;
    const offset = cam.position.clone().sub(target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * ratio, fitDistance * 0.55, fitDistance * 1.65));
    cam.position.copy(target).add(offset);
    cam.updateProjectionMatrix();
    controlsRef.current?.update();
  }, [fitDistance, camera, target]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan
      enableZoom
      zoomToCursor
      screenSpacePanning
      autoRotate={autoRotate}
      autoRotateSpeed={0.55}
      minDistance={fitDistance * 0.55}
      maxDistance={fitDistance * 1.7}
      minPolarAngle={0.04}
      maxPolarAngle={Math.PI - 0.04}
      onStart={() => onOrbitStart?.()}
    />
  );
}

interface GiftBouquet3DProps {
  design: BouquetDesign;
  cameraRequest: GiftCameraRequest;
  zoomRequest: ZoomRequest;
  autoRotate?: boolean;
  onOrbitStart?: () => void;
}

/** Interactive 3D voxel reconstruction of the exact saved bouquet. */
export function GiftBouquet3D({ design, cameraRequest, zoomRequest, autoRotate = false, onOrbitStart }: GiftBouquet3DProps) {
  const scene = useMemo(() => buildGiftVoxelScene(design), [design]);
  const petalPalette = useMemo(() => {
    const colors = design.flowers.slice(0, 5).map((f) => f.colorId);
    void colors;
    return ['#EAC8D5', '#C8BCEB', '#B7D3C0', '#F4C9D6', '#F7D9C4', '#FFFDF9', '#A8B8D7'];
  }, [design.flowers]);

  return (
    <Canvas
      dpr={[1, 2]}
      shadows
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ fov: 34, position: [0.55, 0.55, 10], near: 0.1, far: 100 }}
      style={{ width: '100%', height: '100%', touchAction: 'none' }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <ambientLight intensity={0.82} />
      <hemisphereLight args={['#FFFDF9', '#D6C5D6', 0.55]} />
      <directionalLight
        position={[5, 8, 7]}
        intensity={1.55}
        color="#FFF5E8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={4.5}
        shadow-camera-bottom={-4.5}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-6, 3, 4]} intensity={0.5} color="#E3D6FA" />
      <InstancedVoxels voxels={scene.voxels} castShadow receiveShadow roughness={0.78} metalness={0.02} />
      <FloatingVoxelPetals count={24} mode="cloud" palette={petalPalette} />
      <ContactShadows position={[0, -1.94, 0]} opacity={0.36} scale={8} blur={2.4} far={4} resolution={512} frames={1} color="#5C4A55" />
      <GiftCameraRig
        fitHeight={scene.camera.fitHeight}
        fitWidth={scene.camera.fitWidth}
        targetPos={scene.camera.target}
        cameraRequest={cameraRequest}
        zoomRequest={zoomRequest}
        autoRotate={autoRotate}
        onOrbitStart={onOrbitStart}
      />
    </Canvas>
  );
}
