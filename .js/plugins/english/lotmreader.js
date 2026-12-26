"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const novelStatus_1 = require("@libs/novelStatus");
const cheerio_1 = require("cheerio");
const BOOKS = [
    {
        path: 'book/lotm/webnovel',
        slug: 'lotm',
        translation: 'webnovel',
        name: 'Lord of the Mysteries (Webnovel)',
        keywords: 'lotm lord of the mysteries webnovel fool klein',
        fallbackCover: 'https://beyonder.pages.dev/_app/immutable/assets/web-lotm-cover.wk6YOV_J.jpg',
    },
    {
        path: 'book/lotm/oldtl',
        slug: 'lotm',
        translation: 'oldtl',
        name: 'Lord of the Mysteries (Old TL)',
        keywords: 'lotm lord of the mysteries old tl oldtl old translation fool klein',
        fallbackCover: 'https://beyonder.pages.dev/_app/immutable/assets/web-lotm-cover.wk6YOV_J.jpg',
    },
    {
        path: 'book/coi/webnovel',
        slug: 'coi',
        translation: 'webnovel',
        name: 'Circle of Inevitability',
        keywords: 'coi circle of inevitability sequel mysteries',
        fallbackCover: 'https://beyonder.pages.dev/_app/immutable/assets/web-coi-cover.BZ0jRmfY.jpg',
    },
];
const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
class LotmReader {
    constructor() {
        this.id = 'lotmreader';
        this.name = 'Lord of the Mysteries';
        this.icon = 'src/en/lotmreader/icon.png';
        this.site = 'https://beyonder.pages.dev';
        this.version = '1.0.2';
        this.imageRequestInit = {
            headers: {
                Referer: 'https://beyonder.pages.dev/',
            },
        };
        /**
         * Book slug -> page HTML fetched in the last minute. popularNovels,
         * parseNovel and parseSuggestions all read the same two book pages,
         * and apps commonly call them back to back — without this, opening
         * one novel downloads the same ~800 KB page several times.
         */
        this.bookPageCache = new Map();
    }
    async request(url) {
        const response = await (0, fetch_1.fetchApi)(url);
        const challenged = response.headers?.get?.('cf-mitigated') === 'challenge' ||
            response.status === 403 ||
            response.status === 503;
        if (!response.ok) {
            throw Object.assign(new Error(challenged
                ? 'Lord of the Mysteries: Cloudflare is blocking requests. Open the plugin in WebView, solve the check, then try again.'
                : `Lord of the Mysteries: HTTP ${response.status}.`), { status: response.status });
        }
        return response;
    }
    /** Prerendered HTML of /book/<slug>/ (cached for a minute). */
    bookPage(slug) {
        const cached = this.bookPageCache.get(slug);
        if (cached && Date.now() - cached.at < 60000)
            return cached.html;
        const html = (async () => {
            const text = await (await this.request(`${this.site}/book/${slug}/`)).text();
            if (!text.includes('/read/'))
                throw new Error('Lord of the Mysteries: book page not found.');
            return text;
        })();
        this.bookPageCache.set(slug, { at: Date.now(), html });
        // A failed fetch must not poison the cache for the next minute.
        html.catch(() => {
            if (this.bookPageCache.get(slug)?.html === html)
                this.bookPageCache.delete(slug);
        });
        return html;
    }
    /** Cover address scraped from the book page, fallback if that fails. */
    async coverFor(book) {
        try {
            const $ = (0, cheerio_1.load)(await this.bookPage(book.slug));
            const src = $('img[alt$=" cover"]').first().attr('src') ||
                $('img[src*="-cover."]').first().attr('src');
            if (src)
                return new URL(src, `${this.site}/`).href;
        }
        catch {
            // Offline or site changed: the fallback may still load.
        }
        return book.fallbackCover;
    }
    async toNovelItems(books) {
        return Promise.all(books.map(async (book) => ({
            name: book.name,
            path: book.path,
            cover: await this.coverFor(book),
        })));
    }
    async popularNovels(pageNo, _options) {
        // The site has exactly three book entries; latest is the same list.
        if (pageNo > 1)
            return [];
        return this.toNovelItems(BOOKS);
    }
    async searchNovels(searchTerm, pageNo) {
        if (pageNo > 1)
            return [];
        const tokens = searchTerm.toLowerCase().split(/\s+/).filter(Boolean);
        if (!tokens.length)
            return [];
        const matches = BOOKS.filter(book => {
            const haystack = `${book.name} ${book.keywords}`.toLowerCase();
            return tokens.every(token => haystack.includes(token));
        });
        return this.toNovelItems(matches);
    }
    /** Accepts book/<slug>/<translation>, with or without slashes around. */
    parseNovelPath(novelPath) {
        const match = /book\/(lotm|coi)\/(webnovel|oldtl)/.exec(novelPath);
        const book = match &&
            BOOKS.find(b => b.slug === match[1] && b.translation === match[2]);
        if (!book)
            throw new Error('Lord of the Mysteries: invalid novel address.');
        return book;
    }
    async parseNovel(novelPath) {
        const book = this.parseNovelPath(novelPath);
        const $ = (0, cheerio_1.load)(await this.bookPage(book.slug));
        const author = clean($('h2').first().text()).replace(/^By:\s*/i, '');
        // The synopsis block is rendered twice (desktop + mobile); the
        // first copy is the whole text.
        const summary = clean($('p.whitespace-pre-line').first().text());
        const edition = book.translation === 'oldtl'
            ? 'Old Translation edition.'
            : book.slug === 'lotm'
                ? 'Webnovel translation, with illustrations and notes.'
                : '';
        const chapters = [];
        const seen = new Set();
        $('a[href*="/read/"]').each((_, el) => {
            const href = $(el).attr('href') || '';
            const row = /\/read\/(lotm|coi)\/(webnovel|oldtl)\/(\d+)\/?$/.exec(href);
            if (!row || row[1] !== book.slug)
                return;
            const number = Number(row[3]);
            // The "Select Source" dialog also links chapter 1 of each
            // translation; only the real chapter rows carry a CHAPTER label.
            const label = clean($(el).find('span').first().text());
            if (label !== `CHAPTER ${number}` || seen.has(number))
                return;
            seen.add(number);
            const title = clean($(el).find('span.font-bold').first().text());
            const badge = clean($(el).find('span.badge').first().text());
            chapters.push({
                name: `Chapter ${number}` +
                    (title ? `: ${title}` : '') +
                    (badge ? ` (${badge})` : ''),
                path: `read/${book.slug}/${book.translation}/${number}`,
                chapterNumber: number,
            });
        });
        chapters.sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0));
        if (!chapters.length)
            throw new Error('Lord of the Mysteries: no chapters were found.');
        return {
            name: book.name,
            path: book.path,
            cover: await this.coverFor(book),
            summary: [summary, edition].filter(Boolean).join('\n\n'),
            author: author || 'Cuttlefish That Loves Diving',
            status: novelStatus_1.NovelStatus.Unknown,
            chapters,
        };
    }
    /** The other two book entries on the site. */
    async parseSuggestions(novelPath) {
        const book = this.parseNovelPath(novelPath);
        return this.toNovelItems(BOOKS.filter(b => b.path !== book.path));
    }
    async parseChapter(chapterPath) {
        const match = /read\/(lotm|coi)\/(webnovel|oldtl)\/(\d+)/.exec(chapterPath);
        if (!match)
            throw new Error('Lord of the Mysteries: invalid chapter address.');
        const [, slug, translation, number] = match;
        if (slug === 'coi' && translation === 'oldtl')
            throw new Error('Lord of the Mysteries: invalid chapter address.');
        const html = await (await this.request(`${this.site}/read/${slug}/${translation}/${number}/`)).text();
        const $ = (0, cheerio_1.load)(html);
        const article = $('article.chapter-content').first();
        if (!article.length)
            throw new Error('Lord of the Mysteries: chapter content was not found.');
        // Site chrome that can appear inside the article, plus the
        // chapter title (the reader shows its own) and footnote
        // back-links.
        article
            .find('script, style, nav, button, dialog, form, select, input, ' +
            'svg, iframe, h1, a.footnote-back')
            .remove();
        // The repeated volume cover at the top of every chapter.
        article.find('figure').each((_, el) => {
            const img = $(el).find('img').first();
            if ((img.attr('alt') || '') === 'Cover Image' ||
                (img.attr('class') || '').includes('hidden-caption')) {
                $(el).remove();
            }
        });
        // Footnotes: keep each note once, as readable numbered text.
        // Markers in the body stay as their superscript number.
        const notes = [];
        article.find('section#footnotes li').each((_, el) => {
            const text = clean($(el).text());
            if (text)
                notes.push(text);
        });
        article.find('section#footnotes').remove();
        article.find('a.footnote-ref').each((_, el) => {
            $(el).replaceWith($(el).html() || '');
        });
        // Illustrations stay inline; make their addresses absolute.
        article.find('img').each((_, el) => {
            const src = $(el).attr('src') || $(el).attr('data-src') || '';
            let absolute = '';
            try {
                absolute = new URL(src, `${this.site}/`).href;
            }
            catch {
                absolute = '';
            }
            if (!/^https?:\/\//.test(absolute)) {
                $(el).remove();
                return;
            }
            const alt = $(el).attr('alt') || '';
            for (const attr of Object.keys(el.attribs || {}))
                $(el).removeAttr(attr);
            $(el).attr('src', absolute);
            if (alt && alt !== 'Cover Image')
                $(el).attr('alt', alt);
        });
        // Figure captions become plain caption paragraphs; other links
        // unwrap to their text.
        article.find('figure').each((_, el) => {
            const caption = clean($(el).find('figcaption').first().text());
            $(el).find('figcaption').remove();
            if (caption) {
                const paragraph = $('<p></p>');
                paragraph.append($('<em></em>').text(caption));
                $(el).after(paragraph);
            }
        });
        article.find('a').each((_, el) => {
            $(el).replaceWith($(el).html() || '');
        });
        // Drop styling attributes the reader does not need.
        article.find('*').each((_, el) => {
            if (el.type !== 'tag' || el.name === 'img')
                return;
            for (const attr of Object.keys(el.attribs || {}))
                $(el).removeAttr(attr);
        });
        article.find('p').each((_, el) => {
            if (!clean($(el).text()) && !$(el).find('img').length)
                $(el).remove();
        });
        let content = (article.html() || '').trim();
        if (notes.length) {
            const escape = (text) => text
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            content +=
                '\n<hr/><p><strong>Notes</strong></p>' +
                    notes
                        .map((note, i) => `<p>[${i + 1}] ${escape(note)}</p>`)
                        .join('\n');
        }
        if (clean(article.text()).length < 100)
            throw new Error('Lord of the Mysteries: chapter content was empty.');
        return content;
    }
    resolveUrl(path) {
        // Novel paths encode the translation (book/lotm/oldtl); the real
        // site page is book/lotm/.
        const novel = /book\/(lotm|coi)\/(webnovel|oldtl)/.exec(path);
        if (novel)
            return `${this.site}/book/${novel[1]}/`;
        const url = new URL(path, `${this.site}/`);
        if (url.origin !== this.site)
            throw new Error('Lord of the Mysteries: invalid page address.');
        return url.href;
    }
}
exports.default = new LotmReader();
