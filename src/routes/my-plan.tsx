import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { SiteShell } from "@/components/SiteShell";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { buildMyPlan } from "@/lib/plan.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/my-plan")({
  staticData: { sitemap: true },
  head: () => ({ meta: [
    { title: "Find your plan | REBÉL Bangalore" },
    { name: "description", content: "Answer a few quick questions and get a class plan for your full membership of classes at REBÉL, HSR Layout, Bangalore." },
    { property: "og:title", content: "Find your plan | REBÉL" },
    { property: "og:description", content: "A plan for your level and your full membership, built around you." },
  ] }),
  component: MyPlanPage,
});

type Experience = "new" | "returning" | "some" | "gym";
type Goal = "lose_weight" | "strength" | "flexibility" | "overall" | "skills";
type AvoidId = "yoga" | "pilates" | "spin" | "zumba" | "weightlifting" | "calisthenics";
interface Answers { experience?: Experience; daysPerWeek?: number; goal?: Goal; avoid: AvoidId[]; likesZumba?: boolean; age45plus: boolean; pain: boolean; membershipLevel?: 1 | 2 | 3; months?: number }

const EXP: { v: Experience; l: string; short: string }[] = [
  { v: "new", l: "Never worked out", short: "new to training" },
  { v: "returning", l: "Coming back after a long break", short: "coming back after a break" },
  { v: "some", l: "I train on and off", short: "training on and off" },
  { v: "gym", l: "I go to the gym regularly", short: "training regularly" },
];
const GOALS: { v: Goal; l: string; short: string }[] = [
  { v: "lose_weight", l: "Lose weight", short: "lose weight" },
  { v: "strength", l: "Get stronger", short: "get stronger" },
  { v: "flexibility", l: "Move better, feel less stiff", short: "move better" },
  { v: "overall", l: "Overall fitness", short: "overall fitness" },
  { v: "skills", l: "Learn cool skills like handstands", short: "learn skills" },
];
const AVOID: { v: AvoidId; l: string }[] = [
  { v: "yoga", l: "Yoga" }, { v: "pilates", l: "Pilates" }, { v: "spin", l: "Spin" },
  { v: "weightlifting", l: "Weightlifting" }, { v: "calisthenics", l: "Calisthenics" },
];
const LEVELS: { v: 1 | 2 | 3; l: string; d: string; months: number[] }[] = [
  { v: 1, l: "Level 1 START™", d: "Yoga, Mat Pilates, Weightlifting L1, Calisthenics L1, Spin, Spin + Strength", months: [2, 3, 4, 12] },
  { v: 2, l: "Level 2 STRENGTH™", d: "Weightlifting L2, Calisthenics L2, Acrobatic Calisthenics, Hybrid Conditioning", months: [2, 3, 4, 12] },
  { v: 3, l: "Level 3 REBÉL UNLIMITED™", d: "Every Level 1 and Level 2 format", months: [1, 6, 12] },
];
const WA = "918100265630";
const PHYSIO = "https://ouchhh.lovable.app";

const pill = "rounded-full border border-white/15 bg-white/[0.04] px-6 py-4 text-base md:text-lg font-medium text-foreground transition-colors hover:border-storefront hover:bg-storefront/10 focus-visible:outline-2 focus-visible:outline-storefront";
const pillOn = "border-storefront bg-storefront/20";

