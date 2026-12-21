// Type stub only; the app provides @libs/urlencode at runtime.
// encode(text, 'gbk') percent-encodes using that charset's bytes,
// which GBK-encoded sites expect in search form fields.
export declare function encode(text: string, charset?: string): string;
export declare function decode(text: string, charset?: string): string;
