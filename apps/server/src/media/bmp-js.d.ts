// Types minimaux de bmp-js (le paquet n'en fournit pas).
declare module "bmp-js" {
  const bmp: { decode(data: Buffer): { width: number; height: number; data: Buffer } };
  export default bmp;
}
