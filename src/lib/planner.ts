import { SG_START_AREAS } from '../data/areas';
import { KTM_SHUTTLE_TEBRAU, type KtmDeparture } from '../data/ktmTimetable';
import type { BufferPreset, CrossingId, TransportMode } from '../types/trip';
import {
  addDaysToSgDate,
  formatHHMM12h,
  formatMinutes12h,
  minutesToHHMM,
  parseTimeToMinutes,
} from './time';

export const SG_ARRIVAL_CLEARANCE_MINUTES = 15;
export const DEFAULT_JB_RIDE_TO_BORDER_MINUTES = 20;

export type PlanTimeStatus = 'upcoming' | 'tight' | 'passed';

export interface TimelineStep {
  id: string;
  label: string;
  timeDisplay: string;
  detail: string;
  highlight?: boolean;
}

export type NextFeasibleOutboundOption =
  | {
      kind: 'train';
      train: KtmDeparture;
      leaveHomeDisplay: string;
      gateClosesDisplay: string;
      targetArrivalJb: string;
      isTight: boolean;
      summary: string;
    }
  | {
      kind: 'road';
      targetArrivalJb: string;
      leaveHomeDisplay: string;
      arriveJbDisplay: string;
      summary: string;
    }
  | {
      kind: 'tomorrow';
      tomorrowDate: string;
      summary: string;
    };

export interface OutboundPlanResult {
  mode: TransportMode;
  crossing: CrossingId;
  leaveHomeDisplay: string;
  leaveHomeMinutes: number;
  arriveJbDisplay: string;
  sgTravelMinutes: number;
  bufferMinutes: number;
  isEstimatedRange: boolean;
  timeStatus: PlanTimeStatus;
  statusHeadline: string | null;
  statusDetail: string | null;
  nextFeasible: NextFeasibleOutboundOption | null;
  matchedKtmTrain?: {
    train: KtmDeparture;
    gateOpensDisplay: string;
    gateClosesDisplay: string;
    gateClosesMinutes: number;
    note: string;
  };
  steps: TimelineStep[];
  advisory: string;
}

export type NextFeasibleReturnOption =
  | {
      kind: 'train';
      train: KtmDeparture;
      headBackByDisplay: string;
      gateClosesDisplay: string;
      targetBackInSg: string;
      isTight: boolean;
      summary: string;
    }
  | {
      kind: 'bus-fallback' | 'tomorrow';
      tomorrowDate: string;
      summary: string;
    };

export interface ReturnPlanResult {
  mode: TransportMode;
  crossing: CrossingId;
  headBackByDisplay: string;
  headBackByMinutes: number;
  expectedBackSgDisplay: string;
  isEstimatedRange: boolean;
  timeStatus: PlanTimeStatus;
  statusHeadline: string | null;
  statusDetail: string | null;
  insufficientBuffer: boolean;
  assumptions: string;
  nextFeasible: NextFeasibleReturnOption | null;
  matchedKtmTrain?: {
    train: KtmDeparture;
    gateOpensDisplay: string;
    gateClosesDisplay: string;
    gateClosesMinutes: number;
    isLastTrain: boolean;
  };
  steps: TimelineStep[];
  warning: string | null;
}

export function getBufferMinutes(
  mode: TransportMode,
  preset: BufferPreset,
  customMinutes: number | null,
): number {
  if (customMinutes !== null && Number.isFinite(customMinutes) && customMinutes >= 0) {
    return Math.min(180, Math.round(customMinutes));
  }
  if (mode === 'train') {
    // Extra minutes BEFORE the 20-min Woodlands gate close (or 10-min JB Sentral gate close)
    return preset === 'tight' ? 10 : preset === 'normal' ? 20 : 35;
  }
  if (mode === 'bus') {
    return preset === 'tight' ? 10 : preset === 'normal' ? 25 : 45;
  }
  // Car
  return preset === 'tight' ? 15 : preset === 'normal' ? 30 : 55;
}

export function getSgTravelMinutes(
  startAreaId: string,
  crossing: CrossingId,
  mode: TransportMode,
  customMinutes: number | null,
): number {
  if (customMinutes !== null && Number.isFinite(customMinutes) && customMinutes >= 5) {
    return Math.min(180, Math.round(customMinutes));
  }
  const area = SG_START_AREAS.find((a) => a.id === startAreaId) ?? SG_START_AREAS[2]!;
  const bucket = area.minutesByCrossing[crossing];
  return mode === 'car' ? bucket.car : bucket.publicTransit;
}

/**
 * Finds the latest KTM Shuttle Tebrau departure from Woodlands that arrives on or before targetArrivalJb.
 * If targetArrivalJb is earlier than the first train arrival (08:35), snaps to ST72 (08:30) with a warning flag.
 */
