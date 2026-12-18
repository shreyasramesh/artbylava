# ArtByLava

Lavanya’s portfolio is a Vite, React and TypeScript site. It serves all artwork and fonts locally. Browsing, search, bookmarks and theme switching run entirely in the browser.

## Development

Use Node 24 or newer and Chrome for the browser tests.

```sh
npm ci
npm run dev
```

Build and test a production preview with these commands.

```sh
npm run build
npm test
```

To run the same checks against a deployment, set `TEST_ORIGIN` to its public URL.

## Artwork

[The original portfolio](https://artbylava.myportfolio.com/) supplies the art, collection names and captions. Each entry in [the catalog](src/catalog.json) links to its source collection. The gallery opens on Gouache. The list follows the original portfolio order.

For a new piece, add its stable ID, full image dimensions and accessible description to the collection. Titles and descriptions are optional. Untitled works use the collection name and a sequence number. Save the WebP files in [public/art](public/art) using the following names.

| File | Use | Longest edge |
| --- | --- | --- |
| `<id>.webp` | Detail and close-up | Up to 2400 px |
| `<id>-preview.webp` | Gallery and lists | Up to 720 px |
| `<id>-small.webp` | Search | Up to 160 px |

The gallery, covers, search and saved works all use the extracted art. [data.ts](src/data.ts) selects a representative work per collection. The moon and two miniatures use transparent cutouts from Materialist’s BiRefNet segmentation step. Flat art was aligned to its painted edges using four-point perspective correction, with signed paper margins preserved. The original photographs are available through the source links and the initial Git revision.

The front page projects wall and painting positions with [projection.ts](src/projection.ts). The collection view animates the hanging sheets separately. Both support keyboard navigation and the system reduced-motion preference.

## Deployment

The Vercel project uses Vite’s `dist` output. [vercel.json](vercel.json) routes direct visits to the app and configures image caching. There are no API keys, payment integrations or server-side accounts. Contact links use the email in [data.ts](src/data.ts). Bookmarks and the theme preference stay in local storage.
