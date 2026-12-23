// What each object is for. Order matters: it is the number stored in the data file.
export const KINDS = [
  { id: 'station', name: 'Space stations', one: 'Space station', color: '#ffffff' },
  { id: 'starlink', name: 'Starlink', one: 'Internet, SpaceX', color: '#bcd8ff' },
  { id: 'net', name: 'Other internet and phone', one: 'Internet and phone', color: '#c9a4ff' },
  { id: 'nav', name: 'Finding your way', one: 'Navigation', color: '#73efbd' },
  { id: 'watch', name: 'Watching Earth', one: 'Watches Earth', color: '#ffe07a' },
  { id: 'science', name: 'Science', one: 'Science', color: '#7fe3f2' },
  { id: 'other', name: 'Everything else working', one: 'Working satellite', color: '#d9d2c3' },
  { id: 'junk', name: 'Dead and broken', one: 'Dead or broken', color: '#e2879c' },
];
export const K = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));

const NET = /^(ONEWEB|KUIPER|LEO-|AMAZON|QIANFAN|HULIANWANG|GUOWANG|IRIDIUM|GLOBALSTAR|ORBCOMM|SPACEMOBILE|BLUEBIRD|BLUEWALKER|O3B|INTELSAT|SES|EUTELSAT|GSAT|INMARSAT|VIASAT|ASTRA|THURAYA|TELSTAR|HOTBIRD|GEESAT|LYNK|TIANQI|KINEIS|SWARM|SPACEBEE|HISPASAT|AMC-|GALAXY|DIRECTV|ECHOSTAR|SKYNET|TURKSAT|ARABSAT|CHINASAT|APSTAR|JCSAT|MEASAT|OPTUS|YAMAL|EXPRESS)/;
const NAV = /^(GPS|NAVSTAR|GSAT0|COSMOS.*\((7|8)\d\d[A-Z]?\)|GLONASS|BEIDOU|QZS|IRNSS|NVS-|GALILEO|CENTISPACE|GEELY|SBAS|PULSAR)/;
const WATCH = /^(FLOCK|SKYSAT|PELICAN|TANAGER|LEMUR|JILIN|YAOGAN|GAOFEN|LANDSAT|SENTINEL|NOAA|GOES|METEOSAT|METOP|METEOR-M|FENGYUN|HIMAWARI|INSAT|CARTOSAT|RESOURCESAT|OCEANSAT|EOS-|RISAT|WORLDVIEW|GEOEYE|PLEIADES|SPOT|ICEYE|CAPELLA|UMBRA|TERRA|AQUA|AURA|SUOMI|JPSS|COSMO-SKYMED|RADARSAT|RCM|TERRASAR|TANDEM|ALOS|KOMPSAT|SAOCOM|NUSAT|SUPERVIEW|ZIYUAN|BLACKSKY|GLOBAL-|DOVE|HAWK|TIANMU|YUNYAO|ELEKTRO|ARKTIKA|NISAR|SWOT|SMAP|GPM|GCOM|HUANJING|HAIYANG|PIXXEL|FIREFLY|KANOPUS|RESURS|BIOMASS|EARTHCARE|SHIYAN)/;
const SCI = /^(HST|XMM|CXO|FGRST|SWIFT|NUSTAR|IXPE|TESS|IRIS|HINODE|XRISM|HXMT|EINSTEIN|ASTROSAT|XPOSAT|CHEOPS|SPHEREX|LAGEOS|LARES|AJISAI|STARLETTE|STELLA|ETALON|MMS|THEMIS|CLUSTER|GALEX|AGILE|INTEGRAL|SVOM|PROBA|WISE|ODIN|SCISAT|CALSPHERE|LCS|PUNCH|TRACERS|ACS3|ACE)/;

/** Decides the kind from the name, helped by the lists the object was found in. */
export function kindOf(name, groups = new Set(), type = '') {
  const n = name.toUpperCase();
  if (type === 'R/B' || type === 'DEB' || /\b(R\/B|DEB|AKM|PKM)\b/.test(n) || groups.has('debris')) return K.junk;
  if (groups.has('stations')) return K.station;
  if (n.startsWith('STARLINK')) return K.starlink;
  if (groups.has('gnss') || NAV.test(n)) return K.nav;
  if (groups.has('active') === false && groups.size) return groups.has('last-30-days') ? K.other : K.junk;
  if (groups.has('weather') || groups.has('resource') || WATCH.test(n)) return K.watch;
  if (groups.has('science') || SCI.test(n)) return K.science;
  if (NET.test(n)) return K.net;
  return K.other;
}
