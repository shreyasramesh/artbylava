import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { art, collections, collectionPath, cover, email, works, workPath } from "./data";
import type { Work } from "./data";
import { SoundToggle } from "./Sound";

export const SavedContext = createContext<{ ids: string[]; toggle: (id: string) => void }>({ ids: [], toggle: () => {} });

const paths = {
  sun: "M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z",
  moon: "M21 15A10 10 0 0 1 9 3a9.6 9.6 0 1 0 12 12Z",
  save: "M4 2h16v20l-8-5-8 5Z",
  search: "M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Z",
  menu: "M2 8h20M2 16h20",
  close: "M5 5l14 14M5 19 19 5",
  mail: "M2 5h20v14H2zM2 5l10 8L22 5",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"
};
export function Icon({ name, filled = false }: { name: keyof typeof paths; filled?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"}
    stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export function Save({ work }: { work: Work }) {
  const { ids, toggle } = useContext(SavedContext);
  const saved = ids.includes(work.id);
  return <button className="icon" type="button" onClick={() => toggle(work.id)}
    aria-pressed={saved} aria-label={(saved ? "Remove from saved — " : "Save — ") + work.title}>
    <Icon name="save" filled={saved} />
  </button>;
}

export function Switch() {
  const [params, set] = useSearchParams();
  const list = params.get("view") === "list";
  return <div className="view-switch" role="group" aria-label="View">
    <button className="micro" aria-pressed={!list} onClick={() => set({})}>Gallery</button>
    <button className="micro" aria-pressed={list} onClick={() => set({ view: "list" })}>List</button>
  </div>;
}

type Overlay = "search" | "help" | "menu" | null;

function Results({ query, selected }: { query: string; selected: number }) {
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = (s: string) => words.every(word => s.toLowerCase().includes(word));
  const groups = collections.filter(c => matches(c.name));
  const results = works.filter(w => matches([w.title, w.collection.name, w.description, w.alt].join(" ")));
  if (!query.trim()) return <>
    <p className="eyebrow">Browse collections</p>
    <div className="chips">{collections.map((c, i) =>
      <Link key={c.id} to={collectionPath(c)} className={selected === i ? "chosen" : ""}>{c.name}</Link>
    )}</div>
  </>;
  return <>
    {!!groups.length && <p className="eyebrow">Collections</p>}
    {groups.map((c,i) => <Link className={"result " + (selected === i ? "chosen" : "")} key={c.id} to={collectionPath(c)}>
      <img src={cover(c)} alt="" /><span>{c.name}<small>Collection · {c.works.length} {c.works.length === 1 ? "piece" : "pieces"}</small></span>
    </Link>)}
    {!!results.length && <p className="eyebrow">Artworks</p>}
    {results.map((w,i) => <Link className={"result " + (selected === i + groups.length ? "chosen" : "")} key={w.id} to={workPath(w)}>
      <img src={art(w, "small")} alt="" /><span>{w.title}<small>{w.collection.name}</small></span>
    </Link>)}
    {!groups.length && !results.length && <p role="status">No matching artwork or collections.</p>}
  </>;
}

export function Header() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const { ids } = useContext(SavedContext);
  const location = useLocation();
  const searching = overlay === "search";
  const menu = overlay === "menu";

  function close() {
    setOverlay(null);
    setQuery("");
    setSelected(-1);
    input.current?.blur();
  }
  useEffect(close, [location]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOverlay("search");
      }
      if (e.key === "Escape" && overlay) {
        e.preventDefault();
        close();
      }
    };
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    if (searching) input.current?.focus();
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [overlay, searching]);

  function selectResult(e: React.KeyboardEvent) {
    if (!searching || !results.current) return;
    const links = results.current.querySelectorAll("a");
    if (e.key === "Enter") links[Math.max(selected, 0)]?.click();
    if (links.length && ["ArrowUp","ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (selected + 1) % links.length : selected <= 0 ? links.length - 1 : selected - 1;
      setSelected(next);
      links[next].scrollIntoView({ block: "nearest" });
    }
  }

  function theme() {
    document.documentElement.dataset.theme = dark ? "light" : "dark";
    setDark(!dark);
    try { localStorage.setItem("lava-theme", document.documentElement.dataset.theme); } catch { /* private browsing */ }
  }
  const links = <>
    <Link to="/">Index</Link>
    <Link to="/collections">Collections</Link>
    <Link to="/info">Info</Link>
    <a href={"mailto:" + email}>Contact</a>
    <button onClick={() => overlay === "help" ? close() : setOverlay("help")} aria-expanded={overlay === "help"}>Help</button>
  </>;
  return <header className={"topbar" + (menu ? " menu-open" : "") + (searching ? " searching" : "")}
    ref={header} data-overlay={overlay || undefined}>
    <Link className="logo" to="/" aria-label="ArtByLava — home"><img src="/lava.svg" alt="ArtByLava" /></Link>
    <nav className="wide-links" aria-label="Main">{links}</nav>
    <div className="actions">
      <button className="icon mobile-only" aria-label="Search" onClick={() => setOverlay("search")}><Icon name="search" /></button>
      <div className="search-box" role="search">
        <Icon name="search" />
        <input ref={input} type="text" aria-label="Search artwork and collections" placeholder="Search" value={query}
          onFocus={() => setOverlay("search")} onKeyDown={selectResult}
          onChange={e => { setQuery(e.target.value); setSelected(e.target.value.trim() ? 0 : -1); if (results.current) results.current.scrollTop = 0; }}/>
        {searching ? <button aria-label="Close search" className="icon" onClick={close}><Icon name="close"/></button> : <kbd>⌘K</kbd>}
      </div>
      {(location.pathname !== "/" || new URLSearchParams(location.search).get("view") === "list") && <SoundToggle compact />}
      <button className="icon" aria-label={"Switch to " + (dark ? "light" : "dark") + " mode"} onClick={theme}><Icon name={dark ? "moon" : "sun"} /></button>
      <Link className="saved-link" to="/saved" aria-label={"Saved works (" + ids.length + ")"}><Icon name="save" filled={!!ids.length} /><span>({ids.length})</span></Link>
      <button className="icon mobile-only" onClick={() => menu ? close() : setOverlay("menu")} aria-expanded={menu} aria-label={menu ? "Close menu" : "Open menu"}>
        <Icon name={menu ? "close" : "menu"}/>
      </button>
    </div>
    {menu && <nav className="mobile-nav" aria-label="Main">{links}
      <Link className="mobile-saved" to="/saved"><Icon name="save" /> Saved</Link>
    </nav>}
    {searching && <div ref={results} className="popover search-panel"><Results query={query} selected={selected} /></div>}
    {overlay === "help" && <div className="popover help-panel">
      <button className="icon dismiss" aria-label="Close help" onClick={close}><Icon name="close"/></button>
      <p className="eyebrow">Need help?</p><a href={"mailto:" + email}>{email}</a>
      <dl>
        <dt>Walk through the gallery</dt><dd>
          <span className="steering-help">Move toward a side arrow to walk. Return to the center to stop. </span>
          <span className="step-help">Click a side arrow for one step. </span>
          Scroll, drag or swipe to walk. The bottom arrows skip between collections.
        </dd>
        <dt>Look closer</dt><dd>Select a painting to move closer. Select it again to see the full work, or select the wall to step back.</dd>
        <dt>Find and save work</dt><dd>Press ⌘K or Ctrl K to search. Bookmarks stay in this browser.</dd>
      </dl>
    </div>}
  </header>;
}
