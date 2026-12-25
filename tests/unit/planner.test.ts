import { describe, expect, it } from 'vitest';
import {
  calculateOutboundPlan,
  calculateReturnPlan,
  getNextKtmDepartures,
  snapOutboundKtmTrain,
  snapReturnKtmTrain,
} from '../../src/lib/planner';

describe('Departure & return planner', () => {
  it('snaps outbound KTM to actual timetable departure and computes Woodlands 20-min gate close', () => {
    const plan = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central', // 50 min public transit
      customSgTravelMinutes: null,
      targetArrivalJb: '10:00',
      bufferPreset: 'normal', // 20 min before gate close
      customBufferMinutes: null,
    });

    // Target 10:00 -> ST74 departs 09:45, arrives 09:50
    expect(plan.matchedKtmTrain?.train.trainNumber).toBe('ST74');
    expect(plan.matchedKtmTrain?.train.departureTime).toBe('09:45');
    expect(plan.matchedKtmTrain?.gateOpensDisplay).toBe('9:05 am');
    expect(plan.matchedKtmTrain?.gateClosesDisplay).toBe('9:25 am');
    // Arrive station 9:05 am, leave home 50 min earlier = 8:15 am
    expect(plan.leaveHomeDisplay).toBe('8:15 am');
    expect(plan.isEstimatedRange).toBe(false);
  });

  it('falls back to first KTM train (ST72 08:30) when target arrival is too early', () => {
    const snapped = snapOutboundKtmTrain('07:30');
    expect(snapped.train.trainNumber).toBe('ST72');
    expect(snapped.train.departureTime).toBe('08:30');
    expect(snapped.fellBackToFirstTrain).toBe(true);
  });

  it('produces clearly labelled estimated ranges for bus and car modes', () => {
    const plan = calculateOutboundPlan({
      crossing: 'tuas',
      transportMode: 'car',
      startAreaId: 'west',
      customSgTravelMinutes: 20,
      targetArrivalJb: '11:00',
      bufferPreset: 'relaxed',
      customBufferMinutes: null,
    });

    expect(plan.isEstimatedRange).toBe(true);
    expect(plan.crossing).toBe('tuas');
    expect(plan.arriveJbDisplay).toContain('est.');
    expect(plan.steps.some((s) => s.detail.includes('not live'))).toBe(true);
  });

  it('snaps return KTM to last train ST95 (22:45) with JB Sentral 10-min gate close and warning', () => {
    const ret = calculateReturnPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central',
      customSgTravelMinutes: null,
      targetBackInSg: '23:30',
      useLastKtmReturn: true,
      bufferPreset: 'normal',
      customBufferMinutes: null,
    });

    expect(ret.matchedKtmTrain?.train.trainNumber).toBe('ST95');
    expect(ret.matchedKtmTrain?.train.departureTime).toBe('22:45');
    expect(ret.matchedKtmTrain?.gateClosesDisplay).toBe('10:35 pm');
    expect(ret.matchedKtmTrain?.isLastTrain).toBe(true);
    expect(ret.warning).toContain('Last KTM train back');
  });

  it('snaps return KTM based on desired back-in-SG time', () => {
    const snapped = snapReturnKtmTrain({
      targetBackInSg: '20:30', // 1230 min - 15 SG clear - 50 travel = 1165 (19:25) -> ST89 arrives 19:05
      sgOnwardMinutes: 50,
      useLastTrain: false,
    });
    expect(snapped.train.trainNumber).toBe('ST89');
    expect(snapped.train.departureTime).toBe('19:00');
    expect(snapped.isLastTrain).toBe(false);
  });

  it('computes next KTM departures and approaching/missed last train back warnings', () => {
    // 21:00 SGT (1260 min) -> within 2 hours of 22:35 gate close
    const evening = getNextKtmDepartures(21 * 60, 3);
    expect(evening.nextToSg.map((d) => d.trainNumber)).toEqual(['ST93', 'ST95']);
    expect(evening.lastTrainBack.trainNumber).toBe('ST95');
    expect(evening.lastTrainBackGateClose).toBe('22:35');
    expect(evening.approachingLastTrainBack).toBe(true);
    expect(evening.missedLastTrainBack).toBe(false);

    // 22:40 SGT -> gate closed at 22:35
    const late = getNextKtmDepartures(22 * 60 + 40, 3);
    expect(late.missedLastTrainBack).toBe(true);
  });
});
