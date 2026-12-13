# Cursed Bangla Plugins

Bangla plugins for **LNReader / LNReDo** (plus a fixed WTR-LAB plugin), in
a small standalone repository — only the plugins maintained here, nothing
else bundled in.

## Add this repository in LNReDo

Paste this URL into the app:

```
https://raw.githubusercontent.com/CursedXenxz/cursed-bangla-plugins/plugins/.dist/plugins.min.json
```

Steps:

1. Open **LNReDo** → **Settings → Repositories**
2. Add the URL above
3. Go to **Browse**, enable the **Bangla** language, and install the plugin you want

## Plugins

| Plugin | Site | Language |
| --- | --- | --- |
| Golper City | https://golpercity.blogspot.com | বাংলা |
| Parabaas | https://www.parabaas.com | বাংলা |
| eBangla Library | https://www.ebanglalibrary.com | বাংলা |
| Choti Golpo (18+) | https://chotigolpo.net | বাংলা |
| BD Sex Story (18+) | https://bdsexstory.online | বাংলা |
| Bangla Choti Kahini (18+) | https://www.banglachotikahinii.com | বাংলা |
| WTR-LAB | https://wtr-lab.com | English |
| Free Web Novel | https://freewebnovel.com | English |

## Adding a new plugin (dev note)

1. Add the source at `plugins/bangla/<plugin-id>.ts` (or
   `plugins/english/<plugin-id>.ts`), following the same
   plugin API as `golpercity.ts` (`popularNovels`, `parseNovel`,
   `parseChapter`, `searchNovels`, `resolveUrl`; imports from
   `@libs/fetch`, `@libs/filterInputs`, `@/types/plugin`, `cheerio`).
2. Put its icon at `public/static/src/bn/<plugin-id>/icon.png` (or
   `src/en/…` for English) and set the
   plugin's `icon` field to `src/bn/<plugin-id>/icon.png`.
3. Push to `main`. The GitHub workflow compiles the plugins and publishes
   `.dist/plugins.min.json`, the compiled JS and the icons to the `plugins`
   branch, which is what the URL above serves.

Local build: `npm install && npm run build`
