import { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { art, byId, collectionPath, email, mod, number, works, workPath } from "./data";
import type { Work } from "./data";
import { Icon, Save, SavedContext } from "./Controls";
import { useKeys } from "./motion";
import { LitArt } from "./PictureLight";
import { useSound } from "./Sound";
import "./pages.css";

function Lightbox({ work, dismiss }: { work: Work; dismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [enlarged, setEnlarged] = useState(false);
  const { player } = useSound();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="lightbox" aria-label={work.title} onClose={dismiss}
    onClick={e => { if (e.target === ref.current) ref.current.close(); }}>
    <button className="round" onClick={() => ref.current?.close()} aria-label="Close image"><Icon name="close"/></button>
    <button className={"zoom-image" + (enlarged ? " enlarged" : "")} onClick={() => {
      if (!enlarged) void player.zoom();
      setEnlarged(!enlarged);
    }}
      aria-label={enlarged ? "Zoom out" : "Zoom in"}>
      <img alt={work.alt} src={art(work, "full")} />
    </button>
  </dialog>;
}

export function Detail() {
  const { id } = useParams();
  const work = byId.get(id ?? "");
  const [show, setShow] = useState(false);
  const { player } = useSound();
  function openImage() {
    void player.zoom();
    setShow(true);
  }
  const navigate = useNavigate();
  const index = works.findIndex(item => item.id === id);
  const prev = works[mod(index - 1, works.length)];
  const next = works[mod(index + 1, works.length)];
  useKeys(key => {
    if (key === "ArrowRight") navigate(workPath(next));
    if (key === "ArrowLeft") navigate(workPath(prev));
    if (key === "Escape" && work) navigate(collectionPath(work.collection));
  });
  if (!work) return <Missing />;
  const collection = work.collection;
  const local = collection.works.findIndex(w => w.id === work.id);
  const inquiry = "mailto:" + email + "?subject=" + encodeURIComponent("ArtByLava — " + work.title)
    + "&body=" + encodeURIComponent("Hi Lavanya,\n\nI’m interested in this work from " + collection.name + ".\n" + window.location.href + "\n\n");
  return <article className="detail" key={id}>
    <figure>
      <button className="hero-art" onClick={openImage} aria-label="View full image">
        <LitArt src={art(work, "full")} alt={work.alt} width={work.width} height={work.height}/>
      </button>
      <figcaption>
        <span>{local + 1}/{collection.works.length}</span>
        <button className="expand" onClick={openImage}><Icon name="expand"/> View full image</button>
        <Save work={work} />
      </figcaption>
    </figure>
    <section>
      <Link className="back" to={collectionPath(collection)}>← Collection</Link>
      <h1><Link to={collectionPath(collection)}>{collection.name}</Link></h1>
      <h2>{work.title}</h2>
      {work.description && <p className="description">{work.description}</p>}
      <a className="contact" href={inquiry}><Icon name="mail" /> Contact Lavanya</a>
      <nav className="between" aria-label="Other artworks">
        <Link to={workPath(prev)}><span className="micro">← Previous</span>{prev.title}</Link>
        <Link to={workPath(next)}><span className="micro">Next →</span>{next.title}</Link>
      </nav>
    </section>
    {show && <Lightbox work={work} dismiss={() => setShow(false)} />}
  </article>;
}

export function Saved() {
  const { ids } = useContext(SavedContext);
  return <article className="saved-page">
    <h1>Saved</h1>
    <p className="micro">{ids.length ? number(ids.length) + (ids.length === 1 ? " work" : " works") + " saved in this browser" : "Nothing saved yet"}</p>
    {!ids.length ? <p className="empty">Select the bookmark on an artwork to keep it here. <Link to="/?view=list">Browse works →</Link></p> :
      <div className="saved-grid">{ids.map(id => {
        const work = byId.get(id)!;
        return <section key={id}>
          <Link to={workPath(work)}>
            <span className="saved-picture">
              <LitArt src={art(work)} alt={work.alt} width={work.width} height={work.height}/>
            </span>
            <h2>{work.title}</h2>
            <p className="micro">{work.collection.name}</p>
          </Link>
          <Save work={work}/>
        </section>;
      })}</div>}
  </article>;
}

export function Info() {
  return <article className="info">
    <h1><span>Art by</span>
      <Link to={workPath(works[0])} aria-label={works[0].title}><img src={art(works[0],"full")} alt={works[0].alt}/></Link>
      <span>Lavanya</span>
    </h1>
    <div className="bio">
      <p>Hi, I’m Lavanya — welcome! I work in software by profession and make art as my creative escape — happily open to uncommissioned work for good causes.</p>
      <p>I work in mixed media—acrylic, watercolor, and gouache—drawing inspiration from nature and God’s creations, often turning them into dreamy little versions of reality.</p>
      <a className="contact" href={"mailto:" + email}><Icon name="mail"/> {email}</a>
      <Link className="micro" to="/collections">Browse collections →</Link>
    </div>
  </article>;
}

export function Missing() {
  return <article className="saved-page"><h1>Page not found</h1><Link to="/">← Back to the gallery</Link></article>;
}
