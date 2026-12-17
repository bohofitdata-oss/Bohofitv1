import { z } from "zod";
import { UNPAUSE_TIME_SLOTS } from "./unpause-booking";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const consultationRequestSchema = z.object({
  program: z.enum(["unpause", "fifty_plus"]),
  full_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(6).max(20),
  email: z.string().trim().email().max(255),
  age: z.number().int().min(15).max(100),
  consult_date: z.string().regex(DATE_PATTERN),
  consult_time: z.string().regex(/^\d{2}:\d{2}$/),
  problem_areas: z.array(z.string().trim().min(1).max(80)).max(20),
  notes: z.string().trim().max(1200).nullable(),
});

export function isAllowedConsultationTime(value: string) {
  return UNPAUSE_TIME_SLOTS.includes(value);
}

export function isAllowedConsultationDate(value: string, now = new Date()) {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  if (parsed.getUTCDay() === 0) return false;

  const today = now.toISOString().slice(0, 10);
  const latest = new Date(now);
  latest.setUTCDate(latest.getUTCDate() + 31);
  return value >= today && value <= latest.toISOString().slice(0, 10);
}
