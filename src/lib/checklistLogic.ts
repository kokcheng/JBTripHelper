import {
  BASE_CHECKLIST_ITEMS,
  CHECKLIST_GROUP_LABELS,
  MDAC_EFFECTIVE_DATE,
  type ChecklistGroupId,
  type ChecklistItemDefinition,
} from '../data/checklist';
import type { TransportMode } from '../types/trip';

export interface MdacGuidance {
  effectiveDate: string;
  isOnOrAfterEffectiveDate: boolean;
  shortSummary: string;
  checklistItem: ChecklistItemDefinition;
}

/**
 * Date-aware MDAC logic based on Dec 2026 verification:
 * - Before 2027-01-01: Singapore passport holders were exempt, with Malaysia announcing
 *   mandatory MDAC (via MyNIISe app / NIISe portal) from 1 Jan 2027.
 * - On/after 2027-01-01: Show the safer instruction ("submit MDAC within 3 days before arrival / check official page").
 * Always warns that MDAC is free and to avoid look-alike paid sites.
 */
export function getMdacGuidanceForDate(tripDate: string): MdacGuidance {
  const isOnOrAfterEffectiveDate = tripDate >= MDAC_EFFECTIVE_DATE;

  if (isOnOrAfterEffectiveDate) {
    return {
      effectiveDate: MDAC_EFFECTIVE_DATE,
      isOnOrAfterEffectiveDate: true,
      shortSummary: 'MDAC: submit within 3 days before arrival via MyNIISe / NIISe (free).',
      checklistItem: {
        id: 'mdac-submission',
        group: 'documents',
        title: 'Submit MDAC within 3 days before arrival (MyNIISe app or NIISe portal)',
        detail:
          'Malaysia announced mandatory MDAC (including health declaration) for Singapore passport holders from 1 Jan 2027 via the official MyNIISe app or NIISe portal (imi.gov.my). Because official advisories were updating around this transition, follow the safer rule: submit MDAC and check the official page before travelling. MDAC is 100% FREE — avoid look-alike paid websites.',
        modes: ['train', 'bus', 'car'],
        officialLinkId: 'jim-portal',
        secondaryLinkId: 'mfa-malaysia',
        badge: 'From 1 Jan 2027 · Free',
        lastVerified: '2026-12-25',
      },
    };
  }

  return {
    effectiveDate: MDAC_EFFECTIVE_DATE,
    isOnOrAfterEffectiveDate: false,
    shortSummary:
      'MDAC: SG passports exempt until 31 Dec 2026; mandatory from 1 Jan 2027 (non-SG passports submit within 3 days).',
    checklistItem: {
      id: 'mdac-submission',
      group: 'documents',
      title: 'Check MDAC requirement (SG exemption ends 1 Jan 2027)',
      detail:
        'For trips before 1 Jan 2027, Singapore passport holders are exempt from MDAC (unless enrolling for e-gates); non-Singapore passport holders must submit MDAC within 3 days before arrival. Heads-up: Malaysia announced mandatory MDAC for Singapore passport holders starting 1 Jan 2027 via MyNIISe / NIISe portal. MDAC is always FREE — beware paid look-alike sites.',
      modes: ['train', 'bus', 'car'],
      officialLinkId: 'mdac-portal',
      secondaryLinkId: 'mfa-malaysia',
      badge: 'Changes 1 Jan 2027 · Free',
      lastVerified: '2026-12-25',
    },
  };
}

export interface ChecklistGroupView {
  id: ChecklistGroupId;
  title: string;
  subtitle: string;
  items: ChecklistItemDefinition[];
}

const GROUP_ORDER: ChecklistGroupId[] = [
  'documents',
  'before-leaving',
  'driving',
  'money-phone',
  'returning',
];

export function getChecklistForTrip(
  transportMode: TransportMode,
  tripDate: string,
): ChecklistItemDefinition[] {
  const mdac = getMdacGuidanceForDate(tripDate).checklistItem;
  const allItems = [
    BASE_CHECKLIST_ITEMS[0]!, // passport validity
    mdac,
    ...BASE_CHECKLIST_ITEMS.slice(1),
  ];
  return allItems.filter((item) => item.modes.includes(transportMode));
}

export function getGroupedChecklistForTrip(
  transportMode: TransportMode,
  tripDate: string,
): ChecklistGroupView[] {
  const filtered = getChecklistForTrip(transportMode, tripDate);
  return GROUP_ORDER.map((groupId) => ({
    id: groupId,
    title: CHECKLIST_GROUP_LABELS[groupId].title,
    subtitle: CHECKLIST_GROUP_LABELS[groupId].subtitle,
    items: filtered.filter((item) => item.group === groupId),
  })).filter((group) => group.items.length > 0);
}
