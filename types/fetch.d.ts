// Type stub only. At runtime LNReader / LNReDo provides @libs/fetch itself,
// so the compiled plugin keeps `require("@libs/fetch")` and is never bundled
// with an implementation from this repo.
export declare function fetchApi(
  url: string,
  options?: unknown,
): Promise<{
  ok: boolean;
  status: number;
  /** Final address after redirects, as the app's fetch reports it. */
  url: string;
  headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;
