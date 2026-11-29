import { useEffect, useState } from "react";

// A country's flag (country-flag-icons, MIT licence). Each flag file is fetched only when it is shown, and is cached by the app after that.
const files = import.meta.glob("../node_modules/country-flag-icons/3x2/*.svg", { query: "?url", import: "default" });

export default function Flag({ iso, className = "ys-flag" }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    files[`../node_modules/country-flag-icons/3x2/${iso}.svg`]?.().then(u => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [iso]);
  return url ? <img className={className} src={url} alt="" /> : <span className={className} />;
}
