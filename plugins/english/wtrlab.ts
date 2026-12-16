import { fetchApi } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { load as loadCheerio } from 'cheerio';

// WTR-LAB (wtr-lab.com) — English machine/AI-translated Chinese web novels.
// How the site is organised (verified live 2026-12-12):
//   * Popular: /en/novel-list?orderBy=view&order=desc&page=<N> (10 per
//     page); the list is in the page's __NEXT_DATA__ JSON (props.pageProps
//     .series). Latest: POST /api/home/recent {page} (15 per page).
//   * Search: POST /api/search {text} — one page of up to 10 results.
//   * Novel page: /en/novel/<raw_id>/<slug>; __NEXT_DATA__ carries
//     props.pageProps.serie.serie_data plus props.pageProps.tags.
//     Chapters: GET /api/chapters/<raw_id> returns the full list.
//     Suggestions: props.pageProps.serie.recommendation is the site's
//     own related-novels list (12 entries, site order), each with
//     raw_id/slug/data.title/data.image like the listing rows.
//   * Chapter text: POST /api/reader/get {translate:'ai', language:'en',
//     raw_id, chapter_no} returns a signed content_url; fetching it gives
//     data.data.body (paragraph strings) and data.data.glossary_data.terms,
//     where glossary placeholders in the text map to terms[N][0]. The
//     placeholder has two terminator forms, ※<N>⛬ and ※<N>〓 (the second
//     renders like "=" in some reader fonts), occasionally with a
//     "wtr-lab " prefix; all of them must be resolved or the raw marker
//     leaks into the reader. Locked chapters answer with code
//     CHAPTER_LOCKED.
//
// Cover images are why this plugin exists. The site hands out cover URLs
// like https://img.wtr-lab.com/cdn/series/<file>.png?w=600&h=799, but that
// address only redirects: img.wtr-lab.com 301 -> wtr-lab.com/api/v2/img
// 307 -> a signed img.wtr-lab.com image-proxy URL. The middle hop is the
// main site, which sits behind Cloudflare — app image loaders (which send
// neither the plugin's cookies nor its User-Agent) get challenged there
// and the cover never loads. So covers are resolved here, through the
// plugin's own fetch (which shares the app's session), to the final
// signed image URL, and imageRequestInit carries the site Referer as a
// second line of defence.

type SerieData = {
  title?: string;
  author?: string;
  description?: string;
  image?: string;
};
type Serie = {
  raw_id?: number;
  slug?: string;
  status?: number;
  data?: SerieData;
};
type ChapterRow = {
  order?: number;
  title?: string;
  name?: string;
  updated_at?: string;
  locked?: boolean;
};

/** Titles embed glossary markers like %{Pocket Monsters|UG9rw6ltb24}. */
const cleanText = (value?: string): string =>
  (value || '').replace(/%\{([^|}]+)(?:\|[^}]*)?\}/g, '$1').trim();

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

class WtrLab implements Plugin.PluginBase {
  id = 'wtrlab';
  name = 'WTR-LAB';
  icon = 'src/en/wtrlab/icon.png';
  site = 'https://wtr-lab.com';
  version = '1.1.1';

  imageRequestInit = {
    headers: {
      Referer: 'https://wtr-lab.com/',
    },
  };

