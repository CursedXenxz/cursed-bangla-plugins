// Build script for Cursed Bangla Plugins (written for this repo).
//
// 1. Compiles every plugins/<language>/<plugin>.ts to CommonJS JS under
//    .js/plugins/<language>/<plugin>.js with tsc. Runtime imports such as
//    "@libs/fetch" and "cheerio" stay as require() calls — the app supplies
//    them when it loads the plugin.
// 2. Reads id/name/site/version/icon straight out of each plugin class and
//    writes the listing the app consumes: .dist/plugins.json (pretty) and
//    .dist/plugins.min.json (minified), in the same field shape LNReader
//    expects: { id, name, site, lang, version, url, iconUrl }, plus
//    "nsfw": true for plugins whose class declares `nsfw = true` (adult
//    sites; the app hides those unless its NSFW toggle is on).
//
// PLUGIN_BASE_URL is the raw-content base of the published `plugins`
// branch, used to build the absolute url / iconUrl entries.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const base =
  process.env.PLUGIN_BASE_URL ||
  'https://raw.githubusercontent.com/CursedXenxz/cursed-bangla-plugins/plugins/';

// Folder name under plugins/ -> language label shown in the app listing.
const LANG_BY_FOLDER = {
  bangla: 'বাংলা',
  // Same label the official LNReader plugin repo uses for its
  // chinese folder, so these plugins share its language toggle.
  chinese: '中文, 汉语, 漢語',
  english: 'English',
};

rmSync(join(root, '.js'), { recursive: true, force: true });
rmSync(join(root, '.dist'), { recursive: true, force: true });

execFileSync('npx', ['tsc', '--project', 'tsconfig.json'], { stdio: 'inherit' });

const field = (src, name) => {
  // Single- or double-quoted (double quotes allow apostrophes in
  // names like "Omniscient Reader's Viewpoint").
  const m = src.match(
    new RegExp(`^\\s*${name}\\s*=\\s*(?:'([^']+)'|"([^"]+)")`, 'm'),
  );
  if (!m) throw new Error(`Could not find field "${name}" in plugin source`);
  return m[1] ?? m[2];
};

const listing = [];
for (const folder of readdirSync(join(root, 'plugins')).sort()) {
  const lang = LANG_BY_FOLDER[folder];
  if (!lang) throw new Error(`No language label mapped for plugins/${folder}`);
  for (const file of readdirSync(join(root, 'plugins', folder)).sort()) {
    if (!file.endsWith('.ts')) continue;
    const name = file.replace(/\.ts$/, '');
    const src = readFileSync(join(root, 'plugins', folder, file), 'utf8');
    const jsRel = `.js/plugins/${folder}/${name}.js`;
    if (!existsSync(join(root, jsRel))) throw new Error(`Missing compiled ${jsRel}`);
    const icon = field(src, 'icon'); // e.g. src/bn/golpercity/icon.png
    const nsfw = /^\s*nsfw\s*=\s*true\s*;/m.test(src);
    listing.push({
      id: field(src, 'id'),
      name: field(src, 'name'),
      site: field(src, 'site'),
      lang,
      version: field(src, 'version'),
      url: `${base}${jsRel}`,
      iconUrl: `${base}public/static/${icon}`,
      ...(nsfw ? { nsfw: true } : {}),
    });
  }
}

mkdirSync(join(root, '.dist'), { recursive: true });
writeFileSync(join(root, '.dist', 'plugins.json'), JSON.stringify(listing, null, 2) + '\n');
writeFileSync(join(root, '.dist', 'plugins.min.json'), JSON.stringify(listing));
console.log(`Built ${listing.length} plugin(s): ${listing.map(p => `${p.id}@${p.version}`).join(', ')}`);
