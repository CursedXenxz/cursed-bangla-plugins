import { fetchApi } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { Filters } from '@libs/filterInputs';
import { load as loadCheerio } from 'cheerio';

type CheerioAPI = ReturnType<typeof loadCheerio>;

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
//   * Search is the WordPress search: /?s=<term>, paginated the same
//     way (/page/<N>/?s=<term>); every result is a story post.
// Category values below are the site's exact category slugs (from its
// category sitemap); labels are the slugs as the site displays them.

const enc = (path: string): string =>
  path.split('/').map(encodeURIComponent).join('/');

/** Safety cap for in-post pagination (the longest seen story has 5). */
const MAX_POST_PAGES = 20;

const CATEGORIES: { label: string; value: string }[] = [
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

type PopularOptions = {
  showLatestNovels?: boolean;
  filters?: {
    category?: { value: string };
  };
};

class BdSexStory implements Plugin.PluginBase {
  id = 'bdsexstory';
  name = 'BD Sex Story';
  icon = 'src/bn/bdsexstory/icon.png';
  site = 'https://bdsexstory.online';
  version = '1.0.0';

  filters = {
    category: {
      label: 'বিভাগ / Category',
      value: '',
      options: CATEGORIES,
      type: 'Picker',
    },
  } satisfies Filters;

  private async request(url: string) {
    const response = await fetchApi(url);
    if (!response.ok) {
      throw Object.assign(new Error(`BD Sex Story: HTTP ${response.status}.`), {
        status: response.status,
      });
    }
    return response;
  }

  private async getHtml(url: string): Promise<CheerioAPI> {
    return loadCheerio(await (await this.request(url)).text());
  }

  /** Parse the article cards used by the home, category and search
   * listings. */
  private parseListing($: CheerioAPI): Plugin.NovelItem[] {
    const novels: Plugin.NovelItem[] = [];
    const seen = new Set<string>();
    $('article').each((_, el) => {
      const link = $(el).find('.entry-title a').first();
      const href = link.attr('href');
      const name = link.text().replace(/\s+/g, ' ').trim();
      if (!href || !name) return;
      const path = new URL(href, this.site).pathname;
      if (seen.has(path)) return;
      seen.add(path);
      const img = $(el).find('img.wp-post-image, img').first();
      const cover = img.attr('data-src') || img.attr('src');
      novels.push({
        name,
        path,
        cover:
          cover && !cover.startsWith('data:')
            ? new URL(cover, this.site).href
            : undefined,
      });
    });
    return novels;
  }

  private async listingPage(
    basePath: string,
    pageNo: number,
    query = '',
  ): Promise<Plugin.NovelItem[]> {
    const base = `${this.site}/${basePath}`;
    const url = (pageNo > 1 ? `${base}page/${pageNo}/` : base) + query;
    return this.parseListing(await this.getHtml(url));
  }

  async popularNovels(
    pageNo: number,
    options?: PopularOptions,
  ): Promise<Plugin.NovelItem[]> {
    const category = options?.filters?.category?.value || '';
    if (category) {
      return this.listingPage(`category/${enc(category)}/`, pageNo);
    }
    return this.listingPage('', pageNo);
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const url = this.resolveUrl(novelPath);
    const $ = await this.getHtml(url);

    const title =
      $('h1.entry-title').first().text().replace(/\s+/g, ' ').trim() ||
      $('meta[property="og:title"]').attr('content')?.trim() ||
      '';
    if (!title) throw new Error('BD Sex Story: no title was found.');

    const cover = $('meta[property="og:image"]').attr('content');
    const author = $('.author-name').first().text().trim();
    const genres = [
      ...new Set(
        $('.cat-links a')
          .map((_, a) => $(a).text().replace(/\s+/g, ' ').trim())
          .get()
          .filter(Boolean),
      ),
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
  private chapterPageHtml($: CheerioAPI): string {
    const body = $('.entry-content').first().clone();
    if (!body.length) return '';
    body
      .find(
        'script, style, iframe, noscript, form, button, ins, ' +
          '.adsbygoogle, .crp_related, .page-links, .sharedaddy, ' +
          '.jp-relatedposts',
      )
      .remove();
    return (body.html() || '').trim();
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const url = this.resolveUrl(chapterPath);
    const $ = await this.getHtml(url);

    // In-post pagination: page 1's .page-links lists every other page
    // (<slug>/2/, <slug>/3/, ...). Collect, order by page number and
    // fetch each once, in order.
    const basePath = new URL(url).pathname.replace(/\d+\/$/, '');
    const extra = new Map<number, string>();
    $('.page-links a.post-page-numbers, .page-links a').each((_, a) => {
      const href = $(a).attr('href');
      if (!href) return;
      const u = new URL(href, this.site);
      if (u.origin !== this.site) return;
      const m = /(\d+)\/$/.exec(u.pathname);
      if (!m || !u.pathname.startsWith(basePath)) return;
      const n = Number(m[1]);
      if (n > 1 && n <= MAX_POST_PAGES) extra.set(n, u.href);
    });

    let html = this.chapterPageHtml($);
    for (const n of [...extra.keys()].sort((a, b) => a - b)) {
      const pageHtml = this.chapterPageHtml(await this.getHtml(extra.get(n)!));
      if (pageHtml) html += `\n${pageHtml}`;
    }
    return html.trim();
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const term = searchTerm.trim();
    if (!term) return [];
    return this.listingPage('', pageNo, `?s=${encodeURIComponent(term)}`);
  }

  resolveUrl(path: string): string {
    const url = new URL(path, this.site);
    if (url.origin !== this.site)
      throw new Error('BD Sex Story: invalid page address.');
    return url.href;
  }
}

export default new BdSexStory();
