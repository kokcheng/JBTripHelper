import type { TransportMode } from '../types/trip';

export type ChecklistGroupId =
  | 'documents'
  | 'before-leaving'
  | 'driving'
  | 'money-phone'
  | 'returning';

export interface ChecklistItemDefinition {
  id: string;
  group: ChecklistGroupId;
  title: string;
  detail: string;
  modes: TransportMode[];
  officialLinkId?: string;
  secondaryLinkId?: string;
  badge?: string;
  lastVerified: string;
}

export const CHECKLIST_GROUP_LABELS: Record<ChecklistGroupId, { title: string; subtitle: string }> = {
  documents: {
    title: 'Documents & Entry',
    subtitle: 'Passport, MDAC, and immigration readiness',
  },
  'before-leaving': {
    title: 'Before Leaving Home',
    subtitle: 'Tickets, timing, and weather prep',
  },
  driving: {
    title: 'Driving Only (SG-Registered Car)',
    subtitle: 'VEP, 3/4-tank rule, tolls, and car documents',
  },
  'money-phone': {
    title: 'Money & Connectivity',
    subtitle: 'Cash, cards, eWallet, roaming, and battery',
  },
  returning: {
    title: 'Coming Back to Singapore',
    subtitle: 'Customs allowances, prohibited items, and return timing',
  },
};

export const MDAC_EFFECTIVE_DATE = '2027-01-01';
export const NETS_CASHCARD_CUTOFF_DATE = '2027-01-01';

