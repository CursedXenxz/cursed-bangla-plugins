// Type stub only. At runtime LNReader / LNReDo provides @libs/fetch itself,
// so the compiled plugin keeps `require("@libs/fetch")` and is never bundled
// with an implementation from this repo.
export interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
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
}>;
export declare function fetchText(
  url: string,
  options?: FetchInit,
): Promise<string>;