export function snapOutboundKtmTrain(targetArrivalJb: string): {
  train: KtmDeparture;
  fellBackToFirstTrain: boolean;
} {
  const targetMinutes = parseTimeToMinutes(targetArrivalJb);
  const departures = KTM_SHUTTLE_TEBRAU.woodlandsToJb;

  let chosen: KtmDeparture | null = null;
  for (const dep of departures) {
    if (parseTimeToMinutes(dep.arrivalTime) <= targetMinutes) {
      chosen = dep;
    }
  }

  if (chosen) {
    return { train: chosen, fellBackToFirstTrain: false };
  }

  return { train: departures[0]!, fellBackToFirstTrain: true };
}

/**
 * Finds the latest feasible KTM Shuttle Tebrau from JB Sentral that satisfies:
 * - arrives back in Singapore on/before targetBackInSg (accounting for SG clearance + onward travel), OR
 * - uses the last train (ST95, 22:45) when useLastTrain is checked.
 * When checking against today's current time, also flags whether the chosen train is still reachable
 * with full buffer, tight/insufficient buffer, or already missed.
 */
export function snapReturnKtmTrain(params: {
  targetBackInSg: string;
  sgOnwardMinutes: number;
  useLastTrain: boolean;
  jbToBorderMinutes?: number;
  bufferMinutes?: number;
  isTripToday?: boolean;
  currentSgMinutes?: number;
}): {
  train: KtmDeparture;
  isLastTrain: boolean;
  earlierThanFirstTrain: boolean;
  afterLastTrain: boolean;
  insufficientBuffer: boolean;
  missedTrain: boolean;
} {
  const departures = KTM_SHUTTLE_TEBRAU.jbToWoodlands;
  const firstTrain = departures[0]!;
  const lastTrain = departures[departures.length - 1]!;
  const jbRide = params.jbToBorderMinutes ?? DEFAULT_JB_RIDE_TO_BORDER_MINUTES;
  const buffer = params.bufferMinutes ?? 20;

  let chosen: KtmDeparture;
  let earlierThanFirstTrain = false;
  let afterLastTrain = false;

  if (params.useLastTrain) {
    chosen = lastTrain;
  } else {
    const targetBackMinutes = parseTimeToMinutes(params.targetBackInSg);
    const latestTrainArrival =
      targetBackMinutes - SG_ARRIVAL_CLEARANCE_MINUTES - params.sgOnwardMinutes;

    if (latestTrainArrival > parseTimeToMinutes(lastTrain.arrivalTime)) {
      afterLastTrain = true;
    }

    let best: KtmDeparture | null = null;
    for (const dep of departures) {
      if (parseTimeToMinutes(dep.arrivalTime) <= latestTrainArrival) {
        best = dep;
      }
    }

    if (!best) {
      chosen = firstTrain;
      earlierThanFirstTrain = true;
    } else {
      chosen = best;
    }
  }

  const depMin = parseTimeToMinutes(chosen.departureTime);
  const gateCloseMin = depMin - KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;

  let insufficientBuffer = false;
  let missedTrain = false;

  if (params.isTripToday && typeof params.currentSgMinutes === 'number') {
    const now = params.currentSgMinutes;
    const latestReachableLeave = gateCloseMin - jbRide;
    const idealLeave = latestReachableLeave - buffer;

    if (now >= gateCloseMin || now > latestReachableLeave) {
      missedTrain = true;
    } else if (now > idealLeave) {
      insufficientBuffer = true;
    }
  }

  return {
    train: chosen,
    isLastTrain: chosen.trainNumber === lastTrain.trainNumber,
    earlierThanFirstTrain,
    afterLastTrain,
    insufficientBuffer,
    missedTrain,
  };
}

function findNextReachableOutboundKtm(params: {
  currentSgMinutes: number;
  sgTravelMinutes: number;
  bufferMinutes: number;
  tomorrowDate: string;
}): NextFeasibleOutboundOption {
  const { currentSgMinutes, sgTravelMinutes, bufferMinutes, tomorrowDate } = params;
  const gateCloseRule = KTM_SHUTTLE_TEBRAU.woodlandsGate.closesMinutesBefore;

  let tightCandidate: KtmDeparture | null = null;

  for (const dep of KTM_SHUTTLE_TEBRAU.woodlandsToJb) {
    const depMin = parseTimeToMinutes(dep.departureTime);
    const gateClosesMin = depMin - gateCloseRule;
    const idealLeave = gateClosesMin - bufferMinutes - sgTravelMinutes;
    const bareLeave = gateClosesMin - sgTravelMinutes;

    if (currentSgMinutes <= idealLeave) {
      return {
        kind: 'train',
        train: dep,
        leaveHomeDisplay: formatMinutes12h(idealLeave),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
        targetArrivalJb: dep.arrivalTime,
        isTight: false,
        summary: `Next reachable KTM today: ${dep.trainNumber} (${formatHHMM12h(dep.departureTime)}) — leave by ${formatMinutes12h(idealLeave)} (gate closes ${formatMinutes12h(gateClosesMin)}).`,
      };
    }

    if (!tightCandidate && currentSgMinutes <= bareLeave) {
      tightCandidate = dep;
    }
  }

  if (tightCandidate) {
    const depMin = parseTimeToMinutes(tightCandidate.departureTime);
    const gateClosesMin = depMin - gateCloseRule;
    const remainingBuffer = Math.max(0, gateClosesMin - sgTravelMinutes - currentSgMinutes);
    return {
      kind: 'train',
      train: tightCandidate,
      leaveHomeDisplay: 'Leave now',
      gateClosesDisplay: formatMinutes12h(gateClosesMin),
      targetArrivalJb: tightCandidate.arrivalTime,
      isTight: true,
      summary: `Tight next KTM today: ${tightCandidate.trainNumber} (${formatHHMM12h(tightCandidate.departureTime)}) — leave immediately (~${remainingBuffer} min spare before ${formatMinutes12h(gateClosesMin)} gate close).`,
    };
  }

  return {
    kind: 'tomorrow',
    tomorrowDate,
    summary: 'No reachable KTM today — plan for tomorrow.',
  };
}

