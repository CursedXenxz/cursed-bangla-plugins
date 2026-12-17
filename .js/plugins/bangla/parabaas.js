"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
// Parabaas (পরবাস) — Bengali literary web magazine, published since 1997.
// The site is a classic server-rendered PHP site:
//   * listings:  search.php?cat=<বিভাগ>&p=<page>   (40 items per page)
//                search.php?srch=<term>&p=<page>    (full-text search)
//                search.php?author=<নাম>&p=<page>
//                search.php?section=<নাম> / ?lang=English|Bengali
//                index.php?issue=<সংখ্যা>           (one magazine issue)
//   * articles:  article.php?id=<id>
// Every listing uses the same markup: <a class="list-group-item"
// href="article.php?id=..."> with an <h5> title/author and a thumbnail.
// A serialized work (ধারাবাহিক) is split over several articles whose titles
// share a base name plus a part suffix, e.g. "আলোর প্রজাপতি (১)",
// "আলোর প্রজাপতি (২, শেষ)". parseNovel groups those parts into chapters;
// every other article becomes a one-chapter novel.
//
// Note on SSL: in Nov 2026 the site renewed its certificate to a DigiCert
// "GeoTrust G5" chain whose root is missing from some phones' Android
// trust stores. LNReDo (lnredo.5+) bundles that root for parabaas.com, so
// this plugin simply connects directly — no proxy fallback.
const PAGE_SIZE = 40; // the site returns 40 listing items per page
const ARTICLE_PATH = /^\/article\.php$/;
// Every category in the site's own "বিভাগ" menu + category dropdown
// (search.php). The value is the exact string the site expects in ?cat=.
const SECTIONS = [
    { label: 'সব বিভাগ / বর্তমান সংখ্যা', value: '' },
    { label: 'গল্প', value: 'গল্প' },
    { label: 'উপন্যাস', value: 'উপন্যাস' },
    { label: 'কবিতা', value: 'কবিতা' },
    { label: 'প্রবন্ধ', value: 'প্রবন্ধ' },
    { label: 'গ্রন্থ-সমালোচনা', value: 'গ্রন্থ-সমালোচনা' },
    { label: 'রম্যরচনা', value: 'রম্যরচনা' },
    { label: 'নাটক', value: 'নাটক' },
    { label: 'সাক্ষাৎকার', value: 'সাক্ষাৎকার' },
    { label: 'স্মৃতি', value: 'স্মৃতি' },
    { label: 'ভ্রমণকাহিনি, প্রকৃতি, বাকিসব', value: 'ভ্রমণকাহিনি, প্রকৃতি, বাকিসব' },
    { label: 'চিঠি', value: 'চিঠি' },
    { label: 'ছবি', value: 'ছবি' },
    { label: 'কমিকস', value: 'কমিকস' },
    { label: 'বইয়ের জানালা', value: 'বইয়ের জানালা' },
    { label: 'শিল্প-সাহিত্য-সংবাদ', value: 'শিল্প-সাহিত্য-সংবাদ' },
    { label: 'সম্পাদকীয়', value: 'সম্পাদকীয়' },
    { label: 'সম্পাদকীয়/সমীপেষু', value: 'সম্পাদকীয়/সমীপেষু' },
    { label: 'ক্রোড়পত্র / Special Section', value: 'ক্রোড়পত্র/Special Section' },
    { label: 'বিবিধ', value: 'বিবিধ' },
    { label: 'Story (English)', value: 'Story' },
    { label: 'Novel (English)', value: 'Novel' },
    { label: 'Poem (English)', value: 'Poem' },
    { label: 'Essay (English)', value: 'Essay' },
    { label: 'Memoir (English)', value: 'Memoir' },
    { label: 'Biography (English)', value: 'Biography' },
    { label: 'Interview (English)', value: 'Interview' },
    { label: 'Drama (English)', value: 'Drama' },
    { label: 'Book-Review (English)', value: 'Book-Review' },
    { label: 'Book Excerpts (English)', value: 'Book Excerpts' },
    { label: 'Photo Gallery', value: 'Photo Gallery' },
    { label: 'Audio', value: 'Audio' },
    { label: 'Video', value: 'Video' },
];
// Special collections from the site's "Special Sections" menu. Values are
// prefixed with the query style they need: section: / lang: / issue:.
const SPECIALS = [
    { label: 'কোনোটিই নয়', value: '' },
    { label: 'ছোটদের পরবাস', value: 'section:ছোটদের পরবাস' },
    { label: 'English articles', value: 'lang:English' },
    { label: 'Bengali articles', value: 'lang:Bengali' },
    { label: 'Rabindranath Tagore (বিশেষ সংখ্যা)', value: 'issue:1001' },
    { label: 'Satyajit Ray (বিশেষ সংখ্যা)', value: 'issue:1002' },
    { label: 'Buddhadeva Bose (বিশেষ সংখ্যা)', value: 'issue:1003' },
    { label: 'Jibanananda Das (বিশেষ সংখ্যা)', value: 'issue:1004' },
    { label: 'Shakti Chattopadhyay (বিশেষ সংখ্যা)', value: 'issue:1005' },
    { label: 'English (বিশেষ সংখ্যা)', value: 'issue:1000' },
];
const BN_DIGITS = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};
const bnToEnDigits = (s) => s.replace(/[০-৯]/g, d => BN_DIGITS[d] ?? d);
/** "আলোর প্রজাপতি (২, শেষ)" -> { base: "আলোর প্রজাপতি", part: 2 } */
const splitPart = (title) => {
    const match = title.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    if (!match)
        return { base: title.trim() };
    const digits = bnToEnDigits(match[2]).replace(/\D/g, '');
    if (!digits)
        return { base: title.trim() };
    return { base: match[1].trim(), part: parseInt(digits, 10) };
};
class Parabaas {
    constructor() {
        this.id = 'parabaas';
        this.name = 'Parabaas';
        this.icon = 'src/bn/parabaas/icon.png';
        this.site = 'https://www.parabaas.com';
        this.version = '1.2.1';
        // Filter `type` values are the serialized FilterTypes strings the app
        // expects ('Picker' = FilterTypes.Picker, 'Text' = FilterTypes.TextInput).
        this.filters = {
            section: {
                label: 'বিভাগ / Section',
                value: '',
                options: SECTIONS,
                type: 'Picker',
            },
            special: {
                label: 'বিশেষ বিভাগ / Special Sections',
                value: '',
                options: SPECIALS,
                type: 'Picker',
            },
            author: {
                label: 'লেখক / Author (নাম লিখুন)',
                value: '',
                type: 'Text',
            },
        };
    }
    async request(url) {
        const response = await (0, fetch_1.fetchApi)(url);
        if (!response.ok) {
            throw Object.assign(new Error(`Parabaas: HTTP ${response.status}.`), {
                status: response.status,
            });
        }
        return response;
    }
    async getHtml(url) {
        return (0, cheerio_1.load)(await (await this.request(url)).text());
    }
    /** Parse the shared listing markup used by search.php and index.php. */
    parseListing($) {
        const novels = [];
        const seen = new Set();
        $("a.list-group-item[href^='article.php']").each((_, el) => {
            const href = $(el).attr('href');
            if (!href)
                return;
            const path = '/' + href.replace(/^\//, '');
            if (!ARTICLE_PATH.test(new URL(path, this.site).pathname))
                return;
            if (seen.has(path))
                return;
            seen.add(path);
            const heading = $(el).find('h5').first();
            let name = heading.find('span.text-primary').first().text().trim() ||
                heading.text().split(' - ')[0].trim();
            if (!name)
                return;
            const cover = $(el).find('img').first().attr('src');
            novels.push({
                name,
                path,
                cover: cover ? new URL(cover, this.site).href : undefined,
            });
        });
        return novels;
    }
    async listingPage(params, pageNo) {
        const query = new URLSearchParams({ ...params, p: String(pageNo) });
        return this.parseListing(await this.getHtml(`${this.site}/search.php?${query.toString()}`));
    }
    /** Current issue number, read off the homepage's old-issues dropdown. */
    async currentIssue() {
        if (this.latestIssue)
            return this.latestIssue;
        const $ = await this.getHtml(this.site + '/');
        let latest = 0;
        $("select#old_issues option, a[href^='index.php?issue=']").each((_, el) => {
            const value = $(el).attr('value') || $(el).attr('href') || '';
            const match = value.match(/issue=(\d+)/);
            if (match) {
                const n = parseInt(match[1], 10);
                if (n < 1000 && n > latest)
                    latest = n; // 1000+ are special issues
            }
        });
        this.latestIssue = latest || 104;
        return this.latestIssue;
    }
    async popularNovels(pageNo, options) {
        const filters = options?.filters;
        // Author filter wins: the site has a dedicated author listing.
        const author = filters?.author?.value?.trim();
        if (author)
            return this.listingPage({ author }, pageNo);
        const special = filters?.special?.value || '';
        if (special.startsWith('issue:')) {
            // A special issue is a single index page; there is no page 2.
            if (pageNo > 1)
                return [];
            const issue = special.slice('issue:'.length);
            return this.parseListing(await this.getHtml(`${this.site}/index.php?issue=${issue}`));
        }
        if (special.startsWith('section:')) {
            return this.listingPage({ section: special.slice('section:'.length) }, pageNo);
        }
        if (special.startsWith('lang:')) {
            return this.listingPage({ lang: special.slice('lang:'.length) }, pageNo);
        }
        const section = filters?.section?.value || '';
        if (section)
            return this.listingPage({ cat: section }, pageNo);
        // Default: browse issue by issue, newest first — page 1 is the current
        // issue, page 2 the previous one, and so on.
        const issue = (await this.currentIssue()) - (pageNo - 1);
        if (issue < 1)
            return [];
        return this.parseListing(await this.getHtml(`${this.site}/index.php?issue=${issue}`));
    }
    /** The article's main column: breadcrumb li, then the content li. */
    articleParts($) {
        const items = $('div.order-1.col-md-8 ul.list-group > li');
        const crumb = items.eq(1);
        const content = items.eq(2);
        const title = content.find('h5 b').first().text().replace(/\s+/g, ' ').trim();
        const author = crumb
            .parent()
            .find("a[href^='search.php?author=']")
            .first()
            .text()
            .trim();
        const authorFromContent = content
            .find("a[href^='search.php?author=']")
            .first()
            .text()
            .trim();
        const category = crumb
            .find("a[href^='search.php?cat=']")
            .first()
            .text()
            .trim();
        const cover = content.find('img').first().attr('src');
        const firstPara = content
            .find('p')
            .map((_, p) => $(p).text().replace(/\s+/g, ' ').trim())
            .get()
            .find(t => t.length > 40);
        return {
            title,
            author: authorFromContent || author,
            category,
            cover: cover ? new URL(cover, this.site).href : undefined,
            summary: firstPara ? firstPara.slice(0, 500) : undefined,
            content,
        };
    }
    async parseNovel(novelPath) {
        const url = this.resolveUrl(novelPath);
        const $ = await this.getHtml(url);
        const { title, author, category, cover, summary } = this.articleParts($);
        if (!title)
            throw new Error('Parabaas: no article was found.');
        const { base, part } = splitPart(title);
        let chapters = [
            { name: title, path: novelPath, chapterNumber: part ?? 1 },
        ];
        // Serialized work: collect every part with the same base title + author.
        // The site's search is OR-based, so results are noisy — only exact
        // base-title matches by the same author are kept.
        if (part !== undefined) {
            const found = new Map();
            for (let page = 1; page <= 5; page++) {
                const results = await this.listingPage({ srch: base }, page).catch(() => []);
                if (!results.length)
                    break;
                for (const item of results) {
                    const itemParts = splitPart(item.name);
                    if (itemParts.base !== base || itemParts.part === undefined)
                        continue;
                    found.set(item.path, {
                        name: item.name,
                        path: item.path,
                        chapterNumber: itemParts.part,
                        part: itemParts.part,
                    });
                }
            }
            if (found.size > 1) {
                chapters = [...found.values()]
                    .sort((a, b) => a.part - b.part)
                    .map(({ name, path, chapterNumber }) => ({
                    name,
                    path,
                    chapterNumber,
                }));
            }
        }
        return {
            name: part !== undefined ? base : title,
            path: novelPath,
            cover,
            summary,
            author: author || undefined,
            genres: [category, part !== undefined ? 'ধারাবাহিক' : '']
                .filter(Boolean)
                .join(','),
            chapters,
        };
    }
    async parseChapter(chapterPath) {
        const url = this.resolveUrl(chapterPath);
        const $ = await this.getHtml(url);
        const { content } = this.articleParts($);
        const body = content.clone();
        // Drop the title/author/cover block and anything non-content.
        body.find('center, script, style, iframe, noscript, form, button').remove();
        const html = body.html() || '';
        return html.trim();
    }
    async searchNovels(searchTerm, pageNo) {
        const term = searchTerm.trim();
        if (!term)
            return [];
        return this.listingPage({ srch: term }, pageNo);
    }
    resolveUrl(path) {
        const url = new URL(path, this.site);
        if (url.origin !== this.site)
            throw new Error('Parabaas: invalid page address.');
        return url.href;
    }
}
exports.default = new Parabaas();
