// Timeline of the Moon flight in the Year in Review. Pure (no React, no DOM) so Node can test it.
// One smooth speed curve for the whole trip: slow lift-off, cruise, easing down round the Moon, speeding up
// for home, settling where the year's distance ends. Lo, La, Lb are the lengths of the out leg, the loop round
// the Moon and the return leg; totalKm is the distance flown. Returns t (ms) => where the craft is at that moment.
import { MOON_KM, ROUND_KM } from "./yearStats.js";

export const FLIGHT_MS = 9000;

export function makeFlight(Lo, La, Lb, totalKm) {
  const P = Math.min(1, totalKm / ROUND_KM);          // share of the Moon round trip flown
  const fb = Math.max(0, (P - 0.5) / 0.5);             // share of the way home flown
  const S = P < 0.5 ? P / 0.5 * Lo : Lo + La + fb * Lb;   // path length flown (stops on the way out if short of the Moon)
  const kmScale = Math.max(1, totalKm / ROUND_KM);     // over one round trip, the counter still ends on the real total
  const yearEnd = P < 0.5 ? `YEAR END · ${Math.round(P / 0.5 * 100)}% OF THE WAY TO THE MOON`
    : P < 1 ? `YEAR END · ${Math.round(fb * 100)}% OF THE WAY HOME` : "YEAR END · BACK HOME";
  const xm = S ? (Lo + La / 2) / S : 1;                 // where the Moon sits along the flown path
  const speed = x => Math.max(0.1, Math.sin(Math.PI * x) ** 0.8) * (1 - 0.5 * Math.exp(-(((x - xm) / 0.1) ** 2)));
  const N = 400, cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + 1 / speed((i - 0.5) / N));   // time needed for each slice of the path

  return t => {
    const f = Math.max(0, Math.min(1, t / FLIGHT_MS)) * cum[N];
    let i = 1;
    while (i < N && cum[i] < f) i++;
    const x = Math.min(1, (i - 1 + (f - cum[i - 1]) / (cum[i] - cum[i - 1])) / N), s = x * S;
    const done = t >= FLIGHT_MS;
    if (s <= Lo) { const u = Lo ? s / Lo : 0; return { s, k: "o", u, km: u * MOON_KM * kmScale, stat: done ? yearEnd : t < 900 ? "LAUNCH" : "OUTBOUND", flame: t < 1300, done }; }
    if (s <= Lo + La) return { s, k: "a", u: (s - Lo) / La, km: MOON_KM * kmScale, stat: "MOON FLYBY", flame: false, done };
    const u = (s - Lo - La) / Lb;
    return { s, k: "b", u, km: (MOON_KM + u * MOON_KM) * kmScale, stat: done ? yearEnd : "RETURN", flame: false, done };
  };
}
