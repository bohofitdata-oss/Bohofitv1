import { Apple, ArrowUpRight, Play } from "lucide-react";
import { APP_STORE_LINKS } from "@/lib/app-store-links";

export function AppStoreLinks() {
  return (
    <div className="app-store-links" aria-label="Download the REBÉL member app">
      {APP_STORE_LINKS.map(link => {
        const Icon = link.store === "apple" ? Apple : Play;
        return (
          <a
            key={link.store}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="app-store-link"
            aria-label={`${link.label} (opens in a new tab)`}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            <span><span className="app-store-link-kicker">REBÉL member app</span><span className="app-store-link-name">{link.shortLabel}</span></span>
            <ArrowUpRight className="size-4 shrink-0" aria-hidden />
          </a>
        );
      })}
    </div>
  );
}
