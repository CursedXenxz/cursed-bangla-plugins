// Minimal type surface of the LNReader / LNReDo plugin API that plugins in
// this repo use. Type-only: nothing here is emitted into the compiled JS.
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
  }
  interface PluginBase {
    id: string;
    name: string;
    icon: string;
    site: string;
    version: string;
    popularNovels(pageNo: number): Promise<NovelItem[]>;
    parseNovel(novelPath: string): Promise<SourceNovel>;
    /** Site's own related/recommended novels, if the source has them. */
    parseSuggestions?(novelPath: string): Promise<NovelItem[]>;
    parseChapter(chapterPath: string): Promise<string>;
    searchNovels(searchTerm: string, pageNo: number): Promise<NovelItem[]>;
    resolveUrl(path: string): string;
  }
}
