// REBEL Plan Engine v1 - proprietary. Property of Vinedeb Vibe Ventures Pvt Ltd.
// Pure function, no imports. Runs inside a Supabase Edge Function only; never ship it to the browser.

export type Experience = "new" | "returning" | "some" | "gym";
export type Goal = "lose_weight" | "strength" | "flexibility" | "overall" | "skills";
export type AvoidId = "yoga" | "pilates" | "spin" | "zumba" | "weightlifting" | "calisthenics";
type Cat = "M" | "C" | "S" | "K"; // mobility, cardio, strength, skills

export interface PlanInput {
  experience: Experience;   // new = never trained, returning = long break (6+ months), some = trains on and off, gym = trains regularly
  daysPerWeek: number;      // 2-6
  goal: Goal;
  avoid?: AvoidId[];        // formats they don't enjoy
  likesZumba?: boolean;     // Zumba is opt-in
  age45plus?: boolean;
  pain?: boolean;           // current pain or injury
  membershipLevel?: MembershipLevel; // 1 = START, 2 = STRENGTH, 3 = UNLIMITED (all formats)
  months?: number;          // membership length; the plan runs for exactly this long
}
export type MembershipLevel = 1 | 2 | 3;

export interface Session { day: string; format: string; category: string; level: 1 | 2; alternatives: string[] }
export interface Week { week: number; phase: string; level: 1 | 2; why: string; sessions: Session[] }
export interface Plan {
  startLevel: 1 | 2;
  membershipLevel: MembershipLevel;
  months: number;
  totalWeeks: number;
  weeks: Week[];
  notes: string[];
  level2Ready: string[];
  routeToPhysio: boolean;
}

// ---------- editable config ----------
const F = {
  yoga:              { name: "Yoga",                  cat: "M", level: 1, hard: false },
  pilates:           { name: "Pilates",               cat: "M", level: 1, hard: false },
  spin:              { name: "Spin",                  cat: "C", level: 1, hard: false },
  zumba:             { name: "Zumba",                 cat: "C", level: 1, hard: false },
  spin_strength:     { name: "Spin + Strength",       cat: "C", level: 1, hard: true },
  weightlifting_1:   { name: "Weightlifting Level 1", cat: "S", level: 1, hard: true },
  calisthenics_1:    { name: "Calisthenics Level 1",  cat: "K", level: 1, hard: true },
  weightlifting_2:   { name: "Weightlifting Level 2", cat: "S", level: 2, hard: true },
  calisthenics_2:    { name: "Calisthenics Level 2",  cat: "K", level: 2, hard: true },
  acro_calisthenics: { name: "Acrobatic Calisthenics", cat: "K", level: 2, hard: true },
  hybrid:            { name: "Hybrid Conditioning",   cat: "C", level: 2, hard: true },
  advanced_mobility: { name: "Advanced Mobility",     cat: "M", level: 2, hard: false },
} as const;
type FId = keyof typeof F;

const CAT_LABEL: Record<Cat, string> = { M: "Mobility", C: "Cardio", S: "Strength & Lift", K: "Skills" };
const AVOID_MAP: Record<AvoidId, FId[]> = {
  yoga: ["yoga"], pilates: ["pilates"], spin: ["spin", "spin_strength"], zumba: ["zumba"],
  weightlifting: ["weightlifting_1", "weightlifting_2"], calisthenics: ["calisthenics_1", "calisthenics_2"],
};
const POOL: Record<1 | 2, Record<Cat, FId[]>> = {
  // Level 1 START: Yoga, Mat Pilates, Weightlifting L1, Calisthenics L1, Spin, Spin + Strength
  1: { M: ["yoga", "pilates"], C: ["spin", "spin_strength"], S: ["weightlifting_1"], K: ["calisthenics_1"] },
  // Level 2 STRENGTH: Weightlifting L2, Calisthenics L2, Acrobatic Calisthenics, Hybrid Conditioning (no mobility classes)
  2: { M: [], C: ["hybrid"], S: ["weightlifting_2"], K: ["calisthenics_2", "acro_calisthenics"] },
};
// Level 3 UNLIMITED: every format. Its Level 2 phases still keep Yoga/Pilates and Spin options.
const POOL3: Record<Cat, FId[]> = { M: ["yoga", "pilates"], C: ["hybrid", "spin_strength", "spin"], S: ["weightlifting_2", "weightlifting_1"], K: ["calisthenics_2", "acro_calisthenics"] };
export const MEMBERSHIP_MONTHS: Record<MembershipLevel, number[]> = { 1: [2, 3, 4, 12], 2: [2, 3, 4, 12], 3: [1, 6, 12] };
export const weeksForMonths = (m: number) => Math.round((m * 52) / 12);
// if a whole category is ruled out, fill the slot from the next category in line
const FALLBACK: Record<Cat, Cat[]> = { M: ["C", "S"], C: ["S", "K"], S: ["K", "C"], K: ["S", "C"] };

