export const designs = {
  robin: {
    title: "Garden robin",
    author: "Francis C. Franklin",
    file: "Erithacus_rubecula_with_cocked_head.jpg",
    license: "by-sa/3.0",
  },
  cottage: {
    title: "English cottage",
    author: "Tony Hisgett",
    file: "Anne_Hathaways_Cottage_1_(5662418953).jpg",
    license: "by/2.0",
  },
  peony: {
    title: "Pink peony",
    author: "Ulf Eliasson",
    file: "Lactiflora1b.UME.jpg",
    license: "by-sa/3.0",
  },
} as const;
export type Design = keyof typeof designs;
export const ids = Object.keys(designs) as Design[];
export const sourceLink = (id: Design) =>
  `https://commons.wikimedia.org/wiki/File:${designs[id].file}`;
export const licenseLink = (id: Design) =>
  `https://creativecommons.org/licenses/${designs[id].license}/`;
