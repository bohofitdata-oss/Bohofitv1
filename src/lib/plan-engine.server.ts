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
}

export interface Session { day: string; format: string; category: string; level: 1 | 2; alternatives: string[] }
export interface Week { week: number; phase: string; level: 1 | 2; why: string; sessions: Session[] }
export interface Plan {
  startLevel: 1 | 2;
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
  weightlifting_1:   { name: "Weightlifting Level 1", cat: "S", level: 1, hard: true },
  calisthenics_1:    { name: "Calisthenics Level 1",  cat: "K", level: 1, hard: true },
  weightlifting_2:   { name: "Weightlifting Level 2", cat: "S", level: 2, hard: true },
  calisthenics_2:    { name: "Calisthenics Level 2",  cat: "K", level: 2, hard: true },
  hybrid:            { name: "Hybrid Conditioning",   cat: "C", level: 2, hard: true },
  advanced_mobility: { name: "Advanced Mobility",     cat: "M", level: 2, hard: false },
} as const;
type FId = keyof typeof F;

const CAT_LABEL: Record<Cat, string> = { M: "Mobility", C: "Cardio", S: "Strength & Lift", K: "Skills" };
const AVOID_MAP: Record<AvoidId, FId[]> = {
  yoga: ["yoga"], pilates: ["pilates"], spin: ["spin"], zumba: ["zumba"],
  weightlifting: ["weightlifting_1", "weightlifting_2"], calisthenics: ["calisthenics_1", "calisthenics_2"],
};
const POOL: Record<1 | 2, Record<Cat, FId[]>> = {
  1: { M: ["yoga", "pilates"], C: ["spin", "zumba"], S: ["weightlifting_1"], K: ["calisthenics_1"] },
  2: { M: ["advanced_mobility"], C: ["hybrid"], S: ["weightlifting_2"], K: ["calisthenics_2"] },
};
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

  const allowed = (lvl: 1 | 2, c: Cat, strictZumba = true): FId[] =>
    POOL[lvl][c].filter((f) => !avoided.has(f) && !(strictZumba && f === "zumba" && !zumbaOk));

  // pick a format for a category, with friendly fallbacks
  const rot: Record<string, number> = {};
  const pick = (lvl: 1 | 2, c: Cat): FId | null => {
    let opts = allowed(lvl, c);
    if (!opts.length && c === "C" && lvl === 1 && !avoided.has("zumba")) {
      opts = ["zumba"];
      note("zumba-sub", "Spin isn't your thing, so your cardio days are Zumba, our other cardio class.");
    }
    if (!opts.length && lvl === 2) opts = allowed(1, c); // fall back to the Level 1 version
    if (!opts.length) {
      for (const fc of FALLBACK[c]) {
        const o = allowed(lvl, fc, false);
        if (o.length) {
          if (c === "M") note("no-mob", "No yoga or Pilates for you. Those days move to our cardio classes, and coaches cover mobility in every warm-up.");
          if (c === "C") note("no-cardio", "No Spin or Zumba for you. Every Weightlifting class ends with a 7-10 minute cardio finisher, so your heart still gets its work.");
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

  const phases = phasesFor(input);
  const weeks: Week[] = [];
  let w = 0;
  const lvl2Phase: Phase = { key: "level2", label: P.level2.label, why: P.level2.why, weeks: 2, level: 2, seq: [...P.level2.seq] as Cat[] };

  for (const ph of [...phases, lvl2Phase]) {
    for (let i = 0; i < ph.weeks; i++) {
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
          const extra: FId[] = c === "M" && L === 1 ? ["spin"] : c === "S" ? [POOL[L].K[0]] : c === "K" ? [POOL[L].S[0]] : [];
          const alts = [...POOL[L][c], ...extra]
            .filter((a) => a !== f && !avoided.has(a)).map((a) => F[a].name);
          return { day: dayNames[idx], format: F[f].name, category: CAT_LABEL[c], level: F[f].level as 1 | 2, alternatives: alts };
        }),
      });
    }
  }

  if (weeks.length && weeks[0].sessions.some((x) => F[(Object.keys(F) as FId[]).find((k) => F[k].name === x.format)!].hard) && input.experience !== "gym")
    note("light-start", "Your first weeks include lifting. Tell your coach you're new: they'll start you light and scale every class.");
  if (!weeks.some((x) => x.sessions.length)) notes.push("You've ruled out every class we run. Message us and a coach will build your week with you.");

  return {
    startLevel: 1,
    totalWeeks: weeks.length,
    weeks,
    notes,
    level2Ready: LEVEL2_READY,
    routeToPhysio: !!input.pain,
  };
}