// Each phase: weekly slots in priority order; a member with N days takes the first N.
interface Phase { key: string; label: string; why: string; weeks: number; level: 1 | 2; seq: Cat[] }
const P = {
  foundation: { label: "Foundation", why: "Wake the body up. Joints, breath, range. No pressure.", seq: ["M","M","M","M","M","M"] },
  engine:     { label: "Engine",     why: "Build your cardio base while mobility stays in the week.", seq: ["M","C","M","C","M","M"] },
  strength:   { label: "Strength",   why: "First real load. Lifting joins the week.", seq: ["S","M","C","M","S","C"] },
  skills:     { label: "Skills",     why: "Bodyweight control: the moves people stop to watch.", seq: ["S","M","K","C","S","K"] },
  gymBase:    { label: "Base",       why: "Lifting and calisthenics side by side, so you find your feet in both.", seq: ["S","K","M","S","K","C"] },
  level2:     { label: "Level 2",    why: "Heavier lifts, harder skills, real conditioning.", seq: ["S","K","C","M","S","K"] },
} as const;
const GYM_FOCUS: Record<string, Cat[]> = {
  skills:   ["K","S","K","M","K","S"],
  strength: ["S","K","S","M","S","K"],
  other:    ["S","K","C","M","S","K"],
};
const DAYS: Record<number, string[]> = {
  2: ["Mon","Thu"], 3: ["Mon","Wed","Fri"], 4: ["Mon","Tue","Thu","Fri"],
  5: ["Mon","Tue","Wed","Thu","Fri"], 6: ["Mon","Tue","Wed","Thu","Fri","Sat"],
};
const LEVEL2_READY = [
  "You have followed this plan for most of your weeks (75% attendance or more).",
  "Your coach has cleared your form in Weightlifting Level 1 and Calisthenics Level 1.",
  "You finish your classes feeling challenged, not wrecked.",
];
// --------------------------------------

const L2_BASE = { key: "l2base", label: "Level 2 Base", why: "Settle into heavier lifts and harder skills before the volume goes up.", seq: ["S","K","C","S","K","C"] as Cat[] };
const BUILD = { key: "build", label: "Build", why: "Same formats, more load and harder progressions each block.", seq: ["S","M","K","C","S","K"] as Cat[] };

function phasesFor(i: PlanInput): Phase[] {
  const slow = i.age45plus ? 1 : 0;
  const mk = (k: keyof typeof P, weeks: number, level: 1 | 2 = 1, seq?: Cat[]): Phase =>
    ({ key: k, label: P[k].label, why: P[k].why, weeks, level, seq: seq ?? [...P[k].seq] as Cat[] });
  switch (i.experience) {
    case "new":       return [mk("foundation", 3 + slow), mk("engine", 2), mk("strength", 3 + slow), mk("skills", 4)];
    case "returning": return [mk("foundation", 2 + slow), mk("engine", 2), mk("strength", 3 + slow), mk("skills", 4)];
    case "some":      return [mk("engine", 1), mk("strength", 3 + slow), mk("skills", 4)];
    case "gym": {
      const f = GYM_FOCUS[i.goal === "skills" ? "skills" : i.goal === "strength" ? "strength" : "other"];
      return [mk("gymBase", 3), { key: "gymFocus", label: "Your Focus", why: "More of what you came for. Mobility stays to keep you moving well.", weeks: 3, level: 1, seq: f }];
    }
  }
}

