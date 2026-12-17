"use strict";
// Free Web Novel (freewebnovel.com) plugin.
//
// This file is a copy of the official LNReader Free Web Novel plugin:
// the ReadNovelFull multisrc template
// (plugins/multisrc/readnovelfull/template.ts) generated with the
// FWN.com entry from sources.json and filters/FWN.com.json, exactly
// as the upstream generator (generator.js) produces it, including
// the inlined customJs. Scraping logic, selectors and endpoints are
// unchanged from upstream.
//
// Adaptations for this repository only:
//   * plugin id kept as 'freewebnovel' (update path for installs
//     from this repository) and version set to this repository's
//     versioning, via the subclass at the bottom of this file;
//   * icon path points at this repository's icon;
//   * parseSuggestions added in that subclass (site related cards),
//     clearly separated from the upstream code.
//
// Upstream: https://github.com/LNReader/lnreader-plugins
// Licence: MIT
//
// Copyright (c) 2021 Rajarshee Chatterjee
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReadNovelFullPlugin = void 0;
const htmlparser2_1 = require("htmlparser2");
const fetch_1 = require("@libs/fetch");
const novelStatus_1 = require("@libs/novelStatus");
const storage_1 = require("@libs/storage");
const pluginError_1 = require("@libs/pluginError");
const cheerio_1 = require("cheerio");
const NOT_FOUND_TITLE_REGEX = /^(?:error\s*)?404\b|\b404\s*(?:error|not found|page not found)\b|\bpage not found\b/i;
const RATE_LIMIT_REGEX = /\b(?:you are being rate limited|too many requests)\b/i;
const ALERT_RATE_LIMIT_REGEX = /rate.?limit|too (?:many|fast)|wait\s+\d+|(?:every|in)\s+\d+\s*(?:sec|second|s\b)/i;
const APP_STORE_URL_REGEX = /^https?:\/\/(?:play\.google\.com|apps\.apple\.com)\//i;
const TITLE_TAG_REGEX = /<title[^>]*>([^<]*)<\/title>/i;
const IMG_TAG_REGEX = /<img\b/i;
const SCRIPT_TAG_REGEX = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const STYLE_TAG_REGEX = /<style\b[^>]*>[\s\S]*?<\/style>/gi;
const HTML_COMMENT_REGEX = /<!--[\s\S]*?-->/g;
const HTML_TAG_REGEX = /<[^>]*>/g;
const NBSP_ENTITY_REGEX = /&nbsp;/gi;
const DOUBLE_QUOTE_REGEX = /"/g;
const COLLAPSE_WS_REGEX = /\s+/g;
const WORD_START_REGEX = /\b\w/g;
const DIGITS_REGEX = /\d+/;
const TOTAL_CHAPTERS_REGEX = /totalChapters:\s*(\d+)/;
const SOURCE_ID_REGEX = /sourceid=(\d+)/;
const ALERT_CALL_REGEX = /alert\((.*?)\)/;
const QUOTED_STRING_REGEX = /^(['"])(.*)\1$/;
const NOVEL_STATUS_MAP = {
    ongoing: novelStatus_1.NovelStatus.Ongoing,
    hiatus: novelStatus_1.NovelStatus.OnHiatus,
    dropped: novelStatus_1.NovelStatus.Cancelled,
    cancelled: novelStatus_1.NovelStatus.Cancelled,
    completed: novelStatus_1.NovelStatus.Completed,
};
var ParsingState;
(function (ParsingState) {
    ParsingState[ParsingState["Idle"] = 0] = "Idle";
    ParsingState[ParsingState["Info"] = 1] = "Info";
    ParsingState[ParsingState["Cover"] = 2] = "Cover";
    ParsingState[ParsingState["Author"] = 3] = "Author";
    ParsingState[ParsingState["Genres"] = 4] = "Genres";
    ParsingState[ParsingState["Status"] = 5] = "Status";
    ParsingState[ParsingState["Hidden"] = 6] = "Hidden";
    ParsingState[ParsingState["Summary"] = 7] = "Summary";
    ParsingState[ParsingState["Stopped"] = 8] = "Stopped";
    ParsingState[ParsingState["Chapter"] = 9] = "Chapter";
    ParsingState[ParsingState["ChapterList"] = 10] = "ChapterList";
    ParsingState[ParsingState["NovelName"] = 11] = "NovelName";
    ParsingState[ParsingState["NovelList"] = 12] = "NovelList";
})(ParsingState || (ParsingState = {}));
const SPAN_TITLE_STATE = {
    Genre: ParsingState.Genres,
    Author: ParsingState.Author,
    Status: ParsingState.Status,
};
const pickCoverAttr = (attribs) => {
    const a = attribs['data-src'];
    if (a && !a.startsWith('data:'))
        return a;
    const b = attribs['data-cfsrc'];
    if (b && !b.startsWith('data:'))
        return b;
    const c = attribs['data-original'];
    if (c && !c.startsWith('data:'))
        return c;
    const d = attribs.src;
    if (d && !d.startsWith('data:'))
        return d;
    return undefined;
};
const escapeMap = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '\xA0': '&nbsp;',
    '\u200C': '',
};
const escapeHtmlRegex = /[&<>"'\xA0\u200C]/g;
const escapeHtml = (text) => text.replace(escapeHtmlRegex, char => escapeMap[char]);
class ReadNovelFullPlugin {
    constructor(metadata) {
        this.lastPage = null;
        this.lastSearch = null;
        this.searchInterval = 3400;
        this.id = metadata.id;
        this.name = metadata.sourceName;
        this.icon = `multisrc/readnovelfull/${metadata.id.toLowerCase()}/icon.png`;
        this.site = metadata.sourceSite;
        const versionIncrements = metadata.options?.versionIncrements || 0;
        this.version = `2.4.${versionIncrements}`;
        this.options = metadata.options;
        this.filters = metadata.filters;
        if (this.options?.hasLocked) {
            this.pluginSettings = {
                hideLocked: {
                    value: false,
                    label: 'Hide locked chapters',
                    type: 'Switch',
                },
            };
        }
        if (this.options?.imageReferer) {
            this.imageRequestInit = {
                headers: {
                    'Referer': this.site,
                },
            };
        }
    }
    resolvePath(href) {
        if (href.startsWith('/'))
            return href.substring(1);
        if (href.startsWith('http')) {
            const schemeEnd = href.indexOf('://');
            if (schemeEnd !== -1) {
                const authorityStart = schemeEnd + 3;
                let pathEnd = href.length;
                const queryIdx = href.indexOf('?', authorityStart);
                if (queryIdx !== -1 && queryIdx < pathEnd)
                    pathEnd = queryIdx;
                const hashIdx = href.indexOf('#', authorityStart);
                if (hashIdx !== -1 && hashIdx < pathEnd)
                    pathEnd = hashIdx;
                const pathStart = href.indexOf('/', authorityStart);
                if (pathStart === -1 || pathStart >= pathEnd)
                    return '';
                return href.slice(pathStart + 1, pathEnd);
            }
        }
        return href;
    }
    resolveCover(cover) {
        if (!cover)
            return undefined;
        return cover.startsWith('http') ? cover : new URL(cover, this.site).href;
    }
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    throwIfErrorPage(html, url, notFoundCode) {
        if (notFoundCode) {
            const titleMatch = html.match(TITLE_TAG_REGEX);
            const title = titleMatch ? titleMatch[1].trim() : '';
            if (title && NOT_FOUND_TITLE_REGEX.test(title)) {
                throw (0, pluginError_1.createPluginError)(notFoundCode, { status: 404, url });
            }
        }
        if (RATE_LIMIT_REGEX.test(html)) {
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.RateLimited, { status: 429, url });
        }
    }
    hasReadableContent(html) {
        if (IMG_TAG_REGEX.test(html))
            return true;
        return (html
            .replace(SCRIPT_TAG_REGEX, '')
            .replace(STYLE_TAG_REGEX, '')
            .replace(HTML_COMMENT_REGEX, '')
            .replace(HTML_TAG_REGEX, '')
            .replace(NBSP_ENTITY_REGEX, ' ')
            .trim().length > 0);
    }
    checkAppStoreRedirect(responseUrl) {
        if (responseUrl && APP_STORE_URL_REGEX.test(responseUrl)) {
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                message: 'Site redirected to an app store; content is unavailable on the web.',
                url: responseUrl,
            });
        }
    }
    async fetchText(url, options) {
        const response = await (0, fetch_1.fetchApi)(url, options?.fetchInit);
        if (options?.allowNotFound && response.status === 404) {
            return { body: '', url: response.url || url, notFound: true };
        }
        (0, pluginError_1.checkResponse)(response, { notFoundCode: options?.notFoundCode });
        const responseUrl = response.url || url;
        this.checkAppStoreRedirect(responseUrl);
        const body = await response.text();
        (0, pluginError_1.assertNoChallenge)(body, url, response.url);
        return { body, url: responseUrl, notFound: false };
    }
    shouldHideLocked() {
        if (!this.options.hasLocked)
            return false;
        const raw = storage_1.storage.get('hideLocked');
        return raw === true || raw === 'true';
    }
    parseJsonObject(body, responseUrl) {
        let json = null;
        try {
            json = JSON.parse(body);
        }
        catch {
            this.throwIfErrorPage(body, responseUrl, pluginError_1.PluginError.NovelNotFound);
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                message: 'Source returned an unexpected chapter list.',
                url: responseUrl,
            });
        }
        if (!json || typeof json !== 'object' || Array.isArray(json)) {
            this.throwIfErrorPage(body, responseUrl, pluginError_1.PluginError.NovelNotFound);
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                message: 'Source returned an unexpected chapter list.',
                url: responseUrl,
            });
        }
        return json;
    }
    parseChapterOptionJson(body, responseUrl, hideLocked) {
        const payload = this.parseJsonObject(body, responseUrl);
        if (payload.success === false || !Array.isArray(payload.chapters)) {
            this.throwIfErrorPage(body, responseUrl, pluginError_1.PluginError.NovelNotFound);
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                message: 'Source returned an unexpected chapter list.',
                url: responseUrl,
            });
        }
        const chapters = [];
        for (const item of payload.chapters) {
            if (!item || typeof item !== 'object')
                continue;
            const rawName = item.chapter_name?.trim();
            const rawUrl = item.url?.trim();
            if (!rawName || !rawUrl)
                continue;
            const isLocked = Boolean(item.premium || item.platinum);
            if (isLocked && hideLocked)
                continue;
            chapters.push({
                name: isLocked ? `🔒 ${rawName}` : rawName,
                path: this.resolvePath(rawUrl),
                releaseTime: null,
            });
        }
        return chapters;
    }
    parseAjaxJson(body, responseUrl) {
        const json = this.parseJsonObject(body, responseUrl);
        if (typeof json.html !== 'string') {
            this.throwIfErrorPage(body, responseUrl, pluginError_1.PluginError.NovelNotFound);
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                message: 'Source returned an unexpected chapter list.',
                url: responseUrl,
            });
        }
        return json;
    }
    parseNovels(html) {
        const novels = [];
        let tempNovel = {};
        let depth;
        const { listClass } = this.options;
        const isListStart = (cls) => {
            if (!cls)
                return false;
            if (listClass) {
                return (cls === listClass ||
                    cls.startsWith(listClass + ' ') ||
                    cls.endsWith(' ' + listClass) ||
                    cls.includes(' ' + listClass + ' '));
            }
            return cls.includes('archive') || cls === 'col-content'; // legacy behaviour
        };
        const stateStack = [ParsingState.Idle];
        const currentState = () => stateStack[stateStack.length - 1];
        const pushState = (state) => stateStack.push(state);
        const popState = () => stateStack.length > 1 ? stateStack.pop() : currentState();
        const parser = new htmlparser2_1.Parser({
            onopentag: (name, attribs) => {
                const state = currentState();
                if (isListStart(attribs.class) &&
                    (!listClass || state === ParsingState.Idle)) {
                    pushState(ParsingState.NovelList);
                    depth = 0;
                }
                if (state !== ParsingState.NovelList &&
                    state !== ParsingState.NovelName)
                    return;
                switch (name) {
                    case 'img':
                        {
                            const cover = pickCoverAttr(attribs);
                            const resolvedCover = this.resolveCover(cover);
                            if (resolvedCover) {
                                tempNovel.cover = resolvedCover;
                            }
                        }
                        break;
                    case 'h3':
                        if (state === ParsingState.NovelList) {
                            pushState(ParsingState.NovelName);
                        }
                        break;
                    case 'a':
                        if (state === ParsingState.NovelName) {
                            const href = attribs.href;
                            if (href) {
                                tempNovel.path = this.resolvePath(href);
                                tempNovel.name = attribs.title;
                            }
                        }
                        break;
                    case 'div':
                        depth++;
                        break;
                    default:
                        return;
                }
            },
            onclosetag: name => {
                const state = currentState();
                if (name === 'a' && state === ParsingState.NovelName) {
                    if (tempNovel.name && tempNovel.path) {
                        novels.push(tempNovel);
                    }
                    tempNovel = {};
                    popState();
                }
                if (name === 'div' && state === ParsingState.NovelList) {
                    depth--;
                    if (depth < 0)
                        popState();
                }
            },
        });
        parser.write(html);
        parser.end();
        return novels;
    }
    // ===========================================================================
    //                              HELPERS (chapter-list pagination)
    // ===========================================================================
    parseChapterListFragment(html, startIndex) {
        const chapters = [];
        let tempChapter = {};
        let i = startIndex;
        let inChapter = false;
        const parser = new htmlparser2_1.Parser({
            onopentag: (name, attribs) => {
                if (name === 'a' && attribs.href) {
                    i++;
                    inChapter = true;
                    tempChapter.name = attribs.title || `Chapter ${i}`;
                    tempChapter.releaseTime = null;
                    tempChapter.chapterNumber = i;
                    tempChapter.path = attribs.href.startsWith('/')
                        ? attribs.href.substring(1)
                        : attribs.href;
                }
            },
            onclosetag: name => {
                if (name === 'a' && inChapter) {
                    if (tempChapter.name && tempChapter.path) {
                        chapters.push(tempChapter);
                    }
                    tempChapter = {};
                    inChapter = false;
                }
            },
        });
        parser.write(html);
        parser.end();
        return chapters;
    }
    async fetchAllChaptersViaJsonAjax(novelPath) {
        const pageSize = 40;
        const rateLimitState = { backoffUntil: 0 };
        const first = await this.fetchChapterPageWithRetry(novelPath, 1, pageSize, rateLimitState);
        const allChapters = [...first.chapters];
        if (first.totalPages > 1) {
            for (let page = 2; page <= first.totalPages; page++) {
                const result = await this.fetchChapterPageWithRetry(novelPath, page, pageSize, rateLimitState);
                allChapters.push(...result.chapters);
            }
        }
        return allChapters;
    }
    async fetchChapterPageWithRetry(novelPath, page, pageSize, rateLimitState) {
        const url = `${this.site}${novelPath}?ajax=chapters&page=${page}&pageSize=${pageSize}`;
        const maxAttempts = 3;
        let lastError;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            // Wait out any rate-limit cooldown before sending.
            const waitMs = rateLimitState.backoffUntil - Date.now();
            if (waitMs > 0) {
                await this.sleep(waitMs);
            }
            try {
                const result = await (0, fetch_1.fetchApi)(url);
                const responseUrl = result.url || url;
                if (result.ok) {
                    this.checkAppStoreRedirect(responseUrl);
                    const body = await result.text();
                    (0, pluginError_1.assertNoChallenge)(body, url, result.url);
                    const json = this.parseAjaxJson(body, responseUrl);
                    const chapters = this.parseChapterListFragment(json.html, (page - 1) * pageSize);
                    const totalPages = Number(json.totalPage) || 1;
                    if (page < totalPages) {
                        await this.sleep(150); // pacing delay — confirmed safe (zero 429s) across multiple runs/novels
                    }
                    return {
                        totalPages,
                        chapters,
                    };
                }
                if (result.status === 401 ||
                    result.status === 403 ||
                    result.status === 404) {
                    (0, pluginError_1.checkResponse)(result, { notFoundCode: pluginError_1.PluginError.NovelNotFound });
                }
                lastError = (0, pluginError_1.httpError)(result.status, undefined, responseUrl);
                if (result.status === 429) {
                    if (attempt < maxAttempts - 1) {
                        const retryAfterHeader = result.headers?.get?.('Retry-After');
                        const parsed = retryAfterHeader ? Number(retryAfterHeader) : NaN;
                        const retryAfterMs = Number.isFinite(parsed) && parsed > 0
                            ? parsed * 1000
                            : 3000 * (attempt + 1); // fallback: 3s, 6s, 9s
                        const cooldownUntil = Date.now() + retryAfterMs;
                        // Only extend the cooldown, never shorten it
                        if (cooldownUntil > rateLimitState.backoffUntil) {
                            rateLimitState.backoffUntil = cooldownUntil;
                        }
                    }
                }
                else if (attempt < maxAttempts - 1) {
                    await this.sleep(800 * (attempt + 1));
                }
            }
            catch (err) {
                if ((0, pluginError_1.isPluginError)(err)) {
                    throw err;
                }
                lastError = (0, pluginError_1.createPluginError)(pluginError_1.PluginError.NetworkError, {
                    message: err instanceof Error ? err.message : undefined,
                    url,
                });
                if (attempt < maxAttempts - 1) {
                    await this.sleep(800 * (attempt + 1));
                }
            }
        }
        throw lastError ?? (0, pluginError_1.createPluginError)(pluginError_1.PluginError.NetworkError, { url });
    }
    // ============================================================================================
    async popularNovels(pageNo, { filters, showLatestNovels, }) {
        const { pageParam = 'page', novelListing, typeParam = 'type', latestPage, genreParam = 'category_novel', genreKey = 'id', langParam, urlLangCode, noPages = [], pageAsPath = false, } = this.options;
        // Skip Pagination for FWN & LR
        if (pageNo !== 1 &&
            !showLatestNovels &&
            !filters.genres.value.length &&
            noPages.length > 0 &&
            noPages.includes(filters.type.value)) {
            return [];
        }
        let url = '';
        if (novelListing) {
            // URL structure with parameters
            const params = new URLSearchParams();
            if (showLatestNovels) {
                params.append(typeParam, latestPage);
            }
            else if (filters.genres.value.length) {
                params.append(typeParam, genreParam);
                params.append(genreKey, filters.genres.value);
            }
            else {
                params.append(typeParam, filters.type.value);
            }
            // Add language parameter if specified
            if (langParam && urlLangCode) {
                params.append(langParam, urlLangCode);
            }
            params.append(pageParam, pageNo.toString());
            url = `${this.site}${novelListing}?${params.toString()}`;
        }
        else {
            // URL structure with path segments
            const basePage = showLatestNovels
                ? latestPage
                : filters.genres.value.length
                    ? filters.genres.value
                    : filters.type.value;
            if (pageAsPath) {
                if (pageNo > 1) {
                    url = `${this.site}${basePage}/${pageNo.toString()}`;
                }
                else {
                    url = `${this.site}${basePage}`;
                }
            }
            else {
                url = `${this.site}${basePage}?${pageParam}=${pageNo.toString()}`;
            }
        }
        const { body: html, url: responseUrl } = await this.fetchText(url);
        const novels = this.parseNovels(html);
        if (novels.length === 0) {
            this.throwIfErrorPage(html, responseUrl, pluginError_1.PluginError.NotFound);
        }
        const paths = novels.map(n => n.path);
        // If the previous and current page share the same novel items then return []
        const prev = this.lastPage;
        if (prev &&
            pageNo > prev.no &&
            prev.paths.length === paths.length &&
            prev.paths.every((p, i) => p === paths[i])) {
            return [];
        }
        this.lastPage = { no: pageNo, paths };
        return novels;
    }
    async parseNovel(novelPath) {
        const url = this.site + novelPath;
        const { body, url: responseUrl } = await this.fetchText(url, {
            notFoundCode: pluginError_1.PluginError.NovelNotFound,
        });
        const novel = {
            path: novelPath,
            chapters: [],
        };
        const summaryParts = [];
        const statusParts = [];
        const authorParts = [];
        const genreArray = [];
        const infoParts = [];
        const chapters = [];
        let novelId = null;
        let totalChapter = null;
        let novelTitle = null;
        let tempChapter = {};
        let i = 0;
        let depth;
        const stateStack = [ParsingState.Idle];
        const currentState = () => stateStack[stateStack.length - 1];
        const pushState = (state) => stateStack.push(state);
        const popState = () => stateStack.length > 1 ? stateStack.pop() : currentState();
        const parser = new htmlparser2_1.Parser({
            onopentag: (name, attribs) => {
                const state = currentState();
                switch (name) {
                    case 'div':
                        switch (attribs.class) {
                            case 'books':
                            case 'm-imgtxt':
                                pushState(ParsingState.Cover);
                                return;
                            case 'inner':
                            case 'desc-text':
                            case 'desc-text desc-text-collapsed':
                                if (state === ParsingState.Cover)
                                    popState();
                                pushState(ParsingState.Summary);
                                break;
                            case 'info':
                                pushState(ParsingState.Info);
                                depth = 0;
                                break;
                        }
                        if (!this.options.noAjax && attribs.id === 'rating') {
                            novelId = attribs['data-novel-id'];
                        }
                        if (attribs.id === 'indexListPage') {
                            novelId = attribs['data-novel-id'];
                            totalChapter = Number(attribs['data-total-chapters']);
                        }
                        if (state === ParsingState.Info)
                            depth++;
                        break;
                    case 'img':
                        if (state === ParsingState.Cover) {
                            const cover = pickCoverAttr(attribs);
                            const name = attribs.title;
                            const resolvedCover = this.resolveCover(cover);
                            if (resolvedCover) {
                                novel.cover = resolvedCover;
                            }
                            if (name) {
                                novel.name = name;
                            }
                            else {
                                popState();
                            }
                        }
                        break;
                    case 'h3':
                        if (state === ParsingState.Cover) {
                            pushState(ParsingState.NovelName);
                        }
                        break;
                    case 'span':
                        if (state === ParsingState.Cover && attribs.title) {
                            const newState = SPAN_TITLE_STATE[attribs.title];
                            if (newState)
                                pushState(newState);
                        }
                        if (attribs.class?.includes('disqus')) {
                            novelTitle = attribs['data-disqus-identifier'];
                        }
                        break;
                    case 'br':
                        if (state === ParsingState.Summary) {
                            summaryParts.push('\n');
                        }
                        break;
                    case 'ul':
                        if (attribs.class?.includes('info-meta')) {
                            pushState(ParsingState.Info);
                        }
                        if (this.options.noAjax && attribs.id === 'idData') {
                            pushState(ParsingState.ChapterList);
                        }
                        break;
                    case 'a':
                        if (attribs.class?.includes('set-case')) {
                            novelId = attribs['data-articleid'];
                        }
                        if (state === ParsingState.ChapterList) {
                            i++;
                            const href = attribs.href;
                            pushState(ParsingState.Chapter);
                            tempChapter.name = attribs.title || `Chapter ${i}`;
                            tempChapter.releaseTime = null;
                            tempChapter.chapterNumber = i;
                            tempChapter.path =
                                href?.substring(1) ||
                                    novelPath.replace('.html', `/chapter-${i}.html`);
                        }
                        break;
                    case 'script':
                        pushState(ParsingState.Hidden);
                        break;
                }
            },
            ontext: data => {
                const state = currentState();
                if (state === ParsingState.Idle)
                    return;
                const text = data.trim();
                if (!text)
                    return;
                switch (state) {
                    case ParsingState.NovelName:
                        novel.name = (novel.name || '') + text;
                        break;
                    case ParsingState.Summary:
                        summaryParts.push(data);
                        break;
                    case ParsingState.Info:
                        infoParts.push(text);
                        break;
                    case ParsingState.Genres:
                        genreArray.push(data);
                        break;
                    case ParsingState.Author:
                        authorParts.push(data);
                        break;
                    case ParsingState.Status:
                        statusParts.push(text);
                        break;
                    case ParsingState.Hidden: {
                        if (text.includes('window.chapterPagination')) {
                            const totalMatch = text.match(TOTAL_CHAPTERS_REGEX);
                            if (totalMatch)
                                totalChapter = Number(totalMatch[1]);
                        }
                        else if (text.includes('sourceid')) {
                            const sourceMatch = text.match(SOURCE_ID_REGEX);
                            if (sourceMatch)
                                novelId = sourceMatch[1];
                        }
                        break;
                    }
                }
            },
            onclosetag: name => {
                const state = currentState();
                switch (name) {
                    case 'div':
                        switch (state) {
                            case ParsingState.Info:
                                depth--;
                                infoParts.push('\n');
                                if (depth < 0) {
                                    popState();
                                }
                                break;
                            case ParsingState.Genres:
                            case ParsingState.Author:
                            case ParsingState.Status:
                            case ParsingState.Summary:
                                popState();
                                break;
                        }
                        break;
                    case 'h3':
                        if (state === ParsingState.NovelName) {
                            popState();
                        }
                        break;
                    case 'a':
                        if (state === ParsingState.Chapter) {
                            if (tempChapter.name && tempChapter.path) {
                                chapters.push(tempChapter);
                            }
                            tempChapter = {};
                            popState();
                        }
                        break;
                    case 'li':
                        if (state === ParsingState.Info) {
                            infoParts.push('\n');
                        }
                        break;
                    case 'ul':
                        switch (state) {
                            case ParsingState.Info:
                            case ParsingState.ChapterList:
                                popState();
                                break;
                        }
                        break;
                    case 'script':
                        if (state === ParsingState.Hidden)
                            popState();
                        break;
                    default:
                        return;
                }
            },
            onend: () => {
                if (infoParts.length) {
                    // Split into lines by the '\n' tokens, keeping each line's
                    // text nodes separate: joining them first would glue
                    // multi-element values (e.g. genre chips) into one blob.
                    const lines = [];
                    let currentLine = [];
                    for (const part of infoParts) {
                        if (part === '\n') {
                            lines.push(currentLine);
                            currentLine = [];
                        }
                        else {
                            currentLine.push(part);
                        }
                    }
                    if (currentLine.length)
                        lines.push(currentLine);
                    lines.forEach(tokens => {
                        const line = tokens.join('').trim();
                        if (!line.includes(':'))
                            return;
                        const colonIdx = line.indexOf(':');
                        const detailName = line.slice(0, colonIdx).trim().toLowerCase();
                        const rest = line.slice(colonIdx + 1);
                        let detail;
                        if (detailName === 'genre') {
                            // Genre chips arrive as separate text nodes; keep them
                            // as separate items instead of gluing them together.
                            const labelIdx = tokens.findIndex(t => t.includes(':'));
                            const labelToken = tokens[labelIdx] ?? '';
                            const labelRest = labelToken
                                .slice(labelToken.indexOf(':') + 1)
                                .trim();
                            const items = [
                                ...(labelRest
                                    ? labelRest
                                        .split(',')
                                        .map(g => g.trim())
                                        .filter(Boolean)
                                    : []),
                                ...tokens
                                    .slice(labelIdx + 1)
                                    .map(t => t.trim())
                                    .filter(Boolean),
                            ];
                            detail = items.join(', ');
                        }
                        else {
                            detail = rest
                                .split(',')
                                .map(g => g.trim())
                                .join(', ');
                        }
                        switch (detailName) {
                            case 'author':
                                novel.author = detail;
                                break;
                            case 'genre':
                                novel.genres = detail;
                                break;
                            case 'status':
                                novel.status =
                                    NOVEL_STATUS_MAP[detail.toLowerCase()] ?? novelStatus_1.NovelStatus.Unknown;
                                break;
                            default:
                                return;
                        }
                    });
                    if (!novelId) {
                        const idMatch = novelPath.match(DIGITS_REGEX);
                        novelId = idMatch ? idMatch[0] : null;
                    }
                }
                else {
                    novel.genres = genreArray
                        .map(g => g.trim())
                        .filter(Boolean)
                        .join(', ');
                    novel.author = authorParts.join('').trim();
                    novel.status = statusParts
                        .join('')
                        .toLowerCase()
                        .replace(WORD_START_REGEX, char => char.toUpperCase());
                }
                novel.summary = summaryParts.join('\n\n').trim();
            },
        });
        parser.write(body);
        parser.end();
        if (!novel.name && chapters.length === 0) {
            this.throwIfErrorPage(body, responseUrl, pluginError_1.PluginError.NovelNotFound);
            if (!novel.cover && !novel.summary) {
                throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                    url: responseUrl,
                });
            }
        }
        if (this.options.chapterListPaginated) {
            novel.chapters = await this.fetchAllChaptersViaJsonAjax(novelPath);
        }
        else if (this.options.noAjax && chapters.length > 0 && !totalChapter) {
            novel.chapters = chapters;
        }
        else if (novelId !== null) {
            const chapterListing = this.options.chapterListing || 'ajax/chapter-archive';
            const ajaxParam = this.options.chapterParam || 'novelId';
            const params = new URLSearchParams({ [ajaxParam]: novelId });
            if (this.options.chapterFormat) {
                params.set('format', this.options.chapterFormat);
            }
            let chaptersUrl;
            let fetchOptions;
            if (totalChapter) {
                chaptersUrl = `${this.site}${chapterListing}`;
                params.set('acode', novelTitle || novelPath.split('/').pop());
                params.set('cid', String(Math.floor(Math.random() * totalChapter)));
                fetchOptions = {
                    method: 'POST',
                    body: params.toString(),
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                };
            }
            else {
                chaptersUrl = `${this.site}${chapterListing}?${params.toString()}`;
                if (this.options.chapterFormat === 'json') {
                    fetchOptions = {
                        headers: {
                            Accept: 'application/json',
                        },
                    };
                }
            }
            const { body: ajaxBody, url: ajaxResponseUrl } = await this.fetchText(chaptersUrl, { fetchInit: fetchOptions, notFoundCode: pluginError_1.PluginError.NovelNotFound });
            const trimmedAjax = ajaxBody.trim();
            if (this.options.chapterFormat === 'json') {
                novel.chapters = this.parseChapterOptionJson(trimmedAjax, ajaxResponseUrl, this.shouldHideLocked());
            }
            else {
                const ajaxHtml = trimmedAjax.startsWith('{') || trimmedAjax.startsWith('[')
                    ? this.parseAjaxJson(trimmedAjax, ajaxResponseUrl).html
                    : ajaxBody;
                const ajaxChapters = [];
                let tempAjaxChapter = {};
                const ajaxParser = new htmlparser2_1.Parser({
                    onopentag: (name, attribs) => {
                        let chapterHref;
                        let initialName;
                        if (name === 'a' && attribs.href) {
                            chapterHref = attribs.href;
                            initialName = attribs.title || '';
                            pushState(ParsingState.Chapter);
                        }
                        else if (name === 'option' && attribs.value) {
                            chapterHref = attribs.value;
                            initialName = '';
                            pushState(ParsingState.Chapter);
                        }
                        if (chapterHref !== undefined) {
                            tempAjaxChapter.path = this.resolvePath(chapterHref);
                            tempAjaxChapter.name = initialName;
                        }
                    },
                    ontext: data => {
                        if (currentState() !== ParsingState.Chapter ||
                            tempAjaxChapter.name) {
                            return;
                        }
                        const text = data.trim();
                        if (text) {
                            tempAjaxChapter.name = text;
                        }
                    },
                    onclosetag: name => {
                        if ((name === 'a' || name === 'option') &&
                            currentState() === ParsingState.Chapter) {
                            if (tempAjaxChapter.name && tempAjaxChapter.path) {
                                tempAjaxChapter.name = tempAjaxChapter.name.trim();
                                tempAjaxChapter.releaseTime = null;
                                ajaxChapters.push(tempAjaxChapter);
                            }
                            tempAjaxChapter = {};
                            popState();
                        }
                    },
                });
                ajaxParser.write(ajaxHtml);
                ajaxParser.end();
                if (ajaxChapters.length === 0) {
                    this.throwIfErrorPage(ajaxHtml, ajaxResponseUrl, pluginError_1.PluginError.NovelNotFound);
                    if (totalChapter && totalChapter > 0) {
                        throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.InvalidResponse, {
                            message: `Source reported ${totalChapter} chapters but returned none.`,
                            url: ajaxResponseUrl,
                        });
                    }
                }
                novel.chapters = ajaxChapters;
            }
        }
        return novel;
    }
    async parseChapter(chapterPath) {
        const url = this.site + chapterPath;
        const { body: rawHtml, url: responseUrl } = await this.fetchText(url, {
            notFoundCode: pluginError_1.PluginError.ChapterNotFound,
        });
        let html = rawHtml;
        if (this.options?.customJs) {
            try {
                const $ = (0, cheerio_1.load)(html);
                $('#article[data-reader-order="pending"]').each((_, art) => { const kids = $(art).children().toArray(); const items = []; const slots = []; kids.forEach((n, i) => { const $n = $(n); if ($n.attr('data-reader-order-anchor') !== undefined)
                    return; let raw = $n.attr('data-reader-order-index'); if (raw === undefined && /^(p|h4|img)$/i.test(n.tagName || '')) {
                    const m = /(?:^|;)\s*order\s*:\s*(\d+)/i.exec($n.attr('style') || '');
                    if (m)
                        raw = m[1];
                } if (raw === undefined || !/^\d+$/.test(raw))
                    return; items.push({ idx: Number(raw), node: n }); slots.push(i); }); items.sort((a, b) => a.idx - b.idx); slots.forEach((s, k) => $(kids[s]).replaceWith('<i data-ro-slot="' + k + '"></i>')); items.forEach((it, k) => { const $n = $(it.node); $n.removeAttr('data-reader-order-index'); const st = ($n.attr('style') || '').replace(/(?:^|;)\s*order\s*:\s*\d+\s*(?:!important)?\s*;?/gi, ''); if (st.trim())
                    $n.attr('style', st);
                else
                    $n.removeAttr('style'); $(art).find('i[data-ro-slot="' + k + '"]').replaceWith($n); }); });
                $('.txt, #chr-content, #chapter-content').find('*').addBack().contents().filter((_, el) => el.type === 'text').each((_, el) => { el.data = el.data.replace(/(?:𝐟|ᵮ|𝑓|𝒇|𝒻|𝓯|𝔣|𝕗|𝖿|𝗳|𝙛|𝚏|ꬵ|ꞙ|ẝ|𝖋|ⓕ|ｆ|ƒ|ḟ|ʃ|բ|ᶠ|⒡|ſ|ꊰ|ʄ|∱|ᶂ|𝘧|\bf)(?:𝚛|ꭇ|ᣴ|ℾ|𝚪|𝛤|𝜞|𝝘|𝞒|Ⲅ|Г|Ꮁ|ᒥ|ꭈ|ⲅ|ꮁ|ⓡ|ｒ|ŕ|ṙ|ř|ȑ|ȓ|ṛ|ṝ|ŗ|г|Ր|ɾ|ᥬ|ṟ|ɍ|ʳ|⒭|ɼ|ѓ|ᴦ|ᶉ|𝐫|𝑟|𝒓|𝓇|𝓻|𝔯|𝕣|𝖗|𝗋|𝗿|𝘳|𝙧|ᵲ|ґ|ᵣ|r)(?:ə|ә|ⅇ|ꬲ|ꞓ|⋴|𝛆|𝛜|𝜀|𝜖|𝜺|𝝐|𝝴|𝞊|𝞮|𝟄|ⲉ|ꮛ|𐐩|Ꞓ|Ⲉ|⍷|𝑒|𝓮|𝕖|𝖊|𝘦|𝗲|𝚎|𝙚|𝒆|𝔢|𝖾|𝐞|Ҿ|ҿ|ⓔ|ｅ|⒠|è|ᧉ|é|ᶒ|ê|ɘ|ἔ|ề|ế|ễ|૯|ǝ|є|ε|ē|ҽ|ɛ|ể|ẽ|ḕ|ḗ|ĕ|ė|ë|ẻ|ě|ȅ|ȇ|ẹ|ệ|ȩ|ɇ|ₑ|ę|ḝ|ḙ|ḛ|℮|е|ԑ|ѐ|ӗ|ᥱ|ё|ἐ|ἑ|ἒ|ἓ|ἕ|ℯ|e)+(?:𝐰|ꝡ|𝑤|𝒘|𝓌|𝔀|𝔴|𝕨|𝖜|𝗐|𝘄|𝘸|𝙬|𝚠|ա|ẁ|ꮃ|ẃ|ⓦ|⍵|ŵ|ẇ|ẅ|ẘ|ẉ|ⱳ|ὼ|ὠ|ὡ|ὢ|ὣ|ω|ὤ|ὥ|ὦ|ὧ|ῲ|ῳ|ῴ|ῶ|ῷ|Ⱳ|ѡ|ԝ|ᴡ|ώ|ᾠ|ᾡ|ᾢ|ᾣ|ᾤ|ᾥ|ᾦ|ɯ|𝝕|𝟉|𝞏|w)(?:ə|ә|ⅇ|ꬲ|ꞓ|⋴|𝛆|𝛜|𝜀|𝜖|𝜺|𝝐|𝝴|𝞊|𝞮|𝟄|ⲉ|ꮛ|𐐩|Ꞓ|Ⲉ|⍷|𝑒|𝓮|𝕖|𝖊|𝘦|𝗲|𝚎|𝙚|𝒆|𝔢|𝖾|𝐞|Ҿ|ҿ|ⓔ|ｅ|⒠|è|ᧉ|é|ᶒ|ê|ɘ|ἔ|ề|ế|ễ|૯|ǝ|є|ε|ē|ҽ|ɛ|ể|ẽ|ḕ|ḗ|ĕ|ė|ë|ẻ|ě|ȅ|ȇ|ẹ|ệ|ȩ|ɇ|ₑ|ę|ḝ|ḙ|ḛ|℮|е|ԑ|ѐ|ӗ|ᥱ|ё|ἐ|ἑ|ἒ|ἓ|ἕ|ℯ|e)(?:ꮟ|Ꮟ|𝐛|𝘣|𝒷|𝔟|𝓫|𝖇|𝖻|𝑏|𝙗|𝕓|𝒃|𝗯|𝚋|♭|ᑳ|ᒈ|ｂ|ᖚ|ᕹ|ᕺ|ⓑ|ḃ|ḅ|ҍ|ъ|ḇ|ƃ|ɓ|ƅ|ᖯ|Ƅ|Ь|ᑲ|þ|Ƃ|⒝|Ъ|ᶀ|ᑿ|ᒀ|ᒂ|ᒁ|ᑾ|ь|ƀ|Ҍ|Ѣ|ѣ|ᔎ |b)(?:ո|ռ|ח|𝒏|𝓷|𝙣|𝑛|𝖓|𝔫|𝗇|𝚗|𝗻|ᥒ|ⓝ|ή|ｎ|ǹ|ᴒ|ń|ñ|ᾗ|η|ṅ|ň|ṇ|ɲ|ņ|ṋ|ṉ|ղ|ຖ|Ռ|ƞ|ŋ|⒩|ภ|ก|ɳ|п|ŉ|л|ԉ|Ƞ|ἠ|ἡ|ῃ|դ|ᾐ|ᾑ|ᾒ|ᾓ|ᾔ|ᾕ|ᾖ|ῄ|ῆ|ῇ|ῂ|ἢ|ἣ|ἤ|ἥ|ἦ|ἧ|ὴ|ή|በ|ቡ|ቢ|ባ|ቤ|ብ|ቦ|ȵ|𝛈|𝜂|𝜼|𝝶|𝞰|𝕟|𝘯|𝐧|𝓃|ᶇ|ᵰ|ᥥ|∩|n)(?:ం|ಂ|ം|ං|૦|௦|۵|ℴ|𝑜|𝒐|𝖔|ꬽ|𝝄|𝛔|𝜎|𝝈|𝞂|ჿ|𝚘|০|୦|ዐ|𝛐|𝗈|𝞼|ဝ|ⲟ|𝙤|၀|𐐬|𝔬|𐓪|𝓸|🇴|⍤|○|ϙ|🅾|𝒪|𝖮|𝟢|𝟶|𝙾|𝘰|𝗼|𝕠|𝜊|𝐨|𝝾|𝞸|ᐤ|ⓞ|ѳ|᧐|ᥲ|ð|ｏ|ఠ|ᦞ|Փ|ò|ө|ӧ|ó|º|ō|ô|ǒ|ȏ|ŏ|ồ|ȭ|ṏ|ὄ|ṑ|ṓ|ȯ|ȫ|๏|ᴏ|ő|ö|ѻ|о|ዐ|ǭ|ȱ|০|୦|٥|౦|೦|൦|๐|໐|ο|օ|ᴑ|०|੦|ỏ|ơ|ờ|ớ|ỡ|ở|ợ|ọ|ộ|ǫ|ø|ǿ|ɵ|ծ|ὀ|ὁ|ό|ὸ|ό|ὂ|ὃ|ὅ|o)(?:∨|⌄|⋁|ⅴ|𝐯|𝑣|𝒗|𝓋|𝔳|𝕧|𝖛|𝗏|ꮩ|ሀ|ⓥ|ｖ|𝜐|𝝊|ṽ|ṿ|౮|ง|ѵ|ע|ᴠ|ν|ט|ᵥ|ѷ|៴|ᘁ|𝙫|𝚟|𝛎|𝜈|𝝂|𝝼|𝞶|𝘷|𝘃|𝓿|v)(?:ə|ә|ⅇ|ꬲ|ꞓ|⋴|𝛆|𝛜|𝜀|𝜖|𝜺|𝝐|𝝴|𝞊|𝞮|𝟄|ⲉ|ꮛ|𐐩|Ꞓ|Ⲉ|⍷|𝑒|𝓮|𝕖|𝖊|𝘦|𝗲|𝚎|𝙚|𝒆|𝔢|𝖾|𝐞|Ҿ|ҿ|ⓔ|ｅ|⒠|è|ᧉ|é|ᶒ|ê|ɘ|ἔ|ề|ế|ễ|૯|ǝ|є|ε|ē|ҽ|ɛ|ể|ẽ|ḕ|ḗ|ĕ|ė|ë|ẻ|ě|ȅ|ȇ|ẹ|ệ|ȩ|ɇ|ₑ|ę|ḝ|ḙ|ḛ|℮|е|ԑ|ѐ|ӗ|ᥱ|ё|ἐ|ἑ|ἒ|ἓ|ἕ|ℯ|e)(?:ⓛ|ｌ|ŀ|ĺ|ľ|ḷ|ḹ|ļ|Ӏ|ℓ|ḽ|ḻ|ł|ﾚ|ɭ|ƚ|ɫ|ⱡ|\||Ɩ|⒧|ʅ|ǀ|ו|ן|Ι|І|｜|ᶩ|ӏ|𝓘|𝕀|𝖨|𝗜|𝘐|𝐥|𝑙|𝒍|𝓁|𝔩|𝕝|𝖑|𝗅|𝗹|𝘭|𝚕|𝜤|𝝞|ı|𝚤|ɩ|ι|𝛊|𝜄|𝜾|𝞲|I|l)(?:.?(?:🝌|ｃ|ⅽ|𝐜|𝑐|𝒄|𝒸|𝓬|𝔠|𝕔|𝖈|𝖼|𝗰|𝘤|𝙘|𝚌|ᴄ|ϲ|ⲥ|с|ꮯ|𐐽|ⲥ|𐐽|ꮯ|ĉ|ｃ|ⓒ|ć|č|ċ|ç|ҁ|ƈ|ḉ|ȼ|ↄ|с|ር|ᴄ|ϲ|ҫ|꒝|ς|ɽ|ϛ|𝙲|ᑦ|᧚|𝐜|𝑐|𝒄|𝒸|𝓬|𝔠|𝕔|𝖈|𝖼|𝗰|𝘤|𝙘|𝚌|₵|🇨|ᥴ|ᒼ|ⅽ|c)(?:ం|ಂ|ം|ං|૦|௦|۵|ℴ|𝑜|𝒐|𝖔|ꬽ|𝝄|𝛔|𝜎|𝝈|𝞂|ჿ|𝚘|০|୦|ዐ|𝛐|𝗈|𝞼|ဝ|ⲟ|𝙤|၀|𐐬|𝔬|𐓪|𝓸|🇴|⍤|○|ϙ|🅾|𝒪|𝖮|𝟢|𝟶|𝙾|𝘰|𝗼|𝕠|𝜊|𝐨|𝝾|𝞸|ᐤ|ⓞ|ѳ|᧐|ᥲ|ð|ｏ|ఠ|ᦞ|Փ|ò|ө|ӧ|ó|º|ō|ô|ǒ|ȏ|ŏ|ồ|ȭ|ṏ|ὄ|ṑ|ṓ|ȯ|ȫ|๏|ᴏ|ő|ö|ѻ|о|ዐ|ǭ|ȱ|০|୦|٥|౦|೦|൦|๐|໐|ο|օ|ᴑ|०|੦|ỏ|ơ|ờ|ớ|ỡ|ở|ợ|ọ|ộ|ǫ|ø|ǿ|ɵ|ծ|ὀ|ὁ|ό|ὸ|ό|ὂ|ὃ|ὅ|o)(?:₥|ᵯ|𝖒|𝐦|𝗆|𝔪|𝕞|𝓂|ⓜ|ｍ|ന|ᙢ|൩|ḿ|ṁ|ⅿ|ϻ|ṃ|ጠ|ɱ|៳|ᶆ|𝒎|𝙢|𝓶|𝚖|𝑚|𝗺|᧕|᧗|m))?/g, ''); });
                html = $.html();
            }
            catch (error) {
                console.error('Error executing customJs:', error);
                throw error;
            }
        }
        const stripClasses = this.options.stripClasses;
        let depth;
        let depthHide;
        const chapterHtml = [];
        let skipClosingTag = false;
        let currentTagToSkip = '';
        const stateStack = [ParsingState.Idle];
        const currentState = () => stateStack[stateStack.length - 1];
        const pushState = (state) => stateStack.push(state);
        const popState = () => stateStack.length > 1 ? stateStack.pop() : currentState();
        const parser = new htmlparser2_1.Parser({
            onopentag(name, attribs) {
                const state = currentState();
                switch (state) {
                    case ParsingState.Idle: {
                        const attrib = attribs.class?.trim();
                        if (attrib === 'txt' ||
                            attribs.id === 'chr-content' ||
                            attribs.id === 'chapter-content') {
                            pushState(ParsingState.Chapter);
                            depth = 0;
                        }
                        break;
                    }
                    case ParsingState.Chapter: {
                        const attrib = attribs.class?.trim();
                        const isHiddenDiv = name === 'div' &&
                            !!attrib &&
                            (attrib.includes('unlock-buttons') || attrib.includes('ads'));
                        const isStrippedClass = !!stripClasses &&
                            !!attrib &&
                            stripClasses.some(cls => attrib.includes(cls));
                        const shouldHide = name === 'sub' ||
                            name === 'iframe' ||
                            isHiddenDiv ||
                            isStrippedClass;
                        if (shouldHide) {
                            pushState(ParsingState.Hidden);
                            depthHide = 0;
                        }
                        else if (name === 'div') {
                            depth++;
                        }
                        break;
                    }
                    case ParsingState.Hidden:
                        depthHide++;
                        break;
                    default:
                        return;
                }
                if (currentState() === ParsingState.Chapter) {
                    const attrKeys = Object.keys(attribs);
                    if (attrKeys.length === 0) {
                        chapterHtml.push(`<${name}>`);
                    }
                    else {
                        let hasNonEmptyAttr = false;
                        let attrString = '';
                        for (const key of attrKeys) {
                            const val = attribs[key];
                            if (val.trim() !== '') {
                                hasNonEmptyAttr = true;
                            }
                            attrString += ` ${key}="${val.replace(DOUBLE_QUOTE_REGEX, '&quot;')}"`;
                        }
                        if (!hasNonEmptyAttr) {
                            // Handle tags with empty attributes as text content
                            // eg: novel/rising-up-from-a-nobleman-to-intergalactic-warlord/chapter-184
                            skipClosingTag = true;
                            currentTagToSkip = name;
                            const uppercaseName = name.replace(WORD_START_REGEX, char => char.toUpperCase());
                            chapterHtml.push(escapeHtml(`<${uppercaseName} ${attrKeys.join(' ')}>`));
                        }
                        else {
                            chapterHtml.push(`<${name}${attrString}>`);
                        }
                    }
                }
            },
            ontext(text) {
                if (currentState() === ParsingState.Chapter) {
                    chapterHtml.push(escapeHtml(text).replace(COLLAPSE_WS_REGEX, ' '));
                }
            },
            onclosetag(name) {
                const state = currentState();
                if (state === ParsingState.Hidden) {
                    depthHide--;
                    if (depthHide < 0) {
                        popState();
                    }
                    return;
                }
                if (state !== ParsingState.Chapter) {
                    return;
                }
                if (!parser['isVoidElement'](name)) {
                    if (skipClosingTag && name === currentTagToSkip) {
                        skipClosingTag = false;
                        currentTagToSkip = '';
                    }
                    else {
                        chapterHtml.push(`</${name}>`);
                    }
                }
                if (name === 'div') {
                    depth--;
                    if (depth < 0) {
                        pushState(ParsingState.Stopped);
                        parser.pause();
                    }
                }
            },
        });
        parser.write(html);
        parser.end();
        const content = chapterHtml.join('');
        if (!this.hasReadableContent(content)) {
            this.throwIfErrorPage(html, responseUrl, pluginError_1.PluginError.ChapterNotFound);
            throw (0, pluginError_1.createPluginError)(pluginError_1.PluginError.EmptyContent, {
                url: responseUrl,
            });
        }
        return content;
    }
    async searchNovels(searchTerm, page) {
        const now = Date.now();
        if (this.lastSearch) {
            const elapsed = now - this.lastSearch;
            if (elapsed < this.searchInterval) {
                await this.sleep(this.searchInterval - elapsed);
            }
        }
        const { pageParam = 'page', searchKey = 'keyword', postSearch, langParam, urlLangCode, searchPage, } = this.options;
        const params = new URLSearchParams({
            [searchKey]: searchTerm,
            ...(langParam && urlLangCode && { [langParam]: urlLangCode }),
            ...(!postSearch && { [pageParam]: page.toString() }),
        });
        const url = `${this.site}${searchPage}${!postSearch ? `?${params.toString()}` : ''}`;
        const fetchOptions = postSearch
            ? {
                method: 'POST',
                body: params.toString(),
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            }
            : undefined;
        let html;
        let responseUrl;
        try {
            const res = await this.fetchText(url, {
                fetchInit: fetchOptions,
                allowNotFound: page > 1,
            });
            if (res.notFound)
                return [];
            html = res.body;
            responseUrl = res.url;
        }
        finally {
            this.lastSearch = Date.now();
        }
        // Check for alert error messages, ported over from cheerio
        const rawAlert = html.match(ALERT_CALL_REGEX)?.[1]?.trim() || '';
        const alertText = rawAlert.replace(QUOTED_STRING_REGEX, '$2').trim();
        if (alertText) {
            const isRateLimit = ALERT_RATE_LIMIT_REGEX.test(alertText);
            throw (0, pluginError_1.createPluginError)(isRateLimit ? pluginError_1.PluginError.RateLimited : pluginError_1.PluginError.InvalidResponse, {
                status: isRateLimit ? 429 : undefined,
                message: alertText,
                url: responseUrl,
            });
        }
        const novels = this.parseNovels(html);
        if (novels.length === 0) {
            this.throwIfErrorPage(html, responseUrl, page === 1 ? pluginError_1.PluginError.NotFound : undefined);
        }
        return novels;
    }
}
exports.ReadNovelFullPlugin = ReadNovelFullPlugin;
// ---------------------------------------------------------------------------
// Repository adaptation (not upstream): subclass carrying this
// repository's plugin id/version/icon, plus parseSuggestions for
// apps that support site-related suggestions. All upstream logic
// above is untouched; image Referer handling is upstream's
// imageReferer option, so nothing is duplicated here.
// ---------------------------------------------------------------------------
class FreeWebNovelPlugin extends ReadNovelFullPlugin {
    constructor() {
        super({
            "id": "FWN.com",
            "sourceSite": "https://freewebnovel.com/",
            "sourceName": "Free Web Novel",
            "options": {
                "latestPage": "sort/latest-release",
                "searchPage": "search",
                "postSearch": false,
                "noAjax": true,
                "listClass": "ss-custom",
                "pageAsPath": true,
                "chapterListing": "api/chapterlist.php",
                "chapterParam": "aid",
                "imageReferer": true,
                "stripClasses": [
                    "reader-ad-skip",
                    "fnw-content-state",
                    "pubadx-slot"
                ],
                "customJs": "$('#article[data-reader-order=\"pending\"]').each((_, art) => { const kids = $(art).children().toArray(); const items = []; const slots = []; kids.forEach((n, i) => { const $n = $(n); if ($n.attr('data-reader-order-anchor') !== undefined) return; let raw = $n.attr('data-reader-order-index'); if (raw === undefined && /^(p|h4|img)$/i.test(n.tagName || '')) { const m = /(?:^|;)\\s*order\\s*:\\s*(\\d+)/i.exec($n.attr('style') || ''); if (m) raw = m[1]; } if (raw === undefined || !/^\\d+$/.test(raw)) return; items.push({ idx: Number(raw), node: n }); slots.push(i); }); items.sort((a, b) => a.idx - b.idx); slots.forEach((s, k) => $(kids[s]).replaceWith('<i data-ro-slot=\"' + k + '\"></i>')); items.forEach((it, k) => { const $n = $(it.node); $n.removeAttr('data-reader-order-index'); const st = ($n.attr('style') || '').replace(/(?:^|;)\\s*order\\s*:\\s*\\d+\\s*(?:!important)?\\s*;?/gi, ''); if (st.trim()) $n.attr('style', st); else $n.removeAttr('style'); $(art).find('i[data-ro-slot=\"' + k + '\"]').replaceWith($n); }); }); $('.txt, #chr-content, #chapter-content').find('*').addBack().contents().filter((_, el) => el.type === 'text').each((_, el) => { el.data = el.data.replace(/(?:\ud835\udc1f|\u1d6e|\ud835\udc53|\ud835\udc87|\ud835\udcbb|\ud835\udcef|\ud835\udd23|\ud835\udd57|\ud835\uddbf|\ud835\uddf3|\ud835\ude5b|\ud835\ude8f|\uab35|\ua799|\u1e9d|\ud835\udd8b|\u24d5|\uff46|\u0192|\u1e1f|\u0283|\u0562|\u1da0|\u24a1|\u017f|\ua2b0|\u0284|\u2231|\u1d82|\ud835\ude27|\\bf)(?:\ud835\ude9b|\uab47|\u18f4|\u213e|\ud835\udeaa|\ud835\udee4|\ud835\udf1e|\ud835\udf58|\ud835\udf92|\u2c84|\u0413|\u13b1|\u14a5|\uab48|\u2c85|\uab81|\u24e1|\uff52|\u0155|\u1e59|\u0159|\u0211|\u0213|\u1e5b|\u1e5d|\u0157|\u0433|\u0550|\u027e|\u196c|\u1e5f|\u024d|\u02b3|\u24ad|\u027c|\u0453|\u1d26|\u1d89|\ud835\udc2b|\ud835\udc5f|\ud835\udc93|\ud835\udcc7|\ud835\udcfb|\ud835\udd2f|\ud835\udd63|\ud835\udd97|\ud835\uddcb|\ud835\uddff|\ud835\ude33|\ud835\ude67|\u1d72|\u0491|\u1d63|r)(?:\u0259|\u04d9|\u2147|\uab32|\ua793|\u22f4|\ud835\udec6|\ud835\udedc|\ud835\udf00|\ud835\udf16|\ud835\udf3a|\ud835\udf50|\ud835\udf74|\ud835\udf8a|\ud835\udfae|\ud835\udfc4|\u2c89|\uab9b|\ud801\udc29|\ua792|\u2c88|\u2377|\ud835\udc52|\ud835\udcee|\ud835\udd56|\ud835\udd8a|\ud835\ude26|\ud835\uddf2|\ud835\ude8e|\ud835\ude5a|\ud835\udc86|\ud835\udd22|\ud835\uddbe|\ud835\udc1e|\u04be|\u04bf|\u24d4|\uff45|\u24a0|\u00e8|\u19c9|\u00e9|\u1d92|\u00ea|\u0258|\u1f14|\u1ec1|\u1ebf|\u1ec5|\u0aef|\u01dd|\u0454|\u03b5|\u0113|\u04bd|\u025b|\u1ec3|\u1ebd|\u1e15|\u1e17|\u0115|\u0117|\u00eb|\u1ebb|\u011b|\u0205|\u0207|\u1eb9|\u1ec7|\u0229|\u0247|\u2091|\u0119|\u1e1d|\u1e19|\u1e1b|\u212e|\u0435|\u0511|\u0450|\u04d7|\u1971|\u0451|\u1f10|\u1f11|\u1f12|\u1f13|\u1f15|\u212f|e)+(?:\ud835\udc30|\ua761|\ud835\udc64|\ud835\udc98|\ud835\udccc|\ud835\udd00|\ud835\udd34|\ud835\udd68|\ud835\udd9c|\ud835\uddd0|\ud835\ude04|\ud835\ude38|\ud835\ude6c|\ud835\udea0|\u0561|\u1e81|\uab83|\u1e83|\u24e6|\u2375|\u0175|\u1e87|\u1e85|\u1e98|\u1e89|\u2c73|\u1f7c|\u1f60|\u1f61|\u1f62|\u1f63|\u03c9|\u1f64|\u1f65|\u1f66|\u1f67|\u1ff2|\u1ff3|\u1ff4|\u1ff6|\u1ff7|\u2c72|\u0461|\u051d|\u1d21|\u1f7d|\u1fa0|\u1fa1|\u1fa2|\u1fa3|\u1fa4|\u1fa5|\u1fa6|\u026f|\ud835\udf55|\ud835\udfc9|\ud835\udf8f|w)(?:\u0259|\u04d9|\u2147|\uab32|\ua793|\u22f4|\ud835\udec6|\ud835\udedc|\ud835\udf00|\ud835\udf16|\ud835\udf3a|\ud835\udf50|\ud835\udf74|\ud835\udf8a|\ud835\udfae|\ud835\udfc4|\u2c89|\uab9b|\ud801\udc29|\ua792|\u2c88|\u2377|\ud835\udc52|\ud835\udcee|\ud835\udd56|\ud835\udd8a|\ud835\ude26|\ud835\uddf2|\ud835\ude8e|\ud835\ude5a|\ud835\udc86|\ud835\udd22|\ud835\uddbe|\ud835\udc1e|\u04be|\u04bf|\u24d4|\uff45|\u24a0|\u00e8|\u19c9|\u00e9|\u1d92|\u00ea|\u0258|\u1f14|\u1ec1|\u1ebf|\u1ec5|\u0aef|\u01dd|\u0454|\u03b5|\u0113|\u04bd|\u025b|\u1ec3|\u1ebd|\u1e15|\u1e17|\u0115|\u0117|\u00eb|\u1ebb|\u011b|\u0205|\u0207|\u1eb9|\u1ec7|\u0229|\u0247|\u2091|\u0119|\u1e1d|\u1e19|\u1e1b|\u212e|\u0435|\u0511|\u0450|\u04d7|\u1971|\u0451|\u1f10|\u1f11|\u1f12|\u1f13|\u1f15|\u212f|e)(?:\uab9f|\u13cf|\ud835\udc1b|\ud835\ude23|\ud835\udcb7|\ud835\udd1f|\ud835\udceb|\ud835\udd87|\ud835\uddbb|\ud835\udc4f|\ud835\ude57|\ud835\udd53|\ud835\udc83|\ud835\uddef|\ud835\ude8b|\u266d|\u1473|\u1488|\uff42|\u159a|\u1579|\u157a|\u24d1|\u1e03|\u1e05|\u048d|\u044a|\u1e07|\u0183|\u0253|\u0185|\u15af|\u0184|\u042c|\u1472|\u00fe|\u0182|\u249d|\u042a|\u1d80|\u147f|\u1480|\u1482|\u1481|\u147e|\u044c|\u0180|\u048c|\u0462|\u0463|\u150e |b)(?:\u0578|\u057c|\u05d7|\ud835\udc8f|\ud835\udcf7|\ud835\ude63|\ud835\udc5b|\ud835\udd93|\ud835\udd2b|\ud835\uddc7|\ud835\ude97|\ud835\uddfb|\u1952|\u24dd|\u03ae|\uff4e|\u01f9|\u1d12|\u0144|\u00f1|\u1f97|\u03b7|\u1e45|\u0148|\u1e47|\u0272|\u0146|\u1e4b|\u1e49|\u0572|\u0e96|\u054c|\u019e|\u014b|\u24a9|\u0e20|\u0e01|\u0273|\u043f|\u0149|\u043b|\u0509|\u0220|\u1f20|\u1f21|\u1fc3|\u0564|\u1f90|\u1f91|\u1f92|\u1f93|\u1f94|\u1f95|\u1f96|\u1fc4|\u1fc6|\u1fc7|\u1fc2|\u1f22|\u1f23|\u1f24|\u1f25|\u1f26|\u1f27|\u1f74|\u1f75|\u1260|\u1261|\u1262|\u1263|\u1264|\u1265|\u1266|\u0235|\ud835\udec8|\ud835\udf02|\ud835\udf3c|\ud835\udf76|\ud835\udfb0|\ud835\udd5f|\ud835\ude2f|\ud835\udc27|\ud835\udcc3|\u1d87|\u1d70|\u1965|\u2229|n)(?:\u0c02|\u0c82|\u0d02|\u0d82|\u0ae6|\u0be6|\u06f5|\u2134|\ud835\udc5c|\ud835\udc90|\ud835\udd94|\uab3d|\ud835\udf44|\ud835\uded4|\ud835\udf0e|\ud835\udf48|\ud835\udf82|\u10ff|\ud835\ude98|\u09e6|\u0b66|\u12d0|\ud835\uded0|\ud835\uddc8|\ud835\udfbc|\u101d|\u2c9f|\ud835\ude64|\u1040|\ud801\udc2c|\ud835\udd2c|\ud801\udcea|\ud835\udcf8|\ud83c\uddf4|\u2364|\u25cb|\u03d9|\ud83c\udd7e|\ud835\udcaa|\ud835\uddae|\ud835\udfe2|\ud835\udff6|\ud835\ude7e|\ud835\ude30|\ud835\uddfc|\ud835\udd60|\ud835\udf0a|\ud835\udc28|\ud835\udf7e|\ud835\udfb8|\u1424|\u24de|\u0473|\u19d0|\u1972|\u00f0|\uff4f|\u0c20|\u199e|\u0553|\u00f2|\u04e9|\u04e7|\u00f3|\u00ba|\u014d|\u00f4|\u01d2|\u020f|\u014f|\u1ed3|\u022d|\u1e4f|\u1f44|\u1e51|\u1e53|\u022f|\u022b|\u0e4f|\u1d0f|\u0151|\u00f6|\u047b|\u043e|\u12d0|\u01ed|\u0231|\u09e6|\u0b66|\u0665|\u0c66|\u0ce6|\u0d66|\u0e50|\u0ed0|\u03bf|\u0585|\u1d11|\u0966|\u0a66|\u1ecf|\u01a1|\u1edd|\u1edb|\u1ee1|\u1edf|\u1ee3|\u1ecd|\u1ed9|\u01eb|\u00f8|\u01ff|\u0275|\u056e|\u1f40|\u1f41|\u03cc|\u1f78|\u1f79|\u1f42|\u1f43|\u1f45|o)(?:\u2228|\u2304|\u22c1|\u2174|\ud835\udc2f|\ud835\udc63|\ud835\udc97|\ud835\udccb|\ud835\udd33|\ud835\udd67|\ud835\udd9b|\ud835\uddcf|\uaba9|\u1200|\u24e5|\uff56|\ud835\udf10|\ud835\udf4a|\u1e7d|\u1e7f|\u0c6e|\u0e07|\u0475|\u05e2|\u1d20|\u03bd|\u05d8|\u1d65|\u0477|\u17f4|\u1601|\ud835\ude6b|\ud835\ude9f|\ud835\udece|\ud835\udf08|\ud835\udf42|\ud835\udf7c|\ud835\udfb6|\ud835\ude37|\ud835\ude03|\ud835\udcff|v)(?:\u0259|\u04d9|\u2147|\uab32|\ua793|\u22f4|\ud835\udec6|\ud835\udedc|\ud835\udf00|\ud835\udf16|\ud835\udf3a|\ud835\udf50|\ud835\udf74|\ud835\udf8a|\ud835\udfae|\ud835\udfc4|\u2c89|\uab9b|\ud801\udc29|\ua792|\u2c88|\u2377|\ud835\udc52|\ud835\udcee|\ud835\udd56|\ud835\udd8a|\ud835\ude26|\ud835\uddf2|\ud835\ude8e|\ud835\ude5a|\ud835\udc86|\ud835\udd22|\ud835\uddbe|\ud835\udc1e|\u04be|\u04bf|\u24d4|\uff45|\u24a0|\u00e8|\u19c9|\u00e9|\u1d92|\u00ea|\u0258|\u1f14|\u1ec1|\u1ebf|\u1ec5|\u0aef|\u01dd|\u0454|\u03b5|\u0113|\u04bd|\u025b|\u1ec3|\u1ebd|\u1e15|\u1e17|\u0115|\u0117|\u00eb|\u1ebb|\u011b|\u0205|\u0207|\u1eb9|\u1ec7|\u0229|\u0247|\u2091|\u0119|\u1e1d|\u1e19|\u1e1b|\u212e|\u0435|\u0511|\u0450|\u04d7|\u1971|\u0451|\u1f10|\u1f11|\u1f12|\u1f13|\u1f15|\u212f|e)(?:\u24db|\uff4c|\u0140|\u013a|\u013e|\u1e37|\u1e39|\u013c|\u04c0|\u2113|\u1e3d|\u1e3b|\u0142|\uff9a|\u026d|\u019a|\u026b|\u2c61|\\||\u0196|\u24a7|\u0285|\u01c0|\u05d5|\u05df|\u0399|\u0406|\uff5c|\u1da9|\u04cf|\ud835\udcd8|\ud835\udd40|\ud835\udda8|\ud835\udddc|\ud835\ude10|\ud835\udc25|\ud835\udc59|\ud835\udc8d|\ud835\udcc1|\ud835\udd29|\ud835\udd5d|\ud835\udd91|\ud835\uddc5|\ud835\uddf9|\ud835\ude2d|\ud835\ude95|\ud835\udf24|\ud835\udf5e|\u0131|\ud835\udea4|\u0269|\u1fbe|\ud835\udeca|\ud835\udf04|\ud835\udf3e|\ud835\udfb2|I|l)(?:.?(?:\ud83d\udf4c|\uff43|\u217d|\ud835\udc1c|\ud835\udc50|\ud835\udc84|\ud835\udcb8|\ud835\udcec|\ud835\udd20|\ud835\udd54|\ud835\udd88|\ud835\uddbc|\ud835\uddf0|\ud835\ude24|\ud835\ude58|\ud835\ude8c|\u1d04|\u03f2|\u2ca5|\u0441|\uabaf|\ud801\udc3d|\u2ca5|\ud801\udc3d|\uabaf|\u0109|\uff43|\u24d2|\u0107|\u010d|\u010b|\u00e7|\u0481|\u0188|\u1e09|\u023c|\u2184|\u0441|\u122d|\u1d04|\u03f2|\u04ab|\ua49d|\u03c2|\u027d|\u03db|\ud835\ude72|\u1466|\u19da|\ud835\udc1c|\ud835\udc50|\ud835\udc84|\ud835\udcb8|\ud835\udcec|\ud835\udd20|\ud835\udd54|\ud835\udd88|\ud835\uddbc|\ud835\uddf0|\ud835\ude24|\ud835\ude58|\ud835\ude8c|\u20b5|\ud83c\udde8|\u1974|\u14bc|\u217d|c)(?:\u0c02|\u0c82|\u0d02|\u0d82|\u0ae6|\u0be6|\u06f5|\u2134|\ud835\udc5c|\ud835\udc90|\ud835\udd94|\uab3d|\ud835\udf44|\ud835\uded4|\ud835\udf0e|\ud835\udf48|\ud835\udf82|\u10ff|\ud835\ude98|\u09e6|\u0b66|\u12d0|\ud835\uded0|\ud835\uddc8|\ud835\udfbc|\u101d|\u2c9f|\ud835\ude64|\u1040|\ud801\udc2c|\ud835\udd2c|\ud801\udcea|\ud835\udcf8|\ud83c\uddf4|\u2364|\u25cb|\u03d9|\ud83c\udd7e|\ud835\udcaa|\ud835\uddae|\ud835\udfe2|\ud835\udff6|\ud835\ude7e|\ud835\ude30|\ud835\uddfc|\ud835\udd60|\ud835\udf0a|\ud835\udc28|\ud835\udf7e|\ud835\udfb8|\u1424|\u24de|\u0473|\u19d0|\u1972|\u00f0|\uff4f|\u0c20|\u199e|\u0553|\u00f2|\u04e9|\u04e7|\u00f3|\u00ba|\u014d|\u00f4|\u01d2|\u020f|\u014f|\u1ed3|\u022d|\u1e4f|\u1f44|\u1e51|\u1e53|\u022f|\u022b|\u0e4f|\u1d0f|\u0151|\u00f6|\u047b|\u043e|\u12d0|\u01ed|\u0231|\u09e6|\u0b66|\u0665|\u0c66|\u0ce6|\u0d66|\u0e50|\u0ed0|\u03bf|\u0585|\u1d11|\u0966|\u0a66|\u1ecf|\u01a1|\u1edd|\u1edb|\u1ee1|\u1edf|\u1ee3|\u1ecd|\u1ed9|\u01eb|\u00f8|\u01ff|\u0275|\u056e|\u1f40|\u1f41|\u03cc|\u1f78|\u1f79|\u1f42|\u1f43|\u1f45|o)(?:\u20a5|\u1d6f|\ud835\udd92|\ud835\udc26|\ud835\uddc6|\ud835\udd2a|\ud835\udd5e|\ud835\udcc2|\u24dc|\uff4d|\u0d28|\u1662|\u0d69|\u1e3f|\u1e41|\u217f|\u03fb|\u1e43|\u1320|\u0271|\u17f3|\u1d86|\ud835\udc8e|\ud835\ude62|\ud835\udcf6|\ud835\ude96|\ud835\udc5a|\ud835\uddfa|\u19d5|\u19d7|m))?/g, ''); });"
            },
            "filters": {
                "type": {
                    "type": "Picker",
                    "label": "Novel Type",
                    "value": "sort/most-popular",
                    "options": [
                        {
                            "label": "All (Latest Release)",
                            "value": "sort/latest-release"
                        },
                        {
                            "label": "Latest Novels",
                            "value": "sort/latest-novel"
                        },
                        {
                            "label": "Completed Novels",
                            "value": "sort/completed-novel"
                        },
                        {
                            "label": "Most Popular (All Visit)",
                            "value": "sort/most-popular"
                        },
                        {
                            "label": "Most Popular (Day Visit)",
                            "value": "sort/most-popular/dayvisit"
                        },
                        {
                            "label": "Most Popular (Week Visit)",
                            "value": "sort/most-popular/weekvisit"
                        },
                        {
                            "label": "Most Popular (Month Visit)",
                            "value": "sort/most-popular/monthvisit"
                        },
                        {
                            "label": "Most Popular (Recommended)",
                            "value": "sort/most-popular/recommended"
                        },
                        {
                            "label": "Most Popular (Collected)",
                            "value": "sort/most-popular/collected"
                        },
                        {
                            "label": "Most Popular (Completed)",
                            "value": "sort/most-popular/completed"
                        },
                        {
                            "label": "Chinese Novel",
                            "value": "sort/latest-release/chinese-novel"
                        },
                        {
                            "label": "Korean Novel",
                            "value": "sort/latest-release/korean-novel"
                        },
                        {
                            "label": "Japanese Novel",
                            "value": "sort/latest-release/japanese-novel"
                        },
                        {
                            "label": "English Novel",
                            "value": "sort/latest-release/english-novel"
                        }
                    ]
                },
                "genres": {
                    "type": "Picker",
                    "label": "Genre",
                    "value": "",
                    "options": [
                        {
                            "label": "Action",
                            "value": "genre/Action"
                        },
                        {
                            "label": "Adult",
                            "value": "genre/Adult"
                        },
                        {
                            "label": "Adventure",
                            "value": "genre/Adventure"
                        },
                        {
                            "label": "Comedy",
                            "value": "genre/Comedy"
                        },
                        {
                            "label": "Drama",
                            "value": "genre/Drama"
                        },
                        {
                            "label": "Eastern",
                            "value": "genre/Eastern"
                        },
                        {
                            "label": "Ecchi",
                            "value": "genre/Ecchi"
                        },
                        {
                            "label": "Fantasy",
                            "value": "genre/Fantasy"
                        },
                        {
                            "label": "Game",
                            "value": "genre/Game"
                        },
                        {
                            "label": "Gender Bender",
                            "value": "genre/Gender+Bender"
                        },
                        {
                            "label": "Harem",
                            "value": "genre/Harem"
                        },
                        {
                            "label": "Historical",
                            "value": "genre/Historical"
                        },
                        {
                            "label": "Horror",
                            "value": "genre/Horror"
                        },
                        {
                            "label": "Josei",
                            "value": "genre/Josei"
                        },
                        {
                            "label": "Martial Arts",
                            "value": "genre/Martial+Arts"
                        },
                        {
                            "label": "Mature",
                            "value": "genre/Mature"
                        },
                        {
                            "label": "Mecha",
                            "value": "genre/Mecha"
                        },
                        {
                            "label": "Mystery",
                            "value": "genre/Mystery"
                        },
                        {
                            "label": "Psychological",
                            "value": "genre/Psychological"
                        },
                        {
                            "label": "Reincarnation",
                            "value": "genre/Reincarnation"
                        },
                        {
                            "label": "Romance",
                            "value": "genre/Romance"
                        },
                        {
                            "label": "School Life",
                            "value": "genre/School+Life"
                        },
                        {
                            "label": "Sci-fi",
                            "value": "genre/Sci-fi"
                        },
                        {
                            "label": "Seinen",
                            "value": "genre/Seinen"
                        },
                        {
                            "label": "Shoujo",
                            "value": "genre/Shoujo"
                        },
                        {
                            "label": "Shounen Ai",
                            "value": "genre/Shounen+Ai"
                        },
                        {
                            "label": "Shounen",
                            "value": "genre/Shounen"
                        },
                        {
                            "label": "Slice of Life",
                            "value": "genre/Slice+of+Life"
                        },
                        {
                            "label": "Smut",
                            "value": "genre/Smut"
                        },
                        {
                            "label": "Sports",
                            "value": "genre/Sports"
                        },
                        {
                            "label": "Supernatural",
                            "value": "genre/Supernatural"
                        },
                        {
                            "label": "Tragedy",
                            "value": "genre/Tragedy"
                        },
                        {
                            "label": "Wuxia",
                            "value": "genre/Wuxia"
                        },
                        {
                            "label": "Xianxia",
                            "value": "genre/Xianxia"
                        },
                        {
                            "label": "Xuanhuan",
                            "value": "genre/Xuanhuan"
                        },
                        {
                            "label": "Yaoi",
                            "value": "genre/Yaoi"
                        }
                    ]
                }
            }
        });
        this.id = 'freewebnovel';
        this.name = 'Free Web Novel';
        this.icon = 'src/en/freewebnovel/icon.png';
        this.site = 'https://freewebnovel.com/';
        this.version = '1.1.0';
    }
    async parseSuggestions(novelPath) {
        const path = novelPath.replace(/^\//, '');
        const response = await (0, fetch_1.fetchApi)(this.site + path);
        if (!response.ok)
            return [];
        const $ = (0, cheerio_1.load)(await response.text());
        const novels = [];
        const seen = new Set();
        // Related/recommended cards use the same .ss-custom blocks as
        // listings; on a novel page they only appear in the related area.
        $('.ss-custom').each((_, el) => {
            const card = $(el);
            const link = card.find('h3 a').first().length
                ? card.find('h3 a').first()
                : card.find('a').first();
            const href = link.attr('href') || '';
            let itemPath = '';
            try {
                itemPath = new URL(href, this.site).pathname.replace(/^\//, '');
            }
            catch {
                itemPath = href.replace(/^\//, '');
            }
            const name = (link.attr('title') || link.text()).trim();
            if (!itemPath || !name || itemPath === path || seen.has(itemPath))
                return;
            seen.add(itemPath);
            const img = card.find('img').first();
            const src = img.attr('data-src') ||
                img.attr('data-cfsrc') ||
                img.attr('data-original') ||
                img.attr('src');
            novels.push({
                name,
                path: itemPath,
                cover: src && !src.startsWith('data:')
                    ? new URL(src, this.site).href
                    : undefined,
            });
        });
        return novels;
    }
}
const plugin = new FreeWebNovelPlugin();
exports.default = plugin;