function MyPlanPage() {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({ avoid: [], age45plus: false, pain: false });
  const build = useServerFn(buildMyPlan);
  const [data, setData] = useState<PlanResult | null>(null);
  const [isPending, setPending] = useState(false);
  const [isError, setError] = useState(false);
  const run = {
    data, isPending, isError,
    reset: () => { setData(null); setError(false); },
    mutate: async (d: { answers: Answers; name?: string; phone?: string }) => {
      setPending(true); setError(false);
      try { setData(await build({ data: d as never })); } catch { setError(true); } finally { setPending(false); }
    },
  };
  const steps = [0, 4, 1, 2, 3, 5];
  const pos = steps.indexOf(step);
  const next = () => setStep(steps[pos + 1]);
  const back = () => setStep(steps[Math.max(0, pos - 1)]);
  const submit = (extra?: { name: string; phone: string }) => run.mutate({ answers: { ...a, likesZumba: false }, ...extra });
  const restart = () => { setA({ avoid: [], age45plus: false, pain: false }); setStep(0); run.reset(); };

  if (run.isPending && !run.data) return <Shell><div className="py-32 text-center"><div className="mx-auto mb-6 size-10 animate-spin rounded-full border-2 border-storefront border-t-transparent" /><p className="font-display text-2xl">Building your week…</p></div></Shell>;
  if (run.data) return <Shell><Result plan={run.data} answers={a} onUnlock={(name, phone) => submit({ name, phone })} unlocking={run.isPending} unlockError={run.isError} onRestart={restart} /></Shell>;

  const Q = ({ title, children, sub }: { title: string; children: React.ReactNode; sub?: string }) => (
    <div className="mx-auto max-w-xl text-center">
      <h1 className="font-display text-3xl md:text-5xl leading-tight mb-10">{title}</h1>
      <div className="flex flex-col gap-3">{children}</div>
      {sub && <p className="mt-6 text-muted-foreground">{sub}</p>}
    </div>
  );

  return <Shell>
    <div className="flex items-center justify-between mb-12">
      <button onClick={back} disabled={pos === 0} className="rounded-full px-4 py-2 text-sm text-muted-foreground hover:text-foreground disabled:invisible">Back</button>
      <div className="flex gap-2" aria-label={`Question ${pos + 1} of ${steps.length}`}>{steps.map((s, i) => <span key={s} className={cn("size-2.5 rounded-full transition-colors", i <= pos ? "bg-storefront" : "bg-white/20")} />)}</div>
      <span className="w-14" />
    </div>
    {step === 0 && <Q title="Where are you starting from?">{EXP.map(o => <button key={o.v} className={cn(pill, a.experience === o.v && pillOn)} onClick={() => { setA({ ...a, experience: o.v }); next(); }}>{o.l}</button>)}</Q>}
    {step === 1 && <Q title="How many days a week can you come?"><div className="flex flex-wrap justify-center gap-3">{[2, 3, 4, 5, 6].map(n => <button key={n} className={cn(pill, "size-16 p-0 text-xl", a.daysPerWeek === n && pillOn)} onClick={() => { setA({ ...a, daysPerWeek: n }); next(); }}>{n}</button>)}</div></Q>}
    {step === 2 && <Q title="What do you want most?">{GOALS.map(o => <button key={o.v} className={cn(pill, a.goal === o.v && pillOn)} onClick={() => { setA({ ...a, goal: o.v }); next(); }}>{o.l}</button>)}</Q>}
    {step === 3 && <Q title="Anything you already know you don't enjoy?" sub="No judgement. We'll swap it for something you'll actually show up for.">
      <div className="flex flex-wrap justify-center gap-3">{AVOID.map(o => { const on = a.avoid.includes(o.v); return <button key={o.v} aria-pressed={on} className={cn(pill, "py-3", on && pillOn)} onClick={() => setA({ ...a, avoid: on ? a.avoid.filter(x => x !== o.v) : [...a.avoid, o.v] })}>{o.l}</button>; })}</div>
      <button className="mt-6 mx-auto rounded-full bg-storefront px-10 py-4 font-semibold text-white" onClick={next}>{a.avoid.length ? "Next" : "Skip"}</button>
    </Q>}
    {step === 4 && <Q title="Which membership are you planning?" sub="Your plan only uses the classes in that level and runs for the full membership.">
      {LEVELS.map(o => <button key={o.v} className={cn(pill, "text-left", a.membershipLevel === o.v && pillOn)} onClick={() => setA({ ...a, membershipLevel: o.v, months: o.months.includes(a.months ?? 0) ? a.months : undefined })}>
        <span className="block">{o.l}</span><span className="mt-1 block text-sm text-muted-foreground">{o.d}</span>
      </button>)}
      {a.membershipLevel && <div className="mt-4"><p className="mb-3 text-muted-foreground">How long?</p><div className="flex flex-wrap justify-center gap-3">
        {LEVELS.find(l => l.v === a.membershipLevel)!.months.map(m => <button key={m} className={cn(pill, "py-3", a.months === m && pillOn)} onClick={() => { setA({ ...a, months: m }); next(); }}>{m} {m === 1 ? "month" : "months"}</button>)}
      </div></div>}
    </Q>}
    {step === 5 && <Q title="Two quick ones">
      {([["age45plus", "I'm 45 or older"], ["pain", "I have pain or an injury right now"]] as const).map(([k, l]) => <button key={k} role="switch" aria-checked={a[k]} className={cn(pill, "flex items-center justify-between text-left", a[k] && pillOn)} onClick={() => setA({ ...a, [k]: !a[k] })}>
        <span>{l}</span><span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", a[k] ? "bg-storefront" : "bg-white/20")}><span className={cn("absolute top-1 size-5 rounded-full bg-white transition-all", a[k] ? "left-6" : "left-1")} /></span>
      </button>)}
      <button className="mt-6 mx-auto rounded-full bg-storefront px-10 py-4 font-semibold text-white" onClick={() => submit()}>Show my plan</button>
      {run.isError && <p className="text-storefront">Something went wrong building your plan. Please try again.</p>}
    </Q>}
  </Shell>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <SiteShell><section className="container mx-auto px-5 md:px-8 py-14 md:py-20 min-h-[80vh]">{children}</section></SiteShell>;
}

