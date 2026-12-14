// The path of one thread wound into a ball. Shared by the hero scene (thread-scene.ts) and its static
// fallback, so both draw the same ball.

/**
 * Points along a thread wound into a ball of radius about 1, from the core (first point) to the free end
 * (last point), as x, y, z triples. Each wrap is a great circle whose plane slowly turns, like yarn.
 */
export function yarn(count: number, wraps: number): Float32Array {
  const out = new Float32Array(count * 3);
  // The axis the wraps precess around.
  let kx = 0.32;
  let ky = 0.88;
  let kz = 0.35;
  const length = Math.hypot(kx, ky, kz);
  kx /= length;
  ky /= length;
  kz /= length;
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1);
    const turn = t * wraps * Math.PI * 2;
    const tilt = 1.05 + 0.5 * Math.sin(t * 7.3 + 0.4);
    const precess = t * wraps * 0.57 + 0.7 * Math.sin(t * 3.1);
    // A point on a circle in the XY plane, tilted about X...
    const x0 = Math.cos(turn);
    const y0 = Math.sin(turn) * Math.cos(tilt);
    const z0 = Math.sin(turn) * Math.sin(tilt);
    // ...then turned about the precession axis.
    const c = Math.cos(precess);
    const s = Math.sin(precess);
    const dot = kx * x0 + ky * y0 + kz * z0;
    const x = x0 * c + (ky * z0 - kz * y0) * s + kx * dot * (1 - c);
    const y = y0 * c + (kz * x0 - kx * z0) * s + ky * dot * (1 - c);
    const z = z0 * c + (kx * y0 - ky * x0) * s + kz * dot * (1 - c);
    // The first wraps sit deeper, as the core of a ball does.
    const core = 0.62 + 0.38 * Math.min(1, t * 1.8);
    const r = core * (1 + 0.045 * Math.sin(turn * 0.5 + t * 23) + 0.025 * Math.sin(turn * 1.7 + t * 5));
    out[index * 3] = x * r;
    out[index * 3 + 1] = y * r;
    out[index * 3 + 2] = z * r;
  }
  return out;
}
