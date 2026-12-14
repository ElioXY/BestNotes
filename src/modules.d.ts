// Vite CSS-module typings and asset imports.
declare module '*.module.css' {
  const classes: { readonly [key: string]: string };
  export default classes;
}

declare module '*.css';

declare module '*?url' {
  const src: string;
  export default src;
}
