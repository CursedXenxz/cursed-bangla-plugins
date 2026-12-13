import { fetchApi } from '@libs/fetch';
import { Filters } from '@libs/filterInputs';
import { Plugin } from '@/types/plugin';
import { load as loadCheerio } from 'cheerio';

// Free Web Novel (freewebnovel.com) — English translated web novels,
// on the ReadNovelFull-style site layout. How the site is organised:
//   * Listings: /sort/most-popular, /sort/latest-release, /genre/<Genre>
//     and friends, paginated by appending /<page> to the path. Cards
//     are .ss-custom blocks with a cover <img> (lazy-loaded through
//     data-src) and an <h3> title link.
//   * Search: GET /search?keyword=<term>&page=<N>. The site rate-limits
//     search hard, so searches are spaced out here.
//   * Novel page: /novel/<slug> (older links may carry a numeric id).
//     Cover/title in .m-imgtxt, summary in .desc-text, and an
//     .info-meta list with Author / Genre / Status rows. The chapter
//     list is either inline (ul#idData) or loaded from
//     /api/chapterlist.php?aid=<novel id> (POST with acode/cid when the
//     page advertises a total chapter count).
//   * Chapter page: text in .txt / #chr-content / #chapter-content.
//     Paragraphs may arrive shuffled with data-reader-order-index
//     markers (the site reorders them with JS), ad/unlock blocks are
//     mixed in, and a "freewebnovel" watermark in fancy Unicode
//     letters is sprinkled through the text — all cleaned up below.
//   * Suggestions: related/recommended cards on the novel page when
//     the site shows them; empty otherwise (the app falls back to its
//     own suggestions).
//
// Cover images need the site as Referer (hotlink protection), so
// imageRequestInit carries it and cover addresses are made absolute
// here, preferring the lazy-load data-src over placeholder src values.

type CheerioAPI = ReturnType<typeof loadCheerio>;

type PopularOptions = {
  showLatestNovels?: boolean;
  filters?: {
    type?: { value: string };
    genres?: { value: string };
  };
};

const GENRES = [
  'Action',
  'Adult',
  'Adventure',
  'Comedy',
  'Drama',
  'Eastern',
  'Ecchi',
  'Fantasy',
  'Game',
  'Gender Bender',
  'Harem',
  'Historical',
  'Horror',
  'Josei',
  'Martial Arts',
  'Mature',
  'Mecha',
  'Mystery',
  'Psychological',
  'Reincarnation',
  'Romance',
  'School Life',
  'Sci-fi',
  'Seinen',
  'Shoujo',
  'Shounen Ai',
  'Shounen',
  'Slice of Life',
  'Smut',
  'Sports',
  'Supernatural',
  'Tragedy',
  'Wuxia',
  'Xianxia',
  'Xuanhuan',
  'Yaoi',
];

const clean = (value?: string): string =>
  (value || '').replace(/\s+/g, ' ').trim();

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Remove the site watermark ("freewebnovel", optionally ".com") even
 * when written in fancy Unicode letters: each character is folded to
 * plain ASCII where possible, the watermark is found in the folded
 * text, and the matching span is cut from the original.
 */
const stripWatermark = (text: string): string => {
  let folded = '';
  const origin: number[] = [];
  let offset = 0;
  for (const char of text) {
    const ascii = char
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '')
      .toLowerCase();
    for (const ch of ascii) {
      folded += ch;
      origin.push(offset);
    }
    offset += char.length;
  }
  let result = text;
  let removed = 0;
  const pattern = /f\s*r\s*e\s*e\s*w\s*e\s*b\s*n\s*o\s*v\s*e\s*l(\s*\.\s*c\s*o\s*m)?/g;
  let match: RegExpExecArray | null;
  const spans: [number, number][] = [];
  while ((match = pattern.exec(folded))) {
    const start = origin[match.index];
    const after = match.index + match[0].length;
    const end = after < origin.length ? origin[after] : text.length;
    spans.push([start, end]);
  }
  for (const [start, end] of spans.reverse()) {
    result = result.slice(0, start - removed) + result.slice(end - removed);
    removed += end - start;
  }
  return result.replace(/\s+/g, ' ').trim();
};

class FreeWebNovel implements Plugin.PluginBase {
  id = 'freewebnovel';
  name = 'Free Web Novel';
  icon = 'src/en/freewebnovel/icon.png';
  site = 'https://freewebnovel.com';
  version = '1.0.0';

  imageRequestInit = {
    headers: {
      Referer: 'https://freewebnovel.com/',
    },
  };