function findNextReachableReturnKtm(params: {
  currentSgMinutes: number;
  jbRideToBorder: number;
  bufferMinutes: number;
  sgTravelMinutes: number;
  tomorrowDate: string;
}): NextFeasibleReturnOption {
  const { currentSgMinutes, jbRideToBorder, bufferMinutes, sgTravelMinutes, tomorrowDate } = params;
  const gateCloseRule = KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;

  let tightCandidate: KtmDeparture | null = null;

  for (const dep of KTM_SHUTTLE_TEBRAU.jbToWoodlands) {
    const depMin = parseTimeToMinutes(dep.departureTime);
    const arrMin = parseTimeToMinutes(dep.arrivalTime);
    const gateClosesMin = depMin - gateCloseRule;
    const idealHeadBack = gateClosesMin - bufferMinutes - jbRideToBorder;
    const bareHeadBack = gateClosesMin - jbRideToBorder;
    const estBackSg = arrMin + SG_ARRIVAL_CLEARANCE_MINUTES + sgTravelMinutes;

    if (currentSgMinutes <= idealHeadBack) {
      return {
        kind: 'train',
        train: dep,
        headBackByDisplay: formatMinutes12h(idealHeadBack),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
        targetBackInSg: minutesToHHMM(Math.min(23 * 60 + 55, estBackSg)),
        isTight: false,
        summary: `Next reachable KTM back: ${dep.trainNumber} (${formatHHMM12h(dep.departureTime)}) — head back by ${formatMinutes12h(idealHeadBack)} (gate closes ${formatMinutes12h(gateClosesMin)}).`,
      };
    }

    if (!tightCandidate && currentSgMinutes <= bareHeadBack) {
      tightCandidate = dep;
    }
  }

  if (tightCandidate) {
    const depMin = parseTimeToMinutes(tightCandidate.departureTime);
    const arrMin = parseTimeToMinutes(tightCandidate.arrivalTime);
    const gateClosesMin = depMin - gateCloseRule;
    const estBackSg = arrMin + SG_ARRIVAL_CLEARANCE_MINUTES + sgTravelMinutes;
    return {
      kind: 'train',
      train: tightCandidate,
      headBackByDisplay: 'Head back now',
      gateClosesDisplay: formatMinutes12h(gateClosesMin),
      targetBackInSg: minutesToHHMM(Math.min(23 * 60 + 55, estBackSg)),
      isTight: true,
      summary: `Tight next KTM back: ${tightCandidate.trainNumber} (${formatHHMM12h(tightCandidate.departureTime)}) — head back immediately before ${formatMinutes12h(gateClosesMin)} gate close.`,
    };
  }

  return {
    kind: 'bus-fallback',
    tomorrowDate,
    summary: 'No reachable KTM back today — take a Causeway bus back or plan for tomorrow.',
  };
}