export const BASE_CHECKLIST_ITEMS: ChecklistItemDefinition[] = [
  {
    id: 'passport-validity',
    group: 'documents',
    title: 'Physical passport valid for more than 6 months',
    detail:
      'Singapore MFA notes passports must be valid for >6 months on entry and free of tears or water damage. Always carry your physical passport even when using QR clearance.',
    modes: ['train', 'bus', 'car'],
    officialLinkId: 'mfa-malaysia',
    lastVerified: '2026-12-25',
  },
  {
    id: 'myica-qr',
    group: 'documents',
    title: 'Set up MyICA Mobile QR code (optional, faster SG clearance)',
    detail:
      'ICA encourages travellers (especially cars and bus passengers) to generate QR codes in the official MyICA mobile app before reaching Woodlands or Tuas.',
    modes: ['train', 'bus', 'car'],
    officialLinkId: 'ica-checkpoints',
    lastVerified: '2026-12-25',
  },
  {
    id: 'ktm-ticket-booked',
    group: 'before-leaving',
    title: 'Book & screenshot KTM Shuttle Tebrau tickets (both directions)',
    detail:
      'Your passport acts as your boarding pass. Gate closes 20 min before departure at Woodlands and 10 min before at JB Sentral. Save confirmation offline.',
    modes: ['train'],
    officialLinkId: 'ktmb-shuttle',
    lastVerified: '2026-12-25',
  },
  {
    id: 'bus-ezlink',
    group: 'before-leaving',
    title: 'Top up EZ-Link / SimplyGo card & small MYR cash for JB buses',
    detail:
      'Cross-border buses (CW / SBS / SMRT) accept contactless cards from SG; keep small RM notes/coins or Touch ’n Go if taking local JB buses or CW return.',
    modes: ['bus'],
    lastVerified: '2026-12-25',
  },
  {
    id: 'umbrella-weather',
    group: 'before-leaving',
    title: 'Pack a compact umbrella / light layer',
    detail:
      'JB often gets quick afternoon tropical showers and strong mall air-conditioning. Check the weather snapshot on the Today tab before leaving.',
    modes: ['train', 'bus', 'car'],
    lastVerified: '2026-12-25',
  },
  {
    id: 'vep-rfid-active',
    group: 'driving',
    title: 'Confirm active JPJ VEP-RFID tag linked to Touch ’n Go eWallet',
    detail:
      'VEP is mandatory for SG-registered private cars entering Malaysia (MFA notes a RM300 fine without VEP). Ensure your RFID tag is activated and eWallet has balance for the RM20 Road Charge per entry.',
    modes: ['car'],
    officialLinkId: 'jpj-vep',
    secondaryLinkId: 'mfa-malaysia',
    badge: 'Mandatory',
    lastVerified: '2026-12-25',
  },
  {
    id: 'three-quarter-tank',
    group: 'driving',
    title: 'Fill fuel tank to at least 3/4 full before leaving Singapore',
    detail:
      'Applies to SG-registered petrol, diesel, CNG, and hybrid vehicles leaving by land. Non-compliance risks up to S$500 composition sum or prosecution plus a mandatory U-turn.',
    modes: ['car'],
    officialLinkId: 'sg-customs-tank',
    badge: 'Mandatory',
    lastVerified: '2026-12-25',
  },
  {
    id: 'tng-card-ewallet',
    group: 'driving',
    title: 'Top up Touch ’n Go card & eWallet (RM20 Road Charge + MY tolls/parking)',
    detail:
      'Malaysia charges RM20 Road Charge per entry for foreign private cars plus highway/parking fees. Check card expiry and keep sufficient MYR balance before crossing.',
    modes: ['car'],
    officialLinkId: 'jpj-vep',
    lastVerified: '2026-12-25',
  },
  {
    id: 'sg-toll-card',
    group: 'driving',
    title: 'Top up Singapore toll stored-value card (no checkpoint top-up)',
    detail:
      'LTA OneMotoring lists car exit tolls at S$0.80 (Woodlands) / S$2.10 (Tuas) and re-entry S$2.10 (Tuas). Important: LTA announced NETS CashCard will no longer be accepted at Woodlands/Tuas checkpoints from 1 Jan 2027 — use NETS Motoring Card / FlashPay / CEPAS card.',
    modes: ['car'],
    officialLinkId: 'lta-sg-vehicles',
    lastVerified: '2026-12-25',
  },
  {
    id: 'car-documents',
    group: 'driving',
    title: 'Carry driving licence + printed insurance & road tax validity',
    detail:
      'LTA OneMotoring advises carrying a valid driving licence plus printed copies of your vehicle certificate of insurance and road tax validity when driving into Malaysia.',
    modes: ['car'],
    officialLinkId: 'lta-sg-vehicles',
    lastVerified: '2026-12-25',
  },
  {
    id: 'cash-cards-tng',
    group: 'money-phone',
    title: 'Prepare MYR cash, multi-currency card, and Touch ’n Go eWallet',
    detail:
      'Malls and major cafes widely accept Visa/Mastercard and DuitNow QR (via TNG eWallet or supported SG banking apps), while kopitiams, hawkers, and bakeries often prefer MYR cash.',
    modes: ['train', 'bus', 'car'],
    lastVerified: '2026-12-25',
  },
  {
    id: 'roaming-offline-maps',
    group: 'money-phone',
    title: 'Check Malaysia roaming / eSIM & load JB Trip Helper once on Wi-Fi',
    detail:
      'Opening this app once before crossing caches your plan, KTM times, places, checklist, and latest weather/FX snapshot for offline use in JB.',
    modes: ['train', 'bus', 'car'],
    lastVerified: '2026-12-25',
  },
  {
    id: 'powerbank',
    group: 'money-phone',
    title: 'Pack a charged power bank & cable',
    detail:
      'Essential for Grab, maps, QR immigration clearance, and digital tickets throughout a full day out.',
    modes: ['train', 'bus', 'car'],
    lastVerified: '2026-12-25',
  },
  {
    id: 'sg-customs-gst',
    group: 'returning',
    title: 'Check Singapore Customs GST relief & restricted items before packing',
    detail:
      'For eligible returning residents away <2 days (typical day trip), GST import relief on newly acquired personal goods is up to S$100 (S$500 if away ≥2 days; work/student/long-term pass holders ineligible). No duty-free liquor concession when arriving from Malaysia; zero duty-free allowance on cigarettes/tobacco; e-vaporisers (vapes) and chewing gum are prohibited. Keep shopping receipts.',
    modes: ['train', 'bus', 'car'],
    officialLinkId: 'sg-customs-return',
    lastVerified: '2026-12-25',
  },
  {
    id: 'return-last-train-or-peak',
    group: 'returning',
    title: 'Set a phone alarm for your return departure / last KTM train',
    detail:
      'Last KTM Shuttle Tebrau from JB Sentral departs at 22:45 (gate closes 22:35). If returning by bus or car on Sunday evening, leave earlier or check LTA cameras first.',
    modes: ['train', 'bus', 'car'],
    officialLinkId: 'lta-cameras',
    lastVerified: '2026-12-25',
  },
];
