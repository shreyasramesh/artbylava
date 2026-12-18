import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { art, byId, collections, collectionPath, mod, workPath } from "./data";
import type { Collection, Work } from "./data";
import { reducedMotion, useKeys, usePan, useSize } from "./motion";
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

function useTour() {
  const [quiet, setQuiet] = useState(reducedMotion);
  const [arriving, setArriving] = useState(firstVisit && !quiet);
  const motion = useRef({
    angle: lastAngle, target: lastAngle, start: firstVisit && !quiet ? performance.now() : null,
    x: 0, y: 0, pose: arriving ? stroll(lastAngle - 5, 0, 0, 0, true) : stroll(lastAngle)
  });
  const [focus, setFocus] = useState<Focus | null>(null);
  const [frame, setFrame] = useState(() => ({ angle: lastAngle, pose: stroll(lastAngle) }));
  const [revision, refresh] = useState(0);
  useEffect(() => {
    firstVisit = false;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setQuiet(media.matches);
    media.addEventListener("change", change);
    return () => { media.removeEventListener("change", change); lastAngle = motion.current.target; };
  }, []);

  useLayoutEffect(() => {
    const m = motion.current;
    let request = 0;
    let prior = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(1/30, (now - prior)/1000));
      prior = now;
      const t = m.start === null || quiet ? 1 : Math.min(1, (now - m.start)/5000);
      if (t < 1) {
        m.angle = m.target - 5 * (1-t) ** 3;
      } else {
        m.start = null;
        if (!quiet && !focus) m.target += dt * 0.0075;
        m.angle += (m.target - m.angle) * (quiet ? 1 : 1 - Math.exp(-2.45 * dt));
      }
      if (arriving && t >= 0.8) setArriving(false);
      const pose = focus ? closeUp(focus) : quiet ? stroll(m.angle) : stroll(m.angle, m.x, m.y, now / 1000);
      m.pose = quiet ? pose : blend(m.pose, pose, 1 - Math.exp(-(1 + 1.9*t*t) * dt));
      setFrame({ angle: m.angle, pose: m.pose });
      if (!quiet) request = requestAnimationFrame(tick);
    };
    tick(prior);
    return () => cancelAnimationFrame(request);
  }, [quiet, focus, revision, arriving]);

  function move(delta: number) {
    const m = motion.current;
    if (m.start !== null) {
      m.start = null;
      m.target = m.angle;
      setArriving(false);
    }
    m.target += delta;
    setFocus(null);
    if (quiet) refresh(n => n + 1);
  }
  function jump(dir: number) {
    const m = motion.current;
    const index = collections.indexOf(nearest(m.target));
    const destination = stops[mod(index + dir, stops.length)] * spacing - 0.2;
    const circumference = bays.length * spacing;
    const delta = dir * mod((destination - m.target) * dir, circumference);
    m.start = null;
    move(delta);
  }
  return { frame, focus, setFocus, arriving, motion, move, jump };
}

export function Gallery() {
  const navigate = useNavigate();
  const { width, height } = useSize();
  const { frame, focus, setFocus, arriving, motion, move, jump } = useTour();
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
    if (motion.current.start !== null) move(0);
    setFocus({ step, inner, plaque: !item.work });
    setTip(item.work ? "Open artwork" : "Open collection");
  }

  useKeys(key => {
    if (key === "Escape") { setFocus(null); setTip(""); }
    if (key === "ArrowLeft") move(-2 * spacing);
    if (["ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) move(2 * spacing);
    if (key === "Enter") activate(focus?.step ?? Math.round(frame.angle / spacing + 4), !!focus?.inner);
  });
  const pan = usePan(
    (delta, wheel) => { setTip(""); move(delta * (wheel ? 0.0009 : 0.0022)); },
    speed => { if (speed) move(0.0022 * 220 * Math.max(-3, Math.min(3, speed))); },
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
    <div className="walk" {...pan} onClick={() => { setFocus(null); setTip(""); }}
      onMouseMove={e => {
        if (cursor.current) cursor.current.style.transform = "translate(" + (e.clientX + 16) + "px," + (e.clientY + 16) + "px)";
        if (!matchMedia("(hover: hover)").matches) return;
        motion.current.x = 2 * e.clientX / width - 1;
        motion.current.y = 1 - 2 * e.clientY / height;
        const hint = (e.target as HTMLElement).closest(".painting")?.getAttribute("aria-label");
        if (!e.buttons && hint) setTip(hint.split(" — ")[0]);
      }}
      onMouseLeave={() => { motion.current.x = motion.current.y = 0; setTip(""); }}>
      <svg className="floor" width={width} height={height} aria-hidden="true"><path d={scene.floor} fillRule="evenodd"/></svg>
      {wall(false)}
      {wall(true)}
      <span ref={cursor} className="tip micro" hidden={!tip} aria-hidden="true">{tip}</span>
    </div>
    <div className="gallery-caption" aria-live="polite">
      <p className="micro">You are walking past</p>
      <h1 key={collection.id}>{collection.name}</h1>
      <Link to={collectionPath(collection)} className="enter">Enter the collection →</Link>
    </div>
    <div className="gallery-arrows">
      <button className="round" aria-label="Previous collection" onClick={() => jump(-1)}>←</button>
      <button className="round" aria-label="Next collection" onClick={() => jump(1)}>→</button>
    </div>
    <p className="walk-hint micro">
      {focus ? <>
        <span className="desktop">Click the {focus.plaque ? "card" : "painting"} to open it</span><span className="touch">Tap the {focus.plaque ? "card" : "painting"} to open it</span>
        <span className="desktop">Esc or click away to step back</span><span className="touch">Tap away to step back</span>
      </> : <>
        <span className="desktop">Scroll or drag to walk round</span><span className="touch">Swipe to walk round</span>
        <span className="desktop">Click a painting to look closer</span><span className="touch">Tap a painting to look closer</span>
      </>}
    </p>
    <nav className="sr-only" aria-label="Gallery collections">
      {collections.map(c => <Link to={collectionPath(c)} key={c.id}>{c.name}</Link>)}
    </nav>
  </div>;
}
