// Type stub only. At runtime LNReader / LNReDo provides @libs/fetch itself,
// so the compiled plugin keeps `require("@libs/fetch")` and is never bundled
// with an implementation from this repo.
export interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | FormData | ArrayBuffer | Uint8Array;
}
export declare function fetchApi(
  url: string,
  options?: FetchInit,
): Promise<{
  ok: boolean;
  status: number;
  /** Final address after redirects, as the app's fetch reports it. */
  url: string;
  headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;
export declare function fetchText(
  url: string,
  options?: FetchInit,
  /** Response charset for non-UTF-8 sites, e.g. 'gbk'. */
  encoding?: string,
): Promise<string>;
