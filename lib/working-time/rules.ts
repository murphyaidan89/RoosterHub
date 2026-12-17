/**
 * Working time rules by country, used to check shoot day schedules.
 *
 * GUIDANCE, NOT LEGAL ADVICE. Figures were checked against the sources listed
 * on each entry on the date in `checkedOn`. Law changes: re-check the sources
 * before relying on a figure, and update `checkedOn` when you do.
 *
 * To add a country: copy an entry, change the figures and sources, add its
 * code to `JurisdictionCode`, and teach `lib/working-time/country.ts` to spot
 * it in an address. Leave a crew agreement out (`crewAgreement: null`) when
 * none commonly applies.
 */

export type JurisdictionCode = "IE" | "GB" | "NI" | "EU";

export type Source = { label: string; url: string };

export type StatutoryRules = {
  /** Breaks during the day. `afterHours` is the longest stretch allowed without that break. */
  breaks: { afterHours: number; minutes: number; note?: string }[];
  /** Minimum consecutive rest between one working day and the next. */
  dailyRestHours: number;
  /** Weekly rest: `hours` clear in every `perDays`, or the alternative wording. */
  weeklyRest: { hours: number; perDays: number; text: string };
  /** Average weekly hours cap. */
  averageWeek: { hours: number; text: string };
  /** Under-18s (above school-leaving age). */
  young: { maxDayHours: number; maxWeekHours: number; breakAfterHours: number; breakMinutes: number; dailyRestHours: number; weeklyRestText: string; nightText: string };
  /** How film/TV production can depart from the rules, and what it must give instead. */
  productionExemption: string;
};

export type CrewAgreement = {
  name: string;
  appliesTo: string;
  /** The standard day from call to wrap, including an unpaid lunch. */
  standardDayHours: number;
  standardDayText: string;
  /** Lunch window, measured from crew call. */
  lunchEarliestHours: number | null;
  lunchLatestHours: number;
  lunchMinutes: number;
  /** Beyond this, the day needs a reason ("exceptional circumstances"). */
  longDayHours: number;
  turnaroundHours: number;
  earlyCallBefore: string | null;
  notes: string[];
  source: Source;
};

export type Jurisdiction = {
  code: JurisdictionCode;
  name: string;
  law: string;
  checkedOn: string; // DD/MM/YYYY
  statutory: StatutoryRules;
  crewAgreement: CrewAgreement | null;
  freelancerNote: string;
  sources: Source[];
};

const GB_STATUTORY: StatutoryRules = {
  breaks: [{ afterHours: 6, minutes: 20, note: "One uninterrupted break during the day (not at the start or end) when the day is over 6 hours. Doesn't have to be paid." }],
  dailyRestHours: 11,
  weeklyRest: { hours: 24, perDays: 7, text: "24 hours clear every week, or 48 hours clear every fortnight." },
  averageWeek: { hours: 48, text: "Average of 48 hours a week, normally over 17 weeks. Workers can opt out in writing." },
  young: {
    maxDayHours: 8,
    maxWeekHours: 40,
    breakAfterHours: 4.5,
    breakMinutes: 30,
    dailyRestHours: 12,
    weeklyRestText: "48 hours clear every week.",
    nightText: "Generally no work between 10pm and 6am (or 11pm and 7am).",
  },
  productionExemption:
    "Regulation 21 lets work needing continuity of production (television and cinematographic production are named) depart from the daily rest, weekly rest and rest break rules, but regulation 24 requires equivalent compensatory rest instead.",
};

const APA: CrewAgreement = {
  name: "APA Recommended Terms for Engaging Crew (Commercials), 2025",
  appliesTo: "Commercials and branded content crew in the UK. Widely used as the going rate, not law.",
  standardDayHours: 11,
  standardDayText: "10 working hours plus a 1-hour unpaid lunch (11 hours call to wrap). Overtime after 11 hours.",
  lunchEarliestHours: null,
  lunchLatestHours: 5.5,
  lunchMinutes: 60,
  longDayHours: 12,
  turnaroundHours: 11,
  earlyCallBefore: "07:00",
  notes: [
    "Lunch starts no more than 5½ hours after call; not started within 6½ hours makes it a continuous day.",
    "A second 30-minute paid break is due within 5½ hours of lunch ending.",
    "Days shouldn't go beyond 12 hours from unit call (10 + 1 lunch + 1 overtime) except in exceptional circumstances.",
    "Calls 05:00–07:00 are early calls (paid at overtime); before 05:00 is a night call. After midnight is triple time.",
    "Turnaround: at least 11 hours from wrap to next call; never under 10.",
  ],
  source: { label: "Bectu: APA Recommended Terms for Engaging Crew (Commercials) 2025", url: "https://union.bectu.org.uk/resource/apa-recommended-terms-for-engaging-crew-commercials-2025.html" },
};

