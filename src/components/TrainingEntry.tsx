import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, MoveUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TM } from "@/components/TM";
import startPhoto from "@/assets/rebel-start-members.jpg.asset.json";
import strengthPhoto from "@/assets/rebel-strength-members.jpg.asset.json";

export function TrainingEntry({ onSelect }: { onSelect?: (level: "start" | "strength") => void }) {
  const choices = [
    { level: "start" as const, label: "LEVEL 1 | START", title: "New here? Start here.", line: "Beginner-friendly. No experience needed.", points: ["Never worked out before?", "Returning after a long break?", "Build strength, confidence and a routine."], image: startPhoto.url, alt: "REBÉL Level 1 members building a training habit", action: "Explore Level 1" },
    { level: "strength" as const, label: "LEVEL 2 | STRENGTH", title: "Defy your limits.", line: "Already training? Turn strength into skill.", points: ["Advanced calisthenics — bodyweight strength.", "Handstands, L-sits and lever progressions.", "Machine-free. Coached. Beyond basic reps."], image: strengthPhoto.url, alt: "REBÉL Level 2 members showing their strength", action: "Explore Level 2" },
  ];
  return <section className="training-entry" aria-label="Choose your training starting point">
    <div className="container mx-auto px-5 md:px-8">
      <div className="training-entry-heading"><p className="rebel-label">Different starting points. One standard.</p><h2 className="font-display text-2xl md:text-3xl">Your level. Your next move.</h2></div>
      <div className="training-entry-grid">{choices.map((choice, index) => <article key={choice.level} className={`training-entry-panel training-entry-${index}`}>
        <div className="training-entry-image"><img src={choice.image} alt={choice.alt} loading="lazy" className="training-entry-photo"/><span className="training-entry-photo-note font-mono">{index === 0 ? "YOUR FIRST CHAPTER" : "YOUR NEXT CHAPTER"}<ArrowUpRight className="size-4" aria-hidden/></span></div>
        <div className="training-entry-copy"><div className="training-entry-title-row"><span className="training-entry-number" aria-hidden>{index + 1 < 10 ? `0${index + 1}` : index + 1}</span><span className="training-entry-label font-mono">{choice.label}<TM /></span></div><h3>{choice.title}</h3><p className="training-entry-line">{choice.line}</p><ul>{choice.points.map(point => <li key={point}><Check className="size-4 shrink-0" aria-hidden/><span>{point}</span></li>)}</ul>
          {onSelect ? <Button variant="secondary" onClick={() => onSelect(choice.level)} className="training-entry-button">{choice.action}<ArrowUpRight className="size-4"/></Button> : <Button asChild variant="secondary" className="training-entry-button"><Link to="/group-classes" search={{ level: choice.level }}>{choice.action}<ArrowUpRight className="size-4"/></Link></Button>}
        </div>
      </article>)}</div>
      <div className="included-guidance-band"><MoveUpRight className="size-7 shrink-0 text-storefront" aria-hidden/><div><h3>A gym where you don’t have to buy personal training.</h3><p>Coach guidance comes with your membership. No paid-PT upsell. No supplement pressure.</p></div><span className="font-mono text-xs text-storefront">GUIDANCE INCLUDED</span></div>
    </div>
  </section>;
}