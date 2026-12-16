import { createServerFn } from "@tanstack/react-start";
import { GOOGLE_MEASUREMENT_ID, GOOGLE_MEASUREMENT_SECRET_NAME } from "./analytics-config";
import { resolveGoogleMeasurementId } from "./analytics";

// GA4 IDs are intentionally public: Google's browser tag needs this value.
// No other environment values are returned to the browser.
export const getGoogleMeasurementId = createServerFn({ method: "GET" }).handler(async () => {
  return resolveGoogleMeasurementId(process.env[GOOGLE_MEASUREMENT_SECRET_NAME], GOOGLE_MEASUREMENT_ID);
});