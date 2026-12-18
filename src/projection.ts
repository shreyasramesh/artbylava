// Geometry is measured in gallery units. The camera walks along a circle in
// the XZ plane. Each painting is tangent to one of the two concentric walls.
type Vec = [number, number, number];
export type Pose = { eye: Vec; aim: Vec };
export type Focus = { step: number; inner: boolean; plaque: boolean };
export const spacing = 2.5 / 12;
export const units = 300;
const { sin, cos, atan2, hypot, acos, PI } = Math;
const polar = (r: number, a: number, y: number): Vec => [r * sin(a), y, r * cos(a)];
const dot = (a: Vec, b: Vec) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const minus = (a: Vec, b: Vec): Vec => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const unit = (v: Vec) => {
  const length = hypot(...v);
  return v.map(n => n / length) as Vec;
};
const surface = (inner: boolean) => inner ? 7.46 : 11.94;
const angleAt = (step: number, inner: boolean) => step * spacing + (inner ? 0.04 : 0);

export function stroll(angle: number, x = 0, y = 0, time = 0, entrance = false): Pose {
  const radius = entrance ? 9.7 / Math.sqrt(10) : 9.7;
  const a = entrance ? angle - Math.atan(3) : angle;
  return {
    eye: polar(radius, a, 1.55 + 0.012 * sin(time * 1.4)),
    aim: polar(radius, a + 0.32 + x * 0.25, 1.5 + y * 0.25)
  };
}

export function closeUp({ step, inner, plaque }: Focus): Pose {
  const a = angleAt(step, inner);
  const r = surface(inner);
  const height = plaque ? 1.55 : 1.6;
  return {
    eye: polar(r + (inner ? 2.2 : -2.2), a, height),
    aim: polar(r, a, height - 0.3)
  };
}

export function blend(from: Pose, to: Pose, amount: number): Pose {
  const lerp = (a: Vec, b: Vec) => a.map((v,i) => v + (b[i]-v) * amount) as Vec;
  return { eye: lerp(from.eye, to.eye), aim: lerp(from.aim, to.aim) };
}

export function camera(width: number, height: number, { eye, aim }: Pose) {
  const f = height / (2 * Math.tan(31 * PI / 180));
  const forward = unit(minus(aim, eye));
  const right = unit([-forward[2], 0, forward[0]]);
  const down: Vec = [forward[1]*right[2], -hypot(forward[0], forward[2]), -forward[1]*right[0]];
  const radius = hypot(eye[0], eye[2]);
  const viewAngle = atan2(forward[0], forward[2]);
  const radialAngle = atan2(eye[0], eye[2]);
  const progress = Math.max(0, Math.min(1, (radius - 7.6) / 1.6));
  const innerOpacity = progress * progress * (3 - 2 * progress);

  function project(point: Vec) {
    const delta = minus(point, eye);
    const depth = dot(delta, forward);
    if (depth < 0.04) return;
    const x = dot(delta, right) / depth;
    const y = dot(delta, down) / depth;
    return { x, y, depth, px: width / 2 + f*x, py: height / 2 + f*y };
  }

  // Draw the visible arc of the wall and the floor beneath it. During the
  // entrance the camera looks across the atrium and can see its circular edge.
  function arc(r: number, inside: boolean, floor = false) {
    const middle = inside ? radialAngle : viewAngle;
    const span = inside ? acos(r / radius) : PI;
    const segments = inside ? 96 : 240;
    const top = [], bottom = [];
    for (let i = 0; i <= segments; i++) {
      const angle = middle + span * (2 * i / segments - 1);
      const p = project(polar(r, angle, 0));
      const q = floor ? undefined : project(polar(r, angle, 3.6));
      if (p) bottom.push(p.px.toFixed(1) + "," + p.py.toFixed(1));
      if (q) top.push(q.px.toFixed(1) + "," + q.py.toFixed(1));
    }
    const points = bottom.concat(top.reverse());
    return points.length ? "M" + points.join("L") + "Z" : "";
  }

  function panel(step: number, inner: boolean, w: number, plaque: boolean) {
    const angle = angleAt(step, inner);
    const r = surface(inner);
    if (inner && radius * cos(angle - radialAngle) <= r) return;
    const point = project(polar(r, angle, plaque ? 1.55 : 1.6));
    if (!point) return;
    const { x, y, depth, px, py } = point;
    const sign = inner ? 1 : -1;
    const scale = f / (units * depth);
    // The two local axes become columns of a projective CSS transform. Both
    // axes contribute depth when the visitor looks up or down.
    function column(axis: Vec) {
      const z = dot(axis, forward);
      return [scale * (dot(axis, right) - x*z), scale * (dot(axis, down) - y*z), 0, z/(units*depth)];
    }
    const h = column([sign * cos(angle), 0, -sign * sin(angle)]);
    const v = column([0,-1,0]);
    const margin = Math.max(w, 2.5) * units * Math.abs(h[0]);
    if (h[0] <= 0 || px < -margin || px > width + margin) return;
    const matrix = [...h, ...v, 0,0,1,0, 0,0,0,1];
    return {
      transform: "translate3d(" + px + "px," + py + "px,0) matrix3d(" + matrix.join(",") + ") translate(-50%,-50%)",
      zIndex: Math.round(500 - depth * 10)
    };
  }
  return {
    innerOpacity, panel, outer: arc(12, false),
    inner: innerOpacity > 0 ? arc(7.4, true) : "",
    floor: arc(12.2, false, true) + (radius < 7.2 ? arc(7.2, false, true) : "")
  };
}
