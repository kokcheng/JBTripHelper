export interface KtmDeparture {
  trainNumber: string;
  /** 24-hour HH:MM in Asia/Singapore (UTC+8) */
  departureTime: string;
  /** 24-hour HH:MM in Asia/Singapore (UTC+8) */
  arrivalTime: string;
}

export interface KtmTimetableDataset {
  serviceName: string;
  effectiveDate: string;
  lastVerified: string;
  journeyMinutes: number;
  seatCapacityNote: string;
  bookingUrl: string;
  officialInfoUrl: string;
  faqUrl: string;
  sourceNote: string;
  rtsRetirementNotice: string;
  woodlandsGate: {
    opensMinutesBefore: number;
    closesMinutesBefore: number;
    counterCutoffMinutesBefore: number;
    note: string;
  };
  jbSentralGate: {
    opensMinutesBefore: number;
    closesMinutesBefore: number;
    counterCutoffMinutesBefore: number;
    note: string;
  };
  fareNotes: {
    woodlandsToJbNonMalaysian: string;
    jbToWoodlandsAll: string;
    malaysianCitizen: string;
    bookingTip: string;
    childPolicy: string;
  };
  woodlandsToJb: KtmDeparture[];
  jbToWoodlands: KtmDeparture[];
}

/**
 * Curated from KTMB official Shuttle Tebrau pages and FAQ (effective 19 June 2022, verified 2026-12-25).
 * Keep this dataset self-contained so it can be updated easily or retired once RTS Link replaces Shuttle Tebrau.
 */
export const KTM_SHUTTLE_TEBRAU: KtmTimetableDataset = {
  serviceName: 'KTM Shuttle Tebrau (Woodlands Train Checkpoint ↔ JB Sentral)',
  effectiveDate: '2022-06-19',
  lastVerified: '2026-12-25',
  journeyMinutes: 5,
  seatCapacityNote: 'Free seating (~320 seats per train). Tickets sell out early on weekends — this app does not show live seat availability.',
  bookingUrl: 'https://shuttleonline.ktmb.com.my/Home/Shuttle',
  officialInfoUrl: 'https://www.ktmb.com.my/shuttle-tebrau/',
  faqUrl: 'https://online.ktmb.com.my/Home/ShuttleFAQ',
  sourceNote: 'Verified against KTMB official Shuttle Tebrau page, Train Timetable index, and KITS Shuttle FAQ on 25 Dec 2026.',
  rtsRetirementNotice:
    'Service outlook: Shuttle Tebrau is expected to be reviewed or retired after the JB–Singapore RTS Link opens (no confirmed shutdown date as of Dec 2026). Always verify on KTMB before travelling.',
  woodlandsGate: {
    opensMinutesBefore: 40,
    closesMinutesBefore: 20,
    counterCutoffMinutesBefore: 20,
    note: 'At Woodlands Train Checkpoint, boarding gate opens 40 min before and closes strictly 20 min before departure (both SG & MY immigration are cleared before boarding).',
  },
  jbSentralGate: {
    opensMinutesBefore: 30,
    closesMinutesBefore: 10,
    counterCutoffMinutesBefore: 20,
    note: 'At JB Sentral, boarding gate opens 30 min before and closes 10 min before departure (MY exit immigration before boarding; SG arrival immigration after alighting).',
  },
  fareNotes: {
    woodlandsToJbNonMalaysian: 'S$5 one-way (charged in MYR equivalent at online checkout)',
    jbToWoodlandsAll: 'RM5 one-way',
    malaysianCitizen: 'RM5 each way (with verified MyKad on KITS)',
    bookingTip:
      'For non-Malaysian day trippers, KTMB FAQ lists a round-trip booked from Woodlands as S$5 + S$5, whereas booking two separate one-way tickets (Woodlands → JB at S$5 and JB → Woodlands at RM5) is typically cheaper.',
    childPolicy: 'Children under 4 travel free (must register at ticket counter before departure).',
  },
  // 13 daily departures from Woodlands Train Checkpoint to JB Sentral (ST72 – ST96)
  woodlandsToJb: [
    { trainNumber: 'ST72', departureTime: '08:30', arrivalTime: '08:35' },
    { trainNumber: 'ST74', departureTime: '09:45', arrivalTime: '09:50' },
    { trainNumber: 'ST76', departureTime: '11:00', arrivalTime: '11:05' },
    { trainNumber: 'ST78', departureTime: '12:30', arrivalTime: '12:35' },
    { trainNumber: 'ST80', departureTime: '13:45', arrivalTime: '13:50' },
    { trainNumber: 'ST82', departureTime: '15:00', arrivalTime: '15:05' },
    { trainNumber: 'ST84', departureTime: '16:15', arrivalTime: '16:20' },
    { trainNumber: 'ST86', departureTime: '17:30', arrivalTime: '17:35' },
    { trainNumber: 'ST88', departureTime: '18:45', arrivalTime: '18:50' },
    { trainNumber: 'ST90', departureTime: '20:00', arrivalTime: '20:05' },
    { trainNumber: 'ST92', departureTime: '21:15', arrivalTime: '21:20' },
    { trainNumber: 'ST94', departureTime: '22:30', arrivalTime: '22:35' },
    { trainNumber: 'ST96', departureTime: '23:45', arrivalTime: '23:50' },
  ],
  // 18 daily departures from JB Sentral to Woodlands Train Checkpoint (ST61 – ST95)
  jbToWoodlands: [
    { trainNumber: 'ST61', departureTime: '05:00', arrivalTime: '05:05' },
    { trainNumber: 'ST63', departureTime: '05:30', arrivalTime: '05:35' },
    { trainNumber: 'ST65', departureTime: '06:00', arrivalTime: '06:05' },
    { trainNumber: 'ST67', departureTime: '06:30', arrivalTime: '06:35' },
    { trainNumber: 'ST69', departureTime: '07:00', arrivalTime: '07:05' },
    { trainNumber: 'ST71', departureTime: '07:30', arrivalTime: '07:35' },
    { trainNumber: 'ST73', departureTime: '08:45', arrivalTime: '08:50' },
    { trainNumber: 'ST75', departureTime: '10:00', arrivalTime: '10:05' },
    { trainNumber: 'ST77', departureTime: '11:30', arrivalTime: '11:35' },
    { trainNumber: 'ST79', departureTime: '12:45', arrivalTime: '12:50' },
    { trainNumber: 'ST81', departureTime: '14:00', arrivalTime: '14:05' },
    { trainNumber: 'ST83', departureTime: '15:15', arrivalTime: '15:20' },
    { trainNumber: 'ST85', departureTime: '16:30', arrivalTime: '16:35' },
    { trainNumber: 'ST87', departureTime: '17:45', arrivalTime: '17:50' },
    { trainNumber: 'ST89', departureTime: '19:00', arrivalTime: '19:05' },
    { trainNumber: 'ST91', departureTime: '20:15', arrivalTime: '20:20' },
    { trainNumber: 'ST93', departureTime: '21:30', arrivalTime: '21:35' },
    { trainNumber: 'ST95', departureTime: '22:45', arrivalTime: '22:50' },
  ],
};
