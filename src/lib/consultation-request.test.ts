import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { consultationRequestSchema, isAllowedConsultationDate, isAllowedConsultationTime } from "./consultation-request";

const validRequest = {
  program: "fifty_plus",
  full_name: "Test Member",
  phone: "+91 9000000000",
  email: "member@example.com",
  age: 55,
  consult_date: "2026-12-18",
  consult_time: "06:30",
  problem_areas: ["Knee"],
  notes: "Selected concerns: Knee",
};

describe("consultation request validation", () => {
  test("accepts contact and slot fields but strips client-supplied booking state and identity", () => {
    const parsed = consultationRequestSchema.parse({ ...validRequest, status: "confirmed", user_id: crypto.randomUUID() });
    assert.equal("status" in parsed, false);
    assert.equal("user_id" in parsed, false);
  });

  test("rejects malformed contact fields and unexpected appointment times", () => {
    assert.equal(consultationRequestSchema.safeParse({ ...validRequest, email: "bad" }).success, false);
    assert.equal(consultationRequestSchema.safeParse({ ...validRequest, age: 12 }).success, false);
    assert.equal(isAllowedConsultationTime("06:30"), true);
    assert.equal(isAllowedConsultationTime("23:45"), false);
  });

  test("allows only real, non-Sunday dates in the next 31 days", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    assert.equal(isAllowedConsultationDate("2026-12-18", now), true);
    assert.equal(isAllowedConsultationDate("2026-12-16", now), false);
    assert.equal(isAllowedConsultationDate("2026-12-20", now), false);
    assert.equal(isAllowedConsultationDate("2027-01-18", now), false);
    assert.equal(isAllowedConsultationDate("2026-02-30", now), false);
  });
});