  filters = {
    type: {
      type: 'Picker',
      label: 'Novel Type',
      value: 'sort/most-popular',
      options: [
        { label: 'All (Latest Release)', value: 'sort/latest-release' },
        { label: 'Latest Novels', value: 'sort/latest-novel' },
        { label: 'Completed Novels', value: 'sort/completed-novel' },
        { label: 'Most Popular (All Visit)', value: 'sort/most-popular' },
        {
          label: 'Most Popular (Day Visit)',
          value: 'sort/most-popular/dayvisit',
        },
        {
          label: 'Most Popular (Week Visit)',
          value: 'sort/most-popular/weekvisit',
        },
        {
          label: 'Most Popular (Month Visit)',
          value: 'sort/most-popular/monthvisit',
        },
        {
          label: 'Most Popular (Recommended)',
          value: 'sort/most-popular/recommended',
        },
        {
          label: 'Most Popular (Collected)',
          value: 'sort/most-popular/collected',
        },
        {
          label: 'Most Popular (Completed)',
          value: 'sort/most-popular/completed',
        },
        {
          label: 'Chinese Novel',
          value: 'sort/latest-release/chinese-novel',
        },
        { label: 'Korean Novel', value: 'sort/latest-release/korean-novel' },
        {
          label: 'Japanese Novel',
          value: 'sort/latest-release/japanese-novel',
        },
        {
          label: 'English Novel',
          value: 'sort/latest-release/english-novel',
        },
      ],
    },
    genres: {
      type: 'Picker',
      label: 'Genre',
      value: '',
      options: [
        { label: 'All Genres', value: '' },
        ...GENRES.map(genre => ({
          label: genre,
          value: `genre/${genre.replace(/ /g, '+')}`,
        })),
      ],
    },
  } satisfies Filters;

  private lastSearchAt = 0;
  private lastListing: {
    listing: string;
    page: number;
    paths: string[];
  } | null = null;

  private async request(url: string, init?: unknown) {
    const response = await fetchApi(url, init);
    const challenged =
      response.headers?.get?.('cf-mitigated') === 'challenge' ||
      response.status === 403 ||
      response.status === 503;
    if (!response.ok) {
      throw Object.assign(
        new Error(
          challenged
            ? 'Free Web Novel: Cloudflare is blocking requests. Open the plugin in WebView, solve the check, then try again.'
            : response.status === 429
              ? 'Free Web Novel: too many requests. Wait a bit, then try again.'
              : `Free Web Novel: HTTP ${response.status}.`,
        ),
        { status: response.status },
      );
    }
    return response;
  }

  private async getHtml(
    url: string,
    init?: unknown,
  ): Promise<{ $: CheerioAPI; html: string; url: string }> {
    const response = await this.request(url, init);
    const html = await response.text();
    if (
      /<title[^>]*>\s*(just a moment|attention required)/i.test(html) ||
      /you are being rate limited|too many requests/i.test(html)
    ) {
      throw new Error(
        'Free Web Novel: Cloudflare is blocking requests. Open the plugin in WebView, solve the check, then try again.',
      );
    }
    return { $: loadCheerio(html), html, url: response.url || url };
  }

