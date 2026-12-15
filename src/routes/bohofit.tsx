import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep old campaign, Maps and shared links working without maintaining two public pages.
export const Route = createFileRoute("/bohofit")({
  staticData: { sitemap: false },
  beforeLoad: ({ location }) => {
    const level = (location.search as { level?: unknown }).level;
    throw redirect({
      to: "/group-classes",
      replace: true,
      search: level === "start" || level === "strength" || level === "unlimited" ? { level } : {},
    });
  },
  head: () => ({
    meta: [
      { title: "REBÉL Group Classes — Find Your Level" },
      { name: "description", content: "Visit REBÉL Group Classes at its new Group Classes address." },
      { name: "robots", content: "noindex, follow" },
      { property: "og:title", content: "REBÉL Group Classes — Find Your Level" },
      { property: "og:description", content: "Visit REBÉL Group Classes at its new Group Classes address." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://bearebel.in/group-classes" }],
  }),
});
