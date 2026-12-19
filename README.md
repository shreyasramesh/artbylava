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

Gouache 02–07, San Francisco in Watercolor 03 and Whimsical Minis 05 have localized glare corrections. Generative retouches guided lighting adjustments on the original photographs and supplied some detail in the strongest reflections. The extracted photographs before retouching are in commit `a0e0b3f`. When replacing images, update the cache version in `art()` in [data.ts](src/data.ts).

The front page projects wall and painting positions with [projection.ts](src/projection.ts). Move the mouse toward a side arrow to walk faster and back to the center to stop. Clicking a side arrow or pressing the left or right key moves one step. The lower arrows change collections. Touch devices use swipes. Reduced motion disables hover steering and keeps single steps available.

## Lighting and audio

In dark mode, [LitArt](src/PictureLight.tsx) adds a brass picture light and a soft wash masked to the image. The lighting moves in the same plane as each work. The full-screen viewer always displays the original image without lighting effects.

The gallery plays six individual heel strikes from [Vrymaa’s recording of footsteps in a tiled lobby](https://freesound.org/people/Vrymaa/sounds/753288/) ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). The clips were trimmed, equalized, level matched and given a short room reverb. [footsteps.wav](public/footsteps.wav) contains six consecutive 0.75-second mono clips at 24 kHz.

[Sound.tsx](src/Sound.tsx) varies the playback speed, gain and stereo position. One button step plays one clip. Continuous walking uses distance traveled, with a limit of two footfalls per second. The original stereo cue in [zoom.wav](public/zoom.wav) combines a filtered air sweep with soft, layered tones. It plays when approaching, opening or enlarging an artwork. Browsers may require a click, tap or keypress to start audio. The shared sound control remembers mute in local storage.

## Deployment

The Vercel project uses Vite’s `dist` output. [vercel.json](vercel.json) routes direct visits to the app and configures image caching. There are no API keys, payment integrations or server-side accounts. Contact links use the email in [data.ts](src/data.ts). Bookmarks and the theme preference stay in local storage.
