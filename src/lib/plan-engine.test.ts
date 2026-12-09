import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, type Experience, type Goal } from "./plan-engine.server";

const L1 = new Set(["Yoga", "Pilates", "Weightlifting Level 1", "Calisthenics Level 1", "Spin", "Spin + Strength"]);
const L2 = new Set(["Weightlifting Level 2", "Calisthenics Level 2", "Acrobatic Calisthenics", "Hybrid Conditioning"]);
const exps: Experience[] = ["new", "returning", "some", "gym"];
const goals: Goal[] = ["lose_weight", "strength", "flexibility", "overall", "skills"];
const all = (lvl: 1 | 2 | 3, months: number) => exps.flatMap((experience) => goals.flatMap((goal) => [2, 4, 6].map((daysPerWeek) => buildPlan({ experience, goal, daysPerWeek, membershipLevel: lvl, months }))));
const formats = (p: ReturnType<typeof buildPlan>) => p.weeks.flatMap((w) => w.sessions.flatMap((s) => [s.format, ...s.alternatives]));

test("Level 1 plans only use Level 1 classes", () => { for (const p of all(1, 3)) for (const f of formats(p)) assert.ok(L1.has(f), f); });
test("Level 2 plans only use Level 2 classes", () => { for (const p of all(2, 3)) for (const f of formats(p)) assert.ok(L2.has(f), f); });
test("Level 3 plans reach Level 2 classes", () => { for (const p of all(3, 6)) assert.ok(formats(p).some((f) => L2.has(f))); });
test("plan length follows the membership", () => {
  assert.equal(all(1, 3)[0].totalWeeks, 13);
  assert.equal(all(2, 12)[0].totalWeeks, 52);
  assert.equal(all(3, 1)[0].totalWeeks, 4);
});
