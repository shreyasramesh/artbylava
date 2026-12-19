import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const preference = "lava-footsteps"; // Retain the original gallery mute preference.
const sampleLength = 0.75; // Six individually recorded steps in one mono WAV.
const stride = 0.7; // Gallery bays
function isMuted() {
  try { return localStorage.getItem(preference) === "off"; } catch { return false; }
}

// Fetch while the gallery loads. Decode only after a user gesture allows sound.
function clip(url: string) {
  let recording: Promise<ArrayBuffer> | undefined;
  let decoded: Promise<AudioBuffer> | undefined;
  function prepare() {
    if (!recording) {
      recording = fetch(url).then(response => {
        if (!response.ok) throw new Error("Audio unavailable");
        return response.arrayBuffer();
      });
      recording.catch(() => { recording = undefined; });
    }
    return recording;
  }
  function decode(ctx: AudioContext) {
    if (!decoded) {
      decoded = prepare().then(bytes => ctx.decodeAudioData(bytes.slice(0)));
      decoded.catch(() => { decoded = undefined; });
    }
    return decoded;
  }
  return { prepare, decode };
}

function makePlayer(setReady: (ready: boolean) => void) {
  let context: AudioContext | undefined;
  const footsteps = clip("/footsteps.wav");
  const zoomIn = clip("/zoom.wav");
  let muted = isMuted();
  let previous = -Infinity, lastMotion = -Infinity, distance = 0, foot = 0;
  let lastZoom = -Infinity;

  function prepare() {
    if (muted || typeof AudioContext === "undefined") return;
    footsteps.prepare();
    zoomIn.prepare();
  }

  // Resume during the gesture itself, even if a recording is still loading.
  function unlock() {
    if (muted || typeof AudioContext === "undefined") return;
    if (context?.state === "running") return context;
    try {
      const ctx = context ??= new AudioContext();
      if (ctx.state !== "running") void ctx.resume().catch(() => setReady(false));
      ctx.onstatechange = () => setReady(ctx.state === "running");
      setReady(ctx.state === "running");
      footsteps.decode(ctx);
      zoomIn.decode(ctx);
      return ctx;
    } catch { setReady(false); }
  }

  function stop() {
    previous = lastMotion = lastZoom = -Infinity;
    distance = 0;
    if (context) {
      context.onstatechange = null;
      void context.close().catch(() => {});
      context = undefined;
    }
  }

  function toggle() {
    muted = !muted && context?.state === "running";
    if (muted) { stop(); setReady(false); }
    else unlock();
    try { localStorage.setItem(preference, muted ? "off" : "on"); } catch { /* private browsing */ }
    return muted;
  }

  function inactive() {
    return document.hidden || !document.hasFocus();
  }

  async function zoom() {
    const now = performance.now();
    if (muted || now - lastZoom < 600 || inactive()) return;
    const ctx = unlock();
    if (!ctx) return;
    lastZoom = now;
    previous = lastMotion = -Infinity;
    distance = 0;
    const buffer = await zoomIn.decode(ctx).catch(() => null);
    if (!buffer || ctx !== context || inactive() || performance.now() - now > 300) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = 0.087;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }

  async function step() {
    const now = performance.now();
    if (muted || now - previous < 180 || inactive() || document.querySelector("[data-overlay]")) return;
    if (!context && navigator.userActivation?.hasBeenActive) unlock();
    const ctx = context;
    if (!ctx) return;
    previous = now;
    distance = 0;
    const buffer = await footsteps.decode(ctx).catch(() => null);
    // Don't replay old movements when a slow download or a blocked tab resumes.
    if (!buffer || ctx !== context || ctx.state !== "running" || inactive() ||
        previous !== now || performance.now() - now > 250 || document.querySelector("[data-overlay]")) return;

    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = 0.96 + Math.random() * 0.06;
    gain.gain.value = 0.25 + Math.random() * 0.035;
    pan.pan.value = foot % 2 ? 0.11 : -0.11;
    source.connect(gain).connect(pan).connect(ctx.destination);
    source.start(0, foot * sampleLength, sampleLength);
    foot = (foot + 1) % 6;
  }

  function travel(bays: number) {
    if (muted || bays <= 0) return;
    const now = performance.now();
    if (now - lastMotion > 300) distance = now - previous >= 500 ? stride - 0.04 : 0;
    lastMotion = now;
    distance += bays;
    if (distance >= stride && now - previous >= 500) {
      distance = 0;
      void step();
    }
  }

  return { prepare, unlock, step, travel, zoom, toggle, stop, muted };
}

export type Player = ReturnType<typeof makePlayer>;
const SoundContext = createContext<{ player: Player; ready: boolean; muted: boolean; toggle: () => void } | null>(null);
export const useSound = () => useContext(SoundContext)!;

export function SoundProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [player] = useState(() => makePlayer(setReady));
  const [muted, setMuted] = useState(player.muted);
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  const prior = useRef(pathname);

  useEffect(() => {
    // Let the sound finish across route changes. Direct visits and browser
    // history navigation must not trigger an opening cue.
    if (prior.current !== pathname && navigation === "PUSH" && pathname.startsWith("/work/")) {
      void player.zoom();
    }
    prior.current = pathname;
  }, [pathname, navigation, player]);

  useEffect(() => {
    player.prepare();
    const activate = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key.startsWith("Arrow") && !document.querySelector("[data-overlay]")) player.unlock();
      } else if (event.target instanceof Element && event.target.closest(".walk")) player.unlock();
    };
    window.addEventListener("pointerdown", activate, true);
    window.addEventListener("keydown", activate, true);
    window.addEventListener("touchend", activate, true);
    return () => {
      window.removeEventListener("pointerdown", activate, true);
      window.removeEventListener("keydown", activate, true);
      window.removeEventListener("touchend", activate, true);
      player.stop();
    };
  }, [player]);
  return <SoundContext.Provider value={{ player, ready, muted, toggle: () => setMuted(player.toggle()) }}>
    {children}
  </SoundContext.Provider>;
}

export function SoundToggle({ compact = false }: { compact?: boolean }) {
  const { ready, muted, toggle } = useSound();
  if (typeof AudioContext === "undefined") return null;
  return <button type="button" className={compact ? "icon" : "sound-toggle micro"} aria-label="Gallery sounds"
    aria-pressed={ready} title={ready ? "Mute gallery sounds" : "Enable gallery sounds"} onClick={toggle}>
    <svg width={compact ? 20 : 17} height={compact ? 20 : 17} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z"/>
      <path d={ready ? "M16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12" : "m16 10 5 5m0-5-5 5"}/>
    </svg>
    {!compact && (ready ? "Sound on" : muted ? "Sound off" : "Enable sound")}
  </button>;
}
