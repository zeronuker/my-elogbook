// Loads the Earth and Moon texture images once and shares them between the Year in Review scenes.
// Resolves to null if they cannot load (offline before first use, for example): the scenes then show plain globes.
import earthUrl from "./assets/planets/earth.jpg";
import cloudsUrl from "./assets/planets/clouds.jpg";
import lightsUrl from "./assets/planets/lights.jpg";
import moonUrl from "./assets/planets/moon.jpg";
import { mips } from "./planets.js";

async function read(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const cx = c.getContext("2d", { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  return { data: cx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
const greyOf = ({ data, w, h }) => { const g = new Uint8ClampedArray(w * h); for (let i = 0; i < g.length; i++) g[i] = data[i * 4]; return { data: g, w, h }; };

let loading = null;
export function loadPlanetTextures() {
  if (!loading) {
    loading = Promise.all([read(earthUrl), read(cloudsUrl), read(lightsUrl), read(moonUrl)])
      .then(([e, c, l, m]) => {
        const cg = greyOf(c), lg = greyOf(l);
        return {
          earth: { tex: mips(e.data, e.w, e.h, 4, 4), clouds: mips(cg.data, cg.w, cg.h, 1, 3), lights: mips(lg.data, lg.w, lg.h, 1, 3) },
          moon: { tex: mips(m.data, m.w, m.h, 4, 4) },
        };
      })
      .catch(err => { console.warn("Planet textures could not load; showing plain globes:", err); return null; });
  }
  return loading;
}
