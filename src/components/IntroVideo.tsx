import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import introVideo from "@/assets/rebel-training-intro.mp4.asset.json";
import introPoster from "@/assets/rebel-training-poster.jpg.asset.json";

export function IntroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { if (preference.matches) video.pause(); else void video.play().catch(() => setPlaying(false)); };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  return <>
    <video ref={ref} poster={introPoster.url} src={introVideo.url} muted loop playsInline preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="intro-video" aria-label="REBÉL members practising handstands, strength training and spin"/>
    <Button variant="outline" size="icon" className="intro-video-control" aria-label={playing ? "Pause intro video" : "Play intro video"} title={playing ? "Pause intro video" : "Play intro video"} onClick={() => { const video = ref.current; if (!video) return; if (video.paused) void video.play().catch(() => setPlaying(false)); else video.pause(); }}>{playing ? <Pause className="size-4"/> : <Play className="size-4"/>}</Button>
  </>;
}