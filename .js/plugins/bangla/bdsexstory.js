"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
// BD Sex Story (bdsexstory.online) — a WordPress site of Bangla short
// stories (GeneratePress theme). How the site is organised (verified
// live; its REST API is login-only, so everything is HTML scraping):
//   * Every post is one complete story, so a post is a novel with a
//     single chapter: itself. BUT long stories are split into in-post
//     pages (<slug>/2/, <slug>/3/, ... — linked from a .page-links
//     block inside the content, up to 5+ pages of ~30k chars each), so
//     parseChapter fetches and joins every in-post page in order.
//   * The story text is the post's .entry-content; a "Related Posts"
//     block (.crp_related) and the .page-links block sit inside it and
//     are stripped.
//   * Listings are article cards (<h2 class="entry-title"><a> + cover
//     <img class="wp-post-image">), 10 per page:
//       home:     /page/<N>/            (~40 pages)
//       category: /category/<slug>/page/<N>/   (42 categories)
//       tag:      /tag/<slug>/page/<N>/        (91 tags)
//   * Search is the WordPress search: /?s=<term>, paginated the same
//     way (/page/<N>/?s=<term>); every result is a story post.
// Category/tag values below are the site's exact slugs (from its
// category and tag sitemaps); labels are the slugs as the site
// displays them. (No Author filter: the site's own /author/<name>/
// archives are broken — they list only 2 posts and page 2 is a 404.)
const enc = (path) => path.split('/').map(encodeURIComponent).join('/');
/** Safety cap for in-post pagination (the longest seen story has 5). */
const MAX_POST_PAGES = 20;
const CATEGORIES = [
    { label: 'সব / সর্বশেষ গল্প', value: '' },
    { label: "adult choti kahini ma", value: "adult-choti-kahini-ma" },
    { label: "bangla choti", value: "bangla-choti" },
    { label: "bangla sexer golpo", value: "bangla-sexer-golpo" },
    { label: "bon o make eksathe choda", value: "bon-o-make-eksathe-choda" },
    { label: "bondhur bou ke potiye choda", value: "bondhur-bou-ke-potiye-choda" },
    { label: "husband wife sex choti", value: "husband-wife-sex-choti" },
    { label: "kajer masir pod mara", value: "kajer-masir-pod-mara" },
    { label: "ma meye chodar choti golpo", value: "ma-meye-chodar-choti-golpo" },
    { label: "madam er agun gude birjopat", value: "madam-er-agun-gude-birjopat" },
    { label: "magi chodar golpo", value: "magi-chodar-golpo" },
    { label: "premika porn panu choti golpo", value: "premika-porn-panu-choti-golpo" },
    { label: "sali dulavai jounotar golpo", value: "sali-dulavai-jounotar-golpo" },
    { label: "virgin girl choda", value: "virgin-girl-choda" },
    { label: "অফিসের বসের বাড়া গুদে", value: "অফিসের-বসের-বাড়া-গুদে" },
    { label: "কাকি ভাতিজা চোদাচুদি", value: "কাকি-ভাতিজা-চোদাচুদি" },
    { label: "কাকিমা পানু কাহিনী by bdsexstory", value: "কাকিমা-পানু-কাহিনী-by-bdsexstory" },
    { label: "কাকোল্ড সেক্স চটি", value: "কাকোল্ড-সেক্স-চটি" },
    { label: "কাকোল্ড সেক্স বাংলা চটি by bdsexstory", value: "কাকোল্ড-সেক্স-বাংলা-চটি-by-bdsexstory" },
    { label: "খালার গুদ পোদে গ্রুপ চোদা", value: "খালার-গুদ-পোদে-গ্রুপ-চোদা" },
    { label: "গরম আন্টি চটি লাইভ অনলাইন", value: "গরম-আন্টি-চটি-লাইভ-অনলাইন" },
    { label: "গ্যাংব্যাং চটি গল্প", value: "গ্যাংব্যাং-চটি-গল্প" },
    { label: "চুদে দিদির গুদ পোদ ফাটানো", value: "চুদে-দিদির-গুদ-পোদ-ফাটানো" },
    { label: "জামাই শাশুড়ির বিডি সেক্", value: "জামাই-শাশুড়ির-বিডি-সেক্" },
    { label: "ট্রেনে পরকিয়া চটি কাহিন", value: "ট্রেনে-পরকিয়া-চটি-কাহিন" },
    { label: "ধারাবাহিক গুদ চোদার সেক্", value: "ধারাবাহিক-গুদ-চোদার-সেক্" },
    { label: "পারিবারিক নতুন চটি গল্প", value: "পারিবারিক-নতুন-চটি-গল্প" },
    { label: "বন্ধুর কচি বোন চটি গল্প", value: "বন্ধুর-কচি-বোন-চটি-গল্প" },
    { label: "বন্ধুর মা চটি গল্প", value: "বন্ধুর-মা-চটি-গল্প" },
    { label: "বাংলাদেশী নতুন সেক্স কাহ", value: "বাংলাদেশী-নতুন-সেক্স-কাহ" },
    { label: "বান্ধবীর ভোদার বাল পুটকি", value: "বান্ধবীর-ভোদার-বাল-পুটকি" },
    { label: "বাবা মেয়ের সেক্স স্টোরি", value: "বাবা-মেয়ের-সেক্স-স্টোরি" },
    { label: "বৌদির গরম গুদে ঠাপানোর কা", value: "বৌদির-গরম-গুদে-ঠাপানোর-কা" },
    { label: "ভাই বোন চটি হাব অনলাইন", value: "ভাই-বোন-চটি-হাব-অনলাইন" },
    { label: "ভাবির ভোদা fuck চটি কাহিনী", value: "ভাবির-ভোদা-fuck-চটি-কাহিনী" },
    { label: "মা ছেলে ধারাবাহিক চটি গল্", value: "মা-ছেলে-ধারাবাহিক-চটি-গল্" },
    { label: "মামা ভাগ্নির চটি কাহিনী", value: "মামা-ভাগ্নির-চটি-কাহিনী" },
    { label: "মামীর বিগ সাইজ দুধ রাউন্ড", value: "মামীর-বিগ-সাইজ-দুধ-রাউন্ড" },
    { label: "মাসিকে চোদার গল্প", value: "মাসিকে-চোদার-গল্প" },
    { label: "শ্বশুর বৌমার চটি গল্প", value: "শ্বশুর-বৌমার-চটি-গল্প" },
    { label: "স্বামী স্ত্রী চোদাচুদির", value: "স্বামী-স্ত্রী-চোদাচুদির" },
    { label: "সৎ মা চটি গল্প", value: "সৎ-মা-চটি-গল্প" },
    { label: "হিন্দু মুসলিম চটি গল্প", value: "হিন্দু-মুসলিম-চটি-গল্প" },
];
const TAGS = [
    { label: 'সব ট্যাগ / All tags', value: '' },
    { label: "adult choti kahini ma", value: "adult-choti-kahini-ma" },
    { label: "anal sex story", value: "anal-sex-story" },
    { label: "apu choti golpo vai bon", value: "apu-choti-golpo-vai-bon" },
    { label: "bangla choti", value: "bangla-choti" },
    { label: "bangla choti kahini", value: "bangla-choti-kahini" },
    { label: "bangla choti sex", value: "bangla-choti-sex" },
    { label: "bangla incest choti", value: "bangla-incest-choti" },
    { label: "bengali choti kahani", value: "bengali-choti-kahani" },
    { label: "bidhoba chodar kahini", value: "bidhoba-chodar-kahini" },
    { label: "blackmail choti golpo", value: "blackmail-choti-golpo" },
    { label: "blowjob bangla choti", value: "blowjob-bangla-choti" },
    { label: "boro dudh choda", value: "boro-dudh-choda" },
    { label: "boudi pod mara", value: "boudi-pod-mara" },
    { label: "boudi porokia choti kahini", value: "boudi-porokia-choti-kahini" },
    { label: "chakor monib er chudachudir kahini", value: "chakor-monib-er-chudachudir-kahini" },
    { label: "chodon choti", value: "chodon-choti" },
    { label: "choti golpo live", value: "choti-golpo-live" },
    { label: "debr vabi panu golpo", value: "debr-vabi-panu-golpo" },
    { label: "desi choti golpo", value: "desi-choti-golpo" },
    { label: "desi sex golpo", value: "desi-sex-golpo" },
    { label: "dual sex kahini", value: "dual-sex-kahini" },
    { label: "dudh chodar choti golpo", value: "dudh-chodar-choti-golpo" },
    { label: "erotic sex story", value: "erotic-sex-story" },
    { label: "ex girlfriend sex story", value: "ex-girlfriend-sex-story" },
    { label: "family xxx story", value: "family-xxx-story" },
    { label: "girlfriend choti golpo", value: "girlfriend-choti-golpo" },
    { label: "group choti golpo", value: "group-choti-golpo" },
    { label: "hot choti sex", value: "hot-choti-sex" },
    { label: "husband wife sex choti", value: "husband-wife-sex-choti" },
    { label: "incest choti", value: "incest-choti" },
    { label: "indian bengali sex story", value: "indian-bengali-sex-story" },
    { label: "jouno milon mukh choda", value: "jouno-milon-mukh-choda" },
    { label: "kajer masir pod mara", value: "kajer-masir-pod-mara" },
    { label: "kajer mohila ke choda", value: "kajer-mohila-ke-choda" },
    { label: "kakima choti", value: "kakima-choti" },
    { label: "kochi voda choda", value: "kochi-voda-choda" },
    { label: "kolkata bengali choti kahini", value: "kolkata-bengali-choti-kahini" },
    { label: "kolkta virgin girl choda story", value: "kolkta-virgin-girl-choda-story" },
    { label: "latest choti hot golpo", value: "latest-choti-hot-golpo" },
    { label: "lesbian choti kahini bengali", value: "lesbian-choti-kahini-bengali" },
    { label: "ma chele biye incest choti golpo", value: "ma-chele-biye-incest-choti-golpo" },
    { label: "ma xxx fuck choti", value: "ma-xxx-fuck-choti" },
    { label: "maa fuck choti", value: "maa-fuck-choti" },
    { label: "magi chodar golpo", value: "magi-chodar-golpo" },
    { label: "malkin o kajer lok choti golpo", value: "malkin-o-kajer-lok-choti-golpo" },
    { label: "mom son sex story bangla", value: "mom-son-sex-story-bangla" },
    { label: "nani ke choda", value: "nani-ke-choda" },
    { label: "new bengali choti", value: "new-bengali-choti" },
    { label: "new choti kahini", value: "new-choti-kahini" },
    { label: "new choti list", value: "new-choti-list" },
    { label: "online choti golpo 2026", value: "online-choti-golpo-2026" },
    { label: "pacha chodar golpo", value: "pacha-chodar-golpo" },
    { label: "panu kahini bd", value: "panu-kahini-bd" },
    { label: "paribarik choti kahini", value: "paribarik-choti-kahini" },
    { label: "premikar ma hot choti golpo", value: "premikar-ma-hot-choti-golpo" },
    { label: "sex golpo jor kore chodar", value: "sex-golpo-jor-kore-chodar" },
    { label: "sex story new", value: "sex-story-new" },
    { label: "sexy kochi gud", value: "sexy-kochi-gud" },
    { label: "threesome bangla sex story", value: "threesome-bangla-sex-story" },
    { label: "toilet e chodar golpo", value: "toilet-e-chodar-golpo" },
    { label: "virgin girl choda", value: "virgin-girl-choda" },
    { label: "voda fuck kore choda", value: "voda-fuck-kore-choda" },
    { label: "wife swap choti story", value: "wife-swap-choti-story" },
    { label: "xxx bangla choti", value: "xxx-bangla-choti" },
    { label: "xxx porn story", value: "xxx-porn-story" },
    { label: "আম্মুকে চোদার গল্প", value: "আম্মুকে-চোদার-গল্প" },
    { label: "কাকি ভাতিজা চোদাচুদি", value: "কাকি-ভাতিজা-চোদাচুদি" },
    { label: "কাকিমা পানু কাহিনী by bdsexstory", value: "কাকিমা-পানু-কাহিনী-by-bdsexstory" },
    { label: "কাকোল্ড সেক্স চটি", value: "কাকোল্ড-সেক্স-চটি" },
    { label: "কাকোল্ড সেক্স বাংলা চটি", value: "কাকোল্ড-সেক্স-বাংলা-চটি" },
    { label: "কাকোল্ড সেক্স বাংলা চটি by bdsexstory", value: "কাকোল্ড-সেক্স-বাংলা-চটি-by-bdsexstory" },
    { label: "খালাতো বোন চটি গল্প", value: "খালাতো-বোন-চটি-গল্প" },
    { label: "খালাতো বোনের গুদ চুদা", value: "খালাতো-বোনের-গুদ-চুদা" },
    { label: "গনচোদা চুদির সেক্স স্টোর", value: "গনচোদা-চুদির-সেক্স-স্টোর" },
    { label: "গার্লফ্রেন্ড বয়ফ্রেন্ড", value: "গার্লফ্রেন্ড-বয়ফ্রেন্ড" },
    { label: "ছাত্রের মায়ের সাথে পরকী", value: "ছাত্রের-মায়ের-সাথে-পরকী" },
    { label: "ধারাবাহিক গুদ চোদার সেক্", value: "ধারাবাহিক-গুদ-চোদার-সেক্" },
    { label: "পাছা চোদার কাহিনী", value: "পাছা-চোদার-কাহিনী" },
    { label: "পারিবারিক পরকীয়া চটি কা", value: "পারিবারিক-পরকীয়া-চটি-কা" },
    { label: "পিসিকে চোদার কাহিনী", value: "পিসিকে-চোদার-কাহিনী" },
    { label: "পোদের ছিদ্রে বীর্যপাত", value: "পোদের-ছিদ্রে-বীর্যপাত" },
    { label: "বাংলাদেশী নতুন সেক্স কাহ", value: "বাংলাদেশী-নতুন-সেক্স-কাহ" },
    { label: "বাবা ছেলে মিলে মাকে চোদা", value: "বাবা-ছেলে-মিলে-মাকে-চোদা" },
    { label: "মা ছেলে ধারাবাহিক চটি গল্", value: "মা-ছেলে-ধারাবাহিক-চটি-গল্" },
    { label: "মা বোনের গুদ মারা", value: "মা-বোনের-গুদ-মারা" },
    { label: "মায়ের পুটকির ছ্যাদা চোদ", value: "মায়ের-পুটকির-ছ্যাদা-চোদ" },
    { label: "মাসিকে চোদার গল্প", value: "মাসিকে-চোদার-গল্প" },
    { label: "রসালো ভোদায় গাদন", value: "রসালো-ভোদায়-গাদন" },
    { label: "সত্যি চটি গল্প", value: "সত্যি-চটি-গল্প" },
    { label: "স্বামী স্ত্রী চোদাচুদির", value: "স্বামী-স্ত্রী-চোদাচুদির" },
    { label: "হিজাবি মাগীর গুদের চোদার", value: "হিজাবি-মাগীর-গুদের-চোদার" },
];
class BdSexStory {
    constructor() {
        this.id = 'bdsexstory';
        this.name = 'BD Sex Story';
        this.icon = 'src/bn/bdsexstory/icon.png';
        this.site = 'https://bdsexstory.online';
        this.version = '1.1.4';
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
            tag: {
                label: 'ট্যাগ / Tag',
                value: '',
                options: TAGS,
                type: 'Picker',
            },
        };
    }
    async request(url) {
        const response = await (0, fetch_1.fetchApi)(url);
        if (!response.ok) {
            throw Object.assign(new Error(`BD Sex Story: HTTP ${response.status}.`), {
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
        const tag = options?.filters?.tag?.value || '';
        if (tag) {
            return this.listingPage(`tag/${enc(tag)}/`, pageNo);
        }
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
            throw new Error('BD Sex Story: no title was found.');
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
            // One post = one complete story (its in-post pages are joined
            // by parseChapter).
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
            '.jp-relatedposts')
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
            throw new Error('BD Sex Story: invalid page address.');
        return url.href;
    }
}
exports.default = new BdSexStory();
