// Type stub only; the app provides @libs/pluginError at runtime.
export declare enum PluginError {
  Captcha = 'Captcha error, please open in webview',
  Cloudflare = 'Cloudflare is blocking requests. Try again later.',
  RateLimited = 'Too many requests (429). Please try again later.',
  NotFound = 'Content not found (404), it may have been removed from this source.',
  NovelNotFound = 'Novel not found (404), it may have been removed from this source.',
  ChapterNotFound = 'Chapter not found (404), it may have been removed from this source.',
  AuthRequired = 'Authentication required. Please log in via WebView.',
  EmptyContent = 'No readable content was found.',
  InvalidResponse = 'Invalid response from source.',
  NetworkError = 'Could not reach site, please try to open in webview.',
}
export type PluginErrorCode = PluginError;
export declare function createPluginError(
  code: PluginErrorCode | undefined,
  options?: { status?: number; message?: string; url?: string },
): Error;
export declare function httpError(
  status: number,
  message?: string,
  url?: string,
): Error;
export declare function checkResponse(
  response: { ok: boolean; status: number; url?: string },
  options?: { notFoundCode?: PluginErrorCode },
): void;
export declare function assertNoChallenge(
  body: string,
  url?: string,
  responseUrl?: string,
): void;
export declare function isChallengeHtml(body: string): boolean;
export declare function isPluginError(error: unknown): boolean;
