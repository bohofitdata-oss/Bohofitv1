import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";

import appCss from "../styles.css?url";
import { configuredGoogleTagIds } from "@/lib/analytics";
import { GOOGLE_ADS_CONVERSION_ID } from "@/lib/analytics-config";
import { getGoogleMeasurementId } from "@/lib/analytics.functions";
import { AnalyticsBridge } from "@/components/AnalyticsBridge";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  staticData: { sitemap: false },
  loader: async () => ({ googleMeasurementId: await getGoogleMeasurementId() }),
  head: ({ loaderData }) => {
    const googleTagIds = configuredGoogleTagIds(loaderData?.googleMeasurementId, GOOGLE_ADS_CONVERSION_ID);
    const firstGoogleTagId = googleTagIds[0];
    const googleTagBootstrap = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)};gtag('set','developer_id.dZjgwMW',true);gtag('js',new Date());${googleTagIds.map(id => `gtag('config',${JSON.stringify(id)},{anonymize_ip:true});`).join("")}`;
    return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "google-site-verification", content: "YMF9y0tXrWatxPIT4BH-s_WaiqW2PlBXuovMSypRmLc" },
      { title: "REBÉL — Machine-free gym" },
      { name: "description", content: "Bangalore's coach-led, machine-free training: group classes and one-to-one training for people 50+." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "REBÉL — Machine-free gym" },
      { name: "twitter:title", content: "REBÉL — Machine-free gym" },
      { property: "og:description", content: "Bangalore's coach-led, machine-free training: group classes and one-to-one training for people 50+." },
      { name: "twitter:description", content: "Bangalore's coach-led, machine-free training: group classes and one-to-one training for people 50+." },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Unbounded:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap" },
    ],
    scripts: firstGoogleTagId ? [
      { src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(firstGoogleTagId)}`, async: true },
      { children: googleTagBootstrap },
    ] : [],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster />
        <AnalyticsBridge />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return <Outlet />;
}
