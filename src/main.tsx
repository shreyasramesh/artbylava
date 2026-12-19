import { useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import "@fontsource/oswald/latin-500.css";
import "@fontsource-variable/newsreader";
import "./style.css";
import { Header, SavedContext, Switch } from "./Controls";
import { Gallery } from "./Gallery";
import { SoundProvider } from "./Sound";
import { collections, email, byId } from "./data";
import { Clothesline, List } from "./Collections";
import { Detail, Info, Saved, Missing } from "./Pages";

function Browse({ home = false }: { home?: boolean }) {
  const { id } = useParams();
  const collection = collections.find(c => c.id === id);
  const [params] = useSearchParams();
  const list = params.get("view") === "list";
  if (id && !collection) return <Missing />;
  return <div className={home ? "index" : collection ? "collection" : "collections"}>
    <Switch />
    {list ? <List home={home} collection={collection} /> : home ? <Gallery /> : <Clothesline key={id ?? "all"} collection={collection}/>}
  </div>;
}

function loadSaved(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem("lava-saved") ?? "[]");
    return Array.isArray(stored) ? stored.filter(id => byId.has(id)) : [];
  } catch { return []; }
}

const positions = new Map<string, number>();
function App() {
  const [ids, setIds] = useState(loadSaved);
  const location = useLocation();
  useLayoutEffect(() => {
    const path = location.pathname.split("/");
    const name = path[1] === "work" ? byId.get(path[2])?.title :
      path[1] === "collections" ? collections.find(c => c.id === path[2])?.name ?? "Collections" :
      path[1] === "saved" ? "Saved" : path[1] === "info" ? "Info" : "Lavanya’s gallery";
    document.title = (name || "Artwork") + " — ArtByLava";
    window.scrollTo(0, positions.get(location.key) ?? 0);
    return () => { positions.set(location.key, window.scrollY); };
  }, [location]);
  function toggle(id: string) {
    const next = ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
    setIds(next);
    try { localStorage.setItem("lava-saved", JSON.stringify(next)); } catch { /* in-memory bookmarks still work */ }
  }
  return <SavedContext.Provider value={{ ids, toggle }}>
    <a href="#main" className="skip">Skip to content</a>
    <Header />
    <main id="main">
      <Routes>
        <Route path="/" element={<Browse home/>}/>
        <Route path="/collections" element={<Browse/>}/>
        <Route path="/collections/:id" element={<Browse/>}/>
        <Route path="/work/:id" element={<Detail/>}/>
        <Route path="/info" element={<Info/>}/>
        <Route path="/saved" element={<Saved/>}/>
        <Route path="*" element={<Missing/>}/>
      </Routes>
    </main>
    <footer><p>© ArtByLava {new Date().getFullYear()}</p><Link to="/info">About Lavanya</Link><a href={"mailto:" + email}>{email}</a></footer>
  </SavedContext.Provider>;
}

history.scrollRestoration = "manual";
createRoot(document.getElementById("root")!).render(<BrowserRouter><SoundProvider><App/></SoundProvider></BrowserRouter>);
