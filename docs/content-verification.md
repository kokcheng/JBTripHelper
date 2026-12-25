# Content Verification Log

Every curated rule, timetable, toll amount, official link, and place entry in JB Trip Helper was checked against primary official sources (or noted clearly where uncertainty/conflicts exist).

**Last full verification date:** `2026-12-25`

---

## 1. KTM Shuttle Tebrau (`src/data/ktmTimetable.ts`)

- **Primary Sources Checked (2026-12-25):**
  - KTMB Official Shuttle Tebrau page: https://www.ktmb.com.my/shuttle-tebrau/
  - KTMB Official Train Timetable index: https://www.ktmb.com.my/train-timetable/
  - KTMB KITS Official Shuttle FAQ: https://online.ktmb.com.my/Home/ShuttleFAQ
  - KTMB Shuttle Booking Portal: https://shuttleonline.ktmb.com.my/Home/Shuttle
- **Verified Facts:**
  - Timetable effective date: **19 June 2022** (still listed as current on KTMB Train Timetable page as of 23 Dec 2026).
  - Daily services: **13 departures** Woodlands → JB Sentral (`08:30` to `23:45`, ST72–ST96); **18 departures** JB Sentral → Woodlands (`05:00` to `22:45`, ST61–ST95).
  - Scheduled journey time: **~5 minutes**.
  - Boarding gate rules (from KTMB Shuttle FAQ):
    - **Woodlands Train Checkpoint:** opens **40 minutes** before departure; closes **20 minutes** before departure.
    - **JB Sentral:** opens **30 minutes** before departure; closes **10 minutes** before departure.
    - Ticket counter sales stop **20 minutes** before departure.
  - Fares (from KTMB Shuttle FAQ):
    - Woodlands → JB Sentral: **S$5** (Non-Malaysian, converted to MYR at checkout) / **RM5** (Malaysian citizen with verified MyKad).
    - JB Sentral → Woodlands: **RM5** (Malaysian & Non-Malaysian).
    - Round trip booked from Woodlands for Non-Malaysian is S$5 + S$5; booking two one-way tickets saves on the JB → Woodlands leg.
    - Children under 4 travel free (must register at counter).
  - Capacity: 320 seats (free seating). Passport serves as boarding pass.
- **Retirement / RTS Link Note:**
  - Shuttle Tebrau is expected to be reviewed or phased out after the JB–Singapore RTS Link opens (no firm shutdown date announced as of Dec 2026). The dataset lives in a single isolated module (`src/data/ktmTimetable.ts`) so it can be updated or retired cleanly.

---

## 2. MDAC — Malaysia Digital Arrival Card (`src/data/checklist.ts`, `src/lib/checklistLogic.ts`)

- **Official Sources & Conflict Noted (2026-12-25):**
  - **MFA Singapore Malaysia Travel Page** (updated 24 Dec 2026): https://www.mfa.gov.sg/travelling-overseas/travel-advisories-notices-and-visa-information/malaysia/ — Still stated as of 24 Dec 2026 that Singapore passport holders are exempt from MDAC (while noting MyNIISe rollout and warning to use only official app stores/portals).
  - **Malaysia Immigration (JIM) Official Portal**: https://www.imi.gov.my/ and legacy MDAC page https://imigresen-online.imi.gov.my/mdac/main.
  - **Malaysia Home Ministry / AKPS Announcements (16–25 Dec 2026)** reported by The Straits Times (23 Dec & 25 Dec 2026), New Straits Times (16 Dec 2026), and The Edge Malaysia (16 Dec 2026): Starting **1 January 2027**, the previous exemption for Singapore passport holders ends; Singapore passport holders must submit MDAC (travel + health declaration) within **3 days before arrival** via the **MyNIISe** mobile app or **NIISe Portal** (accessible via `imi.gov.my`).
- **How JB Trip Helper Handles This Safely:**
  - Date-aware logic around `2027-01-01`:
    - **Before `2027-01-01`:** Notes that Singapore passport holders have been exempt up to 31 Dec 2026, highlights the upcoming **1 Jan 2027** mandatory rollout (and that non-Singapore passport holders already require MDAC within 3 days), and links to official JIM + MFA pages.
    - **On or after `2027-01-01`:** Shows the **safer instruction** — *"Submit MDAC within 3 days before arrival (MyNIISe app or NIISe portal)"* — while noting that official sources were updating during the Jan 2027 transition and advising travellers to verify on `imi.gov.my` / MFA.
  - Always displays an explicit warning that **MDAC is free** and to avoid look-alike paid third-party websites.

