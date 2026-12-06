import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

export const CHECKOUT_TOKEN_TTL_MS = 30 * 60 * 1000;
export const CHECKOUT_TOKEN_REGEX = /^[0-9a-f]{64}$/;

export function hashCheckoutToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function issueCheckoutToken(now = Date.now()) {
  const checkoutToken = randomBytes(32).toString("hex");
  const checkoutTokenHash = hashCheckoutToken(checkoutToken);
  const checkoutExpiresAt = new Date(now + CHECKOUT_TOKEN_TTL_MS).toISOString();
  return { checkoutToken, checkoutTokenHash, checkoutExpiresAt };
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length || a.length % 2 !== 0) {
    return false;
  }
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function verifyCheckoutToken(params: {
  token: string;
  storedHash: string | null | undefined;
  expiresAt: string | null | undefined;
  now?: number;
}): boolean {
  if (!CHECKOUT_TOKEN_REGEX.test(params.token)) return false;
  if (!params.storedHash || !params.expiresAt) return false;
  const expiryMs = Date.parse(params.expiresAt);
  if (!Number.isFinite(expiryMs) || (params.now ?? Date.now()) > expiryMs) return false;
  return safeEqualHex(hashCheckoutToken(params.token), params.storedHash);
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const expected = createHmac("sha256", params.secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  return safeEqualHex(expected, params.signature);
}

export function isCapturedPaymentForBooking(params: {
  payment: { amount: number; currency: string; order_id: string; status: string };
  order: { amount: number; notes?: { booking_id?: string; group_plan_id?: string } };
  bookingId: string;
  planId: string;
  expectedAmount: number;
  expectedOrderId: string;
}): { ok: true } | { ok: false; reason: "not_captured" | "mismatch" } {
  const { payment, order, bookingId, planId, expectedAmount, expectedOrderId } = params;
  if (
    payment.amount !== expectedAmount ||
    order.amount !== expectedAmount ||
    payment.currency !== "INR" ||
    payment.order_id !== expectedOrderId ||
    order.notes?.booking_id !== bookingId ||
    order.notes?.group_plan_id !== planId
  ) {
    return { ok: false, reason: "mismatch" };
  }
  if (payment.status !== "captured") {
    return { ok: false, reason: "not_captured" };
  }
  return { ok: true };
}