import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { art, byId, collections, collectionPath, cover, coverWork, mod, number, workPath } from "./data";
import type { Collection } from "./data";
import { useEase, useKeys, usePan, useSize } from "./motion";
import { Save } from "./Controls";
import { LitArt } from "./PictureLight";
import "./collections.css";

function count(c: Collection) {
  return c.works.length + (c.works.length === 1 ? " work" : " works");
}

function entries(group?: Collection) {
  if (!group) return collections.map(c => ({
    title: c.name, info: count(c), path: collectionPath(c), image: cover(c),
    ratio: coverWork(c).width / coverWork(c).height, alt: coverWork(c).alt, id: c.id
  }));
  return group.works.map(item => {
    const w = byId.get(item.id)!;
    return { title: w.title, info: group.name, path: workPath(w), image: art(w),
      ratio: w.width / w.height, alt: w.alt, id: w.id };
  });
}

const lastPositions = new Map<string, number>();

export function Clothesline({ collection }: { collection?: Collection }) {
  const items = entries(collection);
  const id = collection?.id ?? "all";
  const n = items.length;
  const navigate = useNavigate();
  const { width, height } = useSize();
  const target = useRef(lastPositions.get(id) || 0);
  const [goal, setGoal] = useState(target.current);
  const pos = useEase(goal, 10);
  const center = Math.round(pos);
  const current = items[mod(center, n)];
  const compact = width <= 760;
  const low = height < 530;
  const baseline = compact && !low ? (collection ? Math.max(218, height * 0.34) : height * 0.205)
    : Math.max(collection ? 140 : 112, height * (collection ? 0.32 : 0.285));
  const dip = Math.min(baseline - 70, height * 0.076);
  const pin = Math.min(24, height * 0.026);
  const side = Math.min(width * 0.77, height * 0.43, height - baseline - (low ? 77 : 135));
  const gap = Math.min(width * (compact ? 0.115 : 0.14), height * 0.11);
  const widths = items.map(item => side * Math.min(1, item.ratio));
  const stepSize = (index: number) => (widths[mod(index, n)] + widths[mod(index + 1, n)]) / 2 + gap;

  function move(next: number) {
    if (n < 2) return;
    target.current = next;
    lastPositions.set(id, Math.round(next));
    setGoal(next);
  }
  function open() {
    navigate(current.path);
  }
  const pan = usePan(
    (delta, wheel) => move(target.current + delta / (wheel ? 192 : 100)),
    () => move(Math.round(target.current))
  );
  useKeys(key => {
    if (key === "ArrowRight" || key === "ArrowDown") move(Math.round(target.current) + 1);
    if (key === "ArrowLeft" || key === "ArrowUp") move(Math.round(target.current) - 1);
    if (key === "Enter") open();
    if (key === "Escape") navigate(collection ? "/collections" : "/");
  });

  // Distance along the cord depends on the widths of both neighbouring sheets.
  const first = Math.floor(pos);
  const offset = (pos - first) * stepSize(first);
  const visible = n === 1 ? 0 : 4;
  let x = width / 2 - offset;
  for (let i = first - visible; i < first; i++) x -= stepSize(i);
  const sheets = [];
  for (let i = first - visible; i <= first + visible; i++) {
    const index = mod(i, n);
    const item = items[index];
    const sheetWidth = widths[index];
    const rel = 2 * x / width - 1;
    const top = baseline - dip * Math.min(1.15, rel * rel);
    const angle = -rel * 2 + Math.max(-9, Math.min(9, (goal - pos) * 7));
    if (x + sheetWidth > 0 && x - sheetWidth < width) {
      sheets.push(<button key={i} className="sheet" aria-label={i === center ? "Open " + item.title : "Show " + item.title}
        tabIndex={i === center ? 0 : -1} onClick={() => i === center ? open() : move(i)}
        style={{ width: sheetWidth, left: x, top, paddingTop: pin,
          transform: "translateX(-50%) rotate(" + angle + "deg)" }}>
        <span className="paper" style={{ animationDelay: -(index * 1.27) + "s" }}>
          <span className="clip" style={{ height: pin }} />
          <LitArt alt={item.alt} src={item.image} draggable="false" style={{ height: sheetWidth / item.ratio }} />
        </span>
      </button>);
    }
    x += stepSize(i);
  }
  return <div className="line-scene fullscreen">
    {collection && <div className="line-heading">
      <Link className="micro" to="/collections">← All collections</Link>
      <h1>{collection.name}</h1>
      <p className="micro">{count(collection)}</p>
    </div>}
    <div className="line-stage" {...pan}>
      <svg width={width} height={height} aria-hidden="true">
        <path d={`M0 ${baseline-dip} Q${width/2} ${baseline+dip} ${width} ${baseline-dip}`} fill="none" stroke="currentColor" strokeWidth=".7" />
      </svg>
      {sheets}
    </div>
    <div className="line-title" aria-live="polite">
      <Link to={current.path} key={current.id}><h2>{current.title}</h2>
        {!collection && <span className="micro">{current.info} — Tap to open</span>}
      </Link>
    </div>
    <div className="line-count micro">
      {n > 1 && <button aria-label="Previous" onClick={() => move(center - 1)}>←</button>}
      {number(mod(center,n)+1)} <i /> {number(n)}
      {n > 1 && <button aria-label="Next" onClick={() => move(center + 1)}>→</button>}
    </div>
    <p className="line-hint micro">{collection ? "Tap the middle sheet to open" : "Drag to run the line"}</p>
    <span className="sway micro"><i style={{ transform: "scaleX(" + Math.min(1,0.16 + Math.abs(goal-pos)) + ")" }} /> Sway</span>
  </div>;
}

export function List({ home, collection }: { home: boolean; collection?: Collection }) {
  const groups = collection ? [collection] : collections;
  return <article className="list">
    {collection && <div className="list-heading">
      <Link to="/collections?view=list">← All collections</Link>
      <h1>{collection.name}</h1>
      {collection.description && <p>{collection.description}</p>}
    </div>}
    {groups.map(group => <section key={group.id}>
      {home && <div className="section-head">
        <h2>{group.name}</h2><span className="micro">{count(group)}</span>
        <Link to={collectionPath(group)} className="micro">All {group.works.length} →</Link>
      </div>}
      {home || collection ? group.works.map(item => {
        const work = byId.get(item.id)!;
        return <div className="row" key={item.id}>
          <Link to={workPath(work)}>
            <span className="row-picture">
              <LitArt alt={work.alt} src={art(work)} width={work.width} height={work.height} loading="lazy"/>
            </span>
            <span>{work.title}{home && <small className="micro">{group.name}</small>}</span>
            <span className="row-go">→</span>
          </Link>
          <Save work={work} />
        </div>;
      }) : <div className="row">
        <Link to={collectionPath(group)}>
          <span className="row-picture cover">
            <LitArt alt="" src={cover(group)} width={coverWork(group).width} height={coverWork(group).height} loading="lazy">
              {group.id === "gouache" && <img alt="" src={art(group.works[1])} loading="lazy"/>}
            </LitArt>
          </span>
          <span>{group.name}<small className="micro">{count(group)}</small></span>
          <span className="row-go">→</span>
        </Link>
      </div>}
    </section>)}
  </article>;
}