export function calculateOutboundPlan(params: {
  crossing: CrossingId;
  transportMode: TransportMode;
  startAreaId: string;
  customSgTravelMinutes: number | null;
  targetArrivalJb: string;
  bufferPreset: BufferPreset;
  customBufferMinutes: number | null;
  tripDate?: string;
  todaySgDate?: string;
  currentSgMinutes?: number;
}): OutboundPlanResult {
  const effectiveCrossing: CrossingId =
    params.transportMode === 'train' ? 'woodlands' : params.crossing;
  const sgTravelMinutes = getSgTravelMinutes(
    params.startAreaId,
    effectiveCrossing,
    params.transportMode,
    params.customSgTravelMinutes,
  );
  const bufferMinutes = getBufferMinutes(
    params.transportMode,
    params.bufferPreset,
    params.customBufferMinutes,
  );

  const isTripToday = Boolean(
    params.tripDate && params.todaySgDate && params.tripDate === params.todaySgDate,
  );
  const isPastDate = Boolean(
    params.tripDate && params.todaySgDate && params.tripDate < params.todaySgDate,
  );
  const tomorrowDate = params.todaySgDate
    ? addDaysToSgDate(params.todaySgDate, 1)
    : params.tripDate
      ? addDaysToSgDate(params.tripDate, 1)
      : '2026-12-26';

  if (params.transportMode === 'train') {
    const { train, fellBackToFirstTrain } = snapOutboundKtmTrain(params.targetArrivalJb);
    const depMinutes = parseTimeToMinutes(train.departureTime);
    const arrMinutes = parseTimeToMinutes(train.arrivalTime);
    const gateOpensMin = depMinutes - KTM_SHUTTLE_TEBRAU.woodlandsGate.opensMinutesBefore;
    const gateClosesMin = depMinutes - KTM_SHUTTLE_TEBRAU.woodlandsGate.closesMinutesBefore;
    const arriveStationMin = gateClosesMin - bufferMinutes;
    const leaveHomeMin = arriveStationMin - sgTravelMinutes;
    const latestPossibleLeaveMin = gateClosesMin - sgTravelMinutes;

    let timeStatus: PlanTimeStatus = 'upcoming';
    let statusHeadline: string | null = null;
    let statusDetail: string | null = null;
    let nextFeasible: NextFeasibleOutboundOption | null = null;

    if (isPastDate) {
      timeStatus = 'passed';
      statusHeadline = 'Selected trip date has passed';
      statusDetail = 'Switch your trip date to today or tomorrow to get an actionable leave-by plan.';
      nextFeasible = {
        kind: 'tomorrow',
        tomorrowDate,
        summary: 'Plan this trip for tomorrow instead.',
      };
    } else if (isTripToday && typeof params.currentSgMinutes === 'number') {
      const now = params.currentSgMinutes;
      if (now >= gateClosesMin) {
        timeStatus = 'passed';
        statusHeadline = 'That plan has passed';
        statusDetail = `Boarding gate for ${train.trainNumber} (${formatMinutes12h(depMinutes)}) closed at ${formatMinutes12h(gateClosesMin)}.`;
        nextFeasible = findNextReachableOutboundKtm({
          currentSgMinutes: now,
          sgTravelMinutes,
          bufferMinutes,
          tomorrowDate,
        });
      } else if (now > latestPossibleLeaveMin) {
        timeStatus = 'passed';
        statusHeadline = 'That plan has passed';
        statusDetail = `With ~${sgTravelMinutes} min travel to Woodlands, you cannot reach ${train.trainNumber} before its ${formatMinutes12h(gateClosesMin)} gate close.`;
        nextFeasible = findNextReachableOutboundKtm({
          currentSgMinutes: now,
          sgTravelMinutes,
          bufferMinutes,
          tomorrowDate,
        });
      } else if (now > leaveHomeMin) {
        const spareMin = Math.max(0, latestPossibleLeaveMin - now);
        timeStatus = 'tight';
        statusHeadline = 'Ideal leave-by time has passed — leave now';
        statusDetail = `Gate for ${train.trainNumber} closes at ${formatMinutes12h(gateClosesMin)} (~${spareMin} min buffer left instead of ${bufferMinutes} min).`;
        nextFeasible = findNextReachableOutboundKtm({
          currentSgMinutes: now,
          sgTravelMinutes,
          bufferMinutes,
          tomorrowDate,
        });
      }
    }

    const note = fellBackToFirstTrain
      ? `First Woodlands → JB train is ${train.trainNumber} at ${formatMinutes12h(depMinutes)} (arrives ${formatMinutes12h(arrMinutes)}). Snapped to the earliest train.`
      : `Snapped to ${train.trainNumber} (${formatMinutes12h(depMinutes)} → ${formatMinutes12h(arrMinutes)}) to reach JB by your target time.`;

    return {
      mode: 'train',
      crossing: 'woodlands',
      leaveHomeDisplay: formatMinutes12h(leaveHomeMin),
      leaveHomeMinutes: leaveHomeMin,
      arriveJbDisplay: formatMinutes12h(arrMinutes),
      sgTravelMinutes,
      bufferMinutes,
      isEstimatedRange: false,
      timeStatus,
      statusHeadline,
      statusDetail,
      nextFeasible,
      matchedKtmTrain: {
        train,
        gateOpensDisplay: formatMinutes12h(gateOpensMin),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
        gateClosesMinutes: gateClosesMin,
        note,
      },
      steps: [
        {
          id: 'leave-home',
          label: 'Leave home (SG)',
          timeDisplay: formatMinutes12h(leaveHomeMin),
          detail: `Allows ~${sgTravelMinutes} min to reach Woodlands Train Checkpoint.`,
          highlight: true,
        },
        {
          id: 'arrive-station',
          label: 'Reach Woodlands Train Checkpoint',
          timeDisplay: formatMinutes12h(arriveStationMin),
          detail: `${bufferMinutes} min buffer before boarding gate closes. Boarding opens ${formatMinutes12h(gateOpensMin)}.`,
        },
        {
          id: 'gate-close',
          label: 'Boarding gate closes (strict cut-off)',
          timeDisplay: formatMinutes12h(gateClosesMin),
          detail: 'KTMB closes Woodlands gates 20 min before departure (SG + MY immigration inside).',
          highlight: true,
        },
        {
          id: 'train-depart',
          label: `KTM ${train.trainNumber} departs`,
          timeDisplay: formatMinutes12h(depMinutes),
          detail: '5-minute crossing over the Causeway.',
        },
        {
          id: 'arrive-jb',
          label: 'Arrive JB Sentral',
          timeDisplay: formatMinutes12h(arrMinutes),
          detail: 'Immigration already cleared at Woodlands — walk straight out to City Square / Grab.',
        },
      ],
      advisory:
        'Scheduled KTMB times only — this app does not show live ticket availability. Book early on KTMB KITS.',
    };
  }

  // Road modes (bus or car) — always use clearly labelled estimated ranges, never fake precision
  const targetMinutes = parseTimeToMinutes(params.targetArrivalJb);
  const crossingLabel =
    effectiveCrossing === 'woodlands' ? 'Woodlands Checkpoint (Causeway)' : 'Tuas Checkpoint (Second Link)';
  const jbArrivalPoint =
    effectiveCrossing === 'woodlands' ? 'JB Sentral / BSI' : 'Gelang Patah / KSAB side';

  const baseCrossingMin = params.transportMode === 'bus' ? 35 : 30;
  const baseCrossingMax = params.transportMode === 'bus' ? 75 : 70;

  const totalCrossingMin = baseCrossingMin + Math.round(bufferMinutes * 0.5);
  const totalCrossingMax = baseCrossingMax + bufferMinutes;

  const arriveCheckpointMin = targetMinutes - totalCrossingMax;
  const leaveHomeMin = arriveCheckpointMin - sgTravelMinutes;
  const earliestArrivalJb = arriveCheckpointMin + totalCrossingMin;
  const latestOptimisticLeaveMin = targetMinutes - totalCrossingMin - sgTravelMinutes;

  let timeStatus: PlanTimeStatus = 'upcoming';
  let statusHeadline: string | null = null;
  let statusDetail: string | null = null;
  let nextFeasible: NextFeasibleOutboundOption | null = null;

  if (isPastDate) {
    timeStatus = 'passed';
    statusHeadline = 'Selected trip date has passed';
    statusDetail = 'Switch your trip date to tomorrow to plan your next crossing.';
    nextFeasible = {
      kind: 'tomorrow',
      tomorrowDate,
      summary: 'Plan this trip for tomorrow instead.',
    };
  } else if (isTripToday && typeof params.currentSgMinutes === 'number') {
    const now = params.currentSgMinutes;
    if (now > latestOptimisticLeaveMin) {
      timeStatus = 'passed';
      statusHeadline = 'That leave window has passed';
      statusDetail = `Leaving now would arrive after your ${formatMinutes12h(targetMinutes)} target.`;

      const nextLeaveMin = now + 10;
      const nextTargetRaw = nextLeaveMin + sgTravelMinutes + totalCrossingMax;
      const nextTargetRounded = Math.ceil(nextTargetRaw / 15) * 15;
      const nextEarliestArr = nextLeaveMin + sgTravelMinutes + totalCrossingMin;

      if (nextTargetRounded <= 22 * 60 + 30) {
        const nextArrivalStr = `${formatMinutes12h(nextEarliestArr)} – ${formatMinutes12h(nextTargetRounded)} (est.)`;
        nextFeasible = {
          kind: 'road',
          targetArrivalJb: minutesToHHMM(nextTargetRounded),
          leaveHomeDisplay: formatMinutes12h(nextLeaveMin),
          arriveJbDisplay: nextArrivalStr,
          summary: `Next feasible window today: leave around ${formatMinutes12h(nextLeaveMin)} to reach JB ${nextArrivalStr}.`,
        };
      } else {
        nextFeasible = {
          kind: 'tomorrow',
          tomorrowDate,
          summary: 'Too late for a day trip today — plan for tomorrow.',
        };
      }
    } else if (now > leaveHomeMin) {
      timeStatus = 'tight';
      statusHeadline = 'Leave now — crossing window is tightening';
      statusDetail = `Your buffered leave-by (${formatMinutes12h(leaveHomeMin)}) has passed; leaving now still has a chance to arrive by ${formatMinutes12h(targetMinutes)} if queues stay light.`;
    }
  }

  return {
    mode: params.transportMode,
    crossing: effectiveCrossing,
    leaveHomeDisplay: formatMinutes12h(leaveHomeMin),
    leaveHomeMinutes: leaveHomeMin,
    arriveJbDisplay: `${formatMinutes12h(earliestArrivalJb)} – ${formatMinutes12h(targetMinutes)} (est.)`,
    sgTravelMinutes,
    bufferMinutes,
    isEstimatedRange: true,
    timeStatus,
    statusHeadline,
    statusDetail,
    nextFeasible,
    steps: [
      {
        id: 'leave-home',
        label: 'Leave home (SG)',
        timeDisplay: formatMinutes12h(leaveHomeMin),
        detail: `Allows ~${sgTravelMinutes} min to reach ${crossingLabel}.`,
        highlight: true,
      },
      {
        id: 'arrive-checkpoint',
        label: `Reach ${crossingLabel}`,
        timeDisplay: formatMinutes12h(arriveCheckpointMin),
        detail:
          params.transportMode === 'car'
            ? 'Check fuel (≥3/4 tank), toll card, and VEP before entering checkpoint approach.'
            : 'Queue for SG immigration and cross-border bus bay.',
      },
      {
        id: 'border-clearance',
        label: 'Estimated border clearance & crossing',
        timeDisplay: `${totalCrossingMin}–${totalCrossingMax} min (est.)`,
        detail: `Includes your ${bufferMinutes} min buffer. Actual queues vary widely — not live traffic.`,
      },
      {
        id: 'arrive-jb',
        label: `Arrive ${jbArrivalPoint}`,
        timeDisplay: `${formatMinutes12h(earliestArrivalJb)} – ${formatMinutes12h(targetMinutes)}`,
        detail: 'Estimated arrival window based on your chosen buffer.',
      },
    ],
    advisory:
      'Estimated planning range only (not live queue times). Check LTA OneMotoring traffic cameras before departing.',
  };
}

