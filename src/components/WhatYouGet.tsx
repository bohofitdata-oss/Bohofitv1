
import { Reveal } from "@/components/Reveal";
import { PEOPLE_TRAINED } from "@/lib/site-facts";
const BENEFITS = [
  { title: "A coach. Not a machine.", line: "Real movement. Real attention." },
  { title: "Stronger every chapter.", line: "No plateaus. No guesswork." },
  { title: "Your kind of company.", line: "Group energy. Personal 1:1 attention." },
  { title: "Your place. Your pace.", line: "Studio, online or at home." },
  { title: "Real bodies welcome.", line: "Your history shapes your training." },
  { title: "Not our first rep.", line: PEOPLE_TRAINED },
];
export function WhatYouGet() {
  return <section className="creative-section benefits-section"><div className="container mx-auto px-5 md:px-8">
    <Reveal><div className="section-heading-row"><div><h2 className="editorial-title">What you get<br />at REBÉL.</h2></div><p className="editorial-copy">Not a gym membership.<br />A system built around your life.</p></div></Reveal>
    <div className="benefit-ledger">{BENEFITS.map(({title,line}) => <article key={title} className="benefit-statement"><h3>{title}</h3><p>{line}</p></article>)}</div>
    <Reveal><div className="rebel-number-remix" aria-label="REBÉL in numbers"><div className="number-headline"><span className="proof-label">The REBÉL effect</span></div><div className="number-people"><strong>2,700<span>+</span></strong><p>People trained since 2022</p></div><div className="number-formats"><strong>8+</strong><p>Training formats</p></div><div className="number-programs"><strong>3</strong><p>Programs <span className="block text-xs">2 open now</span></p></div><div className="number-zero"><strong>0</strong><p>Machines.<br /><span className="text-foreground">All you.</span></p></div></div></Reveal>
  </div></section>;
}
