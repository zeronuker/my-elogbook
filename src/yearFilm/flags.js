// Country flags for the film (country-flag-icons, MIT licence). Only the flags needed are fetched, and the app keeps them after that.
import { isoOf } from "../icaoCountries.js";
const files = import.meta.glob("../../node_modules/country-flag-icons/3x2/*.svg", { query: "?url", import: "default" });

// Gives a Map of country name to a small painted picture. A flag that cannot be fetched is left out.
export async function loadFlags(countries) {
  const flags = new Map();
  await Promise.all(countries.map(async name => {
    try {
      const img = new Image(); img.width = 96; img.height = 64; img.src = await files[`../../node_modules/country-flag-icons/3x2/${isoOf(name)}.svg`](); await img.decode();
      const cv = document.createElement("canvas"); cv.width = 96; cv.height = 64; cv.getContext("2d").drawImage(img, 0, 0, 96, 64); flags.set(name, cv);
    } catch { /* the name is shown without its flag */ }
  }));
  return flags;
}
