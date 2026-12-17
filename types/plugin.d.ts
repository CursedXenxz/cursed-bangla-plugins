// Minimal type surface of the LNReader / LNReDo plugin API that plugins in
// this repo use. Type-only: nothing here is emitted into the compiled JS.
import { Filters } from '@libs/filterInputs';

export declare namespace Plugin {
  interface NovelItem {
    name: string;
    path: string;
    cover?: string;
  }
  interface ChapterItem {
    name: string;
    path: string;
    releaseTime?: string;
    chapterNumber?: number;
    page?: string;
    scanlator?: string | string[];
  }
  interface SourceNovel {
    name: string;
    path: string;
    cover?: string;
    summary?: string;
    author?: string;
    artist?: string;
    status?: string;
    genres?: string;
    chapters: ChapterItem[];
    totalPages?: number;
  }
  interface SourcePage {
    chapters: ChapterItem[];
  }
  interface ImageRequestInit {
    method?: string;
    headers: Record<string, string>;
    body?: string;
  }
  interface PopularNovelsOptions<F = Filters> {
    showLatestNovels?: boolean;
    filters: F;
  }
  interface PluginBase {
    id: string;
    name: string;
    icon: string;
    site: string;
    version: string;
    /** Adult site: emitted as "nsfw": true in the listing. */
    nsfw?: boolean;
    filters?: Filters;
    pluginSettings?: Record<
      string,
      { value: boolean | string | string[]; label: string; type?: string }
    >;
    imageRequestInit?: ImageRequestInit;
    popularNovels(
      pageNo: number,
      options?: PopularNovelsOptions,
    ): Promise<NovelItem[]>;
    parseNovel(novelPath: string): Promise<SourceNovel>;
    parsePage?(novelPath: string, page: string): Promise<SourcePage>;
    /** Site's own related/recommended novels, if the source has them. */
    parseSuggestions?(novelPath: string): Promise<NovelItem[]>;
    parseChapter(chapterPath: string): Promise<string>;
    searchNovels(searchTerm: string, pageNo: number): Promise<NovelItem[]>;
    resolveUrl?(path: string, isNovel?: boolean): string;
  }
}
