import localFont from "next/font/local";

/** Archivo (SIL Open Font License, archivo-OFL.txt), served from this site. */
export const archivo = localFont({
  src: "./archivo.woff2",
  weight: "100 900",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
  display: "swap",
});
