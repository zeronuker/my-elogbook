// Makes src/airportCities.json: { ICAO: city } for airports with scheduled flights, for the Year in Review film.
// Source: OurAirports (public domain), https://davidmegginson.github.io/ourairports-data/airports.csv
// Run: node scripts/make-airport-cities.mjs path/to/airports.csv
import fs from "node:fs";

// The source names the town an airport stands in. These are the cities people know them by.
const KNOWN_AS = {
  WMKK: "Kuala Lumpur", WADD: "Bali", WADL: "Lombok", WIMM: "Medan", WAOO: "Banjarmasin", WAJJ: "Jayapura", WARR: "Surabaya", WAHQ: "Solo", WAHI: "Yogyakarta",
  RJAA: "Tokyo", RJTT: "Tokyo", RJBB: "Osaka", RJOO: "Osaka", RJGG: "Nagoya", RJCC: "Sapporo", RJSS: "Sendai", RJNS: "Shizuoka", RJOK: "Kochi", RJAH: "Ibaraki", RPLC: "Clark", RPVI: "Iloilo",
  RCTP: "Taipei", RCSS: "Taipei", EDDM: "Munich", VMMC: "Macau", VNBW: "Bhairahawa", VOGO: "Goa", VOGA: "Goa", VEBD: "Bagdogra", VVCR: "Nha Trang", VDDS: "Dara Sakor", VDSV: "Sihanoukville", VTSM: "Koh Samui", ZULS: "Lhasa", ZLXN: "Xining", ZPJH: "Xishuangbanna",
  VIND: "Noida", OMDW: "Dubai", OBBI: "Bahrain", LTBJ: "Izmir", LTFD: "Balikesir", LTFJ: "Istanbul", LGAV: "Athens", LGSA: "Chania", LGKR: "Corfu", LFLL: "Lyon", LFML: "Marseille", LFQQ: "Lille", LFSB: "Basel",
  LFRN: "Rennes", LIMC: "Milan", LIML: "Milan", LIME: "Milan", LIMF: "Turin", LIMJ: "Genoa", LIPZ: "Venice", LIPX: "Verona", LIPQ: "Trieste", LIRN: "Naples", LIRQ: "Florence", EDDK: "Cologne", EDDG: "Münster", EDDP: "Leipzig",
  EGNX: "East Midlands", EGPH: "Edinburgh", EGNT: "Newcastle", KPVD: "Providence", KDFW: "Dallas", KPIE: "St Petersburg", UHWW: "Vladivostok", OPGW: "Gwadar", OPIS: "Islamabad", YWLM: "Newcastle", YBSU: "Sunshine Coast",
  EDDF: "Frankfurt", EBBR: "Brussels", EBOS: "Ostend", EGNS: "Isle of Man", EIKN: "Knock", ENEV: "Harstad", EPKK: "Krakow", EPMO: "Warsaw", ESKN: "Stockholm", BKPR: "Pristina", LATI: "Tirana", LDZA: "Zagreb", LJLJ: "Ljubljana",
  LKMT: "Ostrava", LMML: "Malta", LOWG: "Graz", LQBK: "Banja Luka", LQTZ: "Tuzla", LROP: "Bucharest", LWSK: "Skopje", UGKO: "Kutaisi", UTAT: "Dashoguz", EGMC: "London", EGNJ: "Humberside", EGNV: "Teesside", LECO: "A Coruña", LELN: "León",
  LESO: "San Sebastián", LFJL: "Metz", LIBC: "Crotone", LIMZ: "Cuneo", LIPO: "Brescia", LIPY: "Ancona", ESSD: "Dalarna", GCLA: "La Palma", LPLA: "Terceira", LPPS: "Porto Santo", DTTJ: "Djerba", FDSK: "Eswatini", FIMP: "Mauritius",
  FMEE: "Réunion", FSIA: "Seychelles", FWKI: "Lilongwe", GMFO: "Oujda", GMML: "Laayoune", GVAC: "Sal", GVBA: "Boa Vista", GVSV: "São Vicente", HTKJ: "Kilimanjaro", MHRO: "Roatán", MMLO: "Guanajuato", MMSD: "Los Cabos", MUCU: "Santiago de Cuba",
  MWCR: "Grand Cayman", NCRG: "Rarotonga", PGUM: "Guam", SCIP: "Easter Island", SOCA: "Cayenne", SUMU: "Montevideo", TAPA: "Antigua", TBPB: "Barbados", TFFF: "Martinique", TIST: "St Thomas", TLPL: "St Lucia", TNCA: "Aruba", TNCB: "Bonaire", TNCC: "Curaçao",
  TTCP: "Tobago", TXKF: "Bermuda", YPCC: "Cocos Islands", YAYE: "Uluru", YGEL: "Geraldton", YMAY: "Albury", YPKG: "Kalgoorlie", YSWG: "Wagga Wagga", YWYY: "Burnie", NZKT: "Kaitaia", RJEC: "Asahikawa", RJSC: "Yamagata", RJSF: "Fukushima",
  RPMC: "Cotabato", RPVA: "Tacloban", RPVD: "Dumaguete", VTBO: "Trat", VVPC: "Quy Nhon", WIPP: "Palembang", RORS: "Miyakojima", LEVT: "Vitoria",
  GCFV: "Fuerteventura", GCRR: "Lanzarote", LEAS: "Asturias", LEMI: "Murcia",
};

const rows = fs.readFileSync(process.argv[2], "utf8").split("\n").slice(1).map(line => {
  const out = []; let cell = "", quoted = false;
  for (const c of line) { if (c === '"') quoted = !quoted; else if (c === "," && !quoted) { out.push(cell); cell = ""; } else cell += c; }
  return [...out, cell];
});
const cities = { VDPP: "Phnom Penh", LTBA: "Istanbul", EDDT: "Berlin", OTBD: "Doha" };   // closed, but still in older logbooks
for (const r of rows) {
  if (r.length < 15) continue;   // the blank last line
  const icao = r[12] || r[14], city = KNOWN_AS[icao] || r[10].split(/[(/,]|\s?- ?[^-]*Island$| Airport$/)[0].trim();   // "Hanoi (Soc Son)" and "Honolulu, Oahu" keep the first part
  if (r[11] === "yes" && /^[A-Z]{4}$/.test(icao) && city) cities[icao] = city;
}
const sorted = Object.fromEntries(Object.entries(cities).sort(([a], [b]) => (a < b ? -1 : 1)));
fs.writeFileSync(new URL("../src/airportCities.json", import.meta.url), JSON.stringify(sorted) + "\n");
console.log(Object.keys(sorted).length, "airports");
