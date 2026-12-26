import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { QrMatrix } from '../../lib/qr';
import type { BouquetDesign } from '../../lib/types';
import { buildQrVoxelScene, type QrVoxelScene, type Voxel } from '../../lib/voxel';
import { InstancedVoxels } from './InstancedVoxels';
import { FloatingVoxelPetals } from './FloatingVoxelPetals';

export interface CameraRequest {
  mode: 'top' | '3d';
  nonce: number;
}

export interface ZoomRequest {
  type: 'in' | 'out' | 'reset';
  nonce: number;
}

interface QrCameraRigProps {
  extent: number;
  cameraRequest: CameraRequest;
  zoomRequest: ZoomRequest;
  spin: boolean;
  onOrbitStart?: () => void;
}

function QrCameraRig({ extent, cameraRequest, zoomRequest, spin, onOrbitStart }: QrCameraRigProps) {
  const { camera, size } = useThree();
  const controlsRef = useRef<any>(null);
  const fitZoom = Math.max(8, Math.min(size.width, size.height) / extent);
  const fitRef = useRef(fitZoom);
  fitRef.current = fitZoom;
  const lastReq = useRef(-1);
  const lastZoom = useRef(-1);
  const lastFit = useRef(fitZoom);
  const target = useMemo(() => new THREE.Vector3(0, 0.06, 0), []);

  // Apply explicit camera requests (Top / 3D / Reset). User orbiting never triggers this.
  useEffect(() => {
    if (lastReq.current === cameraRequest.nonce) return;
    lastReq.current = cameraRequest.nonce;
    const cam = camera as THREE.OrthographicCamera;
    const controls = controlsRef.current;
    // Flush any residual damping inertia from a prior 3D orbit BEFORE setting
    // the requested pose, so Top snaps exactly upright and stays upright.
    if (controls) {
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
    }
    if (cameraRequest.mode === 'top') {
      cam.position.set(0, 20, 0.012);
      cam.zoom = fitRef.current;
    } else {
      // Lower, side-leaning angle so the tall voxel bouquet dome is clearly 3D.
      cam.position.set(7.2, 6.0, 10.6);
      cam.zoom = fitRef.current * 0.78;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  }, [cameraRequest, camera, target]);

  // Attach the target once controls have mounted.
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  }, [target]);

  // Zoom buttons
  useEffect(() => {
    if (lastZoom.current === zoomRequest.nonce) return;
    lastZoom.current = zoomRequest.nonce;
    if (zoomRequest.type === 'reset') return;
    const cam = camera as THREE.OrthographicCamera;
    const factor = zoomRequest.type === 'in' ? 1.22 : 1 / 1.22;
    cam.zoom = THREE.MathUtils.clamp(cam.zoom * factor, fitRef.current * 0.6, fitRef.current * 2.6);
    cam.updateProjectionMatrix();
    controlsRef.current?.update();
  }, [zoomRequest, camera]);

  // Keep the framing sensible when the viewport resizes.
  useEffect(() => {
    if (lastFit.current === fitZoom) return;
    const ratio = fitZoom / lastFit.current;
    lastFit.current = fitZoom;
    const cam = camera as THREE.OrthographicCamera;
    cam.zoom = THREE.MathUtils.clamp(cam.zoom * ratio, fitZoom * 0.6, fitZoom * 2.6);
    cam.updateProjectionMatrix();
  }, [fitZoom, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.09}
      enablePan
      enableZoom
      zoomToCursor
      screenSpacePanning
      autoRotate={spin}
      autoRotateSpeed={0.55}
      minZoom={fitZoom * 0.6}
      maxZoom={fitZoom * 2.6}
      onStart={() => onOrbitStart?.()}
    />
  );
}