export function calculateReturnPlan(params: {
  crossing: CrossingId;
  transportMode: TransportMode;
  startAreaId: string;
  customSgTravelMinutes: number | null;
  targetBackInSg: string;
  useLastKtmReturn: boolean;
  bufferPreset: BufferPreset;
  customBufferMinutes: number | null;
  jbToBorderMinutes?: number;
  tripDate?: string;
  todaySgDate?: string;
  currentSgMinutes?: number;
}): ReturnPlanResult {
  const effectiveCrossing: CrossingId =
    params.transportMode === 'train' ? 'woodlands' : params.crossing;
  const sgTravelMinutes = getSgTravelMinutes(
    params.startAreaId,
    effectiveCrossing,
    params.transportMode,
    params.customSgTravelMinutes,
  );
  const bufferMinutes = getBufferMinutes(
    params.transportMode,
    params.bufferPreset,
    params.customBufferMinutes,
  );
  const jbRideToBorder = params.jbToBorderMinutes ?? DEFAULT_JB_RIDE_TO_BORDER_MINUTES;

  const isTripToday = Boolean(
    params.tripDate && params.todaySgDate && params.tripDate === params.todaySgDate,
  );
  const isPastDate = Boolean(
    params.tripDate && params.todaySgDate && params.tripDate < params.todaySgDate,
  );
  const tomorrowDate = params.todaySgDate
    ? addDaysToSgDate(params.todaySgDate, 1)
    : params.tripDate
      ? addDaysToSgDate(params.tripDate, 1)
      : '2026-12-26';

  if (params.transportMode === 'train') {
    const snapped = snapReturnKtmTrain({
      targetBackInSg: params.targetBackInSg,
      sgOnwardMinutes: sgTravelMinutes,
      useLastTrain: params.useLastKtmReturn,
      jbToBorderMinutes: jbRideToBorder,
      bufferMinutes,
      isTripToday,
      currentSgMinutes: params.currentSgMinutes,
    });

    const { train, isLastTrain, earlierThanFirstTrain, afterLastTrain, insufficientBuffer, missedTrain } =
      snapped;

    const depMinutes = parseTimeToMinutes(train.departureTime);
    const arrMinutes = parseTimeToMinutes(train.arrivalTime);
    const gateOpensMin = depMinutes - KTM_SHUTTLE_TEBRAU.jbSentralGate.opensMinutesBefore;
    const gateClosesMin = depMinutes - KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;
    // Honor user's exact bufferMinutes (no hidden minimum clamp)
    const arriveJbSentralMin = gateClosesMin - bufferMinutes;
    const headBackMin = arriveJbSentralMin - jbRideToBorder;
    const backHomeMin = arrMinutes + SG_ARRIVAL_CLEARANCE_MINUTES + sgTravelMinutes;

    const lastTrain = KTM_SHUTTLE_TEBRAU.jbToWoodlands[KTM_SHUTTLE_TEBRAU.jbToWoodlands.length - 1]!;
    const lastTrainGateCloseMin =
      parseTimeToMinutes(lastTrain.departureTime) -
      KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;

    let timeStatus: PlanTimeStatus = 'upcoming';
    let statusHeadline: string | null = null;
    let statusDetail: string | null = null;
    let nextFeasible: NextFeasibleReturnOption | null = null;

    if (isPastDate) {
      timeStatus = 'passed';
      statusHeadline = 'Selected trip date has passed';
      statusDetail = 'Switch your trip date to tomorrow to plan your next return.';
      nextFeasible = {
        kind: 'tomorrow',
        tomorrowDate,
        summary: 'Plan this trip for tomorrow.',
      };
    } else if (isTripToday && typeof params.currentSgMinutes === 'number') {
      const now = params.currentSgMinutes;
      if (now >= lastTrainGateCloseMin) {
        timeStatus = 'passed';
        statusHeadline = 'Last KTM train back has departed / closed';
        statusDetail = `Boarding gate for ${lastTrain.trainNumber} (${formatHHMM12h(lastTrain.departureTime)}) closed at ${formatMinutes12h(lastTrainGateCloseMin)}.`;
        nextFeasible = {
          kind: 'bus-fallback',
          tomorrowDate,
          summary: 'No more KTM trains back tonight — take a Causeway bus back or plan for tomorrow.',
        };
      } else if (missedTrain) {
        timeStatus = 'passed';
        statusHeadline = 'That return plan has passed';
        statusDetail = `You can no longer make ${train.trainNumber} (${formatMinutes12h(depMinutes)}, gate closes ${formatMinutes12h(gateClosesMin)}) with ~${jbRideToBorder} min travel to JB Sentral.`;
        nextFeasible = findNextReachableReturnKtm({
          currentSgMinutes: now,
          jbRideToBorder,
          bufferMinutes,
          sgTravelMinutes,
          tomorrowDate,
        });
      } else if (insufficientBuffer) {
        const spareMin = Math.max(0, gateClosesMin - jbRideToBorder - now);
        timeStatus = 'tight';
        statusHeadline = 'Head back now — buffer is tight';
        statusDetail = `Only ~${spareMin} min buffer left before ${train.trainNumber} gate closes at ${formatMinutes12h(gateClosesMin)} (below your ${bufferMinutes} min buffer).`;
        nextFeasible = findNextReachableReturnKtm({
          currentSgMinutes: now,
          jbRideToBorder,
          bufferMinutes,
          sgTravelMinutes,
          tomorrowDate,
        });
      }
    }

    const warning =
      timeStatus === 'passed'
        ? statusDetail
        : isLastTrain && afterLastTrain
          ? `Your desired return time is after the final train. Last KTM back is ${train.trainNumber} at ${formatMinutes12h(depMinutes)} (gate closes ${formatMinutes12h(gateClosesMin)}).`
          : isLastTrain
            ? `Last KTM train back is ${train.trainNumber} at ${formatMinutes12h(depMinutes)} (gate closes ${formatMinutes12h(gateClosesMin)}). Missing it means switching to a Causeway bus.`
            : earlierThanFirstTrain
              ? `Target return time is very early — snapped to first train ${train.trainNumber} at ${formatMinutes12h(depMinutes)}.`
              : null;

    const assumptions = `Buffer assumptions: ~${jbRideToBorder} min ride to JB Sentral + ${bufferMinutes} min station buffer + 10 min JB Sentral gate close; ~${SG_ARRIVAL_CLEARANCE_MINUTES} min SG arrival clearance + ~${sgTravelMinutes} min onward SG travel.`;

    return {
      mode: 'train',
      crossing: 'woodlands',
      headBackByDisplay: formatMinutes12h(headBackMin),
      headBackByMinutes: headBackMin,
      expectedBackSgDisplay: `~${formatMinutes12h(backHomeMin)} (est.)`,
      isEstimatedRange: false,
      timeStatus,
      statusHeadline,
      statusDetail,
      insufficientBuffer,
      assumptions,
      nextFeasible,
      matchedKtmTrain: {
        train,
        gateOpensDisplay: formatMinutes12h(gateOpensMin),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
        gateClosesMinutes: gateClosesMin,
        isLastTrain,
      },
      steps: [
        {
          id: 'leave-jb-spot',
          label: 'Start heading back to JB Sentral',
          timeDisplay: formatMinutes12h(headBackMin),
          detail: `Allows ~${jbRideToBorder} min ride/walk inside JB to JB Sentral.`,
          highlight: true,
        },
        {
          id: 'reach-jb-sentral',
          label: 'Reach JB Sentral KTM boarding hall',
          timeDisplay: formatMinutes12h(arriveJbSentralMin),
          detail: `${bufferMinutes} min station buffer. Gate opens ${formatMinutes12h(gateOpensMin)}, closes ${formatMinutes12h(gateClosesMin)} (10 min before departure).`,
        },
        {
          id: 'ktm-return',
          label: `KTM ${train.trainNumber} departs JB Sentral`,
          timeDisplay: formatMinutes12h(depMinutes),
          detail: `Arrives Woodlands Train Checkpoint at ${formatMinutes12h(arrMinutes)}.`,
          highlight: true,
        },
        {
          id: 'back-home-sg',
          label: 'Back in your Singapore area (est.)',
          timeDisplay: `~${formatMinutes12h(backHomeMin)}`,
          detail: `Allows ~${SG_ARRIVAL_CLEARANCE_MINUTES} min SG arrival clearance + ~${sgTravelMinutes} min travel home.`,
        },
      ],
      warning,
    };
  }

  // Bus / car return estimate
  const targetBackMin = parseTimeToMinutes(params.targetBackInSg);
  const crossingMin = params.transportMode === 'bus' ? 40 : 35;
  const crossingMax = (params.transportMode === 'bus' ? 85 : 80) + bufferMinutes;
  const reachBorderBy = targetBackMin - sgTravelMinutes - crossingMax;
  const headBackBy = reachBorderBy - jbRideToBorder;
  const earliestHome = reachBorderBy + crossingMin + sgTravelMinutes;
  const latestOptimisticHeadBack = targetBackMin - sgTravelMinutes - crossingMin - jbRideToBorder;

  let timeStatus: PlanTimeStatus = 'upcoming';
  let statusHeadline: string | null = null;
  let statusDetail: string | null = null;
  let nextFeasible: NextFeasibleReturnOption | null = null;

  if (isPastDate) {
    timeStatus = 'passed';
    statusHeadline = 'Selected trip date has passed';
    statusDetail = 'Switch your trip date to tomorrow to plan your next return.';
    nextFeasible = { kind: 'tomorrow', tomorrowDate, summary: 'Plan this trip for tomorrow.' };
  } else if (isTripToday && typeof params.currentSgMinutes === 'number') {
    const now = params.currentSgMinutes;
    if (now > latestOptimisticHeadBack) {
      timeStatus = 'passed';
      statusHeadline = 'That return window has passed';
      statusDetail = `Your desired ${formatMinutes12h(targetBackMin)} back-in-SG target is no longer reachable. Head back now or adjust your target return time.`;
      nextFeasible = {
        kind: 'tomorrow',
        tomorrowDate,
        summary: 'Adjust return time for later tonight or plan for tomorrow.',
      };
    } else if (now > headBackBy) {
      timeStatus = 'tight';
      statusHeadline = 'Head back now — return window is tightening';
      statusDetail = `Your buffered head-back time (${formatMinutes12h(headBackBy)}) has passed; head to the border soon to stay close to ${formatMinutes12h(targetBackMin)}.`;
    }
  }

  const assumptions = `Estimated ranges: ~${jbRideToBorder} min to Malaysian checkpoint + ${crossingMin}–${crossingMax} min border clearance (incl. ${bufferMinutes} min buffer) + ~${sgTravelMinutes} min in Singapore.`;

  return {
    mode: params.transportMode,
    crossing: effectiveCrossing,
    headBackByDisplay: formatMinutes12h(headBackBy),
    headBackByMinutes: headBackBy,
    expectedBackSgDisplay: `${formatMinutes12h(earliestHome)} – ${formatMinutes12h(targetBackMin)} (est.)`,
    isEstimatedRange: true,
    timeStatus,
    statusHeadline,
    statusDetail,
    insufficientBuffer: timeStatus === 'tight',
    assumptions,
    nextFeasible,
    steps: [
      {
        id: 'leave-jb-spot',
        label: 'Start heading back from JB',
        timeDisplay: formatMinutes12h(headBackBy),
        detail: `Allows ~${jbRideToBorder} min to reach the Malaysian checkpoint.`,
        highlight: true,
      },
      {
        id: 'reach-my-checkpoint',
        label:
          effectiveCrossing === 'woodlands'
            ? 'Reach BSI / JB Sentral checkpoint'
            : 'Reach KSAB / Second Link checkpoint',
        timeDisplay: formatMinutes12h(reachBorderBy),
        detail: `Estimated ${crossingMin}–${crossingMax} min border clearance & crossing (not live).`,
      },
      {
        id: 'back-home-sg',
        label: 'Back in Singapore (est. window)',
        timeDisplay: `${formatMinutes12h(earliestHome)} – ${formatMinutes12h(targetBackMin)}`,
        detail: `Includes ~${sgTravelMinutes} min onward journey in Singapore.`,
      },
    ],
    warning: timeStatus === 'passed' ? statusDetail : null,
  };
}

