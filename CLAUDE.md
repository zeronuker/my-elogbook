# ClaudeBorne Development Guide

## Brand rulebook (mandatory)

- Before any change that touches the screen, read `brand-kit/DESIGN.md` and build to it. If the folder is empty,
  run `git submodule update --init brand-kit`. If it still cannot be read, stop and tell the user.
- After all screen changes are done, ask before running `npm run check:brand` (about a second). This overrides
  DESIGN.md section 10. Say plainly if the brand check or the full test was not run.
- **Run the full test only when the user asks** ("run the full test"): browser checks, screenshots, every device
  size, dark and light, and the pass / fail table in DESIGN.md section 10. Never claim something was checked
  when it was not.

## CRITICAL REQUIREMENTS

### Design language (mandatory)

Every UI change (new screen, feature, fix, dialog, toast, animation) follows `brand-kit/DESIGN.md`:

- Use brand tokens (`--cb-*`, or this app's `--elb-*` aliases) and the kit components (`@brand/Select`,
  `@brand/DatePicker`, `AccentSwatches`, `FontPicker`, `SizeSlider`, `DrawnLoader`, `SettingsWindow`,
  `ChamferFrame`, `motion.js`). No hard-coded colours or font names, 4px corners, no browser-native controls.
- Buttons are keycaps: `box-shadow: var(--elb-key)` (inline `boxShadow: "var(--elb-key)"`).
- Anything that appears gets a matching enter and exit animation (`motion.css`); every close runs at exactly 1x;
  it still works with animations off.
- Design for phone, iPad and desktop, portrait and landscape, dark and light (DESIGN.md section 9). Test them
  when the user asks for the full test.
- Never rename or remove a class, id, `data-*` or `aria-*` attribute. Exports (`logbookPdf.js`, `routeMap*`, `MapExportModal` THEME, `mapBase.js`) never follow the theme.
- Something the kit lacks goes into the kit (`C:\Users\Amir Rashid\my-brandkit`), not only here (DESIGN.md
  section 11). Never run `npm run brand:sync` while the kit has unpushed commits.

### Changelog — Major Changes Only
**Only add a changelog entry for major fixes or feature implementations.** Small tweaks, minor fixes, copy changes, etc. don't need one.

**If unsure whether a change counts as major, ask the user before deciding.**

**Process (when a changelog entry is warranted):**
1. Draft the entry text first and review it (it shows in Settings → Misc → Changelog)
2. Add it to the end of the `CHANGELOG` array in `src/changelog.js` and move `current: true` onto it
3. The version is read from the `current` entry, so the footer, login screen and feedback form follow automatically. Labels follow the scheme at the top of `src/changelog.js` (+0.1 per release, and the entry after x.10 becomes the next x.0)
4. Keep the `version` in `package.json`, the two root `version` fields at the top of `package-lock.json`, and the "Current version" line in `README.md` in step with it
5. Commit changelog + version changes only when the owner asks
6. Push (which deploys) only when told

**Changelog location:** `src/changelog.js` (shown in Settings → Misc by the shared `@brand/Changelog` component)

**Tag types:** NEW (feature), IMP (improvement), FIX (bug fix), DEP (deprecation) — written as a prefix in each note, e.g. `"FIX: ..."`

**Example:**
```js
{
  v: "v4.3", date: "October 2026", current: true,
  title: "PDF logbook export",
  notes: [
    "NEW: Feature description",
    "FIX: Bug fix description",
  ],
},
```

---

## Project Standards

**Tech Stack:** React 19, Vite, Firebase, ExcelJS (Excel export/import), jsPDF (PDF export)  
**Theme:** ClaudeBorne brand: Auto / Dark / Light, 5 accents (see `brand-kit/DESIGN.md`)  
**Font:** user pick, default JetBrains Mono; text size 12 to 18px (Settings → Appearance)  
**Deployment:** Git push → Vercel auto-deploy (no local test wait)

**Key files:**
- Main UI: `src/ELogbook.jsx`
- Settings: `src/SettingsModal.jsx`
- Export/Import: `src/ExportImportModal.jsx`
- PDF export: `src/logbookPdf.js` (check with `npm run check:pdf`)
- Changelog and version: `src/changelog.js`
- Firebase: `src/firebase.js`

---

## Before Every Commit

- [ ] Features/fixes implemented
- [ ] Tests run only if the owner approved them; otherwise say "not tested"
- [ ] If change is major: changelog entry reviewed
- [ ] Version numbers updated (if releasing new version: `src/changelog.js`, `package.json`, `package-lock.json`, `README.md`)
- [ ] If change is major: changelog entry added to `src/changelog.js`
- [ ] If UI changed, review HowToGuideModal.jsx mockups for accuracy
- [ ] Commit message descriptive
- [ ] `git push origin main` only when told

---

## Common Tasks

**Add new feature (major):**
1. Code the feature
2. Ask before testing (at the end)
3. Draft the changelog entry and review it
4. Add it to `src/changelog.js` with `current: true` (and remove `current` from the previous entry)
5. Bump the version everywhere (v4.3 → v4.4): `package.json`, `package-lock.json`, `README.md`
6. Update the how-to guide if the UI changed
7. Commit and push only when told

**Bug fix:**
1. Fix the bug
2. Ask before testing (at the end)
3. If the fix is major, add a "FIX" entry to current version in changelog (skip for minor fixes)
4. Commit and push only when told (no version bump needed)

---

## Questions?

On the owner's computer only, memory notes (`MEMORY.md` index) cover the changelog and version process, deploy checks, the dev login bypass and the PDF export.

## Project habits

- Every feature or change covers both guest mode (limited) and paid mode (everything). Say what each gets.
- Treat the owner as the only user until they say otherwise.
- Ask before deciding anything about plans, pricing or what happens when a plan lapses.
- Screen previews use the real ClaudeBorne look (brand-kit/DESIGN.md), dark and light.
- When tests are approved, run independent parts in parallel agents, then check their findings.
- Test sign-in changes on the emulator, never on production.
- Test offline maps on the real iPad only.
- Fetch before committing: cloud sessions also push to this repo.
