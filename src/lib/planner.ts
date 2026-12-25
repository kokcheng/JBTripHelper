import { SG_START_AREAS } from '../data/areas';
import { KTM_SHUTTLE_TEBRAU, type KtmDeparture } from '../data/ktmTimetable';
import type { BufferPreset, CrossingId, TransportMode } from '../types/trip';
import { formatMinutes12h, minutesToHHMM, parseTimeToMinutes } from './time';

export interface TimelineStep {
  id: string;
  label: string;
  timeDisplay: string;
  detail: string;
  highlight?: boolean;
}

export interface OutboundPlanResult {
  mode: TransportMode;
  crossing: CrossingId;
  leaveHomeDisplay: string;
  leaveHomeMinutes: number;
  arriveJbDisplay: string;
  sgTravelMinutes: number;
  bufferMinutes: number;
  isEstimatedRange: boolean;
  matchedKtmTrain?: {
    train: KtmDeparture;
    gateOpensDisplay: string;
    gateClosesDisplay: string;
    note: string;
  };
  steps: TimelineStep[];
  advisory: string;
}

export interface ReturnPlanResult {
  mode: TransportMode;
  crossing: CrossingId;
  headBackByDisplay: string;
  expectedBackSgDisplay: string;
  isEstimatedRange: boolean;
  matchedKtmTrain?: {
    train: KtmDeparture;
    gateOpensDisplay: string;
    gateClosesDisplay: string;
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
    // Extra minutes BEFORE the 20-min Woodlands gate close (or 10-min JB gate close)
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
 * Finds the best KTM Shuttle Tebrau departure from Woodlands that arrives on or before targetArrivalJb.
 * If targetArrivalJb is earlier than the first train arrival (08:35), snaps to ST72 (08:30) with a warning note.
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
 * Finds the latest KTM Shuttle Tebrau from JB Sentral that lets the user arrive back in Singapore
 * around targetBackInSg (factoring SG arrival immigration + onward SG travel), or returns the last train (22:45).
 */
export function snapReturnKtmTrain(params: {
  targetBackInSg: string;
  sgOnwardMinutes: number;
  useLastTrain: boolean;
}): {
  train: KtmDeparture;
  isLastTrain: boolean;
  earlierThanFirstTrain: boolean;
} {
  const departures = KTM_SHUTTLE_TEBRAU.jbToWoodlands;
  const lastTrain = departures[departures.length - 1]!;

  if (params.useLastTrain) {
    return { train: lastTrain, isLastTrain: true, earlierThanFirstTrain: false };
  }

  const targetBackMinutes = parseTimeToMinutes(params.targetBackInSg);
  // Allow ~15 min for SG arrival immigration at Woodlands + onward travel home
  const latestTrainArrival = targetBackMinutes - 15 - params.sgOnwardMinutes;

  let chosen: KtmDeparture | null = null;
  for (const dep of departures) {
    if (parseTimeToMinutes(dep.arrivalTime) <= latestTrainArrival) {
      chosen = dep;
    }
  }

  if (!chosen) {
    return {
      train: departures[0]!,
      isLastTrain: false,
      earlierThanFirstTrain: true,
    };
  }

  return {
    train: chosen,
    isLastTrain: chosen.trainNumber === lastTrain.trainNumber,
    earlierThanFirstTrain: false,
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

  if (params.transportMode === 'train') {
    const { train, fellBackToFirstTrain } = snapOutboundKtmTrain(params.targetArrivalJb);
    const depMinutes = parseTimeToMinutes(train.departureTime);
    const arrMinutes = parseTimeToMinutes(train.arrivalTime);
    const gateOpensMin = depMinutes - KTM_SHUTTLE_TEBRAU.woodlandsGate.opensMinutesBefore;
    const gateClosesMin = depMinutes - KTM_SHUTTLE_TEBRAU.woodlandsGate.closesMinutesBefore;
    const arriveStationMin = gateClosesMin - bufferMinutes;
    const leaveHomeMin = arriveStationMin - sgTravelMinutes;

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
      matchedKtmTrain: {
        train,
        gateOpensDisplay: formatMinutes12h(gateOpensMin),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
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

  return {
    mode: params.transportMode,
    crossing: effectiveCrossing,
    leaveHomeDisplay: formatMinutes12h(leaveHomeMin),
    leaveHomeMinutes: leaveHomeMin,
    arriveJbDisplay: `${formatMinutes12h(earliestArrivalJb)} – ${formatMinutes12h(targetMinutes)} (est.)`,
    sgTravelMinutes,
    bufferMinutes,
    isEstimatedRange: true,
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
  const jbRideToBorder = params.jbToBorderMinutes ?? 25;

  if (params.transportMode === 'train') {
    const { train, isLastTrain, earlierThanFirstTrain } = snapReturnKtmTrain({
      targetBackInSg: params.targetBackInSg,
      sgOnwardMinutes: sgTravelMinutes,
      useLastTrain: params.useLastKtmReturn,
    });

    const depMinutes = parseTimeToMinutes(train.departureTime);
    const arrMinutes = parseTimeToMinutes(train.arrivalTime);
    const gateOpensMin = depMinutes - KTM_SHUTTLE_TEBRAU.jbSentralGate.opensMinutesBefore;
    const gateClosesMin = depMinutes - KTM_SHUTTLE_TEBRAU.jbSentralGate.closesMinutesBefore;
    const arriveJbSentralMin = gateClosesMin - Math.max(15, bufferMinutes);
    const headBackMin = arriveJbSentralMin - jbRideToBorder;
    const backHomeMin = arrMinutes + 15 + sgTravelMinutes;

    const warning = isLastTrain
      ? `Last KTM train back is ${train.trainNumber} at ${formatMinutes12h(depMinutes)} (gate closes ${formatMinutes12h(gateClosesMin)}). Missing it means switching to a Causeway bus.`
      : earlierThanFirstTrain
        ? `Target return time is very early — snapped to first train ${train.trainNumber} at ${formatMinutes12h(depMinutes)}.`
        : null;

    return {
      mode: 'train',
      crossing: 'woodlands',
      headBackByDisplay: formatMinutes12h(headBackMin),
      expectedBackSgDisplay: `~${formatMinutes12h(backHomeMin)} (est.)`,
      isEstimatedRange: false,
      matchedKtmTrain: {
        train,
        gateOpensDisplay: formatMinutes12h(gateOpensMin),
        gateClosesDisplay: formatMinutes12h(gateClosesMin),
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
          detail: `Gate opens ${formatMinutes12h(gateOpensMin)}, closes ${formatMinutes12h(gateClosesMin)} (10 min before departure).`,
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
          detail: `Allows ~15 min SG arrival clearance + ~${sgTravelMinutes} min travel home.`,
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

  return {
    mode: params.transportMode,
    crossing: effectiveCrossing,
    headBackByDisplay: formatMinutes12h(headBackBy),
    expectedBackSgDisplay: `${formatMinutes12h(earliestHome)} – ${formatMinutes12h(targetBackMin)} (est.)`,
    isEstimatedRange: true,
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
    warning: null,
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
