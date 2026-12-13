// Type stub only; the app provides @libs/storage at runtime.
export declare const storage: {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  delete(key: string): void;
};
export declare const localStorage: typeof storage;
export declare const sessionStorage: typeof storage;
