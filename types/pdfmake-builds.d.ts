declare module "pdfmake/build/pdfmake" {
  import type * as pdfMakeType from "pdfmake";
  const pdfMake: typeof pdfMakeType;
  export default pdfMake;
}

declare module "pdfmake/build/vfs_fonts" {
  const vfs: Record<string, string>;
  export default vfs;
}
