import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredGoogleTagIds,
  googleAdsSendTo,
  trackTrialBooking,
  trialBookingParameters,
  type AnalyticsTarget,
} from "./analytics";

function fakeTarget() {
  const values = new Map<string, string>();
  const gtagCalls: unknown[][] = [];
  const target: AnalyticsTarget = {
    dataLayer: [],
    gtag: (...args) => { gtagCalls.push(args); },
    sessionStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value); },
    },
  };
  return { target, gtagCalls };
}

test("trial conversion contains only a booking reference and lead type", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  assert.deepEqual(trialBookingParameters(id), {
    event_id: id,
    lead_type: "group_class_free_trial",
  });
  assert.equal(trialBookingParameters(` ${id} `).event_id, id);
  assert.throws(() => trialBookingParameters("name@example.com"));
});

test("successful trial emits GA4 and configured Ads conversions once", () => {
  const { target, gtagCalls } = fakeTarget();
  const id = "123e4567-e89b-42d3-a456-426614174000";
  const options = { adsConversionId: "AW-123456789", adsConversionLabel: "trialLabel" };
  assert.equal(trackTrialBooking(id, target, options), true);
  assert.equal(trackTrialBooking(id, target, options), false);
  assert.equal(gtagCalls.length, 2);
  assert.deepEqual(gtagCalls[0], ["event", "generate_lead", trialBookingParameters(id)]);
  assert.deepEqual(gtagCalls[1], ["event", "conversion", {
    send_to: "AW-123456789/trialLabel",
    transaction_id: id,
    value: 0,
    currency: "INR",
  }]);
  assert.equal(JSON.stringify(gtagCalls).includes("name@example.com"), false);
});

test("without Google's tag the event remains available to a tag manager", () => {
  const target: AnalyticsTarget = { dataLayer: [] };
  const id = "123e4567-e89b-42d3-a456-426614174000";
  assert.equal(trackTrialBooking(id, target), true);
  assert.deepEqual(target.dataLayer, [{ event: "generate_lead", ...trialBookingParameters(id) }]);
});

test("only valid public Google IDs are configured", () => {
  assert.deepEqual(configuredGoogleTagIds("g-abc123", "AW-123456", "G-ABC123", "javascript:bad"), ["G-ABC123", "AW-123456"]);
  assert.equal(googleAdsSendTo("G-ABC123", "trialLabel"), "");
  assert.equal(googleAdsSendTo("AW-123456", "bad label"), "");
});
