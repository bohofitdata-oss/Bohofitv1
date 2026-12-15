export const TRIAL_BOOKING_EVENT = "generate_lead";

export interface AnalyticsTarget {
  dataLayer?: Array<Record<string, unknown>>;
  gtag?: (...args: unknown[]) => void;
  sessionStorage?: Pick<Storage, "getItem" | "setItem">;
}

interface ConversionOptions {
  adsConversionId?: string;
  adsConversionLabel?: string;
}

export function normalizeGoogleTagId(value: unknown): string {
  if (typeof value !== "string") return "";
  const id = value.trim().toUpperCase();
  return /^(?:G|GT)-[A-Z0-9]+$/.test(id) || /^AW-[0-9]+$/.test(id) ? id : "";
}

export function configuredGoogleTagIds(...values: unknown[]): string[] {
  return [...new Set(values.map(normalizeGoogleTagId).filter(Boolean))];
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

  if (typeof target.gtag === "function") {
    target.gtag("event", TRIAL_BOOKING_EVENT, parameters);
    const sendTo = googleAdsSendTo(
      options.adsConversionId ?? import.meta.env.VITE_GOOGLE_ADS_CONVERSION_ID,
      options.adsConversionLabel ?? import.meta.env.VITE_GOOGLE_ADS_CONVERSION_LABEL,
    );
    if (sendTo) {
      target.gtag("event", "conversion", {
        send_to: sendTo,
        transaction_id: parameters.event_id,
        value: 0,
        currency: "INR",
      });
    }
  } else {
    target.dataLayer ??= [];
    target.dataLayer.push({ event: TRIAL_BOOKING_EVENT, ...parameters });
  }

  try {
    target.sessionStorage?.setItem(dedupeKey, "1");
  } catch {
    // A duplicate guard is best-effort when browser storage is unavailable.
  }
  return true;
}