  /** Site-relative path without the leading slash, as paths are stored. */
  private toPath(href?: string): string {
    if (!href) return '';
    try {
      return new URL(href, `${this.site}/`).pathname.replace(/^\//, '');
    } catch {
      return href.replace(/^\//, '');
    }
  }

  private coverUrl(img: {
    attr(name: string): string | undefined;
  }): string | undefined {
    const src =
      img.attr('data-src') ||
      img.attr('data-cfsrc') ||
      img.attr('data-original') ||
      img.attr('src');
    if (!src || src.startsWith('data:')) return undefined;
    try {
      return new URL(src, `${this.site}/`).href;
    } catch {
      return undefined;
    }
  }

  /** Novel cards (.ss-custom) used by listings, search and related. */
  private parseCards($: CheerioAPI): Plugin.NovelItem[] {
    const novels: Plugin.NovelItem[] = [];
    const seen = new Set<string>();
    $('.ss-custom').each((_, el) => {
      const card = $(el);
      const link = card.find('h3 a').first().length
        ? card.find('h3 a').first()
        : card.find('a').first();
      const path = this.toPath(link.attr('href'));
      const name = clean(link.attr('title') || link.text());
      if (!path || !name || seen.has(path)) return;
      seen.add(path);
      novels.push({
        name,
        path,
        cover: this.coverUrl(card.find('img').first()),
      });
    });
    return novels;
  }

  async popularNovels(
    pageNo: number,
    options?: PopularOptions,
  ): Promise<Plugin.NovelItem[]> {
    const listing = options?.showLatestNovels
      ? 'sort/latest-release'
      : options?.filters?.genres?.value ||
        options?.filters?.type?.value ||
        'sort/most-popular';
    const url =
      pageNo > 1
        ? `${this.site}/${listing}/${pageNo}`
        : `${this.site}/${listing}`;
    const { $ } = await this.getHtml(url);
    const novels = this.parseCards($);
    // The site repeats the last page instead of returning an empty
    // one; report the end of the listing when that happens.
    const paths = novels.map(n => n.path);
    if (
      this.lastListing &&
      this.lastListing.listing === listing &&
      pageNo > this.lastListing.page &&
      paths.length === this.lastListing.paths.length &&
      paths.every((path, i) => path === this.lastListing?.paths[i])
    ) {
      return [];
    }
    this.lastListing = { listing, page: pageNo, paths };
    return novels;
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const term = searchTerm.trim();
    if (!term) return [];
    // The site rate-limits search; space requests out like the
    // official plugin does.
    const wait = this.lastSearchAt + 3400 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    try {
      const url =
        `${this.site}/search?keyword=${encodeURIComponent(term)}` +
        `&page=${pageNo}`;
      const { $, html } = await this.getHtml(url);
      const alert = /alert\((.*?)\)/.exec(html)?.[1]?.replace(
        /^(['"])(.*)\1$/,
        '$2',
      );
      if (alert) {
        throw new Error(
          /rate|too (?:many|fast)|wait/i.test(alert)
            ? 'Free Web Novel: search is rate-limited. Wait a few seconds, then try again.'
            : `Free Web Novel: ${alert}`,
        );
      }
      return this.parseCards($);
    } finally {
      this.lastSearchAt = Date.now();
    }
  }

  private async novelPage(novelPath: string) {
    return this.getHtml(this.resolveUrl(novelPath));
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const path = this.toPath(novelPath);
    const { $, html } = await this.novelPage(path);

    const coverImg = $('.m-imgtxt img, .books img').first();
    const name =
      clean($('.m-imgtxt h3, .books h3').first().text()) ||
      clean(coverImg.attr('title')) ||
      clean($('meta[property="og:title"]').attr('content'));
    if (!name) throw new Error('Free Web Novel: novel page not found.');

    const info: Record<string, string> = {};
    $('.info-meta li, .info li').each((_, el) => {
      const text = clean($(el).text());
      const split = text.indexOf(':');
      if (split > 0) {
        info[text.slice(0, split).trim().toLowerCase()] = text
          .slice(split + 1)
          .trim();
      }
    });
    // Older layout: labelled spans inside the cover block.
    for (const label of ['Author', 'Genre', 'Status']) {
      const key = label.toLowerCase();
      if (!info[key]) {
        const span = $(`.m-imgtxt span[title="${label}"]`).first();
        if (span.length) info[key] = clean(span.text());
      }
    }

    const statusText = (info.status || '').toLowerCase();
    const status = statusText.includes('complet')
      ? 'Completed'
      : statusText.includes('hiatus')
        ? 'On Hiatus'
        : statusText.includes('drop') || statusText.includes('cancel')
          ? 'Cancelled'
          : statusText.includes('ongoing')
            ? 'Ongoing'
            : 'Unknown';

    return {
      name,
      path,
      cover:
        this.coverUrl(coverImg) ||
        this.coverUrl($('meta[property="og:image"]')),
      summary: clean($('.desc-text, .inner').first().text()),
      author: info.author || undefined,
      status,
      genres: info.genre || undefined,
      chapters: await this.chapterList($, html, path),
    };
  }

  private parseChapterLinks(
    $: CheerioAPI,
    scope: string,
  ): Plugin.ChapterItem[] {
    const chapters: Plugin.ChapterItem[] = [];
    const seen = new Set<string>();
    $(scope).each((_, el) => {
      const link = $(el);
      const href = link.attr('href') || link.attr('value');
      const path = this.toPath(href);
      const name = clean(link.attr('title') || link.text());
      if (!path || !name || seen.has(path)) return;
      seen.add(path);
      const number = /chapter[- ](\d+)/i.exec(`${path} ${name}`);
      chapters.push({
        name,
        path,
        chapterNumber: number ? Number(number[1]) : chapters.length + 1,
      });
    });
    return chapters;
  }

  private async chapterList(
    $: CheerioAPI,
    html: string,
    novelPath: string,
  ): Promise<Plugin.ChapterItem[]> {
    const inline = this.parseChapterLinks($, 'ul#idData a');
    const total = Number(
      $('#indexListPage').attr('data-total-chapters') ||
        /totalChapters:\s*(\d+)/.exec(html)?.[1] ||
        0,
    );
    if (inline.length && !total) return inline;

    const novelId =
      $('#indexListPage').attr('data-novel-id') ||
      $('a.set-case').attr('data-articleid') ||
      $('#rating').attr('data-novel-id') ||
      /sourceid=(\d+)/.exec(html)?.[1] ||
      /\d+/.exec(novelPath)?.[0];
    if (!novelId) {
      if (inline.length) return inline;
      throw new Error('Free Web Novel: no chapters were found.');
    }

    let fragment: string;
    if (total > 0) {
      const body = new URLSearchParams({
        aid: novelId,
        acode:
          $('[data-disqus-identifier]').attr('data-disqus-identifier') ||
          novelPath.split('/').pop() ||
          '',
        cid: String(Math.floor(Math.random() * total)),
      });
      const response = await this.request(
        `${this.site}/api/chapterlist.php`,
        {
          method: 'POST',
          body: body.toString(),
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Requested-With': 'XMLHttpRequest',
          },
        },
      );
      fragment = await response.text();
    } else {
      const response = await this.request(
        `${this.site}/api/chapterlist.php?aid=${encodeURIComponent(novelId)}`,
      );
      fragment = await response.text();
    }

    // The endpoint answers with JSON wrapping an HTML fragment, or
    // the fragment itself.
    let listHtml = fragment;
    try {
      const parsed = JSON.parse(fragment);
      if (typeof parsed?.html === 'string') listHtml = parsed.html;
      else if (Array.isArray(parsed?.chapters)) {
        return parsed.chapters
          .filter((row: any) => row?.chapter_name && row?.url)
          .map((row: any, i: number) => ({
            name: clean(row.chapter_name),
            path: this.toPath(row.url),
            chapterNumber: i + 1,
          }));
      }
    } catch {
      // Plain HTML fragment.
    }
    const chapters = this.parseChapterLinks(
      loadCheerio(listHtml),
      'a, option',
    );
    if (!chapters.length) {
      if (inline.length) return inline;
      throw new Error('Free Web Novel: no chapters were found.');
    }
    return chapters;
  }

  /**
   * The site's own related novels from the novel page, when it shows
   * them. Empty when there is no related list — the app falls back
   * to its own suggestions then.
   */
  async parseSuggestions(
    novelPath: string,
  ): Promise<Plugin.NovelItem[]> {
    const path = this.toPath(novelPath);
    const { $ } = await this.novelPage(path);
    // Related cards use the same .ss-custom blocks as listings; on a
    // novel page they only appear in the related/recommended area.
    return this.parseCards($).filter(item => item.path !== path);
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const { $ } = await this.getHtml(this.resolveUrl(chapterPath));
    const content = $('.txt, #chr-content, #chapter-content, #article')
      .first()
      .clone();
    if (!content.length)
      throw new Error('Free Web Novel: chapter content was empty.');

    content
      .find(
        'script, style, iframe, sub, .reader-ad-skip, .fnw-content-state, ' +
          '.pubadx-slot, .unlock-buttons, .ads',
      )
      .remove();

    // Paragraphs can arrive shuffled; the site reorders them by the
    // data-reader-order-index marker (or an order: style) with JS.
    const article = content.is('#article')
      ? content
      : content.find('#article').first();
    if (article.length) {
      const children = article.children().toArray();
      const indexed = children
        .map((el, position) => {
          const node = $(el);
          const raw =
            node.attr('data-reader-order-index') ??
            /(?:^|;)\s*order\s*:\s*(\d+)/i.exec(
              node.attr('style') || '',
            )?.[1];
          return raw !== undefined && /^\d+$/.test(raw)
            ? { el, position, index: Number(raw) }
            : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
      if (indexed.length > 1) {
        const sorted = [...indexed].sort((a, b) => a.index - b.index);
        // Snapshot HTML first: moving live nodes with replaceWith
        // drops/duplicates siblings in cheerio.
        const html = sorted.map(item => $.html(item.el));
        indexed.forEach((slot, i) => {
          $(children[slot.position]).replaceWith(html[i]);
        });
      }
    }

    const paragraphs: string[] = [];
    const blocks = content.find('p, h4, img').toArray();
    const pushText = (raw: string) => {
      const text = stripWatermark(raw);
      if (text) paragraphs.push(`<p>${escapeHtml(text)}</p>`);
    };
    if (blocks.length) {
      for (const el of blocks) {
        const node = $(el);
        if (el.tagName === 'img') {
          const src = this.coverUrl(node);
          if (src)
            paragraphs.push(`<p><img src="${escapeHtml(src)}"></p>`);
        } else {
          node.find('img').each((_, img) => {
            const src = this.coverUrl($(img));
            if (src)
              paragraphs.push(`<p><img src="${escapeHtml(src)}"></p>`);
          });
          pushText(node.text());
        }
      }
    } else {
      for (const part of content.text().split(/\n{2,}/)) pushText(part);
    }
    if (!paragraphs.length)
      throw new Error('Free Web Novel: chapter content was empty.');
    return paragraphs.join('\n');
  }

  resolveUrl(path: string): string {
    const url = new URL(path, `${this.site}/`);
    if (url.origin !== this.site)
      throw new Error('Free Web Novel: invalid page address.');
    return url.href;
  }
}

export default new FreeWebNovel();
