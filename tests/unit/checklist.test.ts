import { describe, expect, it } from 'vitest';
import {
  getChecklistForTrip,
  getGroupedChecklistForTrip,
  getMdacGuidanceForDate,
} from '../../src/lib/checklistLogic';

describe('Checklist mode-aware & MDAC date-aware logic', () => {
  it('marks SG passport exemption before 2027-01-01 while warning about upcoming 1 Jan 2027 rollout', () => {
    const pre = getMdacGuidanceForDate('2026-12-31');
    expect(pre.isOnOrAfterEffectiveDate).toBe(false);
    expect(pre.checklistItem.title).toContain('1 Jan 2027');
    expect(pre.checklistItem.detail).toContain('FREE');
  });

  it('switches to mandatory MDAC instruction on and after 2027-01-01 with free warning', () => {
    const onDate = getMdacGuidanceForDate('2027-01-01');
    expect(onDate.isOnOrAfterEffectiveDate).toBe(true);
    expect(onDate.checklistItem.title).toContain('Submit MDAC within 3 days');
    expect(onDate.checklistItem.detail).toContain('MyNIISe');
    expect(onDate.checklistItem.detail).toContain('FREE');

    const afterDate = getMdacGuidanceForDate('2027-03-15');
    expect(afterDate.isOnOrAfterEffectiveDate).toBe(true);
  });

  it('hides driving-only items (VEP, 3/4-tank, toll card) for train and bus users', () => {
    const trainItems = getChecklistForTrip('train', '2027-01-05');
    const busItems = getChecklistForTrip('bus', '2027-01-05');

    for (const list of [trainItems, busItems]) {
      expect(list.some((i) => i.group === 'driving')).toBe(false);
      expect(list.some((i) => i.id === 'vep-rfid-active')).toBe(false);
      expect(list.some((i) => i.id === 'three-quarter-tank')).toBe(false);
      expect(list.some((i) => i.id === 'mdac-submission')).toBe(true);
    }

    expect(trainItems.some((i) => i.id === 'ktm-ticket-booked')).toBe(true);
    expect(busItems.some((i) => i.id === 'ktm-ticket-booked')).toBe(false);
    expect(busItems.some((i) => i.id === 'bus-ezlink')).toBe(true);
  });

  it('includes driving group with VEP, 3/4-tank, Touch n Go, and SG toll card for car users', () => {
    const groups = getGroupedChecklistForTrip('car', '2027-01-05');
    const drivingGroup = groups.find((g) => g.id === 'driving');
    expect(drivingGroup).toBeDefined();
    expect(drivingGroup?.items.map((i) => i.id)).toEqual(
      expect.arrayContaining([
        'vep-rfid-active',
        'three-quarter-tank',
        'tng-card-ewallet',
        'sg-toll-card',
        'car-documents',
      ]),
    );
  });
});
