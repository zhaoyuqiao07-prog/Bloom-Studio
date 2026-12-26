/**
 * Pure two-finger gesture math for direct on-canvas flower editing.
 *
 * Screen coordinates are used directly: +x is right, +y is down, so the
 * `atan2(dy, dx)` angle grows clockwise — the same direction as CSS rotate().
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface TwoPointerMetrics {
  /** Distance between the two fingers in CSS pixels. */
  dist: number;
  /** Direction of the line from finger A to finger B, in radians. */
  angle: number;
}

export interface PinchTransformInput {
  startDist: number;
  startAngle: number;
  origScale: number;
  origRotation: number;
  a: Point2D;
  b: Point2D;
  scaleMin?: number;
  scaleMax?: number;
  rotationMin?: number;
  rotationMax?: number;
}

export interface PinchTransformResult {
  scale: number;
  rotation: number;
  dist: number;
  angle: number;
  angleDelta: number;
}

export const GESTURE_SCALE_MIN = 0.5;
export const GESTURE_SCALE_MAX = 2.4;
export const GESTURE_ROTATION_MIN = -90;
export const GESTURE_ROTATION_MAX = 90;

/** Below this span the pinch ratio becomes too noisy, so we clamp the reference span. */
const MIN_REFERENCE_SPAN = 10;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function measureTwoPointers(a: Point2D, b: Point2D): TwoPointerMetrics {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
}

/** Shortest signed rotation from `fromRad` to `toRad`, in degrees within (-180, 180]. */
export function angleDeltaDeg(fromRad: number, toRad: number): number {
  let deg = ((toRad - fromRad) * 180) / Math.PI;
  deg = ((((deg + 180) % 360) + 360) % 360) - 180;
  return deg;
}

export function computePinchTransform(input: PinchTransformInput): PinchTransformResult {
  const { dist, angle } = measureTwoPointers(input.a, input.b);
  const safeStart = Math.max(input.startDist, MIN_REFERENCE_SPAN);
  const ratio = dist / safeStart;
  const scaleMin = input.scaleMin ?? GESTURE_SCALE_MIN;
  const scaleMax = input.scaleMax ?? GESTURE_SCALE_MAX;
  const rotationMin = input.rotationMin ?? GESTURE_ROTATION_MIN;
  const rotationMax = input.rotationMax ?? GESTURE_ROTATION_MAX;

  const scale = clamp(Number((input.origScale * ratio).toFixed(2)), scaleMin, scaleMax);
  const angleDelta = angleDeltaDeg(input.startAngle, angle);
  const rotation = clamp(Math.round(input.origRotation + angleDelta), rotationMin, rotationMax);

  return { scale, rotation, dist, angle, angleDelta };
}
