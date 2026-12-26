"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// StoryMirror (storymirror.com) — Bengali stories.
//
// Site shape (checked 2026-12-18):
// - Section pages are server-rendered card lists with no pagination:
//   /read/bengali/story/ (curated: Highly Recommended + Editor's Choice),
//   /read/latest/bengali/story, /read/trending/bengali/story.
//   Cards link to /read/bengali/story/<slug>/<id>; the cover <img> alt
//   carries the full title (the visible caption is truncated).
// - Search and tag browsing use the site's own JSON API:
//   POST /api/v1/search { query, filter: { type: ['story'],
//   language: ['bengali'], tag?: [...] }, limit, offset }.
//   Hits carry content_id (the story id), title, author_name and cover
//   paths relative to cdn.storymirror.com. Hits carry no slug, but the
//   id alone decides the page (any slug works; the site's own search
//   page links /read/bengali/story/story/<id>), so search/tag results
//   use that form.
// - A story page holds the full text in .content-container as <p>
//   paragraphs; every story is complete in itself, so each novel has a
//   single chapter (the story). Title/author/genre come from og:title
//   ("<title> | Bengali <Genre> Story | <author>"), cover from og:image.
const fetch_1 = require("@libs/fetch");
const cheerio_1 = require("cheerio");
const PAGE_SIZE = 20;
const CDN = 'https://cdn.storymirror.com';
const STORY_PATH = /^\/read\/bengali\/story\/([a-z0-9-]+\/)?[a-z0-9]{8}$/;
const SECTIONS = [
    { label: 'সব / Recommended', value: '' },
    { label: 'সাম্প্রতিক / Latest', value: 'latest' },
    { label: 'ট্রেন্ডিং / Trending', value: 'trending' },
];
// Popular Bengali story tags on the site (counts verified 2026-12-18).
const TAGS = [
    'প্রেম',
    'ভালোবাসা',
    'সামাজিক',
    'জীবন',
    'রহস্য',
    'বন্ধুত্ব',
    'মা',
    'রোমান্টিক',
    'ভয়',
    'বিরহ',
    'পরিবার',
    'গোয়েন্দা',
    'প্রতিশোধ',
    'ইতিহাস',
    'থ্রিলার',
    'ভূত',
    'স্কুল',
];
const cleanTitle = (title) => title.replace(/\s+/g, ' ').trim();
class StoryMirror {
    constructor() {
        this.id = 'storymirror';
        this.name = 'StoryMirror';
        this.icon = 'src/bn/storymirror/icon.png';
        this.site = 'https://storymirror.com';
        this.version = '1.0.0';
        this.filters = {
            section: {
                label: 'বিভাগ / Section',
                value: '',
                options: SECTIONS,
                type: 'Picker',
            },
            tag: {
                label: 'ট্যাগ / Tag',
                value: '',
                options: [
                    { label: 'সব / All', value: '' },
                    ...TAGS.map(tag => ({ label: tag, value: tag })),
                ],
                type: 'Picker',
            },
        };
    }
    async request(url, init) {
        const response = await (0, fetch_1.fetchApi)(url, init);
        if (!response.ok) {
            throw Object.assign(new Error(`StoryMirror: HTTP ${response.status}.`), { status: response.status });
        }
        return response;
    }
    /** Section pages: curated card lists, one page only. */
    async sectionNovels(section) {
        const url = section === 'latest' || section === 'trending'
            ? `${this.site}/read/${section}/bengali/story`
            : `${this.site}/read/bengali/story/`;
        const html = await (await this.request(url)).text();
        const $ = (0, cheerio_1.load)(html);
        const novels = [];
        const seen = new Set();
        $('a[href*="/read/bengali/story/"]').each((_, el) => {
            const href = $(el).attr('href') || '';
            let path = href;
            try {
                path = new URL(href, this.site).pathname;
            }
            catch {
                return;
            }
            if (!STORY_PATH.test(path) || seen.has(path))
                return;
            const img = $(el).find('img').first();
            const name = cleanTitle(img.attr('alt') || '');
            if (!name)
                return;
            seen.add(path);
            novels.push({ name, path, cover: img.attr('src') || undefined });
        });
        return novels;
    }
    /** Search API: plain search, or tag browsing when a tag is given. */
    async searchApi(query, pageNo, tag) {
        const body = {
            query,
            filter: {
                type: ['story'],
                language: ['bengali'],
                ...(tag ? { tag: [tag] } : {}),
            },
            limit: PAGE_SIZE,
            offset: (pageNo - 1) * PAGE_SIZE,
        };
        const data = (await (await this.request(`${this.site}/api/v1/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })).json());
        const hits = Array.isArray(data) ? [] : data.hits || [];
        const novels = [];
        for (const hit of hits) {
            if (!hit.content_id || !hit.title)
                continue;
            const coverPath = hit.cover?.large ||
                hit.cover?.original ||
                hit.cover?.small ||
                hit.cover?.thumbnail;
            novels.push({
                name: cleanTitle(hit.title),
                path: `/read/bengali/story/story/${hit.content_id}`,
                cover: coverPath
                    ? coverPath.startsWith('http')
                        ? coverPath
                        : `${CDN}${coverPath}`
                    : undefined,
            });
        }
        return novels;
    }
    async popularNovels(pageNo, options) {
        const tag = options?.filters?.tag?.value || '';
        // A chosen tag wins over the section (tag lists paginate properly).
        if (tag)
            return this.searchApi(tag, pageNo, tag);
        if (pageNo > 1)
            return [];
        const section = options?.showLatestNovels
            ? 'latest'
            : options?.filters?.section?.value || '';
        return this.sectionNovels(section);
    }
    async parseNovel(novelPath) {
        const html = await (await this.request(this.resolveUrl(novelPath))).text();
        const $ = (0, cheerio_1.load)(html);
        const ogTitle = $('meta[property="og:title"]').attr('content') || '';
        const parts = ogTitle.split(' | ').map(part => part.trim());
        const name = parts[0] ||
            cleanTitle($('h1').first().text().split('\n')[0] || '') ||
            'StoryMirror';
        const genre = (parts[1] || '').replace(/^Bengali\s+|\s+Story$/g, '');
        const author = parts[2] ||
            cleanTitle($('a[href^="/profile/"] p b').first().text()) ||
            undefined;
        const cover = $('meta[property="og:image"]').attr('content') || undefined;
        // og:description ends with a ", tag, tag" tail; drop that segment.
        let summary = ($('meta[property="og:description"]').attr('content') || '').trim();
        const tail = summary.lastIndexOf('. ');
        if (tail > 0 && summary.slice(tail).includes(',')) {
            summary = summary.slice(0, tail + 1);
        }
        const tags = $('a[href*="/tag"]')
            .map((_, el) => {
            const href = $(el).attr('href') || '';
            const match = href.match(/\/read\/bengali\/story\/([^/]+)\/tag/);
            return match ? decodeURIComponent(match[1]) : '';
        })
            .get()
            .filter(tag => tag && tag !== 'bengali story' && tag !== 'storymirror');
        const genres = [genre, ...tags].filter(Boolean).join(', ') || undefined;
        return {
            name,
            path: novelPath,
            cover,
            summary: summary || undefined,
            author,
            status: 'Completed',
            genres,
            chapters: [{ name, path: novelPath, chapterNumber: 1 }],
        };
    }
    async parseChapter(chapterPath) {
        const html = await (await this.request(this.resolveUrl(chapterPath))).text();
        const $ = (0, cheerio_1.load)(html);
        const content = $('.content-container').first();
        content.find('script, style, iframe, ins').remove();
        content.find('*').removeAttr('style').removeAttr('class');
        // Drop empty paragraphs the editor leaves behind.
        content.find('p').each((_, el) => {
            if (!$(el).text().trim() && !$(el).find('img').length)
                $(el).remove();
        });
        return content.html()?.trim() || '';
    }
    async searchNovels(searchTerm, pageNo) {
        return this.searchApi(searchTerm, pageNo);
    }
    resolveUrl(path) {
        if (path.startsWith('http')) {
            const url = new URL(path);
            if (url.origin !== this.site) {
                throw new Error('StoryMirror: unexpected host.');
            }
            return url.href;
        }
        return `${this.site}${path.startsWith('/') ? '' : '/'}${path}`;
    }
}
exports.default = new StoryMirror();
