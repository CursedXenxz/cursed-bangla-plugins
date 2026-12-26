"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
// Bangla Choti Kahini (www.banglachotikahinii.com) — a WordPress site
// of Bangla short stories (GeneratePress + child theme), running
// since 2014. How the site is organised:
//   * Post URLs carry their category: /<category-slug>/<post-slug>/.
//     Every post is one story (multi-part series are separate posts,
//     e.g. "… – পর্ব ১"), so a post is a novel with a single chapter:
//     itself. Long posts may also split into in-post pages
//     (<slug>/2/, <slug>/3/, ...), which parseChapter joins in order,
//     like the BD Sex Story plugin.
//   * The story text is the post's .entry-content. Verified on a real
//     post page (via browser, 2026-12-01): a single content block of
//     <p>/<br> only (~5,500 chars on the test post), no scripts, ads or
//     links inside it, no in-post pagination on that post, the
//     "অনুরূপ গল্প" (similar stories) block sits OUTSIDE the content,
//     and posts have no cover image (no og:image, no featured media).
//     The site sits behind Cloudflare, which intermittently
//     challenges automated access — the home page and listings use
//     the same GeneratePress markup as the sister plugins (Choti
//     Golpo, BD Sex Story), verified live there.
//   * Listings are article cards (<h2 class="entry-title"><a>), 16 per
//     page, and the cards carry no cover images:
//       home:     /page/<N>/            (800+ pages of archive)
//       category: /category/<slug>/page/<N>/
//   * Search is the WordPress search: /?s=<term>, paginated the same
//     way (/page/<N>/?s=<term>).
// The Category picker below uses the site's own navigation categories
// with their Bangla display names, as shown on the site.
const enc = (path) => path.split('/').map(encodeURIComponent).join('/');
/** Safety cap for in-post pagination. */
const MAX_POST_PAGES = 20;
const CATEGORIES = [
    { label: 'সব / সর্বশেষ গল্প', value: '' },
    { label: 'অজাচার বাংলা চটি গল্প', value: 'bangla-incest-choti' },
    { label: 'কাজের মাসি চোদার গল্প', value: 'kajer-masi-bangla-choti' },
    { label: 'কাজের মেয়ে চোদার গল্প', value: 'kajer-meye-bangla-choti' },
    { label: 'কুমারী মেয়ে চোদার গল্প', value: 'kumari-meye-bangla-choti' },
    { label: 'গৃহবধূর চোদন কাহিনী', value: 'bangla-housewife-sex-story' },
    { label: 'গে সেক্স চটি', value: 'gay-sex-choti' },
    { label: 'গ্রুপ সেক্সের বাংলা চটি গল্প', value: 'bangla-choti-group-sex' },
    { label: 'পরকিয়া বাংলা চটি গল্প', value: 'bangla-illicit-sex-story' },
    { label: 'পরিপক্ব চোদাচুদির গল্প', value: 'bangla-mature-sex-story' },
    { label: 'প্রতিবেশি চোদার চটি গল্প', value: 'bangla-choti-protibeshi' },
    { label: 'ফেমডম বাংলা চটি গল্প', value: 'femdom-bangla-choti-golpo' },
    { label: 'বান্ধবী চোদার বাংলা চটি গল্প', value: 'bangla-choti-bandhobi' },
    { label: 'সমকামী বাংলা চটি গল্প', value: 'bangla-choti-lesbian' },
    { label: 'সেরা বাংলা চটি', value: 'best-bangla-choti' },
    { label: 'স্টুডেন্টস বাংলা চটি গল্প', value: 'bangla-students-sex-story' },
    { label: 'স্বামী স্ত্রীর বাংলা চটি গল্প', value: 'bangla-couple-sex-story' },
    { label: 'হিজরা শীমেল বাংলা চটি গল্প', value: 'bangla-choti-shemale' },
];
class BanglaChotiKahini {
    constructor() {
        this.id = 'banglachotikahinii';
        this.name = 'Bangla Choti Kahini';
        this.icon = 'src/bn/banglachotikahinii/icon.png';
        this.site = 'https://www.banglachotikahinii.com';
        this.version = '1.0.2';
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
            throw Object.assign(new Error(`Bangla Choti Kahini: HTTP ${response.status}.`), { status: response.status });
        }
        return response;
    }
    async getHtml(url) {
        return (0, cheerio_1.load)(await (await this.request(url)).text());
    }
    /** Parse the article cards used by the home, category and search
     * listings. The cards have no cover images on this site. */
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
            $('article h1').first().text().replace(/\s+/g, ' ').trim() ||
            $('meta[property="og:title"]').attr('content')?.trim() ||
            '';
        if (!title)
            throw new Error('Bangla Choti Kahini: no title was found.');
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
            // One post = one story (its in-post pages are joined by
            // parseChapter).
            chapters: [{ name: title, path: novelPath, chapterNumber: 1 }],
        };
    }
    /** One in-post page's cleaned .entry-content HTML ('' if absent). */
    chapterPageHtml($) {
        const body = $('.entry-content').first().clone();
        if (!body.length)
            return '';
        body
            .find('script, style, iframe, noscript, form, button, ins, ' +
            '.adsbygoogle, .crp_related, .page-links, .sharedaddy, ' +
            '.jp-relatedposts, .yarpp-related, .related-posts, ' +
            '.wp-post-navigation, .post-navigation')
            .remove();
        return (body.html() || '').trim();
    }
    async parseChapter(chapterPath) {
        const url = this.resolveUrl(chapterPath);
        const $ = await this.getHtml(url);
        // In-post pagination: page 1's .page-links lists every other page
        // (<slug>/2/, <slug>/3/, ...). Collect, order by page number and
        // fetch each once, in order.
        const basePath = new URL(url).pathname.replace(/\d+\/$/, '');
        const extra = new Map();
        $('.page-links a.post-page-numbers, .page-links a').each((_, a) => {
            const href = $(a).attr('href');
            if (!href)
                return;
            const u = new URL(href, this.site);
            if (u.origin !== this.site)
                return;
            const m = /(\d+)\/$/.exec(u.pathname);
            if (!m || !u.pathname.startsWith(basePath))
                return;
            const n = Number(m[1]);
            if (n > 1 && n <= MAX_POST_PAGES)
                extra.set(n, u.href);
        });
        let html = this.chapterPageHtml($);
        for (const n of [...extra.keys()].sort((a, b) => a - b)) {
            const pageHtml = this.chapterPageHtml(await this.getHtml(extra.get(n)));
            if (pageHtml)
                html += `\n${pageHtml}`;
        }
        return html.trim();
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
            throw new Error('Bangla Choti Kahini: invalid page address.');
        return url.href;
    }
}
exports.default = new BanglaChotiKahini();
