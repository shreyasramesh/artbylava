// The visitor walks between two concentric walls. Coordinates use the
// outside wall radius as one unit and positive z points into the scene.
const innerRadius = 0.65;
const pace = 0.207;
const { sin, cos, max, min, acos, PI } = Math;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const units = 3600;
export type Focus = { step: number; inner: boolean; width: number; height: number };

export function camera(width: number, height: number, intro: number, zoom: number, focus: Focus | null) {
  const f = height * 0.863;
  const inner = !!focus?.inner;
  const distance = focus ? max(f * focus.height / (height * 0.55), f * focus.width / (width * 0.9), 0.17) : 0.18;
  const radius = mix(mix(0.26, 0.835, intro), inner ? min(0.98, innerRadius + distance) : max(0.08, 1 - distance), zoom);
  const yaw = mix(1.726 * intro, inner ? PI : 0, zoom);
  const horizon = height * (0.5 - 0.068 * zoom);
  const cx = -radius * sin(yaw);
  const cz = -radius * cos(yaw);
  const half = width / 2;

  // Trace each cylinder's silhouette. The near intersection occludes the
  // outer wall without requiring a GPU or a WebGL context.
  function wall(inside: boolean) {
    const r = inside ? innerRadius : 1;
    if (inside && radius <= r) return "";
    const top: string[] = [], bottom: string[] = [];
    const tangent = inside ? acos(r / radius) : 0;
    const from = inside ? yaw - tangent : -PI;
    const to = inside ? yaw + tangent : PI;
    const samples = inside ? 128 : 420;
    for (let i = 0; i <= samples; i++) {
      const angle = mix(from, to, i / samples);
      const z = cz + r * cos(angle);
      if (z <= 0.001) continue;
      const x = half + f * (cx + r * sin(angle)) / z;
      const above = horizon - f * 0.169 / z;
      const below = horizon + f * 0.108 / z;
      top.push(x.toFixed(2) + "," + above.toFixed(2));
      bottom.push(x.toFixed(2) + "," + below.toFixed(2));
    }
    return top.length ? "M" + top.join("L") + "L" + bottom.reverse().join("L") + "Z" : "";
  }

  function panel(step: number, inside: boolean, w: number) {
    const r = inside ? innerRadius : 1;
    const angle = yaw + (step * pace - (inside ? 0.49 : 0.76)) * (1 - zoom)
      + step * pace * zoom * (inside ? 1.4 : 1);
    const z = cz + r * cos(angle);
    if (z < 0.025 || (inside && radius * cos(angle - yaw) < r)) return;
    const x = cx + r * sin(angle);
    const y = -0.013;
    const px = half + f * x / z;
    const py = horizon + f * y / z;
    const sign = inside ? -1 : 1;
    const dx = sign * cos(angle), dz = -sign * sin(angle);
    const s = f / (units * z);
    const sx = s * (dx - x * dz / z);
    if (sx <= 0 || px < -w * sx * units || px > width + w * sx * units) return;
    // Project the tangent plane, including the left-to-right depth change.
    const matrix = [sx, -s*y*dz/z, 0, dz/(units*z), 0,s,0,0, 0,0,1,0, 0,0,0,1];
    return {
      transform: "translate3d(" + px + "px," + py + "px,0) matrix3d(" + matrix.join(",") + ") translate(-50%,-50%)",
      zIndex: Math.round(500 - z * 100)
    };
  }
  return { wall, panel, horizon };
}
