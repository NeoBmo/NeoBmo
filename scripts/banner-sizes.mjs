// Las tres portadas. GitHub enseña el README a 846 px en un monitor, entre 420 y 685 en
// tabletas y ventanas partidas, y entre 280 y 350 en un teléfono (medido el 31/12/2026). Cada
// versión se dibuja cerca de su tamaño real: el cuerpo de letra de aquí es el que se lee.
// Los cortes entre una y otra están en el `<picture>` del README.
const RIGHT = 0;
const DOWN = Math.PI / 2;

const cell = { width: 5.7, height: 10, glyph: 9.5 };

export const BANNERS = {
  "banner-wide": {
    width: 846, height: 360, frame: { x: 390, y: 0, width: 456, height: 360 }, cell, loose: 12, dissolve: { left: 60 },
    logo: { x: 178, y: 180, height: 200, stroke: 4, ring: [0.082, 0.158], cell: { width: 6, height: 10 } }, spark: { angle: RIGHT, reach: [140, 420] },
    wave: [1, 0.12], captionSize: 10.5, ambient: 62, noise: 1500,
  },
  "banner-medium": {
    width: 600, height: 290, frame: { x: 234, y: 0, width: 366, height: 290 }, cell, loose: 12, dissolve: { left: 45 },
    logo: { x: 112, y: 145, height: 130, stroke: 3, ring: [0.095, 0.16], cell: { width: 6, height: 10 } }, spark: { angle: RIGHT, reach: [100, 300] },
    wave: [1, 0.12], captionSize: 10.5, ambient: 32, noise: 850,
  },
  // En un teléfono, uno encima del otro: lado a lado, los dos quedarían ilegibles.
  "banner-phone": {
    width: 320, height: 400, frame: { x: 0, y: 144, width: 320, height: 256 }, cell: { width: 5.3, height: 9.2, glyph: 8.8 }, loose: 12, dissolve: { top: 26 },
    logo: { x: 160, y: 74, height: 101, stroke: 3, ring: [0.095, 0.165], cell: { width: 5.4, height: 9.2 } }, spark: { angle: DOWN, reach: [70, 260] },
    wave: [0.1, 1], captionSize: 9.5, ambient: 26, noise: 620,
  },
};
