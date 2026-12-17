import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useWebMCP } from "use-webmcp-tool";
import { SiteShell } from "@/components/SiteShell";
import { Testimonials } from "@/components/Testimonials";
import { LocationSection } from "@/components/LocationSection";
import { FAQTeaser } from "@/components/FAQTeaser";
import { ReferralSection } from "@/components/ReferralSection";
import { RebelGallery } from "@/components/RebelGallery";
import { ProgramCarousel } from "@/components/ProgramCarousel";
import { TrainingEntry } from "@/components/TrainingEntry";
import { IntroVideo } from "@/components/IntroVideo";

import { WhatYouGet } from "@/components/WhatYouGet";
import { CompareTable } from "@/components/CompareTable";
import { RebelMethod } from "@/components/RebelMethod";
import { RebelJourney } from "@/components/RebelJourney";

import { Button } from "@/components/ui/button";
import { ArrowDownRight, ArrowUpRight, Asterisk, Star } from "lucide-react";
import { TM } from "@/components/TM";
import fiftyPhoto from "@/assets/rebel-fiftyplus-member.webp.asset.json";
import { GOOGLE_REVIEW_SNAPSHOT } from "@/lib/google-review-snapshot";
import { BOHOFIT_PHONE, REBEL_EMAIL } from "@/components/EmergencyCTA";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";

const STUDIO_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "ExerciseGym",
  name: "REBÉL Fitness Club - Calisthenics Gym",
  alternateName: "REBÉL",
  url: "https://bearebel.in",
  description:
    "Machine-free calisthenics gym and coach-led strength training studio in HSR Layout, Bangalore. Group classes for calisthenics, weightlifting, yoga, spin and Pilates plus 1:1 50+ training.",
  telephone: BOHOFIT_PHONE,
  email: REBEL_EMAIL,
  address: {
    "@type": "PostalAddress",
    streetAddress: "1189, MR Tower, Ground & 5th Floor, 24th Main, Sector 2, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "KA",
    postalCode: "560102",
    addressCountry: "IN",
  },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "07:15", closes: "10:30" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "17:00", closes: "21:30" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "08:30", closes: "11:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "17:00", closes: "19:30" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Sunday", opens: "08:30", closes: "09:30" },
  ],
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: GOOGLE_REVIEW_SNAPSHOT.rating,
    reviewCount: GOOGLE_REVIEW_SNAPSHOT.totalReviews,
  },
  sameAs: [GOOGLE_REVIEW_SNAPSHOT.listingUrl],
};

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "REBÉL — 5.0 from 194 Google Reviews | HSR Layout Gym" },
      { name: "description", content: "Rated 5.0 from 194 Google reviews. Try REBÉL's top-rated, coach-led machine-free training in HSR Layout, Bangalore. Book a free trial." },
      { name: "keywords", content: "calisthenics gym Bangalore, calisthenics Bangalore, gym in HSR Layout, machine-free gym Bangalore, group fitness classes HSR Layout, weightlifting classes Bangalore, yoga spin pilates HSR Layout, functional strength training Bangalore, 50+ fitness Bangalore, gym near me, calisthenics gym near me, fitness centre near me, fitness centre HSR Layout, fitness center near me, Pilates center near me, yoga center near me, beginner friendly gym Bangalore, advanced calisthenics HSR Layout" },
      { property: "og:title", content: "REBÉL — Calisthenics & Machine-Free Gym in Bangalore" },
      { property: "og:description", content: "5.0 from 194 Google reviews. Coach-led calisthenics, strength, yoga, Pilates and spin in HSR Layout, Bangalore. Book a free trial." },
      { name: "twitter:title", content: "REBÉL — Calisthenics & Machine-Free Gym in Bangalore" },
      { name: "twitter:description", content: "Find your level in HSR Layout. Beginner and advanced group classes, skill coaching and a free trial." },
      { property: "og:url", content: "https://bearebel.in/" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://bearebel.in/" }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(STUDIO_JSON_LD) }],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  useWebMCP({
    name: "open_rebel_offering",
    description: "Open one of the REBÉL offerings shown on this page.",
    inputSchema: {
      type: "object",
      properties: {
        offering: { type: "string", enum: ["group_classes", "fifty_plus"], description: "The offering to open." },
      },
      required: ["offering"],
    },
    execute: ({ offering }: { offering: string }, { signal }) =>
      runWebMCPTool("open_rebel_offering", async () => {
        if (signal.aborted) throw new Error("Request cancelled.");
        if (!["group_classes", "fifty_plus"].includes(offering)) {
          throw new Error("Choose one of the REBÉL offerings shown on this page.");
        }
        const route: Record<string, string> = {
          group_classes: "/group-classes",
          fifty_plus: "/fiftyplus",
        };
        await navigate({ href: route[offering] });
        return `Opened ${offering.replaceAll("_", " ")}.`;
      }),
  });
  return (
    <SiteShell>
      <div className="rebel-home">
      <HeroPanel />
      <Testimonials />
      <TrainingEntry />
      <div id="group-classes" className="scroll-mt-20"><ProgramCarousel /></div>
      <WhatYouGet />
      <CompareTable />
      <FiftyPlusFlagship />
      <div id="method"><RebelMethod /></div>
      <RebelJourney />
      <RebelGallery />
      <LocationSection />
      <ReferralSection />
      <FAQTeaser />

      <section className="editorial-section"><div className="container mx-auto px-5 md:px-8 text-center"><p className="rebel-label mb-6">For the long run</p><h2 className="editorial-title">Train today.<br />Stay fit for life.</h2><Button asChild className="rounded-full mt-9 px-7 h-11"><Link to="/booking">Speak with us</Link></Button></div></section>
      </div>
    </SiteShell>
  );
}