export interface NextKtmSummary {
  nextToJb: KtmDeparture[];
  nextToSg: KtmDeparture[];
  lastTrainBack: KtmDeparture;
  lastTrainBackGateClose: string;
  missedLastTrainBack: boolean;
  approachingLastTrainBack: boolean;
}

export function getNextKtmDepartures(currentSgMinutes: number, count = 3): NextKtmSummary {
  const nextToJb = KTM_SHUTTLE_TEBRAU.woodlandsToJb
    .filter((d) => parseTimeToMinutes(d.departureTime) > currentSgMinutes)
    .slice(0, count);

  const nextToSg = KTM_SHUTTLE_TEBRAU.jbToWoodlands
    .filter((d) => parseTimeToMinutes(d.departureTime) > currentSgMinutes)
    .slice(0, count);

  const lastTrainBack =
    KTM_SHUTTLE_TEBRAU.jbToWoodlands[KTM_SHUTTLE_TEBRAU.jbToWoodlands.length - 1]!;
  const lastDepMin = parseTimeToMinutes(lastTrainBack.departureTime);
  const lastGateCloseMin = lastDepMin - KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;

  return {
    nextToJb,
    nextToSg,
    lastTrainBack,
    lastTrainBackGateClose: minutesToHHMM(lastGateCloseMin),
    missedLastTrainBack: currentSgMinutes >= lastGateCloseMin,
    approachingLastTrainBack:
      currentSgMinutes >= lastGateCloseMin - 120 && currentSgMinutes < lastGateCloseMin,
  };
}
