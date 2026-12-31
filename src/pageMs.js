// How long one half of a page move takes: the live --elb-page-dur (0 when Page transitions are off).
// The sign-in screens have no settings yet, so they get the default.
export function pageMs() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--elb-page-dur"));
  return Number.isNaN(v) ? 260 : v;
}
