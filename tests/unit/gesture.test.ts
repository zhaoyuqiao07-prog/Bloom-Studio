import { describe, expect, it } from 'vitest';
import {
  angleDeltaDeg,
  applyWheelRotation,
  computePinchTransform,
  computeTrackpadTransform,
  measureTwoPointers,
  type PinchTransformInput,
} from '../../src/lib/gesture';

const BASE: PinchTransformInput = {
  startDist: 100,
  startAngle: 0,
  origScale: 1,
  origRotation: 0,
  a: { x: 0, y: 0 },
  b: { x: 100, y: 0 },
};

describe('two-finger gesture math', () => {
  it('measures finger distance and direction', () => {
    const m = measureTwoPointers({ x: 10, y: 10 }, { x: 13, y: 14 });
    expect(m.dist).toBeCloseTo(5, 6);
    expect(m.angle).toBeCloseTo(Math.atan2(4, 3), 6);
  });

  it('spreading fingers apart scales the flower up', () => {
    const r = computePinchTransform({ ...BASE, b: { x: 150, y: 0 } });
    expect(r.scale).toBe(1.5);
    expect(r.rotation).toBe(0);
  });

  it('pinching fingers together scales the flower down', () => {
    const r = computePinchTransform({ ...BASE, origScale: 1.6, b: { x: 50, y: 0 } });
    expect(r.scale).toBe(0.8);
    expect(r.rotation).toBe(0);
  });

  it('twisting the finger line clockwise rotates the flower clockwise', () => {
    // Rotate B 30° clockwise around A in screen coordinates (y grows down).
    const rad = (30 * Math.PI) / 180;
    const b = { x: Math.cos(rad) * 100, y: Math.sin(rad) * 100 };
    const r = computePinchTransform({ ...BASE, b });
    expect(r.angleDelta).toBeCloseTo(30, 6);
    expect(r.rotation).toBe(30);
    expect(r.scale).toBe(1);
  });

  it('combines pinch scale and twist rotation in a single frame', () => {
    const rad = (-40 * Math.PI) / 180;
    const b = { x: Math.cos(rad) * 120, y: Math.sin(rad) * 120 };
    const r = computePinchTransform({ ...BASE, origScale: 1.2, origRotation: 10, b });
    expect(r.scale).toBe(1.44);
    expect(r.rotation).toBe(-30);
  });

  it('takes the short way around the ±180° boundary', () => {
    const from = (170 * Math.PI) / 180;
    const to = (-170 * Math.PI) / 180;
    expect(angleDeltaDeg(from, to)).toBeCloseTo(20, 6);
    expect(angleDeltaDeg(to, from)).toBeCloseTo(-20, 6);
  });

  it('clamps scale to the panel range', () => {
    expect(computePinchTransform({ ...BASE, origScale: 1, b: { x: 500, y: 0 } }).scale).toBe(2.4);
    expect(computePinchTransform({ ...BASE, origScale: 1, b: { x: 5, y: 0 } }).scale).toBe(0.5);
  });

  it('clamps rotation to the panel range', () => {
    const cw = { x: 0, y: 200 };
    const ccw = { x: 0, y: -200 };
    expect(computePinchTransform({ ...BASE, b: cw }).rotation).toBe(90);
    expect(computePinchTransform({ ...BASE, b: ccw }).rotation).toBe(-90);
  });

  it('stays finite when fingers start almost on top of each other', () => {
    const r = computePinchTransform({
      ...BASE,
      startDist: 0,
      a: { x: 50, y: 50 },
      b: { x: 50, y: 50 },
    });
    expect(Number.isFinite(r.scale)).toBe(true);
    expect(Number.isFinite(r.rotation)).toBe(true);
    expect(r.scale).toBeGreaterThanOrEqual(0.5);
    expect(r.scale).toBeLessThanOrEqual(2.4);
  });
});

describe('desktop trackpad transforms', () => {
  it('applies Safari gesture scale and rotation from the gesture start snapshot', () => {
    const r = computeTrackpadTransform({
      origScale: 1.2,
      origRotation: 10,
      gestureScale: 1.25,
      gestureRotation: 35,
    });
    expect(r.scale).toBe(1.5);
    expect(r.rotation).toBe(45);
  });

  it('clamps trackpad scale and rotation to the same panel range', () => {
    expect(computeTrackpadTransform({ origScale: 1, origRotation: 0, gestureScale: 10, gestureRotation: 400 })).toEqual({
      scale: 2.4,
      rotation: 90,
    });
    expect(computeTrackpadTransform({ origScale: 1, origRotation: 0, gestureScale: 0.1, gestureRotation: -400 })).toEqual({
      scale: 0.5,
      rotation: -90,
    });
  });

  it('handles missing or invalid gesture values safely', () => {
    const r = computeTrackpadTransform({
      origScale: 1,
      origRotation: 12,
      gestureScale: Number.NaN,
      gestureRotation: Number.POSITIVE_INFINITY,
    });
    expect(r).toEqual({ scale: 1, rotation: 12 });
  });

  it('rotates clockwise for a rightward two-finger swipe and counter-clockwise for leftward', () => {
    expect(applyWheelRotation(0, 20)).toBe(5);
    expect(applyWheelRotation(0, -20)).toBe(-5);
    // small trackpad deltas accumulate instead of rounding to zero
    expect(applyWheelRotation(applyWheelRotation(applyWheelRotation(0, 1), 1), 1)).toBeCloseTo(0.75, 6);
  });

  it('caps a single wheel event and clamps the total rotation', () => {
    expect(applyWheelRotation(0, 1000)).toBe(8);
    expect(applyWheelRotation(0, -1000)).toBe(-8);
    expect(applyWheelRotation(88, 100)).toBe(90);
    expect(applyWheelRotation(-88, -100)).toBe(-90);
    expect(applyWheelRotation(30, Number.NaN)).toBe(30);
  });
});
