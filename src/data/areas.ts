import type { AreaId, CrossingId } from '../types/trip';

export interface JbAreaInfo {
  id: AreaId;
  name: string;
  shortName: string;
  sideOfJb: 'central' | 'northeast' | 'west';
  fromCausewayEstimate: string;
  fromSecondLinkEstimate: string;
  summary: string;
}

export const JB_AREAS: Record<AreaId, JbAreaInfo> = {
  'jb-sentral': {
    id: 'jb-sentral',
    name: 'JB Sentral / City Square / Heritage',
    shortName: 'JB Sentral',
    sideOfJb: 'central',
    fromCausewayEstimate: '5–15 min walk from JB Sentral / BSI',
    fromSecondLinkEstimate: '30–45 min drive/Grab',
    summary: 'Walkable from KTM and Causeway buses: malls, old-town kopitiams, Jalan Dhoby & Tan Hiok Nee.',
  },
  ksl: {
    id: 'ksl',
    name: 'KSL / Taman Abad / Century',
    shortName: 'KSL',
    sideOfJb: 'central',
    fromCausewayEstimate: '10–20 min Grab/bus from JB Sentral',
    fromSecondLinkEstimate: '30–45 min drive/Grab',
    summary: 'Classic SG day-trip hub for value malls, supermarkets, salons, massage, and nearby eateries.',
  },
  'mid-valley': {
    id: 'mid-valley',
    name: 'Mid Valley Southkey',
    shortName: 'Mid Valley',
    sideOfJb: 'central',
    fromCausewayEstimate: '12–22 min Grab/drive from JB Sentral',
    fromSecondLinkEstimate: '30–45 min drive/Grab',
    summary: 'Large modern mall with department stores, cafes, dining, and Village Grocer under one roof.',
  },
  'mount-austin': {
    id: 'mount-austin',
    name: 'Mount Austin / Tebrau',
    shortName: 'Mount Austin',
    sideOfJb: 'northeast',
    fromCausewayEstimate: '20–35 min Grab/drive from JB Sentral',
    fromSecondLinkEstimate: '35–55 min drive/Grab',
    summary: 'Northeast cafe, supper, massage, and bubble-tea district; best grouped as a half-day cluster.',
  },
  'eco-botanic': {
    id: 'eco-botanic',
    name: 'Eco Botanic / Iskandar Puteri',
    shortName: 'Eco Botanic',
    sideOfJb: 'west',
    fromCausewayEstimate: '25–40 min Grab/drive from JB Sentral',
    fromSecondLinkEstimate: '15–25 min drive from Tuas / KSAB',
    summary: 'West-side cafes, bakeries, Eco Galleria / Jaya Grocer, and family attractions near Second Link.',
  },
  paradigm: {
    id: 'paradigm',
    name: 'Paradigm Mall / Skudai',
    shortName: 'Paradigm Mall',
    sideOfJb: 'west',
    fromCausewayEstimate: '18–30 min Grab/drive from JB Sentral',
    fromSecondLinkEstimate: '20–30 min drive from Tuas / KSAB',
    summary: 'Large Skudai-corridor mall with indoor activities, massage, supermarket, and VEP collection site.',
  },
};

export const JB_AREA_LIST: JbAreaInfo[] = [
  JB_AREAS['jb-sentral'],
  JB_AREAS.ksl,
  JB_AREAS['mid-valley'],
  JB_AREAS['mount-austin'],
  JB_AREAS['eco-botanic'],
  JB_AREAS.paradigm,
];

export interface TravelEstimate {
  minMinutes: number;
  maxMinutes: number;
  isLongHop: boolean;
  label: string;
}

/**
 * Rough static driving/Grab travel time ranges between JB areas (normal daytime traffic).
 * Labelled clearly as estimates; rain or weekend peaks can add 15–30 minutes.
 */
const AREA_HOP_MINUTES: Record<AreaId, Record<AreaId, [number, number]>> = {
  'jb-sentral': {
    'jb-sentral': [0, 10],
    ksl: [10, 20],
    'mid-valley': [12, 22],
    'mount-austin': [20, 35],
    'eco-botanic': [25, 40],
    paradigm: [18, 30],
  },
  ksl: {
    'jb-sentral': [10, 20],
    ksl: [0, 8],
    'mid-valley': [10, 18],
    'mount-austin': [18, 30],
    'eco-botanic': [25, 40],
    paradigm: [16, 28],
  },
  'mid-valley': {
    'jb-sentral': [12, 22],
    ksl: [10, 18],
    'mid-valley': [0, 5],
    'mount-austin': [15, 25],
    'eco-botanic': [28, 45],
    paradigm: [18, 30],
  },
  'mount-austin': {
    'jb-sentral': [20, 35],
    ksl: [18, 30],
    'mid-valley': [15, 25],
    'mount-austin': [0, 10],
    'eco-botanic': [35, 55],
    paradigm: [22, 38],
  },
  'eco-botanic': {
    'jb-sentral': [25, 40],
    ksl: [25, 40],
    'mid-valley': [28, 45],
    'mount-austin': [35, 55],
    'eco-botanic': [0, 10],
    paradigm: [15, 25],
  },
  paradigm: {
    'jb-sentral': [18, 30],
    ksl: [16, 28],
    'mid-valley': [18, 30],
    'mount-austin': [22, 38],
    'eco-botanic': [15, 25],
    paradigm: [0, 8],
  },
};

export function getAreaTravelEstimate(from: AreaId, to: AreaId): TravelEstimate {
  const [minMinutes, maxMinutes] = AREA_HOP_MINUTES[from][to];
  const isLongHop = from !== to && maxMinutes >= 35;
  const label =
    from === to
      ? 'Same area (walk or short hop)'
      : `~${minMinutes}–${maxMinutes} min ride (est.)`;
  return { minMinutes, maxMinutes, isLongHop, label };
}

export interface SgStartAreaPreset {
  id: string;
  label: string;
  minutesByCrossing: Record<CrossingId, { publicTransit: number; car: number }>;
}

export const SG_START_AREAS: SgStartAreaPreset[] = [
  {
    id: 'north',
    label: 'North (Woodlands / Yishun / Sembawang)',
    minutesByCrossing: {
      woodlands: { publicTransit: 20, car: 15 },
      tuas: { publicTransit: 75, car: 35 },
    },
  },
  {
    id: 'west',
    label: 'West (Jurong / Clementi / Bukit Batok)',
    minutesByCrossing: {
      woodlands: { publicTransit: 50, car: 25 },
      tuas: { publicTransit: 35, car: 20 },
    },
  },
  {
    id: 'central',
    label: 'Central (Bishan / Toa Payoh / Bugis / Orchard)',
    minutesByCrossing: {
      woodlands: { publicTransit: 50, car: 30 },
      tuas: { publicTransit: 65, car: 35 },
    },
  },
  {
    id: 'northeast',
    label: 'North-East (Serangoon / Sengkang / Punggol)',
    minutesByCrossing: {
      woodlands: { publicTransit: 55, car: 30 },
      tuas: { publicTransit: 85, car: 45 },
    },
  },
  {
    id: 'east',
    label: 'East (Tampines / Bedok / Pasir Ris)',
    minutesByCrossing: {
      woodlands: { publicTransit: 70, car: 40 },
      tuas: { publicTransit: 90, car: 50 },
    },
  },
];
