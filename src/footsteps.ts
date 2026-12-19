import { useEffect, useState } from "react";

const preference = "lava-footsteps";
const sampleLength = 0.75; // Six individually recorded steps in one mono WAV.
const stride = 0.7; // Gallery bays
function isMuted() {
  try { return localStorage.getItem(preference) === "off"; } catch { return false; }
}

function makePlayer(setReady: (ready: boolean) => void) {
  let context: AudioContext | undefined;
  let recording: Promise<ArrayBuffer> | undefined;
  let decoded: Promise<AudioBuffer> | undefined;
  let muted = isMuted();
  let previous = -Infinity, lastMotion = -Infinity, distance = 0, foot = 0;

  function prepare() {
    if (!muted && !recording && typeof AudioContext !== "undefined") {
      recording = fetch("/footsteps.wav").then(response => {
        if (!response.ok) throw new Error("Footsteps unavailable");
        return response.arrayBuffer();
      });
      recording.catch(() => { recording = undefined; });
    }
  }

  // Resume during the gesture itself, even if the recording is still loading.
  function unlock() {
    if (muted || typeof AudioContext === "undefined") return;
    if (context?.state === "running" && decoded) return;
    try {
      prepare();
      const ctx = context ??= new AudioContext();
      if (ctx.state !== "running") void ctx.resume().catch(() => setReady(false));
      ctx.onstatechange = () => setReady(ctx.state === "running");
      setReady(ctx.state === "running");
      if (!decoded) {
        decoded = recording!.then(bytes => ctx.decodeAudioData(bytes.slice(0)));
        decoded.catch(() => {
          if (ctx === context) { stop(); recording = undefined; setReady(false); }
        });
      }
    } catch { setReady(false); }
  }

  function stop() {
    previous = lastMotion = -Infinity;
    distance = 0;
    if (context) {
      context.onstatechange = null;
      void context.close().catch(() => {});
      context = decoded = undefined;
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
    return document.hidden || !document.hasFocus() || document.querySelector("[data-overlay]");
  }

  async function step() {
    const now = performance.now();
    if (muted || now - previous < 180 || inactive()) return;
    if (!context && navigator.userActivation?.hasBeenActive) unlock();
    const ctx = context;
    if (!ctx || !decoded) return;
    previous = now;
    distance = 0;
    const buffer = await decoded.catch(() => null);
    // Don't replay old movements when a slow download or a blocked tab resumes.
    if (!buffer || ctx !== context || ctx.state !== "running" || inactive() ||
        previous !== now || performance.now() - now > 250) return;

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

  // Measure actual gallery travel, independent of frame rate or input device.
  function travel(bays: number) {
    if (muted || bays <= 0) return;
    const now = performance.now();
    // Only the first footfall of a new walk needs a short lead-in.
    if (now - lastMotion > 300) distance = now - previous >= 500 ? stride - 0.04 : 0;
    lastMotion = now;
    distance += bays;
    if (distance >= stride && now - previous >= 500) {
      distance = 0;
      void step();
    }
  }

  return { prepare, unlock, step, travel, toggle, stop, muted };
}

export function useFootsteps() {
  const [ready, setReady] = useState(false);
  const [player] = useState(() => makePlayer(setReady));
  const [muted, setMuted] = useState(player.muted);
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
  return { player, ready, muted, toggle: () => setMuted(player.toggle()) };
}
