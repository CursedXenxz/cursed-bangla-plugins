"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// 69书吧 (69shuba.com) — Chinese web novels.
//
// Site shape (checked 2026-12-21 against the live site's public pages
// and long-standing community sources for the same template):
// - Pages are GBK-encoded. Responses are decoded from the raw bytes
//   (strict UTF-8 first, GBK fallback) so the plugin works whether the
//   app hands over the original GBK bytes or text already transcoded
//   to UTF-8. Search queries must be GBK percent-encoded.
// - Rankings: /novels/<rank>_0_0_<page>.htm (monthvisit, weekvisit,
//   allvote). Categories: /novels/class/<0-12>.htm, further pages
//   /novels/class/<id>/<page>.htm; completed only: /novels/full/…
//   List cards are <li> in ul#article_list_content (rankings and
//   categories) or div.newbox (search); covers lazy-load via
//   data-src with a nocover.jpg placeholder in src.
// - A novel page is /book/<id>.htm (og:novel:* meta, .booknav2,
//   .bookimg2, .navtxt summary). The full chapter list is a separate
//   page, /book/<id>/, whose #catalog lists newest first, so it is
//   reversed into reading order. Chapters are /txt/<id>/<chapter-id>.
// - Chapter text is in div.txtnav. Some chapters ship their
//   paragraphs shuffled with a reorder map in a following <script>
//   (the site's own script puts them back in order for readers);
//   when that map is present it is applied here the same way.
// - The site sits behind Cloudflare: a challenge response is reported
//   as an error so the app can offer its WebView verification, after
//   which the same requests carry the user's clearance.
const fetch_1 = require("@libs/fetch");
const urlencode_1 = require("@libs/urlencode");
const novelStatus_1 = require("@libs/novelStatus");
const cheerio_1 = require("cheerio");
const CATEGORIES = [
    { label: '排行榜 / Rankings', value: '' },
    { label: '全部 / All', value: '0' },
    { label: '玄幻魔法', value: '1' },
    { label: '修真武侠', value: '2' },
    { label: '言情小说', value: '3' },
    { label: '历史军事', value: '4' },
    { label: '游戏竞技', value: '5' },
    { label: '科幻空间', value: '6' },
    { label: '悬疑惊悚', value: '7' },
    { label: '同人小说', value: '8' },
    { label: '都市小说', value: '9' },
    { label: '官场职场', value: '10' },
    { label: '穿越时空', value: '11' },
    { label: '青春校园', value: '12' },
];
const RANKS = [
    { label: '月点击榜 / Monthly', value: 'monthvisit' },
    { label: '周点击榜 / Weekly', value: 'weekvisit' },
    { label: '总推荐榜 / Recommended', value: 'allvote' },
];
const clean = (text) => text.replace(/\s+/g, ' ').trim();
const escapeHtml = (text) => text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
class Shuba69 {
    constructor() {
        this.id = '69shuba';
        this.name = '69书吧';
        this.icon = 'src/cn/69shuba/icon.png';
        this.site = 'https://www.69shuba.com';
        this.version = '1.0.0';
        this.imageRequestInit = {
            headers: {
                Referer: 'https://www.69shuba.com/',
            },
        };
        this.filters = {
            category: {
                label: '分类 / Category',
                value: '',
                options: CATEGORIES,
                type: 'Picker',
            },
            rank: {
                label: '排行榜 / Ranking',
                value: 'monthvisit',
                options: RANKS,
                type: 'Picker',
            },
            status: {
                label: '状态 / Status',
                value: 'all',
                options: [
                    { label: '全部 / All', value: 'all' },
                    { label: '完本 / Completed', value: 'full' },
                ],
                type: 'Picker',
            },
        };
        this.headers = {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9',
            Referer: 'https://www.69shuba.com/',
        };
        /** Novel page HTML, briefly cached so Suggestions reuses it. */
        this.novelCache = new Map();
    }
    decode(bytes) {
        try {
            // Already UTF-8 (transcoded by the app, or a UTF-8 page).
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        }
        catch {
            return new TextDecoder('gbk').decode(bytes);
        }
    }
    async fetchHtml(url, init) {
        const response = await (0, fetch_1.fetchApi)(url, {
            ...init,
            headers: { ...this.headers, ...(init?.headers || {}) },
        });
        const bytes = response.arrayBuffer
            ? await response.arrayBuffer()
            : new TextEncoder().encode(await response.text()).buffer;
        const html = this.decode(bytes);
        if (/Just a moment|cf-browser-verification|challenge-platform|_cf_chl_opt/i.test(html)) {
            throw Object.assign(new Error('69书吧: Cloudflare verification needed. Open the site in the app WebView once, complete the check, then retry.'), { status: response.status });
        }
        if (!response.ok) {
            throw Object.assign(new Error(`69书吧: HTTP ${response.status}.`), {
                status: response.status,
            });
        }
        return { html, finalUrl: response.url || url };
    }
    coverFor(id) {
        return `https://cdn.cdnshu.com/files/article/image/${Math.floor(Number(id) / 1000)}/${id}/${id}s.jpg`;
    }
    coverFrom(img, id) {
        const src = img.attr('data-src') ||
            img.attr('data-original') ||
            img.attr('src') ||
            '';
        if (!src || /nocover|no-cover|loading\.gif|placeholder/i.test(src)) {
            return this.coverFor(id);
        }
        return new URL(src, this.site).href;
    }
    /** Ranking / category / search cards share the same <li> shape. */
    parseList(html) {
        const $ = (0, cheerio_1.load)(html);
        const novels = [];
        const seen = new Set();
        $('ul#article_list_content li, div.newbox ul li, div.newlistbox ul li').each((_, el) => {
            const card = $(el);
            const titleLink = card
                .find('h3 a[href*="/book/"]')
                .last();
            const link = titleLink.length
                ? titleLink
                : card.find('a[href*="/book/"]').filter((__, a) => Boolean(clean($(a).text()))).first();
            const href = link.attr('href') || '';
            const match = href.match(/\/book\/(\d+)\.htm/);
            const name = clean(link.text());
            if (!match || !name || seen.has(match[1]))
                return;
            seen.add(match[1]);
            novels.push({
                name,
                path: `/book/${match[1]}.htm`,
                cover: this.coverFrom(card.find('img').first(), match[1]),
            });
        });
        return novels;
    }
    async popularNovels(pageNo, options) {
        const page = Math.max(1, pageNo);
        let path;
        if (options?.showLatestNovels) {
            path =
                page === 1 ? '/novels/class/0.htm' : `/novels/class/0/${page}.htm`;
        }
        else {
            const category = options?.filters?.category?.value ?? '';
            const completed = options?.filters?.status?.value === 'full';
            if (category === '' && !completed) {
                const rank = options?.filters?.rank?.value || 'monthvisit';
                path = `/novels/${rank}_0_0_${page}.htm`;
            }
            else {
                // Completed has no ranking list, so it browses the completed
                // section (all categories when Rankings was selected).
                const section = completed ? 'full' : 'class';
                const id = category === '' ? '0' : category;
                path =
                    page === 1
                        ? `/novels/${section}/${id}.htm`
                        : `/novels/${section}/${id}/${page}.htm`;
            }
        }
        const { html } = await this.fetchHtml(`${this.site}${path}`);
        return this.parseList(html);
    }
    bookId(novelPath) {
        const match = novelPath.match(/(?:book|txt)\/(\d+)/) ||
            novelPath.match(/(\d+)(?:\.htm)?\/?$/);
        if (!match)
            throw new Error('69书吧: invalid novel path.');
        return match[1];
    }
    async novelHtml(id) {
        const cached = this.novelCache.get(id);
        if (cached && Date.now() - cached.at < 60000)
            return cached.html;
        const { html } = await this.fetchHtml(`${this.site}/book/${id}.htm`);
        this.novelCache.set(id, { html, at: Date.now() });
        return html;
    }
    async parseNovel(novelPath) {
        const id = this.bookId(novelPath);
        const html = await this.novelHtml(id);
        const $ = (0, cheerio_1.load)(html);
        const meta = (property) => clean($(`meta[property="${property}"]`).attr('content') || '');
        const name = meta('og:novel:book_name') ||
            clean($('div.booknav2 h1').first().text()) ||
            '69书吧';
        const author = meta('og:novel:author') ||
            clean($('div.booknav2 p a[href*="author"]').first().text()) ||
            undefined;
        const coverImg = $('div.bookimg2 img').first();
        const cover = coverImg.length
            ? this.coverFrom(coverImg, id)
            : meta('og:image') || this.coverFor(id);
        const summary = clean($('div.navtxt').first().text()).replace(/^简介[：:]?\s*/, '') ||
            meta('og:description') ||
            undefined;
        const genres = [];
        const category = meta('og:novel:category');
        if (category)
            genres.push(category);
        const tagMatch = html.match(/tags:\s*['"]([^'"]+)['"]/);
        if (tagMatch) {
            for (const tag of tagMatch[1].split(/[|,]/)) {
                const value = clean(tag);
                if (value && !genres.includes(value))
                    genres.push(value);
            }
        }
        const statusText = `${meta('og:novel:status')} ${clean($('div.booknav2').first().text())}`;
        const status = /完结|完結|全本|完本/.test(statusText)
            ? novelStatus_1.NovelStatus.Completed
            : /连载|連載/.test(statusText)
                ? novelStatus_1.NovelStatus.Ongoing
                : novelStatus_1.NovelStatus.Unknown;
        // Full chapter list: /book/<id>/, newest first on the site.
        let chapters = [];
        for (const catalogPath of [`/book/${id}/`, `/${id}/`]) {
            try {
                const { html: catalogHtml } = await this.fetchHtml(`${this.site}${catalogPath}`);
                const $$ = (0, cheerio_1.load)(catalogHtml);
                const seen = new Set();
                const found = [];
                $$('#catalog ul li a[href*="/txt/"], #catalog a[href*="/txt/"]').each((_, el) => {
                    const href = $$(el).attr('href') || '';
                    const match = href.match(/\/txt\/(\d+)\/(\d+)/);
                    const chapterName = clean($$(el).text());
                    if (!match || match[1] !== id || !chapterName)
                        return;
                    const path = `/txt/${match[1]}/${match[2]}`;
                    if (seen.has(path))
                        return;
                    seen.add(path);
                    found.push({ name: chapterName, path });
                });
                if (found.length) {
                    chapters = found.reverse();
                    break;
                }
            }
            catch {
                // Try the next catalog address; an empty list is reported below.
            }
        }
        chapters.forEach((chapter, index) => {
            chapter.chapterNumber = index + 1;
        });
        return {
            name,
            path: `/book/${id}.htm`,
            cover,
            summary,
            author,
            status,
            genres: genres.join(', ') || undefined,
            chapters,
        };
    }
    async parseSuggestions(novelPath) {
        try {
            const id = this.bookId(novelPath);
            const html = await this.novelHtml(id);
            const $ = (0, cheerio_1.load)(html);
            const novels = [];
            const seen = new Set([id]);
            // Only cards inside a related/recommended block, never the
            // navigation, latest-chapter or catalog links. Keep only the
            // innermost matching blocks so a page wrapper that happens to
            // contain a related block does not pull in unrelated links.
            const candidates = $('div, section')
                .filter((_, el) => /推荐|相关|同类|猜你喜欢|热门/.test(clean($(el).find('h2, h3, h4, .title').first().text())))
                .get()
                .filter(el => !$('div, section')
                .filter((_, inner) => inner !== el && $(inner).parents().get().includes(el))
                .filter((_, inner) => /推荐|相关|同类|猜你喜欢|热门/.test(clean($(inner).find('h2, h3, h4, .title').first().text()))).length);
            for (const el of candidates) {
                const block = $(el);
                block.find('a[href*="/book/"]').each((__, a) => {
                    const href = $(a).attr('href') || '';
                    const match = href.match(/\/book\/(\d+)\.htm/);
                    const name = clean($(a).attr('title') || $(a).text());
                    if (!match || !name || seen.has(match[1]))
                        return;
                    seen.add(match[1]);
                    const img = $(a).closest('li').find('img').first();
                    novels.push({
                        name,
                        path: `/book/${match[1]}.htm`,
                        cover: img.length
                            ? this.coverFrom(img, match[1])
                            : this.coverFor(match[1]),
                    });
                });
            }
            return novels.slice(0, 20);
        }
        catch {
            return [];
        }
    }
    /** Paragraph blocks of one chapter page, in reading order. */
    chapterParagraphs(html) {
        const $ = (0, cheerio_1.load)(html);
        const content = $('div.txtnav').first();
        if (!content.length)
            return [];
        const title = clean(content.find('h1').first().text());
        content
            .find('h1, div.txtinfo, div#txtright, div.bottom-ad, div.bottem2, script, style, ins, iframe')
            .remove();
        let blocks = [];
        const inner = content.html() || '';
        // Shuffled-paragraph chapters: a script after .txtnav carries a
        // reorder map keyed by article/chapter id (the same map the
        // site's own script applies before showing the chapter).
        const bookInfo = html.match(/bookinfo\s*=\s*\{[^}]*articleid["']?\s*[:=]\s*["']?(\d+)[^}]*chapterid["']?\s*[:=]\s*["']?(\d+)/);
        const mapScript = $('div.txtnav + script').first().text() ||
            $('script')
                .filter((_, el) => /_\d+\s*=\s*\{/.test($(el).text()))
                .first()
                .text();
        const mapMatch = mapScript.match(/_\d+\s*=\s*\{([\s\S]*?)\}/);
        if (bookInfo && mapMatch) {
            const articleKey = Number(bookInfo[1]) + 3061711;
            const chapterKey = Number(bookInfo[2]) + 3421001;
            const lineMap = new Map();
            for (const pair of mapMatch[1].matchAll(/["']?(\d+)["']?\s*:\s*["']?(\d+)["']?/g)) {
                lineMap.set((Number(pair[1]) ^ chapterKey) - articleKey, (Number(pair[2]) ^ chapterKey) - articleKey);
            }
            const raw = inner
                .replace(/&emsp;|&#8195;|\u2003/g, '')
                .split(/<br\s*\/?>\s*<br\s*\/?>/i);
            if (lineMap.size && raw.length > 2) {
                blocks = raw.flatMap((line, index) => {
                    const source = lineMap.has(index) ? raw[lineMap.get(index)] : line;
                    return (source || '').split(/<br\s*\/?>/i);
                });
                // First block repeats the chapter title, last blocks are
                // the site footer lines.
                blocks = blocks.slice(1, -2);
            }
        }
        if (!blocks.length) {
            const paragraphs = content
                .find('p')
                .map((_, el) => clean($(el).text()))
                .get()
                .filter(Boolean);
            blocks = paragraphs.length
                ? paragraphs
                : inner.split(/<br\s*\/?>/i);
        }
        const adLine = /^(69书吧|www\.69shuba\.|最新网址|请记住本书|天才一秒记住|本章未完|点击下一页|\(本章完\)|（本章完）)/;
        const result = [];
        for (const block of blocks) {
            const text = clean((0, cheerio_1.load)(`<div>${block}</div>`)('div').text()).replace(/^[\u3000\s]+/, '');
            if (!text || adLine.test(text))
                continue;
            if (result.length === 0 && title && text === title)
                continue;
            result.push(text);
        }
        return result;
    }
    async parseChapter(chapterPath) {
        let url = this.resolveUrl(chapterPath);
        const visited = new Set();
        const paragraphs = [];
        // Follow multi-page chapters (下一页), never 下一章.
        for (let page = 0; page < 5 && !visited.has(url); page++) {
            visited.add(url);
            const { html } = await this.fetchHtml(url);
            paragraphs.push(...this.chapterParagraphs(html));
            const $ = (0, cheerio_1.load)(html);
            const next = $('a')
                .filter((_, el) => clean($(el).text()).includes('下一页'))
                .first()
                .attr('href');
            if (!next)
                break;
            const nextUrl = new URL(next, this.site).href;
            if (!/\/txt\/\d+\//.test(nextUrl) || nextUrl === url)
                break;
            url = nextUrl;
        }
        if (!paragraphs.length) {
            throw new Error('69书吧: chapter text not found.');
        }
        return paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join('\n');
    }
    async searchNovels(searchTerm, pageNo) {
        const term = searchTerm.trim();
        if (!term)
            return [];
        const body = `searchkey=${(0, urlencode_1.encode)(term, 'gbk')}` +
            `&searchtype=all&page=${Math.max(1, pageNo)}`;
        const { html, finalUrl } = await this.fetchHtml(`${this.site}/modules/article/search.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Referer: `${this.site}/`,
            },
            body,
        });
        if (/搜索间隔|操作过于频繁|秒后再试/.test(html)) {
            throw new Error('69书吧: search is cooling down, retry in a few seconds.');
        }
        const novels = this.parseList(html);
        if (novels.length)
            return novels;
        // An exact single match redirects straight to the novel page.
        const single = finalUrl.match(/\/book\/(\d+)\.htm/);
        if (single && /booknav2|navtxt/.test(html)) {
            const $ = (0, cheerio_1.load)(html);
            const name = clean($('meta[property="og:novel:book_name"]').attr('content') || '') || clean($('div.booknav2 h1').first().text());
            if (name) {
                return [
                    {
                        name,
                        path: `/book/${single[1]}.htm`,
                        cover: this.coverFor(single[1]),
                    },
                ];
            }
        }
        return [];
    }
    resolveUrl(path) {
        if (path.startsWith('http')) {
            const url = new URL(path);
            if (!/(^|\.)69shuba\.com$/.test(url.hostname)) {
                throw new Error('69书吧: unexpected host.');
            }
            return `${this.site}${url.pathname}${url.search}`;
        }
        return `${this.site}${path.startsWith('/') ? '' : '/'}${path}`;
    }
}
exports.default = new Shuba69();