function QrBoard({ scene, voxels, scanMode }: { scene: QrVoxelScene; voxels: Voxel[]; scanMode: boolean }) {
  const { board } = scene;
  const bw = board.width;
  // In 3D admire mode the plinth reads as the creator's wrapping paper + ribbon;
  // in Top scan mode it stays a clean, high-contrast cream board for decoding.
  const paperTone = scanMode ? board.frameColor : board.paperColor;
  const ribbonTone = scanMode ? board.baseColor : board.ribbonColor || board.baseColor;
  const topTone = scanMode ? board.topColor : board.paperColor;
  return (
    <group>
      {/* stepped plinth: ribbon base → wrapping-paper cone → paper-topped QR board */}
      <mesh position={[0, -0.56, 0]}>
        <boxGeometry args={[bw + 0.52, 0.08, bw + 0.52]} />
        <meshStandardMaterial color={ribbonTone} roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh position={[0, -0.34, 0]}>
        <boxGeometry args={[bw + 0.34, 0.4, bw + 0.34]} />
        <meshStandardMaterial color={paperTone} roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[bw, 0.12, bw]} />
        <meshStandardMaterial color={topTone} roughness={0.93} metalness={0} />
      </mesh>
      {/* Ribbon band across the wrapped paper, visible only in 3D admire mode. */}
      {!scanMode && board.ribbonColor && (
        <mesh position={[0, -0.34, 0]}>
          <boxGeometry args={[bw + 0.36, 0.13, bw + 0.36]} />
          <meshStandardMaterial color={board.ribbonColor} roughness={0.78} metalness={0.02} />
        </mesh>
      )}
      <InstancedVoxels voxels={voxels} roughness={0.68} metalness={0.02} />
    </group>
  );
}

interface QrSculptureProps {
  matrix: QrMatrix;
  cameraRequest: CameraRequest;
  zoomRequest: ZoomRequest;
  spin?: boolean;
  onOrbitStart?: () => void;
  /** True while the camera is in the straight-down scan orientation. */
  scanMode?: boolean;
  /** Saved bouquet design → supplies the bloom palette and paper/ribbon colors. */
  design?: BouquetDesign;
}

/**
 * SCAN TO BLOOM sculpture: an orthographic Three.js scene whose top view is the
 * exact QR matrix while its 3D / side view is a tall voxel flower-bouquet dome
 * with stems, leaves and volumetric blooms in the creator's own colours.
 * OrbitControls allow free 360° inspection while "Top" snaps back to the
 * scan-ready orientation.
 *
 * In scan mode the lighting is flattened and floating petals / contact shadows
 * are hidden, so the rendered top view stays high-contrast for real scanners.
 */
export function QrSculpture({
  matrix,
  cameraRequest,
  zoomRequest,
  spin = false,
  onOrbitStart,
  scanMode = false,
  design,
}: QrSculptureProps) {
  const scene = useMemo(() => buildQrVoxelScene(matrix, { design }), [matrix, design]);
  const colorScene = useMemo(() => buildQrVoxelScene(matrix, { scanCaps: false, design }), [matrix, design]);

  return (
    <Canvas
      orthographic
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ position: [0, 20, 0.012], zoom: 42, near: 0.1, far: 120 }}
      style={{ width: '100%', height: '100%', touchAction: 'none' }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <ambientLight intensity={scanMode ? 1.05 : 0.95} />
      <hemisphereLight args={['#FFFDF9', '#D9C8D6', scanMode ? 0.35 : 0.5]} />
      <directionalLight position={[5, 14, 7]} intensity={scanMode ? 0.5 : 1.5} color="#FFF6EA" />
      <directionalLight position={[-7, 6, -5]} intensity={scanMode ? 0.16 : 0.45} color="#D9CCF5" />
      <QrBoard scene={scene} voxels={scanMode ? scene.voxels : colorScene.voxels} scanMode={scanMode} />
      {!scanMode && (
        <FloatingVoxelPetals count={22} mode="ring" ringRadius={scene.board.width / 2 + 0.64} />
      )}
      {!scanMode && (
        <ContactShadows position={[0, -0.615, 0]} opacity={0.34} scale={scene.board.width * 2.15} blur={2.3} far={6} resolution={512} frames={1} color="#5C4A55" />
      )}
      <QrCameraRig
        extent={scene.board.extent}
        cameraRequest={cameraRequest}
        zoomRequest={zoomRequest}
        spin={spin}
        onOrbitStart={onOrbitStart}
      />
    </Canvas>
  );
}
