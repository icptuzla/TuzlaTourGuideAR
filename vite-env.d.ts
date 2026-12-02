/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
/// <reference types="vite-plugin-pwa/client" />

declare module '*.md?raw' {
  const content: string;
  export default content;
}

declare module 'pako' {
  export function inflate(data: Uint8Array | number[] | string, options?: any): Uint8Array;
  export function deflate(data: Uint8Array | number[] | string, options?: any): Uint8Array;
  const pako: {
    inflate: typeof inflate;
    deflate: typeof deflate;
    [key: string]: any;
  };
  export default pako;
}


interface ImportMetaEnv {
  readonly VITE_GEMINI_API_KEY: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_GEOCODING_API_KEY: string;

  readonly VITE_VERCEL_BLOB_HERO_WEB?: string;
  readonly VITE_GEOAPIFY_ROUTING_API: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PROJECT_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace NodeJS {
  interface ProcessEnv {
    readonly API_KEY: string;
    readonly GEMINI_API_KEY: string;
  }
}

declare const process: {
  env: NodeJS.ProcessEnv;
};

declare namespace JSX {
  interface IntrinsicElements {
    'a-scene': any;
    'a-assets': any;
    'a-entity': any;
    'a-sky': any;
    'a-camera': any;
    'a-cursor': any;
    'a-image': any;
    'a-text': any;
    'a-box': any;
    'a-sphere': any;
    'a-cylinder': any;
    'a-plane': any;
    'a-cone': any;
    'a-light': any;
    'a-video': any;
    'a-videosphere': any;
    'a-asset-item': any;
    'a-mixin': any;
    'a-link': any;
  }
}
