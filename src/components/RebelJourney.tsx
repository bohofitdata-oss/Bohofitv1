import { Reveal } from "@/components/Reveal";
const PHASES = [
  {name:"Assess", desc:"Your body. Your history. Your goal."},
  {name:"Foundation", desc:"Build technique. Find your rhythm."},
  {name:"Build", desc:"Add strength, one session at a time."},
  {name:"Push", desc:"Raise the bar. See your progress."},
  {name:"Sustain", desc:"Make showing up your way of life."},
  {name:"Lead", desc:"Keep growing. Bring someone along."},
];
export function RebelJourney() {
  return <section className="creative-section journey-section"><div className="container mx-auto px-5 md:px-8"><Reveal><div className="section-heading-row"><div><h2 className="editorial-title">Your REBÉL <span className="journey-word">Journey.</span></h2></div><p className="editorial-copy">Every member moves through phases.<br />Skip nothing.</p></div></Reveal><ol className="journey-track">{PHASES.map(({name,desc})=><li key={name}><h3>{name}</h3><p>{desc}</p></li>)}</ol><p className="journey-signoff">One strong foundation.</p></div></section>;
}