export const JURISDICTIONS: Record<JurisdictionCode, Jurisdiction> = {
  IE: {
    code: "IE",
    name: "Ireland",
    law: "Organisation of Working Time Act 1997; Protection of Young Persons (Employment) Act 1996",
    checkedOn: "17/12/2026",
    statutory: {
      breaks: [
        { afterHours: 4.5, minutes: 15, note: "No more than 4½ hours' work without a 15-minute break (section 12(1))." },
        { afterHours: 6, minutes: 30, note: "No more than 6 hours' work without a 30-minute break, which can include the first 15 minutes (section 12(2)). A break at the end of the day doesn't count." },
      ],
      dailyRestHours: 11,
      weeklyRest: { hours: 24, perDays: 7, text: "24 hours clear in every 7 days, plus the 11-hour daily rest (section 13), or two 24-hour rests in 14 days." },
      averageWeek: { hours: 48, text: "Average of 48 hours a week, normally over 4 months (section 15). No opt-out." },
      young: {
        maxDayHours: 8,
        maxWeekHours: 40,
        breakAfterHours: 4.5,
        breakMinutes: 30,
        dailyRestHours: 12,
        weeklyRestText: "2 days off in every 7.",
        nightText: "Not before 6am, and not after 10pm before a school day (11pm otherwise).",
      },
      productionExemption:
        "S.I. 21 of 1998 exempts television and cinematographic production from the daily rest, breaks and weekly rest sections, but the employer must give equivalent compensatory rest and a break on any shift over 6 hours.",
    },
    crewAgreement: {
      name: "SPI–SIPTU Shooting Crew Agreement (2020)",
      appliesTo: "Independent film and TV drama crew in Ireland. A useful benchmark for commercials and social shoots, not law.",
      standardDayHours: 11,
      standardDayText: "10 hours plus a 1-hour unpaid lunch (11 hours call to wrap), or a 9½-hour semi-continuous day, or a 9-hour continuous day.",
      lunchEarliestHours: 4,
      lunchLatestHours: 5.5,
      lunchMinutes: 60,
      longDayHours: 13,
      turnaroundHours: 11,
      earlyCallBefore: "07:00",
      notes: [
        "Lunch no earlier than 4 hours and no later than 5½ hours after unit call.",
        "Turnaround is 11 hours, wrap to next call.",
        "Travel and work on location should fit within a 13-hour day.",
        "Calls normally fall between 07:00 and 13:00. A 6th day is time and a half; a 7th day only in exceptional circumstances.",
        "After 5 consecutive night shoots, a clear 35-hour break.",
      ],
      source: { label: "SIPTU: Crew Feature Film Agreement 2020", url: "https://www.siptu.ie/wp-content/uploads/2025/07/240912Crew-Feature-Film-Agreement-2020-Signed-copy23.pdf" },
    },
    freelancerNote:
      "The Act protects employees. Genuinely self-employed freelancers aren't covered by it, but crew agreements and your duty of care still apply, and tired crew are a safety risk.",
    sources: [
      { label: "Organisation of Working Time Act 1997, section 12", url: "https://www.irishstatutebook.ie/1997/en/act/pub/0020/sec0012.html" },
      { label: "S.I. 21/1998 General Exemptions Regulations", url: "https://www.irishstatutebook.ie/1998/en/si/0021.html" },
      { label: "WRC: employing young persons", url: "https://workplacerelations.ie/en/what_you_should_know/employer-obligations/employment_of_children_and_young_persons" },
    ],
  },
  GB: {
    code: "GB",
    name: "Great Britain",
    law: "Working Time Regulations 1998",
    checkedOn: "17/12/2026",
    statutory: GB_STATUTORY,
    crewAgreement: APA,
    freelancerNote:
      "The Regulations protect workers. Genuinely self-employed freelancers aren't covered, but the APA terms and your duty of care still apply, and tired crew are a safety risk.",
    sources: [
      { label: "GOV.UK: rest breaks at work", url: "https://www.gov.uk/rest-breaks-work" },
      { label: "GOV.UK: young workers' rest breaks", url: "https://www.gov.uk/rest-breaks-work/young-workers" },
      { label: "Working Time Regulations 1998, regulation 21", url: "https://www.legislation.gov.uk/uksi/1998/1833/regulation/21" },
    ],
  },
  NI: {
    code: "NI",
    name: "Northern Ireland",
    law: "Working Time Regulations (Northern Ireland) 2016",
    checkedOn: "17/12/2026",
    statutory: {
      ...GB_STATUTORY,
      productionExemption:
        "As in Great Britain, work needing continuity of production (including film and TV) can depart from the daily rest, weekly rest and rest break rules, as long as equivalent compensatory rest is given.",
    },
    crewAgreement: APA,
    freelancerNote:
      "The Regulations protect workers. Genuinely self-employed freelancers aren't covered, but crew agreements and your duty of care still apply, and tired crew are a safety risk.",
    sources: [
      { label: "nidirect: rest breaks", url: "https://nidirect.gov.uk/articles/rest-breaks" },
      { label: "nidirect: young workers' hours", url: "https://nidirect.gov.uk/articles/working-hours-and-young-workers" },
    ],
  },
  EU: {
    code: "EU",
    name: "Elsewhere in the EU (minimum only)",
    law: "Working Time Directive 2003/88/EC (each country's own law may be stricter)",
    checkedOn: "17/12/2026",
    statutory: {
      breaks: [{ afterHours: 6, minutes: 15, note: "A break is due on any day over 6 hours; its length is set by national law (15 minutes is used here as the lowest common figure)." }],
      dailyRestHours: 11,
      weeklyRest: { hours: 35, perDays: 7, text: "24 hours clear plus the 11-hour daily rest in every 7 days." },
      averageWeek: { hours: 48, text: "Average of 48 hours a week, over up to 4 months." },
      young: {
        maxDayHours: 8,
        maxWeekHours: 40,
        breakAfterHours: 4.5,
        breakMinutes: 30,
        dailyRestHours: 12,
        weeklyRestText: "2 days off in every 7, where possible together.",
        nightText: "Generally no work between 10pm and 6am (or 11pm and 7am).",
      },
      productionExemption: "Countries can let continuity-of-production work depart from rest rules if equivalent compensatory rest is given. Check the local rules.",
    },
    crewAgreement: null,
    freelancerNote: "Check the local rules with a production service company before the shoot.",
    sources: [{ label: "EUR-Lex: Directive 2003/88/EC", url: "https://eur-lex.europa.eu/eli/dir/2003/88/oj" }],
  },
};

export const GUIDANCE_LABEL = "Guidance, not legal advice. Check the sources, your contracts and any agreement that applies.";