---

## 3. Driving Rules: VEP, Road Charge, 3/4-Tank & SG Tolls (`src/data/checklist.ts`, `src/data/officialLinks.ts`)

- **JPJ Malaysia VEP & Road Charge:**
  - Verified 2026-12-25 from https://vep.jpj.gov.my/ and MFA Singapore https://www.mfa.gov.sg/travelling-overseas/travel-advisories-notices-and-visa-information/malaysia/.
  - VEP mandatory for Singapore-registered private cars from 1 July 2025; MFA notes a **RM300 fine** for entering without VEP.
  - VEP-RFID tag processing fee: **RM10** (valid 5 years).
  - Road Charge: **RM20 per entry** into Malaysia for foreign-registered private cars (motorcycles exempt), payable via Touch 'n Go card or VEP-linked Touch 'n Go eWallet.
- **Singapore Three-Quarter Tank Rule:**
  - Verified 2026-12-25 from https://www.customs.gov.sg/at-customs/departing-singapore/three-quarter-tank-rule/ (updated 23 Feb 2026).
  - Applies to all Singapore-registered petrol, diesel, CNG, and hybrid vehicles exiting Singapore by land.
  - Non-compliance penalty: composition sum up to **S$500** or court prosecution, plus mandatory U-turn.
- **LTA OneMotoring Checkpoint Tolls & Payment Card Cutoff:**
  - Verified 2026-12-25 from https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/entering_and_exiting_singapore/vehicles-registered-in-singapore.html (updated 18 Dec 2026).
  - Singapore car toll charges: **S$0.80** exiting Woodlands (S$0 re-entering Woodlands); **S$2.10** exiting Tuas and **S$2.10** re-entering Tuas.
  - **1 Jan 2027 cutoff:** LTA announced that **NETS CashCard will no longer be accepted** for toll payments at Woodlands and Tuas checkpoints from 1 January 2027 (use NETS Motoring Card / FlashPay / CEPAS card).
  - Required documents when driving into Malaysia: valid driving licence, printed certificate of vehicle insurance, and printed road tax validity.

---

## 4. Returning to Singapore — Customs Allowances (`src/data/checklist.ts`)

- **Primary Source Checked (2026-12-25):**
  - Singapore Customs Duty-Free Concession and GST Import Relief: https://www.customs.gov.sg/at-customs/arriving-in-singapore/duty-free-concession-gst-relief/ (updated 2 Nov 2026).
- **Verified Summary:**
  - **GST Import Relief on newly acquired personal goods:** up to **S$100** if away less than 2 days (standard JB day trip); up to **S$500** if away 2 days or more. Holders of work permits, employment passes, student passes, dependant's passes, or long-term passes are not eligible.
  - **Liquor:** **No duty-free liquor concession** for travellers arriving from Malaysia.
  - **Cigarettes & Tobacco:** **No duty-free concession or GST import relief**; all sticks are taxable and must meet Standardised Packaging requirements.
  - **Prohibited items:** E-vaporisers (vapes) and chewing gum are prohibited.
  - Summary only — full legal lists are linked directly to Singapore Customs.

---

## 5. Curated JB Places (`src/data/places.ts`)

- **Count:** 21 places across all 6 required areas (JB Sentral/City Square/Heritage, KSL, Mid Valley Southkey, Mount Austin, Eco Botanic, Paradigm Mall) and all 6 categories (cafe, food, mall, massage, grocery, attraction).
- **Verification Method (2026-12-25):**
  - Addresses and mall/outlet locations cross-checked against official mall/brand directories (Thai Odyssey Johor directory, Siam Oasis official site, LEGOLAND Malaysia, KTMB/city centre guides) and recent 2026 JB travel directories.
  - **Opening hours discipline:** Mall standard hours (`10:00 am – 10:00 pm`) and well-established daytime notes are included with explicit *"check hours before going"* reminders; cafes, massage shops, and restaurants with shifting rest days explicitly display *"Check hours before going"*.
  - **Price bands:** Included only as broad MYR ranges where verifiable from 2026 menus/guides; omitted elsewhere rather than guessed.
  - **No fabricated metadata:** Zero ratings, review counts, or "best" claims.
  - **Inter-area travel times:** Clearly labelled as static driving/Grab estimates (`~X–Y min ride (est.)`).
