import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// The plan engine is proprietary: it is only imported inside the handler, so it never reaches the browser bundle.
const FREE_WEEKS = 2;
const answersSchema = z.object({
  experience: z.enum(["new", "returning", "some", "gym"]),
  daysPerWeek: z.number().int().min(2).max(6),
  goal: z.enum(["lose_weight", "strength", "flexibility", "overall", "skills"]),
  avoid: z.array(z.enum(["yoga", "pilates", "spin", "zumba", "weightlifting", "calisthenics"])).max(6).optional(),
  likesZumba: z.boolean().optional(),
  age45plus: z.boolean().optional(),
  pain: z.boolean().optional(),
  membershipLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  months: z.number().int(),
}).refine((a) => (a.membershipLevel === 3 ? [1, 6, 12] : [2, 3, 4, 12]).includes(a.months), "Choose a membership length offered for that level.");
const inputSchema = z.object({ answers: answersSchema, name: z.string().max(200).optional(), phone: z.string().max(40).optional() });

export const buildMyPlan = createServerFn({ method: "POST" })
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data }) => {
    const { buildPlan } = await import("./plan-engine.server");
    const plan = buildPlan(data.answers);
    const name = String(data.name ?? "").trim().slice(0, 80);
    const phone = String(data.phone ?? "").replace(/[^\d+]/g, "").slice(0, 16);
    const unlocked = name.length > 1 && phone.replace(/\D/g, "").length >= 10;
    if (unlocked) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("plan_leads").insert({ name, phone, answers: data.answers, total_weeks: plan.totalWeeks });
      if (error) console.error("plan_leads insert failed", error.message);
      return { ...plan, locked: false };
    }
    return { ...plan, weeks: plan.weeks.slice(0, FREE_WEEKS), level2Ready: [] as string[], locked: true };
  });
