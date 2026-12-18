import { memo, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { art, byId, collections, collectionPath, mod, workPath } from "./data";
import type { Collection, Work } from "./data";
import { reducedMotion, useEase, useKeys, usePan, useSize } from "./motion";
import { camera, units } from "./projection";
import type { Focus } from "./projection";
import "./gallery.css";

type Panel = { collection: Collection; work?: Work; width: number; height: number };
const panels = collections.flatMap((collection): Panel[] => [
  ...collection.works.map(item => {
    const aspect = item.width / item.height;
    const height = Math.min(0.129, 0.17 / aspect);
    return { collection, work: byId.get(item.id), width: height * aspect, height };
  }),
  { collection, width: 0.074, height: 0.115 }
]);
const stops = collections.map(collection =>
  panels.findIndex(p => p.collection === collection) + Math.min(2, collection.works.length - 1)
);
const range = Array.from({ length: 15 }, (_, i) => i - 6);
// Stagger the two walls so the same piece never faces itself.
const innerOffset = 8;
const at = (step: number, inner = false) => panels[mod(step + (inner ? innerOffset : 0), panels.length)];
let lastStep = stops[2];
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

export function Gallery() {
  const navigate = useNavigate();
  const { width, height } = useSize();
  const [target, setTarget] = useState(lastStep);
  const [selected, setSelected] = useState<Focus | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [tip, setTip] = useState("");
  const cursor = useRef<HTMLSpanElement>(null);
  const [initial] = useState(() => firstVisit && !reducedMotion());
  const intro = useEase(1, 3.25, initial ? 0 : 1);
  useEffect(() => { firstVisit = false; }, []);
  const zoom = useEase(zoomed ? 1 : 0, 7);
  const walk = useEase(zoomed && selected ? selected.step : target, 8.5);
  const position = walk - 6 * (1 - intro);
  const center = Math.round(position);
  const selectedIndex = zoomed && selected ? selected.step : Math.round(walk);
  const collection = at(selectedIndex, zoomed && selected?.inner).collection;
  const scene = camera(width, height, intro, zoom, selected);

  function go(step: number) {
    setZoomed(false);
    setTip("");
    lastStep = step;
    setTarget(step);
  }

  function jump(dir: number) {
    const base = zoomed && selected ? selected.step : Math.round(target);
    const index = collections.indexOf(at(base, zoomed && selected?.inner).collection);
    const next = stops[mod(index + dir, stops.length)];
    const diff = mod((next - base) * dir, panels.length);
    go(base + dir * (diff > panels.length / 2 ? diff - panels.length : diff));
  }

  function activate(step: number, inner: boolean) {
    const item = at(step, inner);
    if (!item.work) return navigate(collectionPath(item.collection));
    if (zoomed && selected?.step === step && selected.inner === inner) return navigate(workPath(item.work));
    setSelected({ step, inner, width: item.width, height: item.height });
    setZoomed(true);
    setTip("Open artwork");
  }

  useKeys(key => {
    if (key === "Escape") go(target);
    if (key === "ArrowRight" || key === "ArrowDown") jump(1);
    if (key === "ArrowLeft" || key === "ArrowUp") jump(-1);
    if (key === "Enter") activate(selectedIndex, zoomed && !!selected?.inner);
  });
  const pan = usePan(
    (delta, wheel) => go(lastStep + (wheel ? delta : -delta) / (wheel ? 380 : Math.min(180, height * 0.16))),
    velocity => go(lastStep - Math.max(-2, Math.min(2, velocity * 0.55)))
  );

  function wall(inner: boolean) {
    const path = scene.wall(inner);
    if (!path) return null;
    return <div className={inner ? "wall inner" : "wall"}>
      <svg width={width} height={height} aria-hidden="true"><path d={path} /></svg>
      {range.map(offset => {
        const step = center + offset;
        const item = at(step, inner);
        const focused = zoomed && step === selected?.step && inner === selected.inner;
        const distance = position - step;
        const style = scene.panel(inner ? distance * 1.28 : distance, inner, item.width);
        if (!style) return null;
        const hint = !item.work ? "Enter collection" : focused ? "Open artwork" : "Look closer";
        return <button key={step} type="button" className="painting" tabIndex={-1}
          style={{ ...style, width: item.width * units, height: item.height * units }}
          aria-label={hint + " — " + (item.work?.title ?? item.collection.name)}
          onPointerEnter={() => setTip(hint)} onPointerLeave={() => setTip("")}
          onClick={e => { e.stopPropagation(); activate(step, inner); }}>
          <Painting item={item} close={focused} />
        </button>;
      })}
    </div>;
  }

  return <div className={"gallery fullscreen" + (initial ? " arriving" : "") + (zoomed ? " looking" : "")} aria-label="Art gallery">
    <div className="walk" {...pan} onClick={() => go(target)}
      onMouseMove={e => {
        if (cursor.current) cursor.current.style.transform = "translate(" + (e.clientX + 16) + "px," + (e.clientY + 16) + "px)";
      }}>
      <div className="floor" style={{ top: scene.horizon }} />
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
      {zoomed ? <>
        <span className="desktop">Click the painting to open it</span><span className="touch">Tap the painting to open it</span>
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
