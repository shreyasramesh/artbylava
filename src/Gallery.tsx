import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { art, byId, collections, collectionPath, mod, workPath } from "./data";
import type { Collection, Work } from "./data";
import { reducedMotion, useKeys, usePan, useSize } from "./motion";
import { useFootsteps } from "./footsteps";
import { blend, camera, closeUp, spacing, stroll, units } from "./projection";
import type { Focus } from "./projection";
import "./gallery.css";

type Panel = { collection: Collection; work?: Work; width: number; height: number };
function painting(collection: Collection, index: number, inner: boolean): Panel {
  const work = byId.get(collection.works[index].id)!;
  const ratio = work.width / work.height;
  const height = Math.min(inner ? 1.305 : 1.45, 2.35 / ratio);
  return { work, collection, width: ratio * height, height };
}

// Every section starts with a wall card. Its first five pieces hang on the
// long outer curve, with the rest opposite them on the shorter inner arc.
const bays = collections.flatMap(collection => {
  const outer: Panel[] = [{ collection, width: 1.15, height: 1.44 }];
  collection.works.slice(0,5).forEach((_,i) => outer.push(painting(collection, i, false)));
  return outer.map((item,i) => ({
    outer: item,
    inner: i % 2 === 0 && collection.works[5+i/2] ? painting(collection, 5+i/2, true) : null
  }));
});
const stops = collections.map(c => bays.findIndex(b => b.outer.collection === c));
const at = (step: number) => bays[mod(step, bays.length)];
const nearest = (angle: number) => at(Math.round((angle + 0.25) / spacing)).outer.collection;
const offsets = Array.from({length: 17}, (_,i) => i - 4);
let lastAngle = stops[2] * spacing - 0.2;
let firstVisit = true;

const Painting = memo(function Painting({ item, close }: { item: Panel; close: boolean }) {
  const { work, collection } = item;
  if (!work) return <span className="placard">
    {collection.name}<small>{collection.works.length} {collection.works.length === 1 ? "work" : "works"}</small>
  </span>;
  return <>
    <img src={art(work, close ? "full" : "preview")} alt={work.alt} draggable="false" />
    <span className="label">Lavanya<i>{work.title}</i><small>{collection.name}</small></span>
  </>;
});

function useTour(sound: ReturnType<typeof useFootsteps>["player"]) {
  const [quiet, setQuiet] = useState(reducedMotion);
  const [arriving, setArriving] = useState(firstVisit && !quiet);
  const motion = useRef({
    angle: lastAngle, target: lastAngle, start: firstVisit && !quiet ? performance.now() : null,
    steering: 0, panning: false, braking: false, idle: false, pose: arriving ? stroll(lastAngle - 5, true) : stroll(lastAngle)
  });
  const [focus, setFocus] = useState<Focus | null>(null);
  const [frame, setFrame] = useState(() => ({ angle: lastAngle, pose: stroll(lastAngle) }));
  const [revision, refresh] = useState(0);
  const [direction, setDirection] = useState(0);
  function steer(speed: number) {
    const m = motion.current;
    if (m.steering === speed) return;
    // The controls fade in during the last second of the entrance.
    // Hand control over as soon as the visitor starts steering.
    if (speed) m.start = null;
    m.panning = false;
    m.braking = !speed;
    m.steering = speed;
    setDirection(Math.sign(speed));
  }
  useEffect(() => {
    firstVisit = false;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => steer(0);
    const change = () => { stop(); setQuiet(media.matches); };
    media.addEventListener("change", change);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      media.removeEventListener("change", change);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
      lastAngle = motion.current.target;
    };
  }, []);

  useLayoutEffect(() => {
    const m = motion.current;
    let request = 0;
    let prior = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(1/30, (now - prior)/1000));
      prior = now;
      const t = m.start === null || quiet ? 1 : Math.min(1, (now - m.start)/5000);
      const before = m.angle;
      if (m.steering && (focus || quiet || document.querySelector("[data-overlay]"))) steer(0);
      if (t < 1) {
        m.angle = m.target - 5 * (1-t) ** 3;
      } else if (m.steering) {
        // The outer wall runs counterclockwise. Walking right brings the
        // paintings on the right toward the center. Leave no wheel inertia.
        m.start = null;
        m.angle -= m.steering * spacing * dt;
        m.target = m.angle;
      } else {
        m.start = null;
        m.angle += (m.target - m.angle) * (quiet ? 1 : 1 - Math.exp(-2.45 * dt));
      }
      if (!focus && (m.steering || m.panning)) {
        const distance = Math.abs(m.angle - before) / spacing;
        if (distance > 0.08 * dt) sound.travel(distance);
      }
      if (arriving && t >= 0.8) setArriving(false);
      const pose = focus ? closeUp(focus) : stroll(m.angle);
      const speed = m.braking ? 26 : m.steering ? 14 : 1 + 1.9*t*t;
      m.idle = quiet || (!m.steering && t === 1 && Math.abs(m.target - m.angle) < .00001 &&
        pose.eye.every((n,i) => Math.abs(n - m.pose.eye[i]) < .0001 && Math.abs(pose.aim[i] - m.pose.aim[i]) < .0001));
      m.pose = m.idle ? pose : blend(m.pose, pose, 1 - Math.exp(-speed * dt));
      setFrame({ angle: m.angle, pose: m.pose });
      if (!m.idle) request = requestAnimationFrame(tick);
    };
    tick(prior);
    return () => cancelAnimationFrame(request);
  }, [quiet, focus, revision, arriving, direction, sound]);

  function move(delta: number, input: "step" | "pan" | "skip" = "step") {
    const m = motion.current;
    steer(0);
    m.panning = input === "pan";
    if (input === "step" && delta) void sound.step();
    m.braking = false;
    if (m.start !== null) {
      m.start = null;
      m.target = m.angle;
      setArriving(false);
    }
    m.target += delta;
    setFocus(null);
    if (m.idle) refresh(n => n + 1);
  }
  function jump(dir: number) {
    const m = motion.current;
    const index = collections.indexOf(nearest(m.target));
    const destination = stops[mod(index + dir, stops.length)] * spacing - 0.2;
    const circumference = bays.length * spacing;
    const delta = dir * mod((destination - m.target) * dir, circumference);
    m.start = null;
    move(delta, "skip");
  }
  return { frame, focus, setFocus, arriving, move, jump, direction, steer, quiet };
}

