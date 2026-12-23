// Turns catalogue shorthand into names people use.
const EXACT = { 'ISS (ZARYA)': 'International Space Station', 'CSS (TIANHE)': 'Tiangong space station', HST: 'Hubble telescope', ENVISAT: 'Envisat', 'AJISAI (EGS)': 'Ajisai mirror ball', 'CXO': 'Chandra telescope', FGRST: 'Fermi telescope', GP: 'GPS' };
const ROCKET = { 'SL-3': 'Vostok', 'SL-4': 'Soyuz', 'SL-6': 'Molniya', 'SL-8': 'Kosmos', 'SL-12': 'Proton', 'SL-14': 'Tsyklon', 'SL-16': 'Zenit', 'SL-19': 'Rokot' };
export function plain(name) {
  if (EXACT[name]) return EXACT[name];
  let m;
  if ((m = name.match(/^(SL-\d+) R\/B/))) return `${ROCKET[m[1]] || 'Soviet'} rocket stage`;
  if ((m = name.match(/^CZ-(\w+) R\/B/))) return `Long March ${m[1]} rocket stage`;
  if ((m = name.match(/^(.+?) R\/B/))) return `${title(m[1])} rocket stage`;
  if (/ DEB\b/.test(name)) return title(name.replace(/ DEB.*/, '')) + ' debris';
  if ((m = name.match(/^GPS .*\(PRN (\d+)\)/))) return `GPS ${+m[1]}`;
  if ((m = name.match(/^SPACEMOBILE-0*(\d+)/))) return `BlueBird ${m[1]}`;
  if (/^HULIANWANG/.test(name)) return 'Guowang ' + (name.match(/\d+/) || [''])[0];
  if ((m = name.match(/^(?:USA|COSMOS) \d+$/))) return title(name);
  if ((m = name.match(/^(.{3,}?) \((.+)\)$/)) && !/\d/.test(m[2]) && m[2].length > 3) return title(m[2].length < m[1].length ? m[1] : m[2]);
  return title(name.replace(/ \(.*\)| \[.*\]/g, ''));
}
const title = s => s.replace(/[A-Z]{4,}/g, w => w[0] + w.slice(1).toLowerCase());

export const OWNERS = { US: 'United States', PRC: 'China', CIS: 'Russia', IND: 'India', UK: 'United Kingdom', JPN: 'Japan', FR: 'France', ESA: 'Europe', ISS: '15 countries together', GER: 'Germany', IT: 'Italy', CA: 'Canada', SKOR: 'South Korea', SPN: 'Spain', BRAZ: 'Brazil', ARGN: 'Argentina', AUS: 'Australia', LUXE: 'Luxembourg', SES: 'SES, Luxembourg', ITSO: 'Intelsat', EUTE: 'Eutelsat', EUME: 'Europe', GLOB: 'Globalstar', IRID: 'Iridium', ORB: 'Orbcomm', O3B: 'O3b', TURK: 'Türkiye', UAE: 'Emirates', SAUD: 'Saudi Arabia', FIN: 'Finland', NOR: 'Norway', SWED: 'Sweden', ISRA: 'Israel', INDO: 'Indonesia', THAI: 'Thailand', MALA: 'Malaysia', SING: 'Singapore', PAKI: 'Pakistan', EGYP: 'Egypt', NZ: 'New Zealand', BEL: 'Belgium', SWTZ: 'Switzerland', POL: 'Poland', MEX: 'Mexico', TWN: 'Taiwan', ROC: 'Taiwan', FRIT: 'France and Italy', CHBZ: 'China and Brazil', IRAN: 'Iran', BGD: 'Bangladesh', AB: 'Arabsat', PER: 'Peru', CHLE: 'Chile', NETH: 'Netherlands', DEN: 'Denmark', UKR: 'Ukraine', KAZ: 'Kazakhstan', VTNM: 'Vietnam' };
