import { ACCENT_MIGRATION } from "./SettingsModal";
import { DENSITY_PAD, COLUMN_PAD, FONT_FAMILIES, ANIM_SPEED_MS } from "./logbookConstants";

// ─── Theme CSS variable injection (v6 — aliases --elb-* to --cb-* tokens) ─────

// The saved accent as a brand id for <html data-accent> (saves from before the presets kept a hex colour)
export function accentId(settings) {
  return settings.accentPreset || ACCENT_MIGRATION[settings.accentColor] || "gradient";
}

export function makeThemeCss(settings = {}) {
  const fontSize = Math.min(18, Math.max(12, Number(settings.fontSize) || 14));
  const padY     = DENSITY_PAD[settings.tableDensity] || DENSITY_PAD.compact;
  const padX     = COLUMN_PAD[settings.columnDensity] || COLUMN_PAD.narrow;
  const fontFamily = FONT_FAMILIES[settings.fontType] || FONT_FAMILIES.jetbrains;
  const animOn = settings.animEnabled !== false;
  const dur = animOn ? ANIM_SPEED_MS[settings.animSpeed] || ANIM_SPEED_MS.normal : 0;
  const pageDur = settings.pageEnabled !== false ? ANIM_SPEED_MS[settings.pageSpeed] || ANIM_SPEED_MS.normal : 0;

  return `
    :root {
      /* ── ClaudeBorne brand tokens. Surfaces, ink, lines and the accent come from brand.css,
         picked by data-theme / data-accent on <html> (set in ELogbook.jsx). ── */
      --cb-font-mono:${fontFamily};
      --fs:${(fontSize / 14).toFixed(4)};

      /* ── Legacy --elb-* aliases → CB tokens ── */
      --elb-bg:var(--cb-surface-0);
      --elb-bg2:var(--cb-surface-1);
      --elb-bg3:var(--cb-surface-2);
      --elb-bghd:var(--cb-surface-1);
      --elb-bgalt:var(--cb-surface-2);
      --elb-thead:var(--cb-surface-2);
      --elb-bginput:var(--cb-surface-2);
      --elb-rowhover:var(--cb-surface-3);
      --elb-acc:var(--cb-accent);
      --elb-acc2:#3B8DFF;
      --elb-accdim:color-mix(in srgb, var(--cb-accent) 30%, transparent);
      --elb-accent:var(--cb-accent);
      --elb-border:var(--cb-line-2);
      --elb-bdr:var(--cb-line-2);
      --elb-border2:var(--cb-line);
      --elb-bdr2:var(--cb-line);
      --elb-border3:var(--cb-line);
      --elb-bdr3:var(--cb-line);
      --elb-border4:var(--cb-line);
      --elb-bdr4:var(--cb-line);
      --elb-txt:var(--cb-ink);
      --elb-txt-muted:var(--cb-ink-2);
      --elb-txt-dim:var(--cb-ink-dim);
      --elb-txt-bright:var(--cb-ink);
      --elb-muted:var(--cb-ink-2);
      --elb-dim:var(--cb-ink-dim);
      --elb-bright:var(--cb-ink);
      --elb-font:var(--cb-font-mono);
      --elb-td-sz:calc(${fontSize}px * var(--fs,1));
      --elb-th-sz:calc(${Math.max(10, fontSize - 1)}px * var(--fs,1));
      --elb-ths-sz:calc(${Math.max(9, fontSize - 2)}px * var(--fs,1));
      --elb-desc-sz:calc(${Math.max(11, fontSize)}px * var(--fs,1));
      --elb-hint-sz:calc(${Math.max(10, fontSize - 1)}px * var(--fs,1));
      --elb-pad-y:${padY};
      --elb-pad-x:${padX};
      /* Animation speed: off = 0ms. --cb-dur is the brand kit's shared speed (motion.css); with
         animations off, data-reduce-motion on <html> (ELogbook.jsx) stops every transition too */
      --elb-dur:${dur}ms;
      --cb-dur:${dur}ms;
      --elb-page-dur:${pageDur}ms;
    }
  `;
}
