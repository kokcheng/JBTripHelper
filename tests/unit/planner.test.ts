import { describe, expect, it } from 'vitest';
import {
  calculateOutboundPlan,
  calculateReturnPlan,
  getNextKtmDepartures,
  snapOutboundKtmTrain,
  snapReturnKtmTrain,
} from '../../src/lib/planner';

const nbsp = (s: string) => s.replace(/\u00A0/g, ' ');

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
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 7 * 60 + 30, // 7:30 am -> before 8:15 am leave-by
    });

    // Target 10:00 -> ST74 departs 09:45, arrives 09:50
    expect(plan.timeStatus).toBe('upcoming');
    expect(plan.matchedKtmTrain?.train.trainNumber).toBe('ST74');
    expect(plan.matchedKtmTrain?.train.departureTime).toBe('09:45');
    expect(nbsp(plan.matchedKtmTrain?.gateOpensDisplay ?? '')).toBe('9:05 am');
    expect(nbsp(plan.matchedKtmTrain?.gateClosesDisplay ?? '')).toBe('9:25 am');
    // Arrive station 9:05 am, leave home 50 min earlier = 8:15 am
    expect(nbsp(plan.leaveHomeDisplay)).toBe('8:15 am');
    expect(plan.isEstimatedRange).toBe(false);
  });

  it('handles after leave-by but before gate-close (tight reachable vs unreachable)', () => {
    // ST74 departs 09:45, gate closes 09:25, SG travel 50m -> ideal leave 08:15, bare leave 08:35
    const tightPlan = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central',
      customSgTravelMinutes: 50,
      targetArrivalJb: '10:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 8 * 60 + 25, // 8:25 am -> after 8:15 leave-by, before 8:35 bare cutoff
    });
    expect(tightPlan.timeStatus).toBe('tight');
    expect(tightPlan.statusHeadline).toContain('leave now');

    // 8:50 am -> still before 9:25 gate close, but 50 min travel makes it unreachable
    const unreachableBeforeGate = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central',
      customSgTravelMinutes: 50,
      targetArrivalJb: '10:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 8 * 60 + 50,
    });
    expect(unreachableBeforeGate.timeStatus).toBe('passed');
    expect(unreachableBeforeGate.nextFeasible?.kind).toBe('train');
    if (unreachableBeforeGate.nextFeasible?.kind === 'train') {
      expect(unreachableBeforeGate.nextFeasible.train.trainNumber).toBe('ST76'); // 11:00 am
    }
  });

  it('marks plan passed after gate-close and suggests next reachable KTM today (e.g. at 6:31 pm)', () => {
    const eveningPlan = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central', // 50m travel
      customSgTravelMinutes: null,
      targetArrivalJb: '10:00', // morning plan!
      bufferPreset: 'normal', // 20m buffer
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 18 * 60 + 31, // 6:31 pm SGT
    });

    expect(eveningPlan.timeStatus).toBe('passed');
    expect(eveningPlan.statusHeadline).toBe('That plan has passed');
    expect(eveningPlan.nextFeasible?.kind).toBe('train');
    if (eveningPlan.nextFeasible?.kind === 'train') {
      // 18:31 + 50m + 20m = 19:41 -> gate close must be >= 19:41 -> departure >= 20:01 -> ST92 (21:15)
      expect(eveningPlan.nextFeasible.train.trainNumber).toBe('ST92');
      expect(eveningPlan.nextFeasible.train.departureTime).toBe('21:15');
    }
  });

  it('suggests planning for tomorrow when no KTM today is reachable (after last train)', () => {
    const latePlan = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central', // 50m travel
      customSgTravelMinutes: null,
      targetArrivalJb: '10:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 23 * 60 + 5, // 11:05 pm -> ST96 (23:45) gate closes 23:25, unreachable with 50m travel
    });

    expect(latePlan.timeStatus).toBe('passed');
    expect(latePlan.nextFeasible?.kind).toBe('tomorrow');
    if (latePlan.nextFeasible?.kind === 'tomorrow') {
      expect(latePlan.nextFeasible.tomorrowDate).toBe('2026-12-26');
      expect(latePlan.nextFeasible.summary).toContain('No reachable KTM today');
    }
  });

  it('treats tomorrow trip date as upcoming even late in the evening', () => {
    const tomorrowPlan = calculateOutboundPlan({
      crossing: 'woodlands',
      transportMode: 'train',
      startAreaId: 'central',
      customSgTravelMinutes: null,
      targetArrivalJb: '10:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-26',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 23 * 60 + 30,
    });

    expect(tomorrowPlan.timeStatus).toBe('upcoming');
    expect(tomorrowPlan.nextFeasible).toBeNull();
  });

  it('marks passed bus/car leave windows today and suggests next feasible window or tomorrow', () => {
    const passedRoad = calculateOutboundPlan({
      crossing: 'tuas',
      transportMode: 'car',
      startAreaId: 'west',
      customSgTravelMinutes: 20,
      targetArrivalJb: '11:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 18 * 60 + 30,
    });
    expect(passedRoad.timeStatus).toBe('passed');
    expect(passedRoad.nextFeasible?.kind).toBe('road');

    const lateRoad = calculateOutboundPlan({
      crossing: 'tuas',
      transportMode: 'car',
      startAreaId: 'west',
      customSgTravelMinutes: 20,
      targetArrivalJb: '11:00',
      bufferPreset: 'normal',
      customBufferMinutes: null,
      tripDate: '2026-12-25',
      todaySgDate: '2026-12-25',
      currentSgMinutes: 22 * 60,
    });
    expect(lateRoad.timeStatus).toBe('passed');
    expect(lateRoad.nextFeasible?.kind).toBe('tomorrow');
  });

  it('falls back to first KTM train (ST72 08:30) when target arrival is too early', () => {
    const snapped = snapOutboundKtmTrain('07:30');
    expect(snapped.train.trainNumber).toBe('ST72');
    expect(snapped.train.departureTime).toBe('08:30');
    expect(snapped.fellBackToFirstTrain).toBe(true);
  });

  describe('Return-train snapping: latest feasible train & current-time awareness', () => {
    it('picks exact-match latest feasible return train', () => {
      // ST89 arrives 19:05; + 15m SG clearance + 50m SG onward = 20:10 exact match
      const snapped = snapReturnKtmTrain({
        targetBackInSg: '20:10',
        sgOnwardMinutes: 50,
        useLastTrain: false,
      });
      expect(snapped.train.trainNumber).toBe('ST89');
      expect(snapped.train.departureTime).toBe('19:00');
      expect(snapped.isLastTrain).toBe(false);
    });

    it('picks latest feasible train when desired back-in-SG falls between trains', () => {
      // Target 21:15 -> latest arrival = 21:15 - 15 - 50 = 20:10.
      // ST89 arrives 19:05 (feasible), ST91 arrives 20:20 (10m too late) -> must pick ST89.
      // Target 21:30 -> latest arrival = 21:30 - 15 - 50 = 20:25 -> ST91 (20:15 -> 20:20) is latest feasible!
      const earlier = snapReturnKtmTrain({
        targetBackInSg: '21:15',
        sgOnwardMinutes: 50,
        useLastTrain: false,
      });
      expect(earlier.train.trainNumber).toBe('ST89');

      const later = snapReturnKtmTrain({
        targetBackInSg: '21:30',
        sgOnwardMinutes: 50,
        useLastTrain: false,
      });
      expect(later.train.trainNumber).toBe('ST91');
    });

    it('honors tight buffer without forcing a hidden 15-min minimum', () => {
      const ret = calculateReturnPlan({
        crossing: 'woodlands',
        transportMode: 'train',
        startAreaId: 'north', // 20m SG onward
        customSgTravelMinutes: null,
        targetBackInSg: '20:55', // latest arrival 20:20 -> ST91 (20:15 -> 20:20)
        useLastKtmReturn: false,
        bufferPreset: 'tight', // 10 min buffer
        customBufferMinutes: null,
        jbToBorderMinutes: 20,
      });
      // ST91 departs 20:15, gate closes 20:05, minus 10m tight buffer = 19:55, minus 20m JB ride = 19:35
      expect(ret.matchedKtmTrain?.train.trainNumber).toBe('ST91');
      expect(nbsp(ret.headBackByDisplay)).toBe('7:35 pm');
    });

    it('handles desired back-in-SG after last train and explicit last-train option', () => {
      const afterLast = calculateReturnPlan({
        crossing: 'woodlands',
        transportMode: 'train',
        startAreaId: 'north', // 20m SG onward
        customSgTravelMinutes: null,
        targetBackInSg: '23:55', // latest arrival 23:20 > ST95 arrival 22:50
        useLastKtmReturn: false,
        bufferPreset: 'normal',
        customBufferMinutes: null,
      });
      expect(afterLast.matchedKtmTrain?.train.trainNumber).toBe('ST95');
      expect(afterLast.matchedKtmTrain?.isLastTrain).toBe(true);
      expect(afterLast.warning).toContain('after the final train');

      const explicitLast = calculateReturnPlan({
        crossing: 'woodlands',
        transportMode: 'train',
        startAreaId: 'central',
        customSgTravelMinutes: null,
        targetBackInSg: '18:00',
        useLastKtmReturn: true,
        bufferPreset: 'normal',
        customBufferMinutes: null,
      });
      expect(explicitLast.matchedKtmTrain?.train.trainNumber).toBe('ST95');
      expect(nbsp(explicitLast.matchedKtmTrain?.gateClosesDisplay ?? '')).toBe('10:35 pm');
    });

    it('flags insufficient buffer when head-back time passed but gate has not closed yet', () => {
      // ST89 departs 19:00, gate closes 18:50, jbRide 20m, buffer 20m -> ideal headBack 18:10, bare 18:30
      const tightReturn = calculateReturnPlan({
        crossing: 'woodlands',
        transportMode: 'train',
        startAreaId: 'central',
        customSgTravelMinutes: 50,
        targetBackInSg: '20:30', // snaps to ST89 (19:00)
        useLastKtmReturn: false,
        bufferPreset: 'normal', // 20m
        customBufferMinutes: null,
        jbToBorderMinutes: 20,
        tripDate: '2026-12-25',
        todaySgDate: '2026-12-25',
        currentSgMinutes: 18 * 60 + 20, // 6:20 pm -> 10 min left, below 20 min buffer
      });
      expect(tightReturn.timeStatus).toBe('tight');
      expect(tightReturn.insufficientBuffer).toBe(true);
      expect(tightReturn.statusHeadline).toContain('buffer is tight');
    });

    it('marks return plan passed after last train departs today', () => {
      const missedLast = calculateReturnPlan({
        crossing: 'woodlands',
        transportMode: 'train',
        startAreaId: 'central',
        customSgTravelMinutes: 50,
        targetBackInSg: '23:30',
        useLastKtmReturn: true,
        bufferPreset: 'normal',
        customBufferMinutes: null,
        tripDate: '2026-12-25',
        todaySgDate: '2026-12-25',
        currentSgMinutes: 22 * 60 + 40, // 10:40 pm -> past 10:35 pm ST95 gate close
      });
      expect(missedLast.timeStatus).toBe('passed');
      expect(missedLast.statusHeadline).toContain('Last KTM train back');
      expect(missedLast.nextFeasible?.kind).toBe('bus-fallback');
    });
  });

  it('computes next KTM departures and approaching/missed last train back warnings', () => {
    const evening = getNextKtmDepartures(21 * 60, 3);
    expect(evening.nextToSg.map((d) => d.trainNumber)).toEqual(['ST93', 'ST95']);
    expect(evening.lastTrainBack.trainNumber).toBe('ST95');
    expect(evening.lastTrainBackGateClose).toBe('22:35');
    expect(evening.approachingLastTrainBack).toBe(true);
    expect(evening.missedLastTrainBack).toBe(false);

    const late = getNextKtmDepartures(22 * 60 + 40, 3);
    expect(late.missedLastTrainBack).toBe(true);
  });
});
