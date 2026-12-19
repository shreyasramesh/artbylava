import catalog from "./catalog.json" with { type: "json" };

export type Artwork = {
  id: string;
  title?: string;
  description?: string;
  alt: string;
  width: number;
  height: number;
};

export type Collection = {
  id: string;
  name: string;
  source: string;
  description?: string;
  works: Artwork[];
};

export const email = "lava281995@gmail.com";
export const collections: Collection[] = catalog;

export const works = collections.flatMap(collection =>
  collection.works.map((work, index) => ({
    ...work,
    collection,
    title: work.title ?? collection.name + " " + number(index + 1),
    description: work.description ?? collection.description
  }))
);
export type Work = typeof works[number];
export const byId = new Map(works.map(work => [work.id, work]));

export function number(n: number) {
  return String(n).padStart(2, "0");
}

export function art(item: Artwork, size: "small" | "preview" | "full" = "preview") {
  return "/art/" + item.id + (size === "full" ? "" : "-" + size) + ".webp?v=3";
}

export function cover(collection: Collection) {
  return art(coverWork(collection));
}

export function coverWork(collection: Collection) {
  return collection.works[collection.id === "urban-sketching" || collection.id === "san-francisco-in-watercolor" ? 2 : 0];
}

export function collectionPath(collection: Collection) {
  return "/collections/" + collection.id;
}

export function workPath(work: Artwork) {
  return "/work/" + work.id;
}

export const mod = (n: number, length: number) => ((n % length) + length) % length;