export function Gallery() {
  const navigate = useNavigate();
  const { width, height } = useSize();
  const sound = useFootsteps();
  const { frame, focus, setFocus, arriving, move, jump, direction, steer, quiet } = useTour(sound.player);
  const [tip, setTip] = useState("");
  const cursor = useRef<HTMLSpanElement>(null);
  const scene = camera(width, height, frame.pose);
  const collection = focus ? at(focus.step).outer.collection : nearest(frame.angle);
  const center = Math.floor(frame.angle / spacing);

  function activate(step: number, inner: boolean) {
    const item = inner ? at(step).inner : at(step).outer;
    if (!item) return;
    if (focus?.step === step && focus.inner === inner) {
      navigate(item.work ? workPath(item.work) : collectionPath(item.collection));
      return;
    }
    move(0);
    setFocus({ step, inner, plaque: !item.work });
    setTip(item.work ? "Open artwork" : "Open collection");
  }

  useKeys(key => {
    if (key === "Escape") { steer(0); setFocus(null); setTip(""); }
    if (key === "ArrowLeft") move(spacing);
    if (key === "ArrowRight") move(-spacing);
    if (key === "ArrowUp") move(2 * spacing);
    if (key === "ArrowDown") move(-2 * spacing);
    if (key === "Enter") activate(focus?.step ?? Math.round(frame.angle / spacing + 4), !!focus?.inner);
  });
  const pan = usePan(
    (delta, wheel) => { setTip(""); move(delta * (wheel ? 0.0009 : 0.0022), "pan"); },
    speed => { if (speed) move(0.0022 * 220 * Math.max(-3, Math.min(3, speed)), "pan"); },
    true
  );

  function wall(inner: boolean) {
    const path = inner ? scene.inner : scene.outer;
    if (!path) return null;
    return <div className={inner ? "wall inner" : "wall"} style={{opacity: inner ? scene.innerOpacity : 1}}>
      <svg width={width} height={height} aria-hidden="true"><path d={path} /></svg>
      {offsets.map(offset => {
        const step = center + offset;
        const item = inner ? at(step).inner : at(step).outer;
        if (!item) return null;
        const focused = step === focus?.step && inner === focus.inner;
        const style = scene.panel(step, inner, item.width, !item.work);
        if (!style) return null;
        const hint = focused ? (item.work ? "Open artwork" : "Open collection") : "Look closer";
        return <button key={step} type="button" className="painting" tabIndex={-1}
          style={{ ...style, width: item.width * units, height: item.height * units }}
          aria-label={hint + " — " + (item.work?.title ?? item.collection.name)}
          onPointerEnter={e => { if (e.pointerType === "mouse" && !e.buttons) setTip(hint); }}
          onPointerLeave={() => setTip("")}
          onClick={e => { e.stopPropagation(); activate(step, inner); }}>
          <Painting item={item} close={focused} />
        </button>;
      })}
    </div>;
  }

  return <div className={"gallery fullscreen" + (arriving ? " arriving" : "") + (focus ? " looking" : "")} aria-label="Art gallery">
    <div className="walk" data-direction={direction} {...pan} onClick={() => { setFocus(null); setTip(""); }}
      onPointerDownCapture={() => { steer(0); setTip(""); }}
      onMouseMove={e => {
        if (e.buttons || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        const x = e.clientX / width, y = e.clientY / height;
        const edge = 1 - Math.min(x, 1-x) / 0.17;
        const walking = !quiet && !focus && !arriving && edge > 0 && y > .16 && y < .78
          && !document.querySelector("[data-overlay]");
        steer(walking ? Math.sign(x-.5) * (.35 + 1.45 * edge) : 0);
        if (cursor.current) cursor.current.style.transform = "translate(" + Math.min(e.clientX + 16, width-165) + "px," + (e.clientY + 16) + "px)";
        const hint = (e.target as HTMLElement).closest(".painting")?.getAttribute("aria-label");
        setTip(hint ? hint.split(" — ")[0] : "");
      }}
      onMouseLeave={() => { steer(0); setTip(""); }}>
      <svg className="floor" width={width} height={height} aria-hidden="true"><path d={scene.floor} fillRule="evenodd"/></svg>
      {wall(false)}
      {wall(true)}
      {!focus && !arriving && [-1, 1].map(side =>
        <button key={side} className={"round steer " + (side < 0 ? "left" : "right")}
          aria-label={side < 0 ? "Walk left" : "Walk right"}
          data-active={direction === side}
          onClick={e => { e.stopPropagation(); move(-side * spacing); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18m-8-8 8 8-8 8"/></svg>
        </button>
      )}
      <span ref={cursor} className="tip micro" hidden={!tip || !!direction} aria-hidden="true">{tip}</span>
    </div>
    {typeof AudioContext !== "undefined" && !arriving &&
      <button type="button" className="sound-toggle micro" aria-label="Footstep sounds"
        aria-pressed={sound.ready} title={sound.ready ? "Mute footsteps" : "Enable footsteps"}
        onClick={sound.toggle}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z"/>
          <path d={sound.ready ? "M16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12" : "m16 10 5 5m0-5-5 5"}/>
        </svg>
        {sound.ready ? "Sound on" : sound.muted ? "Sound off" : "Enable sound"}
      </button>}
    <div className="gallery-caption" aria-live="polite">
      <p className="micro">You are walking past</p>
      <h1 key={collection.id}>{collection.name}</h1>
      <Link to={collectionPath(collection)} className="enter">Enter the collection →</Link>
    </div>
    <div className="gallery-arrows">
      <button className="round" aria-label="Previous collection" title="Previous collection" onClick={() => jump(-1)}>←</button>
      <button className="round" aria-label="Next collection" title="Next collection" onClick={() => jump(1)}>→</button>
    </div>
    <p className="walk-hint micro">
      {focus ? <>
        <span className="desktop">Click the {focus.plaque ? "card" : "painting"} to open it</span><span className="touch">Tap the {focus.plaque ? "card" : "painting"} to open it</span>
        <span className="desktop">Esc or click away to step back</span><span className="touch">Tap away to step back</span>
      </> : <>
        <span className="desktop">{quiet ? "Click a side arrow to walk" : direction ? "Move to the center to stop" : "Move to either edge to walk"}</span><span className="touch">Swipe to walk round</span>
        <span className="desktop">Click a painting to look closer</span><span className="touch">Tap a painting to look closer</span>
      </>}
    </p>
    <nav className="sr-only" aria-label="Gallery collections">
      {collections.map(c => <Link to={collectionPath(c)} key={c.id}>{c.name}</Link>)}
    </nav>
  </div>;
}
