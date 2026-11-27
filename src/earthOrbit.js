// Geometry and timing of the tilted orbit behind "Around the Earth" in the Year in Review. Pure (no React, no DOM) so Node can test it.
// Every lap is one turn of an outward spiral, so each lap becomes its own ring. Seen at an angle, the airliner
// passes behind the Earth (depth below 0) and comes round the front (depth above 0).
export const TAU = Math.PI * 2;
export const ORBIT = { w: 340, h: 160, cx: 170, cy: 82, r0: 48, flat: 0.3, tilt: -0.22 };   // panel, centre, first ring, how squashed, tilt (radians)

export const ringStep = laps => Math.min(8, 80 / Math.ceil(laps));   // gap between rings (px); smaller for a big year so they all fit
export const orbitMs = laps => Math.min(9000, 2200 + laps * 450);    // longer for more laps, but never more than 9 s

// Where the airliner is after `angle` radians of flying: [x, y, depth].
export function orbitPoint(angle, laps) {
  const { cx, cy, r0, flat, tilt } = ORBIT;
  const r = r0 + ringStep(laps) * angle / TAU, x = r * Math.cos(angle), y = r * Math.sin(angle) * flat;
  return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt), Math.sin(angle)];
}

// One SVG path per lap (the last may be partial). a0 and a1 are the angles it starts and ends at.
export function lapRings(laps) {
  return Array.from({ length: Math.ceil(laps) }, (_, i) => {
    const a0 = i * TAU, a1 = Math.min((i + 1) * TAU, laps * TAU);
    let d = "";
    for (let a = a0; ; a += 0.06) {
      const aa = Math.min(a, a1), p = orbitPoint(aa, laps);
      d += `${d ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
      if (aa >= a1) break;
    }
    return { a0, a1, d };
  });
}

// How far round the airliner has flown t ms after the start: slow take-off, cruise, slow finish.
export function orbitState(t, laps) {
  const ms = orbitMs(laps), u = Math.max(0, Math.min(1, t / ms));
  const angle = (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2) * laps * TAU;
  return { angle, lap: Math.min(Math.ceil(laps), Math.floor(angle / TAU) + 1), done: t >= ms };
}
