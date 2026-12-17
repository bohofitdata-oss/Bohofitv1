import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { consultationRequestSchema, isAllowedConsultationDate, isAllowedConsultationTime } from "./consultation-request";

const takenSlotsSchema = z.object({
  program: z.enum(["unpause", "fifty_plus"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date"),
});

// Returns only booked time strings for an upcoming booking window; no personal fields.
export const getTakenConsultationSlots = createServerFn({ method: "POST" })
  .inputValidator((input) => takenSlotsSchema.parse(input))
  .handler(async ({ data }): Promise<string[]> => {
    const parsed = new Date(`${data.date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== data.date) {
      return [];
    }
    const nowMs = Date.now();
    const minMs = nowMs - 2 * 24 * 60 * 60 * 1000;
    const maxMs = nowMs + 31 * 24 * 60 * 60 * 1000;
    if (parsed.getTime() < minMs || parsed.getTime() > maxMs) {
      return [];
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("consultation_taken_slots", {
      _program: data.program,
      _date: data.date,
    });
    if (error || !rows) return [];
    return rows.map((row) => row.consult_time);
  });

type ConsultationResult =
  | { ok: true; consultationId: string }
  | { ok: false; reason: "slot_taken" | "save_failed" };

// Public requests are validated here and inserted with fixed booking state.
// Direct table inserts are disabled; the unique slot constraint closes races.
export const requestConsultation = createServerFn({ method: "POST" })
  .inputValidator((input) => consultationRequestSchema.parse(input))
  .handler(async ({ data }): Promise<ConsultationResult> => {
    if (!isAllowedConsultationDate(data.consult_date) || !isAllowedConsultationTime(data.consult_time)) {
      throw new Error("Choose a consultation date and time from the available slots.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const authorization = getRequestHeader("authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    let userId: string | null = null;
    if (token) {
      const { data: authData, error } = await supabaseAdmin.auth.getUser(token);
      if (!error) userId = authData.user?.id ?? null;
    }

    const { data: consultation, error } = await supabaseAdmin
      .from("consultations")
      .insert({ ...data, user_id: userId, status: "new" })
      .select("id")
      .single();

    if (error?.code === "23505") return { ok: false, reason: "slot_taken" };
    if (error || !consultation) return { ok: false, reason: "save_failed" };
    return { ok: true, consultationId: consultation.id };
  });