function applyGoal(seq: Cat[], goal: Goal, phaseKey: string): Cat[] {
  const s = [...seq];
  const swapLast = (from: Cat, to: Cat) => {
    if (s.filter((c) => c === from).length < 2) return;
    const idx = s.lastIndexOf(from); s[idx] = to;
  };
  if (phaseKey === "foundation") return s; // everyone starts the same
  if (goal === "lose_weight") swapLast("M", "C");
  if (goal === "flexibility") swapLast("C", "M");
  if (goal === "strength" && (phaseKey === "strength" || phaseKey === "skills")) swapLast("C", "S");
  if (goal === "skills" && phaseKey === "skills") swapLast("S", "K");
  return s;
}

export function buildPlan(input: PlanInput): Plan {
  const days = Math.min(6, Math.max(2, Math.round(input.daysPerWeek || 3)));
  const avoided = new Set<FId>((input.avoid ?? []).flatMap((a) => AVOID_MAP[a] ?? []));
  const zumbaOk = !!input.likesZumba && !avoided.has("zumba");
  const notes: string[] = [];
  const noted = new Set<string>();
  const note = (k: string, t: string) => { if (!noted.has(k)) { noted.add(k); notes.push(t); } };

  const member: MembershipLevel = input.membershipLevel ?? 3;
  const months = MEMBERSHIP_MONTHS[member].includes(input.months ?? 0) ? input.months! : MEMBERSHIP_MONTHS[member][0];
  const total = weeksForMonths(months);
  const poolOf = (lvl: 1 | 2): Record<Cat, FId[]> => member === 1 ? POOL[1] : member === 2 ? POOL[2] : lvl === 1 ? POOL[1] : POOL3;
  const allowed = (lvl: 1 | 2, c: Cat, strictZumba = true): FId[] =>
    poolOf(lvl)[c].filter((f) => !avoided.has(f) && !(strictZumba && f === "zumba" && !zumbaOk));

  // pick a format for a category, with friendly fallbacks
  const rot: Record<string, number> = {};
  const pick = (lvl: 1 | 2, c: Cat): FId | null => {
    let opts = allowed(lvl, c);
    if (!opts.length && lvl === 2 && member === 3) opts = allowed(1, c); // Unlimited may fall back to the Level 1 version
    if (!opts.length) {
      for (const fc of FALLBACK[c]) {
        const o = allowed(lvl, fc, false);
        if (o.length) {
          if (c === "M" && member === 2) note("l2-mob", "Level 2 has no separate mobility classes, so those days go to conditioning and coaches build mobility into every warm-up.");
          else if (c === "M") note("no-mob", "No yoga or Pilates for you. Those days move to our cardio classes, and coaches cover mobility in every warm-up.");
          if (c === "C") note("no-cardio", "No Spin for you. Every Weightlifting class ends with a 7-10 minute cardio finisher, so your heart still gets its work.");
          if (c === "S") note("no-lift", "No weightlifting for you. Calisthenics builds strength with your own body weight instead.");
          if (c === "K") note("no-cali", "No calisthenics for you. Those days go to weightlifting.");
          return pick(lvl, fc);
        }
      }
      return null;
    }
    const k = `${lvl}${c}`; rot[k] = (rot[k] ?? 0) + 1;
    return opts[(rot[k] - 1) % opts.length];
  };

  if (avoided.has("yoga") && !avoided.has("pilates")) note("yoga", "No yoga? No problem. Pilates covers the same ground: core, control and a body that moves well.");
  if (avoided.has("pilates") && !avoided.has("yoga")) note("pilates", "Skipping Pilates. Yoga takes those days, for the same flexibility and control.");
  if (input.pain) note("pain", "You mentioned pain. Before you train hard, take our free physio assessment so we can plan around it.");

  // Phases follow the membership: Level 1 stays in Level 1 formats, Level 2 stays in Level 2, Unlimited moves from Level 1 into Level 2.
  const lvl2Phase: Phase = { key: "level2", label: P.level2.label, why: P.level2.why, weeks: 4, level: 2, seq: [...P.level2.seq] as Cat[] };
  let phases: Phase[];
  if (member === 2) {
    phases = [{ ...L2_BASE, weeks: 3, level: 2 }];
    if (input.experience === "new" || input.experience === "returning")
      note("l2-new", "Level 2 is for people who already train regularly. If you're new or coming back, Level 1 START is the safer place to begin.");
  } else {
    phases = phasesFor(input);
    if (member === 3) {
      // keep at least a third of the membership in Level 2 formats
      const keep = Math.max(1, total - Math.max(2, Math.round(total / 3)));
      let used = 0; phases = phases.map((ph) => { const wks = Math.max(0, Math.min(ph.weeks, keep - used)); used += wks; return { ...ph, weeks: wks }; }).filter((ph) => ph.weeks > 0);
    }
  }
  const repeat: Phase = member === 1 ? { ...BUILD, weeks: 4, level: 1 } : lvl2Phase;
  const weeks: Week[] = [];
  let w = 0;
  const seqPhases: Phase[] = [...phases];
  while (seqPhases.reduce((n, ph) => n + ph.weeks, 0) < total) seqPhases.push(repeat);

  for (const ph of seqPhases) {
    for (let i = 0; i < ph.weeks && w < total; i++) {
      w++;
      let cats = applyGoal(ph.seq, input.goal, ph.key).slice(0, days);
      // 2-day members in the Skills phase alternate lifting and calisthenics week to week
      if (days === 2 && ph.key === "skills" && i % 2 === 1) cats = ["K", "M"];
      const fmts = cats.map((c) => pick(ph.level, c)).filter((f): f is FId => !!f);
      // spread hard sessions so they don't fall on back-to-back days where possible
      const hard = fmts.filter((f) => F[f].hard), easy = fmts.filter((f) => !F[f].hard);
      const ordered: FId[] = [];
      let takeHard = hard.length >= easy.length;
      while (hard.length || easy.length) {
        const src = (takeHard && hard.length) || !easy.length ? hard : easy;
        ordered.push(src.shift()!); takeHard = !takeHard;
      }
      const dayNames = DAYS[days];
      weeks.push({
        week: w, phase: ph.label, level: ph.level, why: ph.why,
        sessions: ordered.map((f, idx) => {
          const c = F[f].cat as Cat;
          const L = F[f].level as 1 | 2;
          const pool = poolOf(ph.level);
          const extra: FId[] = c === "M" ? [pool.C[0]] : c === "S" ? [pool.K[0]] : c === "K" ? [pool.S[0]] : [];
          const alts = [...new Set([...pool[c], ...extra])]
            .filter((a) => !!a && a !== f && !avoided.has(a)).map((a) => F[a].name);
          return { day: dayNames[idx], format: F[f].name, category: CAT_LABEL[c], level: F[f].level as 1 | 2, alternatives: alts };
        }),
      });
    }
  }

  if (weeks.length && weeks[0].sessions.some((x) => F[(Object.keys(F) as FId[]).find((k) => F[k].name === x.format)!].hard) && input.experience !== "gym")
    note("light-start", "Your first weeks include lifting. Tell your coach you're new: they'll start you light and scale every class.");
  if (!weeks.some((x) => x.sessions.length)) notes.push("You've ruled out every class we run. Message us and a coach will build your week with you.");

  return {
    startLevel: member === 2 ? 2 : 1,
    membershipLevel: member,
    months,
    totalWeeks: weeks.length,
    weeks,
    notes,
    level2Ready: member === 1 ? LEVEL2_READY : [],
    routeToPhysio: !!input.pain,
  };
}
