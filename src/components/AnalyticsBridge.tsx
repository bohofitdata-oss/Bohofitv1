import { useEffect } from "react";
import { isWhatsAppHref, trackWhatsAppClick } from "@/lib/analytics";

// One delegated listener covers every current and future WhatsApp link without
// changing their destination, prefilled message, or booking behaviour.
export function AnalyticsBridge() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const origin = event.target;
      if (!(origin instanceof Element)) return;
      const anchor = origin.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || !isWhatsAppHref(anchor.href)) return;
      const linkLocation = anchor.getAttribute("data-analytics-location");
      trackWhatsAppClick({
        href: anchor.href,
        pagePath: window.location.pathname,
        ...(linkLocation ? { linkLocation } : {}),
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
