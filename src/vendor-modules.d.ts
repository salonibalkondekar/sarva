// Libraries that ship without type declarations.
declare module 'gifenc';
declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs';
declare module 'csso' {
  export function minify(css: string, options?: { restructure?: boolean; comments?: boolean | 'exclamation' | 'first-exclamation' }): { css: string };
}