/* ───────────────────────── HERO ───────────────────────── */

function HeroPanel() {
  return <section className="member-hero video-intro relative flex items-center overflow-hidden">
    <IntroVideo />
    <div aria-hidden className="absolute inset-0 hero-shade" />
    <div className="hero-remix-content relative container mx-auto px-5 md:px-8">
      <div className="hero-place-stamp font-mono"><Asterisk className="size-4 shrink-0" aria-hidden/><span>BANGALORE</span><span className="hero-place-divider" aria-hidden>/</span><span>NOT YOUR USUAL GYM</span></div>
      <h1 className="hero-remix-title">REBÉL<TM /><span>0 machines.<br/>0 sales.</span></h1>
      <div className="hero-remix-bottom"><div><p className="hero-remix-hook">Fitness you actually finish.</p><p className="hero-remix-detail">Your first rep. Your first handstand.<br/>A coach for every next step.</p><a href={GOOGLE_REVIEW_SNAPSHOT.listingUrl} target="_blank" rel="noopener noreferrer" className="hero-review-proof" aria-label="Rated 5.0 from 194 Google reviews"><span className="hero-review-stars" aria-hidden>{Array.from({length:5},(_,i)=><Star key={i} className="size-4 fill-current" />)}</span><strong>{GOOGLE_REVIEW_SNAPSHOT.rating.toFixed(1)}</strong><span>from {GOOGLE_REVIEW_SNAPSHOT.totalReviews} Google reviews</span><ArrowUpRight className="size-4" aria-hidden /></a><div><Button asChild variant="secondary" className="hero-remix-cta"><Link to="/booking">Book a free trial <ArrowDownRight className="size-5" aria-hidden/></Link></Button><Button asChild variant="outline" className="hero-remix-cta mt-3 ml-0 sm:ml-3 bg-transparent"><Link to="/my-plan">Get your plan</Link></Button></div></div></div>
    </div>
  </section>;
}

function FiftyPlusFlagship() {
  return <section id="fifty-plus" className="editorial-section scroll-mt-20"><div className="container mx-auto px-5 md:px-8 grid md:grid-cols-2 gap-12 md:gap-20">
    <div><p className="rebel-label text-warm-gold mb-6">1:1 | FREE CONSULTATION</p><h2 className="editorial-title">50+ by REBÉL<TM /></h2><p className="editorial-copy mt-6">Strong. Steady. Independent.</p><Button asChild className="rounded-full mt-8"><Link to="/fiftyplus">Book my free consultation →</Link></Button></div>
    <div className="space-y-6"><img src={fiftyPhoto.url} alt="REBÉL member in a green T-shirt practising balance" loading="lazy" className="w-full max-h-[520px] object-contain rounded-lg bg-card" /><p className="text-foreground text-lg">1:1 with a REBÉL Defined Coach · Joint-friendly · Machine-free</p><p className="text-sm text-muted-foreground max-w-[34ch]">Strength for your joints, mobility and balance. Built around your body.</p><p className="text-xs text-muted-foreground">REBÉL Defined Coach — trained to the REBÉL Standard</p></div>
  </div></section>;
}