type PlanResult = Awaited<ReturnType<typeof buildMyPlan>>;

function Result({ plan, answers, onUnlock, unlocking, unlockError, onRestart }: { plan: PlanResult; answers: Answers; onUnlock: (n: string, p: string) => void; unlocking: boolean; unlockError: boolean; onRestart: () => void }) {
  const [wk, setWk] = useState(0);
  const [swaps, setSwaps] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<{ key: string; options: string[]; current: string } | null>(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [formErr, setFormErr] = useState("");
  const exp = EXP.find(e => e.v === answers.experience)?.short ?? "";
  const goal = GOALS.find(g => g.v === answers.goal)?.short ?? "";
  const summary = `You're ${exp}, coming ${answers.daysPerWeek} days a week, and want to ${goal === "overall fitness" ? "build overall fitness" : goal}.`;
  const week = plan.weeks[Math.min(wk, plan.weeks.length - 1)];
  const waText = encodeURIComponent(`Hi REBÉL, I just built my plan: ${EXP.find(e => e.v === answers.experience)?.l}, ${answers.daysPerWeek} days a week, goal ${GOALS.find(g => g.v === answers.goal)?.l}. I'd like a free trial.`);
  const unlock = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    const ok = phone.trim().startsWith("+") ? digits.length >= 10 && digits.length <= 15 : /^[6-9]\d{9}$/.test(digits);
    if (name.trim().length < 2) return setFormErr("Please add your name.");
    if (!ok) return setFormErr("Please enter a 10-digit number, or include your country code with +.");
    setFormErr(""); onUnlock(name.trim(), phone.trim());
  };

  return <div className="mx-auto max-w-2xl">
    <div className="text-center mb-10">
      <h1 className="font-display text-3xl md:text-5xl leading-tight">Your {plan.months}-month {LEVELS.find(l => l.v === plan.membershipLevel)?.l.replace(/™/g, "")} plan</h1>
      <p className="mt-4 text-muted-foreground text-lg">{summary}</p>
    </div>
    {plan.routeToPhysio && <div className="mb-8 rounded-3xl border border-storefront/40 bg-storefront/10 p-6 text-center">
      <p className="font-display text-xl">Let's look at that pain first</p>
      <p className="mt-2 text-muted-foreground">A free physio assessment helps us train you safely.</p>
      <a href={PHYSIO} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-full bg-storefront px-6 py-3 font-semibold text-white">Get a free physio assessment</a>
    </div>}
    {plan.notes.length > 0 && <div className="mb-10 flex flex-col gap-3">{plan.notes.map((n, i) => <div key={i} className={cn("max-w-[90%] rounded-3xl bg-white/[0.06] px-5 py-4", i % 2 ? "self-end rounded-br-md" : "self-start rounded-bl-md")}>{n}</div>)}</div>}

    <div className="mb-6 flex gap-2 overflow-x-auto pb-2" role="tablist">
      {plan.weeks.map((w, i) => <button key={w.week} role="tab" aria-selected={wk === i} onClick={() => setWk(i)} className={cn("shrink-0 rounded-full px-5 py-2.5 text-sm font-medium border", wk === i ? "bg-storefront border-storefront text-white" : "border-white/15 text-foreground")}>Week {w.week}</button>)}
    </div>
    {week && <div>
      <div className="mb-5 flex flex-wrap items-center gap-3"><h2 className="font-display text-2xl">{week.phase}</h2>{week.level === 2 && plan.membershipLevel === 3 && <span className="rounded-full bg-storefront px-3 py-1 text-xs font-semibold text-white">Level 2 unlocked</span>}</div>
      <p className="mb-6 text-muted-foreground">{week.why}</p>
      <div className="flex flex-col gap-3">{week.sessions.map((s, i) => { const key = `${week.week}-${i}`; const shown = swaps[key] ?? s.format; const opts = [s.format, ...s.alternatives].filter(o => o !== shown); return (
        <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <div className="min-w-0"><p className="text-sm text-muted-foreground">{s.day}</p><p className="font-display text-lg truncate">{shown}</p><span className="mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-xs">{s.category}</span></div>
          {s.alternatives.length > 0 && <button onClick={() => setSheet({ key, options: opts, current: shown })} className="shrink-0 rounded-full border border-white/20 px-4 py-2 text-sm hover:border-storefront">Not feeling it? Swap</button>}
        </div>); })}</div>
    </div>}

    {plan.locked && <div className="relative mt-12">
      <div aria-hidden className="pointer-events-none select-none blur-sm opacity-50 flex flex-col gap-3">{[1, 2, 3].map(i => <div key={i} className="h-24 rounded-3xl bg-white/[0.06]" />)}</div>
      <form onSubmit={unlock} className="absolute inset-0 m-auto flex h-fit max-w-md flex-col gap-3 rounded-3xl border border-white/10 bg-background/90 p-6 text-center backdrop-blur">
        <p className="font-display text-xl">See your full {plan.totalWeeks} weeks</p>
        <input aria-label="Your name" placeholder="Your name" value={name} onChange={e => setName(e.target.value)} className="rounded-full bg-white/[0.06] px-5 py-3 outline-hidden focus:ring-2 focus:ring-storefront" />
        <input aria-label="WhatsApp number" placeholder="WhatsApp number" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} className="rounded-full bg-white/[0.06] px-5 py-3 outline-hidden focus:ring-2 focus:ring-storefront" />
        {(formErr || unlockError) && <p className="text-sm text-storefront">{formErr || "We couldn't unlock your plan just now. Please try again."}</p>}
        <button disabled={unlocking} className="rounded-full bg-storefront px-6 py-3 font-semibold text-white disabled:opacity-60">{unlocking ? "Unlocking…" : "Unlock my plan"}</button>
      </form>
    </div>}

    {!plan.locked && plan.level2Ready.length > 0 && <div className="mt-12 rounded-3xl border border-white/10 p-6">
      <h2 className="font-display text-2xl mb-4">When you're ready for Level 2</h2>
      <ul className="flex flex-col gap-3">{plan.level2Ready.map((r, i) => <li key={i} className="flex gap-3"><span className="mt-1 size-4 shrink-0 rounded-full border-2 border-storefront" />{r}</li>)}</ul>
    </div>}

    <div className="mt-12 flex flex-col items-center gap-3">
      <a href={`https://wa.me/${WA}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-storefront px-10 py-4 font-semibold text-white">Book a free trial</a>
      <button onClick={onRestart} className="rounded-full px-6 py-3 text-muted-foreground hover:text-foreground">Start over</button>
      <Link to="/" className="sr-only">Home</Link>
    </div>

    <Sheet open={!!sheet} onOpenChange={o => !o && setSheet(null)}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetTitle className="text-center">Swap {sheet?.current} for</SheetTitle>
        <SheetDescription className="sr-only">Pick another class for this day</SheetDescription>
        <div className="mx-auto mt-4 flex max-w-md flex-col gap-3 pb-4">{sheet?.options.map(o => <button key={o} className={pill} onClick={() => { setSwaps({ ...swaps, [sheet.key]: o }); setSheet(null); }}>{o}</button>)}</div>
      </SheetContent>
    </Sheet>
  </div>;
}
