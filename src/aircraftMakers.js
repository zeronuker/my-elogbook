// Who built the aircraft, from the type a pilot logged ("B738", "A320", "ATR 72", "B737-800"). Pure, so Node can test it.
// Shown as plain text: the makers' logos are trademarks that need their permission. Unknown types return null.
const RULES = [
  [/^AIRBUS|^A(2\d\d|3\d\d|\d\dN|35K)/, "AIRBUS"],
  [/^BOEING|^B7[0-9][0-9A-Z]|^B3[7-9XM]M/, "BOEING"],
  [/^EMBRAER|^EMB|^ERJ|^E1[79]\d|^E[29]9\d|^E75[LS]|^E35L|^E[56]\d[LP]/, "EMBRAER"],
  [/^ATR|^AT[4-7][0-9A-Z]/, "ATR"],
  [/^DH[78C]|^DHC|^DASH|^Q[1-4]\d\d/, "DE HAVILLAND"],
  [/^CRJ|^CL[0-9]|^BOMBARDIER/, "BOMBARDIER"],
  [/^COMAC|^C919|^ARJ/, "COMAC"],
];
export function makerOf(type) {
  const t = String(type || "").toUpperCase().replace(/[\s\-./]/g, "");
  return RULES.find(([re]) => re.test(t))?.[1] || null;
}
