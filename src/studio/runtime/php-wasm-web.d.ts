declare module '@php-wasm/web-8-3' {
  export function getPHPLoaderModule(): Promise<unknown>;
  export function getIntlExtensionPath(): Promise<string>;
  export function jspi(): Promise<boolean>;
}
