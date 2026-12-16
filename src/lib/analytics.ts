import {
  GOOGLE_ADS_CONVERSION_ID,
  GOOGLE_ADS_TRIAL_CONVERSION_LABEL,
  GOOGLE_ADS_WHATSAPP_CONVERSION_LABEL,
} from "./analytics-config";

export const TRIAL_BOOKING_EVENT = "generate_lead";
export const WHATSAPP_CLICK_EVENT = "whatsapp_click";

export interface AnalyticsTarget {
  dataLayer?: Array<Record<string, unknown>>;
  gtag?: (...args: unknown[]) => void;
  sessionStorage?: Pick<Storage, "getItem" | "setItem">;
}

interface ConversionOptions {
  adsConversionId?: string;
  adsConversionLabel?: string;
}

interface WhatsAppClickDetails {
  href: string;
  pagePath: string;
  linkLocation?: string;
}

export function normalizeGoogleTagId(value: unknown): string {
  if (typeof value !== "string") return "";
  const id = value.trim().toUpperCase();
  return /^(?:G|GT)-[A-Z0-9]+$/.test(id) || /^AW-[0-9]+$/.test(id) ? id : "";
}

export function configuredGoogleTagIds(...values: unknown[]): string[] {
  return [...new Set(values.map(normalizeGoogleTagId).filter(Boolean))];
}

// Expose only a valid public GA4 measurement ID, never an arbitrary secret value.
export function resolveGoogleMeasurementId(savedValue: unknown, fallback: unknown = ""): string {
  const savedId = normalizeGoogleTagId(savedValue);
  if (savedId.startsWith("G-")) return savedId;
  const fallbackId = normalizeGoogleTagId(fallback);
  return fallbackId.startsWith("G-") ? fallbackId : "";
}

export function googleAdsSendTo(id: unknown, label: unknown): string {
  const conversionId = normalizeGoogleTagId(id);
  if (!conversionId.startsWith("AW-") || typeof label !== "string") return "";
  const cleanLabel = label.trim();
  return /^[A-Za-z0-9_-]{3,64}$/.test(cleanLabel) ? `${conversionId}/${cleanLabel}` : "";
}

export function trialBookingParameters(bookingId: string) {
  const eventId = bookingId.trim();
  if (!/^[0-9a-f-]{8,64}$/i.test(eventId)) throw new Error("A valid booking reference is required");
  return { event_id: eventId, lead_type: "group_class_free_trial" } as const;
}

function emitEvent(
  target: AnalyticsTarget,
  eventName: string,
  parameters: Record<string, unknown>,
  conversionOptions: ConversionOptions,
) {
  if (typeof target.gtag === "function") {
    target.gtag("event", eventName, parameters);
    const sendTo = googleAdsSendTo(conversionOptions.adsConversionId, conversionOptions.adsConversionLabel);
    if (sendTo) {
      target.gtag("event", "conversion", {
        send_to: sendTo,
        ...(typeof parameters.event_id === "string" ? { transaction_id: parameters.event_id } : {}),
        value: 0,
        currency: "INR",
      });
    }
    return;
  }
  target.dataLayer ??= [];
  target.dataLayer.push({ event: eventName, ...parameters });
}

// Never pass contact details or form fields into this module. Google receives only
// the booking reference and lead type; ad click attribution stays with Google's tag.
export function trackTrialBooking(
  bookingId: string,
  suppliedTarget?: AnalyticsTarget,
  options: ConversionOptions = {},
): boolean {
  const target = suppliedTarget ?? (typeof window === "undefined" ? undefined : window as AnalyticsTarget);
  if (!target) return false;
  const parameters = trialBookingParameters(bookingId);
  const dedupeKey = `rebel:trial-conversion:${parameters.event_id}`;
  try {
    if (target.sessionStorage?.getItem(dedupeKey)) return false;
  } catch {
    // Storage can be unavailable in strict browser modes; tracking can still proceed.
  }

  emitEvent(target, TRIAL_BOOKING_EVENT, parameters, {
    adsConversionId: options.adsConversionId ?? GOOGLE_ADS_CONVERSION_ID,
    adsConversionLabel: options.adsConversionLabel ?? GOOGLE_ADS_TRIAL_CONVERSION_LABEL,
  });

  try {
    target.sessionStorage?.setItem(dedupeKey, "1");
  } catch {
    // A duplicate guard is best-effort when browser storage is unavailable.
  }
  return true;
}

export function isWhatsAppHref(href: string): boolean {
  try {
    const url = new URL(href, "https://bearebel.in");
    return url.protocol === "whatsapp:" || url.hostname === "wa.me" || url.hostname === "whatsapp.com" || url.hostname.endsWith(".whatsapp.com");
  } catch {
    return false;
  }
}

// The WhatsApp message URL is deliberately excluded: it can contain a member's
// prefilled name or booking details. Only the page and optional button location go out.
export function trackWhatsAppClick(
  details: WhatsAppClickDetails,
  suppliedTarget?: AnalyticsTarget,
  options: ConversionOptions = {},
): boolean {
  const target = suppliedTarget ?? (typeof window === "undefined" ? undefined : window as AnalyticsTarget);
  if (!target || !isWhatsAppHref(details.href)) return false;
  const pagePath = details.pagePath.split(/[?#]/, 1)[0] || "/";
  const linkLocation = details.linkLocation?.trim().slice(0, 80) || pagePath;
  emitEvent(target, WHATSAPP_CLICK_EVENT, {
    page_path: pagePath,
    link_location: linkLocation,
  }, {
    adsConversionId: options.adsConversionId ?? GOOGLE_ADS_CONVERSION_ID,
    adsConversionLabel: options.adsConversionLabel ?? GOOGLE_ADS_WHATSAPP_CONVERSION_LABEL,
  });
  return true;
}
