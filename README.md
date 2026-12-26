# Cursed Bangla Plugins

[![Build plugins](https://github.com/CursedXenxz/cursed-bangla-plugins/actions/workflows/build.yml/badge.svg)](https://github.com/CursedXenxz/cursed-bangla-plugins/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Plugins](https://img.shields.io/badge/plugins-12-blue.svg)](#plugins)

Bangla, English & Chinese novel plugins for **Xenxz Novel Reader** and **LNReDo**.
Only the plugins maintained here, nothing else bundled in.

## Supported apps

The plugins are made for these two apps:

- **[Xenxz Novel Reader](https://xznreader.pages.dev)** — a novel reader
  with text-to-speech listening, themes, trackers and plugin support.
  Download the APK from the website. This repository is pre-added in the
  app, so its plugins are ready to install from Browse.
- **[LNReDo](https://github.com/CursedXenxz/lnreader)** — a novel reader
  with Bangla language support, AI translation and extra TTS options.
  Add this repository manually (see below).

## Installation

Add this repository URL in the app:

```
https://raw.githubusercontent.com/CursedXenxz/cursed-bangla-plugins/plugins/.dist/plugins.min.json
```

1. Open the app → **Settings → Repositories**
2. Paste the URL above and add it
3. Go to **Browse**, enable the **Bangla** (বাংলা), **English** and/or
   **Chinese** (中文, 汉语, 漢語) language, and install the plugins you want

> [!NOTE]
> Some plugins are marked NSFW in code. They only appear in Browse when
> the app's **NSFW** toggle is turned on (Settings → Repositories / Browse).

## Plugins

### বাংলা (Bangla)

| | Plugin | Site |
| --- | --- | --- |
| <img src="public/static/src/bn/golpercity/icon.png" width="24" height="24" alt=""> | **Golper City** | https://golpercity.blogspot.com |
| <img src="public/static/src/bn/parabaas/icon.png" width="24" height="24" alt=""> | **Parabaas** | https://www.parabaas.com |
| <img src="public/static/src/bn/ebanglalibrary/icon.png" width="24" height="24" alt=""> | **eBangla Library** | https://www.ebanglalibrary.com |
| <img src="public/static/src/bn/storymirror/icon.png" width="24" height="24" alt=""> | **StoryMirror** | https://storymirror.com |
| <img src="public/static/src/bn/chotigolpo/icon.png" width="24" height="24" alt=""> | **Choti Golpo** | https://chotigolpo.net |
| <img src="public/static/src/bn/bdsexstory/icon.png" width="24" height="24" alt=""> | **BD Sex Story** | https://bdsexstory.online |
| <img src="public/static/src/bn/banglachotikahinii/icon.png" width="24" height="24" alt=""> | **Bangla Choti Kahini** | https://www.banglachotikahinii.com |

### English

| | Plugin | Site |
| --- | --- | --- |
| <img src="public/static/src/en/wtrlab/icon.png" width="24" height="24" alt=""> | **WTR-LAB** | https://wtr-lab.com |
| <img src="public/static/src/en/freewebnovel/icon.png" width="24" height="24" alt=""> | **Free Web Novel** | https://freewebnovel.com |
| <img src="public/static/src/en/lotmreader/icon.png" width="24" height="24" alt=""> | **Lord of the Mysteries** | https://beyonder.pages.dev |
| <img src="public/static/src/en/orvreader/icon.png" width="24" height="24" alt=""> | **Omniscient Reader's Viewpoint** | https://orv.pages.dev |

### 中文 (Chinese)

| | Plugin | Site |
| --- | --- | --- |
| <img src="public/static/src/cn/69shuba/icon.png" width="24" height="24" alt=""> | **69书吧** | https://www.69shuba.com |

## Development

### Repository layout

```
plugins/bangla/<plugin-id>.ts     Bangla plugin sources
plugins/english/<plugin-id>.ts    English plugin sources
plugins/chinese/<plugin-id>.ts    Chinese plugin sources
public/static/src/bn/<id>/icon.png
public/static/src/en/<id>/icon.png
public/static/src/cn/<id>/icon.png
scripts/build.mjs                 compiles plugins + writes the listing
types/                            plugin API type surface
```

### Adding a plugin

1. Add the source at `plugins/bangla/<plugin-id>.ts` (or
   `plugins/english/<plugin-id>.ts`, `plugins/chinese/<plugin-id>.ts`),
   following the same plugin API as the
   existing plugins (`popularNovels`, `parseNovel`, `parseChapter`,
   `searchNovels`, `resolveUrl`; imports from `@libs/fetch`,
   `@libs/filterInputs`, `@/types/plugin`, `cheerio`). Adult sites also
   declare `nsfw = true` in the plugin class.
2. Put its icon at `public/static/src/bn/<plugin-id>/icon.png` (or
   `src/en/…` for English, `src/cn/…` for Chinese) and set the plugin's
   `icon` field to match.
3. Push to `main`. The GitHub workflow compiles the plugins and publishes
   `.dist/plugins.min.json`, the compiled JS and the icons to the `plugins`
   branch, which is what the installation URL above serves.

### Local build

```bash
npm install
npm run build
```

This compiles every plugin to `.js/` and writes the repository listing to
`.dist/plugins.json` / `.dist/plugins.min.json`.

## Reporting a broken plugin

Sites change their layout from time to time, which can break a plugin. If
one stops working, please
[open an issue](https://github.com/CursedXenxz/cursed-bangla-plugins/issues)
with the plugin name and what happens (empty list, error message, wrong
chapter text, …).

## Disclaimer

These plugins only fetch and display content from third-party websites;
no content is hosted in this repository. All stories and images belong to
their respective sites and authors. Use at your own discretion.

## License

[MIT](LICENSE)
