"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
// Choti Golpo (chotigolpo.net) — a WordPress site of Bangla short
// stories (GeneratePress theme). How the site is organised (verified
// live; its REST API is login-only, so everything is HTML scraping):
//   * Every post is one complete story — there are no multi-chapter
//     works and no multi-page posts — so a post is a novel with a
//     single chapter: itself. The story text is the post's
//     .entry-content (no scripts/ads inside it).
//   * Listings are article cards (<h2 class="entry-title"><a> + cover
//     <img class="wp-post-image">), 10 per page:
//       home:     /page/<N>/
//       category: /category/<slug>/page/<N>/   (144 categories)
//     The home listing runs to ~155 pages.
//   * Search is the WordPress search: /?s=<term>, paginated the same
//     way (/page/<N>/?s=<term>); every result is a story post.
// Category values below are the site's exact category slugs (from its
// category sitemap); labels are the slugs as the site displays them.
const enc = (path) => path.split('/').map(encodeURIComponent).join('/');
const CATEGORIES = [
    { label: 'সব / সর্বশেষ গল্প', value: '' },
    { label: "69 choti golpo bangla", value: "69-choti-golpo-bangla" },
    { label: "ammu bangla choti", value: "ammu-bangla-choti" },
    { label: "apu ke chodar golpo", value: "apu-ke-chodar-golpo" },
    { label: "aunty porn golpo", value: "aunty-porn-golpo" },
    { label: "baba meye choti golpo", value: "baba-meye-choti-golpo" },
    { label: "bandhobi choti golpo", value: "bandhobi-choti-golpo" },
    { label: "bangla chodar golpo", value: "bangla-chodar-golpo" },
    { label: "bangla choti collection", value: "bangla-choti-collection" },
    { label: "bangla choti golpo 2024", value: "bangla-choti-golpo-2024" },
    { label: "bangla choti kahini", value: "bangla-choti-kahini" },
    { label: "bangla choti live", value: "bangla-choti-live" },
    { label: "bangla cuckold choti golpo", value: "bangla-cuckold-choti-golpo" },
    { label: "bangla font sex choti golpo", value: "bangla-font-sex-choti-golpo" },
    { label: "bangla fucking story", value: "bangla-fucking-story" },
    { label: "bangla incest choti", value: "bangla-incest-choti" },
    { label: "bangla jouno golpo", value: "bangla-jouno-golpo" },
    { label: "bangla panu golpo", value: "bangla-panu-golpo" },
    { label: "bangla porn golpo", value: "bangla-porn-golpo" },
    { label: "bangla sex golpo", value: "bangla-sex-golpo" },
    { label: "bangladeshi call girl", value: "bangladeshi-call-girl" },
    { label: "bangladeshi choti golpo", value: "bangladeshi-choti-golpo" },
    { label: "bd choti golpo", value: "bd-choti-golpo" },
    { label: "bhai bon choti golpo", value: "bhai-bon-choti-golpo" },
    { label: "bidhoba voda choda", value: "bidhoba-voda-choda" },
    { label: "big boobs choti golpo", value: "big-boobs-choti-golpo" },
    { label: "blowjob choti golpo bangla", value: "blowjob-choti-golpo-bangla" },
    { label: "bondhur bon choda", value: "bondhur-bon-choda" },
    { label: "bondhur bou choti golpo", value: "bondhur-bou-choti-golpo" },
    { label: "bou ke chodar golpo", value: "bou-ke-chodar-golpo" },
    { label: "boudi choda new choti", value: "boudi-choda-new-choti" },
    { label: "choti golpo 2023", value: "choti-golpo-2023" },
    { label: "chuda chudi golpo", value: "chuda-chudi-golpo" },
    { label: "daily update choti golpo", value: "daily-update-choti-golpo" },
    { label: "dhon chosar choti golpo", value: "dhon-chosar-choti-golpo" },
    { label: "dhorshon choti golpo bangla", value: "dhorshon-choti-golpo-bangla" },
    { label: "didi choti golpo", value: "didi-choti-golpo" },
    { label: "doctor chodar choti golpo", value: "doctor-chodar-choti-golpo" },
    { label: "doggy style sex", value: "doggy-style-sex" },
    { label: "dudh choti golpo", value: "dudh-choti-golpo" },
    { label: "family choti golpo", value: "family-choti-golpo" },
    { label: "gangbang choti golpo", value: "gangbang-choti-golpo" },
    { label: "gay choti golpo", value: "gay-choti-golpo" },
    { label: "gf choti golpo", value: "gf-choti-golpo" },
    { label: "gorom choti golpo", value: "gorom-choti-golpo" },
    { label: "group choti golpo", value: "group-choti-golpo" },
    { label: "gud chudar golpo", value: "gud-chudar-golpo" },
    { label: "hindu muslim choti golpo", value: "hindu-muslim-choti-golpo" },
    { label: "jamai sasuri chodar golpo", value: "jamai-sasuri-chodar-golpo" },
    { label: "jor kore chuda golpo", value: "jor-kore-chuda-golpo" },
    { label: "kajer masi ke chodar golpo", value: "kajer-masi-ke-chodar-golpo" },
    { label: "kajer meye choda golpo", value: "kajer-meye-choda-golpo" },
    { label: "kajer meye ke chodar golpo", value: "kajer-meye-ke-chodar-golpo" },
    { label: "kaki choti golpo", value: "kaki-choti-golpo" },
    { label: "kamdev choti golpo", value: "kamdev-choti-golpo" },
    { label: "khala ke chodar choti", value: "khala-ke-chodar-choti" },
    { label: "kochi gud choti", value: "kochi-gud-choti" },
    { label: "kokata bengali choti golpo", value: "kokata-bengali-choti-golpo" },
    { label: "kolkata bangla choti golpo", value: "kolkata-bangla-choti-golpo" },
    { label: "lesbian choti golpo", value: "lesbian-choti-golpo" },
    { label: "ma cheler jouno golpo", value: "ma-cheler-jouno-golpo" },
    { label: "ma ke chodar golpo", value: "ma-ke-chodar-golpo" },
    { label: "ma meye choti", value: "ma-meye-choti" },
    { label: "maa chele choti golpo", value: "maa-chele-choti-golpo" },
    { label: "madam ke chodar golpo", value: "madam-ke-chodar-golpo" },
    { label: "magi choti golpo", value: "magi-choti-golpo" },
    { label: "mal out choti golpo", value: "mal-out-choti-golpo" },
    { label: "mama vagni choti", value: "mama-vagni-choti" },
    { label: "mami ke chodar golpo", value: "mami-ke-chodar-golpo" },
    { label: "masi ke chodar golpo", value: "masi-ke-chodar-golpo" },
    { label: "mayer gud chudar choti golpo", value: "mayer-gud-chudar-choti-golpo" },
    { label: "mom choti golpo", value: "mom-choti-golpo" },
    { label: "new bangla choti golpo", value: "new-bangla-choti-golpo" },
    { label: "new choti golpo 2025", value: "new-choti-golpo-2025" },
    { label: "notun choti golpo", value: "notun-choti-golpo" },
    { label: "nurse chodar choti golpo", value: "nurse-chodar-choti-golpo" },
    { label: "office sex choti golpo", value: "office-sex-choti-golpo" },
    { label: "ojachar choti golpo", value: "ojachar-choti-golpo" },
    { label: "pacha choda choti golpo", value: "pacha-choda-choti-golpo" },
    { label: "paribarik choti golpo", value: "paribarik-choti-golpo" },
    { label: "pod chodar choti golpo", value: "pod-chodar-choti-golpo" },
    { label: "porokia choti golpo", value: "porokia-choti-golpo" },
    { label: "premika choti golpo", value: "premika-choti-golpo" },
    { label: "rape choti golpo", value: "rape-choti-golpo" },
    { label: "romantic bangla choti", value: "romantic-bangla-choti" },
    { label: "sali ke chodar golpo", value: "sali-ke-chodar-golpo" },
    { label: "sexy choti golpo", value: "sexy-choti-golpo" },
    { label: "somokami choti golpo bangla", value: "somokami-choti-golpo-bangla" },
    { label: "sosur bouma choti golpo", value: "sosur-bouma-choti-golpo" },
    { label: "student teacher choti golpo", value: "student-teacher-choti-golpo" },
    { label: "threesome choti sex golpo", value: "threesome-choti-sex-golpo" },
    { label: "vabi ke chodar golpo", value: "vabi-ke-chodar-golpo" },
    { label: "vai bon new choti", value: "vai-bon-new-choti" },
    { label: "virgin girls choti golpo", value: "virgin-girls-choti-golpo" },
    { label: "voda chodar golpo", value: "voda-chodar-golpo" },
    { label: "xxx choti golpo bangla", value: "xxx-choti-golpo-bangla" },
    { label: "অজাচার চুদাচুদির নতুন চট", value: "অজাচার-চুদাচুদির-নতুন-চট" },
    { label: "আম্মুকে চুদার চটি গল্প", value: "আম্মুকে-চুদার-চটি-গল্প" },
    { label: "কচি গুদ চুদার কাহিনী", value: "কচি-গুদ-চুদার-কাহিনী" },
    { label: "কলকাতা বাংলা পানু কাহিনী", value: "কলকাতা-বাংলা-পানু-কাহিনী" },
    { label: "কাজের মাসিকে চুদার গল্প", value: "কাজের-মাসিকে-চুদার-গল্প" },
    { label: "খালাতো বোন চুদার সত্যি চট", value: "খালাতো-বোন-চুদার-সত্যি-চট" },
    { label: "গুদ চাটাচাটি করার চটি গল্", value: "গুদ-চাটাচাটি-করার-চটি-গল্" },
    { label: "গুদ ফাটানোর চটি গল্প", value: "গুদ-ফাটানোর-চটি-গল্প" },
    { label: "গুদ ফাটিয়ে দিল চুদে", value: "গুদ-ফাটিয়ে-দিল-চুদে" },
    { label: "গ্যাং ব্যাং বাংলা চটি গল্", value: "গ্যাং-ব্যাং-বাংলা-চটি-গল্" },
    { label: "গ্রুপ সেক্স চটি গল্প", value: "গ্রুপ-সেক্স-চটি-গল্প" },
    { label: "চুদাচুদির চটি গল্প", value: "চুদাচুদির-চটি-গল্প" },
    { label: "চোদাচুদির চটি গল্প", value: "চোদাচুদির-চটি-গল্প" },
    { label: "ছাত্রীকে চুদার গল্প", value: "ছাত্রীকে-চুদার-গল্প" },
    { label: "ছামা চুদার গল্প", value: "ছামা-চুদার-গল্প" },
    { label: "ছেলের বন্ধুর সাথে আমার চু", value: "ছেলের-বন্ধুর-সাথে-আমার-চু" },
    { label: "দাদিকে চুদার চটি গল্প", value: "দাদিকে-চুদার-চটি-গল্প" },
    { label: "ধর্ষণ চটি গল্প", value: "ধর্ষণ-চটি-গল্প" },
    { label: "ধোনের মাল মুখে নিয়ে খাওয", value: "ধোনের-মাল-মুখে-নিয়ে-খাওয" },
    { label: "ননদ এর সাথে চুদাচুদি", value: "ননদ-এর-সাথে-চুদাচুদি" },
    { label: "নারী পুরুষের মিলন", value: "নারী-পুরুষের-মিলন" },
    { label: "নার্স চুদার চটি গল্প", value: "নার্স-চুদার-চটি-গল্প" },
    { label: "পরকিয়া চুদাচুদির বাংলা", value: "পরকিয়া-চুদাচুদির-বাংলা" },
    { label: "পাছা চুদার গল্প", value: "পাছা-চুদার-গল্প" },
    { label: "পুটকি মারার চটি গল্প", value: "পুটকি-মারার-চটি-গল্প" },
    { label: "পোদ মারার চটি গল্প", value: "পোদ-মারার-চটি-গল্প" },
    { label: "প্রথম চোদার চটি গল্প", value: "প্রথম-চোদার-চটি-গল্প" },
    { label: "প্রেমিক প্রেমিকা চটি গল্", value: "প্রেমিক-প্রেমিকা-চটি-গল্" },
    { label: "বয়স্ক মহিলা চুদার গল্প", value: "বয়স্ক-মহিলা-চুদার-গল্প" },
    { label: "বাংলা চটি উপন্যাস", value: "বাংলা-চটি-উপন্যাস" },
    { label: "বাংলা চটি গল্প", value: "বাংলা-চটি-গল্প" },
    { label: "বাংলা চটি মা বোন", value: "বাংলা-চটি-মা-বোন" },
    { label: "বাংলা চোদাচোদি গল্প", value: "বাংলা-চোদাচোদি-গল্প" },
    { label: "বিদেশি গুদ দেশি বাড়া", value: "বিদেশি-গুদ-দেশি-বাড়া" },
    { label: "ব্লাকমেইল করে চোদার গল্প", value: "ব্লাকমেইল-করে-চোদার-গল্প" },
    { label: "ভাই বোন চটি গল্প", value: "ভাই-বোন-চটি-গল্প" },
    { label: "ভাবিকে চুদলাম নতুন চটি গল", value: "ভাবিকে-চুদলাম-নতুন-চটি-গল" },
    { label: "ভার্জিন গুদ চোদা চটি", value: "ভার্জিন-গুদ-চোদা-চটি" },
    { label: "ভার্জিন গুদের মেয়ে চোদা", value: "ভার্জিন-গুদের-মেয়ে-চোদা" },
    { label: "ভোদা চাটার চটি গল্প", value: "ভোদা-চাটার-চটি-গল্প" },
    { label: "ভোদা দিয়ে ধোন কামড়", value: "ভোদা-দিয়ে-ধোন-কামড়" },
    { label: "মামা ভাগ্নি চটি", value: "মামা-ভাগ্নি-চটি" },
    { label: "মায়ের গনধর্ষণ চটি গল্প", value: "মায়ের-গনধর্ষণ-চটি-গল্প" },
    { label: "মায়ের গুদে ছেলের বীর্যপ", value: "মায়ের-গুদে-ছেলের-বীর্যপ" },
    { label: "মায়ের পোদে বীর্যপাত চটি", value: "মায়ের-পোদে-বীর্যপাত-চটি" },
    { label: "মাল আউট চটি গল্প", value: "মাল-আউট-চটি-গল্প" },
    { label: "সেক্স কাহিনী চটি গল্প", value: "সেক্স-কাহিনী-চটি-গল্প" },
    { label: "স্বামী স্ত্রী চটি গল্প", value: "স্বামী-স্ত্রী-চটি-গল্প" },
    { label: "সৎ মা ছেলে চুদাচুদির চটি গ", value: "সৎ-মা-ছেলে-চুদাচুদির-চটি-গ" },
];
class ChotiGolpo {
    constructor() {
        this.id = 'chotigolpo';
        this.name = 'Choti Golpo';
        this.icon = 'src/bn/chotigolpo/icon.png';
        this.site = 'https://chotigolpo.net';
        this.version = '1.0.3';
        // Adult site: the listing carries this as the nsfw flag (the app
        // hides NSFW plugins unless its NSFW toggle is on).
        this.nsfw = true;
        this.filters = {
            category: {
                label: 'বিভাগ / Category',
                value: '',
                options: CATEGORIES,
                type: 'Picker',
            },
        };
    }
    async request(url) {
        const response = await (0, fetch_1.fetchApi)(url);
        if (!response.ok) {
            throw Object.assign(new Error(`Choti Golpo: HTTP ${response.status}.`), {
                status: response.status,
            });
        }
        return response;
    }
    async getHtml(url) {
        return (0, cheerio_1.load)(await (await this.request(url)).text());
    }
    /** Parse the article cards used by the home, category and search
     * listings. */
    parseListing($) {
        const novels = [];
        const seen = new Set();
        $('article').each((_, el) => {
            const link = $(el).find('.entry-title a').first();
            const href = link.attr('href');
            const name = link.text().replace(/\s+/g, ' ').trim();
            if (!href || !name)
                return;
            const path = new URL(href, this.site).pathname;
            if (seen.has(path))
                return;
            seen.add(path);
            const img = $(el).find('img.wp-post-image, img').first();
            const cover = img.attr('data-src') || img.attr('src');
            novels.push({
                name,
                path,
                cover: cover && !cover.startsWith('data:')
                    ? new URL(cover, this.site).href
                    : undefined,
            });
        });
        return novels;
    }
    async listingPage(basePath, pageNo, query = '') {
        const base = `${this.site}/${basePath}`;
        const url = (pageNo > 1 ? `${base}page/${pageNo}/` : base) + query;
        return this.parseListing(await this.getHtml(url));
    }
    async popularNovels(pageNo, options) {
        const category = options?.filters?.category?.value || '';
        if (category) {
            return this.listingPage(`category/${enc(category)}/`, pageNo);
        }
        return this.listingPage('', pageNo);
    }
    async parseNovel(novelPath) {
        const url = this.resolveUrl(novelPath);
        const $ = await this.getHtml(url);
        const title = $('h1.entry-title').first().text().replace(/\s+/g, ' ').trim() ||
            $('meta[property="og:title"]').attr('content')?.trim() ||
            '';
        if (!title)
            throw new Error('Choti Golpo: no title was found.');
        const cover = $('meta[property="og:image"]').attr('content');
        const author = $('.author-name').first().text().trim();
        const genres = [
            ...new Set($('.cat-links a')
                .map((_, a) => $(a).text().replace(/\s+/g, ' ').trim())
                .get()
                .filter(Boolean)),
        ].join(',');
        const summary = $('meta[property="og:description"]')
            .attr('content')
            ?.replace(/\s+/g, ' ')
            .trim();
        return {
            name: title,
            path: novelPath,
            cover: cover ? new URL(cover, this.site).href : undefined,
            summary: summary || undefined,
            author: author || undefined,
            genres: genres || undefined,
            // One post = one complete story.
            chapters: [{ name: title, path: novelPath, chapterNumber: 1 }],
        };
    }
    async parseChapter(chapterPath) {
        const url = this.resolveUrl(chapterPath);
        const $ = await this.getHtml(url);
        const body = $('.entry-content').first().clone();
        if (!body.length)
            return '';
        body
            .find('script, style, iframe, noscript, form, button, ins, ' +
            '.adsbygoogle, .sharedaddy, .jp-relatedposts')
            .remove();
        return (body.html() || '').trim();
    }
    async searchNovels(searchTerm, pageNo) {
        const term = searchTerm.trim();
        if (!term)
            return [];
        return this.listingPage('', pageNo, `?s=${encodeURIComponent(term)}`);
    }
    resolveUrl(path) {
        const url = new URL(path, this.site);
        if (url.origin !== this.site)
            throw new Error('Choti Golpo: invalid page address.');
        return url.href;
    }
}
exports.default = new ChotiGolpo();