  /** Cover source path -> final signed image URL, for this app session. */
  private coverCache = new Map<string, string>();
  /** Cover source path -> in-flight resolve, so duplicates share one HEAD. */
  private coverInFlight = new Map<string, Promise<string>>();
  /**
   * Novel path -> pageProps fetched in the last minute. parseNovel and
   * parseSuggestions both need the same page, and apps commonly call
   * them back to back — without this, opening one novel hits the site
   * twice for identical HTML.
   */
  private novelPageCache = new Map<
    string,
    { at: number; props: Promise<any> }
  >();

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
            ? 'WTR-LAB: Cloudflare is blocking requests. Open the plugin in WebView, solve the check, then try again.'
            : `WTR-LAB: HTTP ${response.status}.`,
        ),
        { status: response.status },
      );
    }
    return response;
  }

  private async requestJson(url: string, init?: unknown): Promise<any> {
    return (await this.request(url, init)).json();
  }

  private postJson(url: string, body: unknown) {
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
  private async resolveCover(image?: string): Promise<string | undefined> {
    if (!image) return undefined;
    let absolute: string;
    try {
      absolute = new URL(image, this.site).href;
    } catch {
      return undefined;
    }
    const match = /^https?:\/\/img\.wtr-lab\.com\/cdn\/(.+?)(?:\?.*)?$/.exec(
      absolute,
    );
    if (!match) return absolute;
    const src = match[1];
    const cached = this.coverCache.get(src);
    if (cached) return cached;
    const inFlight = this.coverInFlight.get(src);
    if (inFlight) return inFlight;
    const resolving = (async (): Promise<string> => {
      try {
        const response = await fetchApi(
          `${this.site}/api/v2/img?src=${encodeURIComponent(src)}`,
          { method: 'HEAD', headers: { Referer: `${this.site}/` } },
        );
        const finalUrl = response.url || '';
        if (response.ok && /^https:\/\/img\.wtr-lab\.com\//.test(finalUrl)) {
          this.coverCache.set(src, finalUrl);
          return finalUrl;
        }
      } catch {
        // Offline or challenged: hand back the site address and let the
        // app's image loader try (imageRequestInit Referer may be enough).
      }
      return absolute;
    })();
    this.coverInFlight.set(src, resolving);
    try {
      return await resolving;
    } finally {
      this.coverInFlight.delete(src);
    }
  }

  private async toNovelItems(series: Serie[]): Promise<Plugin.NovelItem[]> {
    const items = series.filter(s => s.raw_id && s.slug && s.data?.title);
    // Resolve covers two at a time, not all at once: a list page holds
    // 10-15 novels (12 for suggestions), and firing that many HEAD
    // requests at the Cloudflare-fronted main site in one burst is
    // exactly the pattern that gets an IP challenged or blocked.
    const novels: Plugin.NovelItem[] = [];
    for (let i = 0; i < items.length; i += 2) {
      novels.push(
        ...(await Promise.all(
          items.slice(i, i + 2).map(async s => ({
            name: cleanText(s.data?.title),
            path: `en/novel/${s.raw_id}/${s.slug}`,
            cover: await this.resolveCover(s.data?.image),
          })),
        )),
      );
    }
    return novels;
  }

  async popularNovels(
    pageNo: number,
    options?: { showLatestNovels?: boolean },
  ): Promise<Plugin.NovelItem[]> {
    if (options?.showLatestNovels) {
      const data = await this.postJson(`${this.site}/api/home/recent`, {
        page: pageNo,
      });
      const series = (data?.data || []).map((row: any) => row?.serie);
      return this.toNovelItems(series);
    }
    const url =
      `${this.site}/en/novel-list?orderBy=view&order=desc` +
      `&page=${pageNo}`;
    const html = await (await this.request(url)).text();
    const $ = loadCheerio(html);
    const nextData = $('#__NEXT_DATA__').html();
    if (!nextData) throw new Error('WTR-LAB: novel list not found.');
    const series =
      JSON.parse(nextData)?.props?.pageProps?.series || [];
    return this.toNovelItems(series);
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    // The site's search returns a single page of up to 10 results.
    if (pageNo > 1 || !searchTerm.trim()) return [];
    const data = await this.postJson(`${this.site}/api/search`, {
      text: searchTerm.trim(),
    });
    return this.toNovelItems(data?.data || []);
  }

  /** Accepts en/novel/<raw_id>/<slug> and the older en/serie-<id>/<slug>. */
  private parseNovelPath(novelPath: string): { rawId: number; slug: string } {
    const match = /(?:novel\/|serie-)(\d+)\/([^/?#]+)/.exec(novelPath);
    if (!match) throw new Error('WTR-LAB: invalid novel address.');
    return { rawId: Number(match[1]), slug: match[2] };
  }

  /** __NEXT_DATA__ pageProps of a novel page (cached for a minute). */
  private novelPageProps(path: string): Promise<any> {
    const cached = this.novelPageCache.get(path);
    if (cached && Date.now() - cached.at < 60_000) return cached.props;
    const props = (async (): Promise<any> => {
      const html = await (await this.request(`${this.site}/${path}`)).text();
      const $ = loadCheerio(html);
      const nextData = $('#__NEXT_DATA__').html();
      if (!nextData) throw new Error('WTR-LAB: novel page not found.');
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

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const { rawId, slug } = this.parseNovelPath(novelPath);
    const path = `en/novel/${rawId}/${slug}`;
    const pageProps = await this.novelPageProps(path);
    const serie: Serie = pageProps.serie?.serie_data || {};
    const tags: { title?: string }[] = pageProps.tags || [];

    const chaptersData = await this.requestJson(
      `${this.site}/api/chapters/${rawId}`,
    );
    const rows: ChapterRow[] = chaptersData?.chapters || [];
    const chapters: Plugin.ChapterItem[] = rows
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
      status:
        serie.status === 1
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
  async parseSuggestions(
    novelPath: string,
  ): Promise<Plugin.NovelItem[]> {
    const { rawId, slug } = this.parseNovelPath(novelPath);
    const pageProps = await this.novelPageProps(
      `en/novel/${rawId}/${slug}`,
    );
    const recommendation = pageProps.serie?.recommendation;
    if (!Array.isArray(recommendation) || !recommendation.length)
      return [];
    const seen = new Set<string>();
    const related = recommendation.filter((s: Serie) => {
      if (!s.raw_id || s.raw_id === rawId) return false;
      const key = `${s.raw_id}/${s.slug}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return this.toNovelItems(related);
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const match = /(?:novel\/|serie-)(\d+)\/[^/]+\/chapter-(\d+)/.exec(
      chapterPath,
    );
    if (!match) throw new Error('WTR-LAB: invalid chapter address.');
    const rawId = Number(match[1]);
    const chapterNo = Number(match[2]);

    const reader = await this.postJson(`${this.site}/api/reader/get`, {
      translate: 'ai',
      language: 'en',
      raw_id: rawId,
      chapter_no: chapterNo,
    });
    if (!reader?.success || !reader.content_url) {
      if (
        reader?.code === 'CHAPTER_LOCKED' ||
        reader?.chapter?.locked ||
        /not logged in/i.test(reader?.error || '')
      ) {
        throw new Error(
          'WTR-LAB: this chapter is locked. Unlock it on the site (open in WebView), then try again.',
        );
      }
      if (reader?.requireTurnstile) {
        throw new Error(
          'WTR-LAB: the site asked for a browser check. Open the plugin in WebView, solve it, then try again.',
        );
      }
      throw new Error(
        `WTR-LAB: ${reader?.message || reader?.error || 'chapter not available.'}`,
      );
    }

    const content = await this.requestJson(
      new URL(reader.content_url, this.site).href,
    );
    const body = content?.data?.data?.body;
    if (!Array.isArray(body) || !body.length) {
      throw new Error('WTR-LAB: chapter content was empty.');
    }
    const terms: [string, string][] =
      content?.data?.data?.glossary_data?.terms || [];

    const paragraphs: string[] = [];
    for (const raw of body) {
      if (typeof raw !== 'string') continue;
      const text = raw
        .replace(
          /(?:wtr-lab\s+)?※(\d+)[⛬〓]/g,
          (_m, index) => terms[Number(index)]?.[0] || '',
        )
        .trim();
      if (!text) continue;
      const image = /<img[^>]+src=["']([^"']+)["']/i.exec(text);
      if (image) {
        const src = await this.resolveCover(image[1]);
        if (src) paragraphs.push(`<p><img src="${escapeHtml(src)}"></p>`);
        continue;
      }
      paragraphs.push(`<p>${escapeHtml(text)}</p>`);
    }
    if (!paragraphs.length)
      throw new Error('WTR-LAB: chapter content was empty.');
    return paragraphs.join('\n');
  }

  resolveUrl(path: string): string {
    const url = new URL(path, `${this.site}/`);
    if (url.origin !== this.site)
      throw new Error('WTR-LAB: invalid page address.');
    return url.href;
  }
}

export default new WtrLab();
