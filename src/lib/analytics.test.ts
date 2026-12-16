import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredGoogleTagIds,
  googleAdsSendTo,
  isWhatsAppHref,
  resolveGoogleMeasurementId,
  trackTrialBooking,
  trackWhatsAppClick,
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

test("WhatsApp clicks exclude the prefilled message and personal details", () => {
  const { target, gtagCalls } = fakeTarget();
  const href = "https://wa.me/918100265630?text=Hello%20Test%20name%40example.com";
  assert.equal(trackWhatsAppClick({ href, pagePath: "/booking", linkLocation: "confirmation" }, target), true);
  assert.deepEqual(gtagCalls, [["event", "whatsapp_click", {
    page_path: "/booking",
    link_location: "confirmation",
  }]]);
  assert.equal(JSON.stringify(gtagCalls).includes("name%40example.com"), false);
  assert.equal(trackWhatsAppClick({ href: "https://bearebel.in/booking", pagePath: "/" }, target), false);
});

test("WhatsApp clicks remain available to a tag manager before a Google ID is added", () => {
  const target: AnalyticsTarget = { dataLayer: [] };
  assert.equal(isWhatsAppHref("whatsapp://send?phone=918100265630"), true);
  assert.equal(trackWhatsAppClick({ href: "https://api.whatsapp.com/send?phone=918100265630", pagePath: "/group-classes?level=start" }, target), true);
  assert.deepEqual(target.dataLayer, [{ event: "whatsapp_click", page_path: "/group-classes", link_location: "/group-classes" }]);
});

test("only valid public Google IDs are configured", () => {
  assert.deepEqual(configuredGoogleTagIds("g-abc123", "AW-123456", "G-ABC123", "javascript:bad"), ["G-ABC123", "AW-123456"]);
  assert.equal(googleAdsSendTo("G-ABC123", "trialLabel"), "");
  assert.equal(googleAdsSendTo("AW-123456", "bad label"), "");
});

test("saved GA4 measurement setting takes precedence and never exposes arbitrary secret values", () => {
  assert.equal(resolveGoogleMeasurementId(" g-abc123xyz ", "G-FALLBACK"), "G-ABC123XYZ");
  assert.equal(resolveGoogleMeasurementId(undefined, "G-FALLBACK"), "G-FALLBACK");
  assert.equal(resolveGoogleMeasurementId("private-value"), "");
  assert.equal(resolveGoogleMeasurementId("AW-123456"), "");
  assert.equal(resolveGoogleMeasurementId("GT-ABC123"), "");
});
