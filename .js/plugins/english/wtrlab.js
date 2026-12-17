"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
/** Titles embed glossary markers like %{Pocket Monsters|UG9rw6ltb24}. */
const cleanText = (value) => (value || '').replace(/%\{([^|}]+)(?:\|[^}]*)?\}/g, '$1').trim();
const escapeHtml = (value) => value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
class WtrLab {
    constructor() {
        this.id = 'wtrlab';
        this.name = 'WTR-LAB';
        this.icon = 'src/en/wtrlab/icon.png';
        this.site = 'https://wtr-lab.com';
        this.version = '1.1.1';
        this.imageRequestInit = {
            headers: {
                Referer: 'https://wtr-lab.com/',
            },
        };
        /** Cover source path -> final signed image URL, for this app session. */
        this.coverCache = new Map();
        /** Cover source path -> in-flight resolve, so duplicates share one HEAD. */
        this.coverInFlight = new Map();
        /**
         * Novel path -> pageProps fetched in the last minute. parseNovel and
         * parseSuggestions both need the same page, and apps commonly call
         * them back to back — without this, opening one novel hits the site
         * twice for identical HTML.
         */
        this.novelPageCache = new Map();
    }
    async request(url, init) {
        const response = await (0, fetch_1.fetchApi)(url, init);
        const challenged = response.headers?.get?.('cf-mitigated') === 'challenge' ||
            response.status === 403 ||
            response.status === 503;
        if (!response.ok) {
            throw Object.assign(new Error(challenged
                ? 'WTR-LAB: Cloudflare is blocking requests. Open the plugin in WebView, solve the check, then try again.'
                : `WTR-LAB: HTTP ${response.status}.`), { status: response.status });
        }
        return response;
    }
    async requestJson(url, init) {
        return (await this.request(url, init)).json();
    }
    postJson(url, body) {
        return this.requestJson(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
    }
    /**
     * Turn a site cover address into the final signed image URL (see the
     * header comment). Falls back to the original address if resolving
     * fails, so a cover is never lost entirely.
     */
    async resolveCover(image) {
        if (!image)
            return undefined;
        let absolute;
        try {
            absolute = new URL(image, this.site).href;
        }
        catch {
            return undefined;
        }
        const match = /^https?:\/\/img\.wtr-lab\.com\/cdn\/(.+?)(?:\?.*)?$/.exec(absolute);
        if (!match)
            return absolute;
        const src = match[1];
        const cached = this.coverCache.get(src);
        if (cached)
            return cached;
        const inFlight = this.coverInFlight.get(src);
        if (inFlight)
            return inFlight;
        const resolving = (async () => {
            try {
                const response = await (0, fetch_1.fetchApi)(`${this.site}/api/v2/img?src=${encodeURIComponent(src)}`, { method: 'HEAD', headers: { Referer: `${this.site}/` } });
                const finalUrl = response.url || '';
                if (response.ok && /^https:\/\/img\.wtr-lab\.com\//.test(finalUrl)) {
                    this.coverCache.set(src, finalUrl);
                    return finalUrl;
                }
            }
            catch {
                // Offline or challenged: hand back the site address and let the
                // app's image loader try (imageRequestInit Referer may be enough).
            }
            return absolute;
        })();
        this.coverInFlight.set(src, resolving);
        try {
            return await resolving;
        }
        finally {
            this.coverInFlight.delete(src);
        }
    }
    async toNovelItems(series) {
        const items = series.filter(s => s.raw_id && s.slug && s.data?.title);
        // Resolve covers two at a time, not all at once: a list page holds
        // 10-15 novels (12 for suggestions), and firing that many HEAD
        // requests at the Cloudflare-fronted main site in one burst is
        // exactly the pattern that gets an IP challenged or blocked.
        const novels = [];
        for (let i = 0; i < items.length; i += 2) {
            novels.push(...(await Promise.all(items.slice(i, i + 2).map(async (s) => ({
                name: cleanText(s.data?.title),
                path: `en/novel/${s.raw_id}/${s.slug}`,
                cover: await this.resolveCover(s.data?.image),
            })))));
        }
        return novels;
    }
    async popularNovels(pageNo, options) {
        if (options?.showLatestNovels) {
            const data = await this.postJson(`${this.site}/api/home/recent`, {
                page: pageNo,
            });
            const series = (data?.data || []).map((row) => row?.serie);
            return this.toNovelItems(series);
        }
        const url = `${this.site}/en/novel-list?orderBy=view&order=desc` +
            `&page=${pageNo}`;
        const html = await (await this.request(url)).text();
        const $ = (0, cheerio_1.load)(html);
        const nextData = $('#__NEXT_DATA__').html();
        if (!nextData)
            throw new Error('WTR-LAB: novel list not found.');
        const series = JSON.parse(nextData)?.props?.pageProps?.series || [];
        return this.toNovelItems(series);
    }
    async searchNovels(searchTerm, pageNo) {
        // The site's search returns a single page of up to 10 results.
        if (pageNo > 1 || !searchTerm.trim())
            return [];
        const data = await this.postJson(`${this.site}/api/search`, {
            text: searchTerm.trim(),
        });
        return this.toNovelItems(data?.data || []);
    }
    /** Accepts en/novel/<raw_id>/<slug> and the older en/serie-<id>/<slug>. */
    parseNovelPath(novelPath) {
        const match = /(?:novel\/|serie-)(\d+)\/([^/?#]+)/.exec(novelPath);
        if (!match)
            throw new Error('WTR-LAB: invalid novel address.');
        return { rawId: Number(match[1]), slug: match[2] };
    }
    /** __NEXT_DATA__ pageProps of a novel page (cached for a minute). */
    novelPageProps(path) {
        const cached = this.novelPageCache.get(path);
        if (cached && Date.now() - cached.at < 60000)
            return cached.props;
        const props = (async () => {
            const html = await (await this.request(`${this.site}/${path}`)).text();
            const $ = (0, cheerio_1.load)(html);
            const nextData = $('#__NEXT_DATA__').html();
            if (!nextData)
                throw new Error('WTR-LAB: novel page not found.');
            return JSON.parse(nextData)?.props?.pageProps || {};
        })();
        this.novelPageCache.set(path, { at: Date.now(), props });
        // A failed fetch must not poison the cache for the next minute.
        props.catch(() => {
            if (this.novelPageCache.get(path)?.props === props)
                this.novelPageCache.delete(path);
        });
        return props;
    }
    async parseNovel(novelPath) {
        const { rawId, slug } = this.parseNovelPath(novelPath);
        const path = `en/novel/${rawId}/${slug}`;
        const pageProps = await this.novelPageProps(path);
        const serie = pageProps.serie?.serie_data || {};
        const tags = pageProps.tags || [];
        const chaptersData = await this.requestJson(`${this.site}/api/chapters/${rawId}`);
        const rows = chaptersData?.chapters || [];
        const chapters = rows
            .filter(row => row.order)
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map(row => ({
            name: cleanText(row.title) || `Chapter ${row.order}`,
            path: `${path}/chapter-${row.order}`,
            releaseTime: row.updated_at,
            chapterNumber: row.order,
        }));
        if (!chapters.length)
            throw new Error('WTR-LAB: no chapters were found.');
        return {
            name: cleanText(serie.data?.title) || slug,
            path,
            cover: await this.resolveCover(serie.data?.image),
            summary: cleanText(serie.data?.description),
            author: cleanText(serie.data?.author),
            status: serie.status === 1
                ? 'Completed'
                : serie.status === 0
                    ? 'Ongoing'
                    : 'Unknown',
            genres: tags
                .map(tag => tag.title)
                .filter(Boolean)
                .join(', '),
            chapters,
        };
    }
    /**
     * The site's own related novels (serie.recommendation), in site
     * order. Empty when the site has none for this novel — the app
     * falls back to its own suggestions then.
     */
    async parseSuggestions(novelPath) {
        const { rawId, slug } = this.parseNovelPath(novelPath);
        const pageProps = await this.novelPageProps(`en/novel/${rawId}/${slug}`);
        const recommendation = pageProps.serie?.recommendation;
        if (!Array.isArray(recommendation) || !recommendation.length)
            return [];
        const seen = new Set();
        const related = recommendation.filter((s) => {
            if (!s.raw_id || s.raw_id === rawId)
                return false;
            const key = `${s.raw_id}/${s.slug}`;
            if (seen.has(key))
                return false;
            seen.add(key);
            return true;
        });
        return this.toNovelItems(related);
    }
    async parseChapter(chapterPath) {
        const match = /(?:novel\/|serie-)(\d+)\/[^/]+\/chapter-(\d+)/.exec(chapterPath);
        if (!match)
            throw new Error('WTR-LAB: invalid chapter address.');
        const rawId = Number(match[1]);
        const chapterNo = Number(match[2]);
        const reader = await this.postJson(`${this.site}/api/reader/get`, {
            translate: 'ai',
            language: 'en',
            raw_id: rawId,
            chapter_no: chapterNo,
        });
        if (!reader?.success || !reader.content_url) {
            if (reader?.code === 'CHAPTER_LOCKED' ||
                reader?.chapter?.locked ||
                /not logged in/i.test(reader?.error || '')) {
                throw new Error('WTR-LAB: this chapter is locked. Unlock it on the site (open in WebView), then try again.');
            }
            if (reader?.requireTurnstile) {
                throw new Error('WTR-LAB: the site asked for a browser check. Open the plugin in WebView, solve it, then try again.');
            }
            throw new Error(`WTR-LAB: ${reader?.message || reader?.error || 'chapter not available.'}`);
        }
        const content = await this.requestJson(new URL(reader.content_url, this.site).href);
        const body = content?.data?.data?.body;
        if (!Array.isArray(body) || !body.length) {
            throw new Error('WTR-LAB: chapter content was empty.');
        }
        const terms = content?.data?.data?.glossary_data?.terms || [];
        const paragraphs = [];
        for (const raw of body) {
            if (typeof raw !== 'string')
                continue;
            const text = raw
                .replace(/(?:wtr-lab\s+)?※(\d+)[⛬〓]/g, (_m, index) => terms[Number(index)]?.[0] || '')
                .trim();
            if (!text)
                continue;
            const image = /<img[^>]+src=["']([^"']+)["']/i.exec(text);
            if (image) {
                const src = await this.resolveCover(image[1]);
                if (src)
                    paragraphs.push(`<p><img src="${escapeHtml(src)}"></p>`);
                continue;
            }
            paragraphs.push(`<p>${escapeHtml(text)}</p>`);
        }
        if (!paragraphs.length)
            throw new Error('WTR-LAB: chapter content was empty.');
        return paragraphs.join('\n');
    }
    resolveUrl(path) {
        const url = new URL(path, `${this.site}/`);
        if (url.origin !== this.site)
            throw new Error('WTR-LAB: invalid page address.');
        return url.href;
    }
}
exports.default = new WtrLab();
