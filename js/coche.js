// Dibujo del coche visto desde arriba, con los laterales abiertos como en su
// plantilla en papel: izquierda (I) a la izquierda y derecha (D) a la
// derecha, con el frente arriba. La misma geometría sirve para la app (SVG)
// y para el PDF (pdf.js), así los dos dibujos son iguales.
//
// Las formas son trazados con solo M, L, C y Z en coordenadas absolutas
// («x,y»), para poder pasarlas tal cual a SVG y convertirlas a jsPDF.

export const LIENZO = { ancho: 260, alto: 404 };

/** Refleja un trazado de izquierda a derecha. */
const espejo = (d) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${LIENZO.ancho - Number(x)},${y}`);

// Lateral izquierdo abierto (perfil del coche con el frente arriba); el derecho
// es su reflejo. Bajos y ruedas en el borde exterior (x≈6); cintura en x=44;
// por encima, las ventanillas hasta el techo (x≈60).
const IZQUIERDA = [
  { id: '5', d: 'M 44,118 L 44,52 C 44,40 38,32 28,30 L 14,31 C 9,32 6,37 6,43 L 6,50 C 23,52 23,90 6,92 L 6,118 Z', lx: 33, ly: 71, px: 25, py: 106 },
  { id: '6', d: 'M 44,122 L 44,210 L 6,210 L 6,128 C 6,124 8,122 12,122 Z', lx: 25, ly: 166 },
  { id: '7', d: 'M 44,214 L 44,290 L 16,292 C 10,292 6,289 6,284 L 6,214 Z', lx: 25, ly: 252 },
  { id: '8', d: 'M 44,296 L 44,358 C 44,367 37,373 27,374 L 14,373 C 9,372 6,368 6,362 L 6,346 C 23,344 23,302 6,300 L 6,296 Z', lx: 33, ly: 322, px: 25, py: 359 },
  { id: 'MI', d: 'M 84,126 L 98,162 L 98,260 L 84,296 C 80,262 80,160 84,126 Z', lx: 91, ly: 211, estrecha: true },
];
const PAREJA = { 5: '1', 6: '2', 7: '3', 8: '4', MI: 'MD' };

/**
 * Piezas que se pueden tocar, con el punto donde va su número (lx, ly). En las
 * aletas el precio va aparte (px, py), en la parte ancha, lejos del hueco de la rueda.
 */
export const GEOMETRIA = [
  { id: '0', d: 'M 90,46 C 92,34 110,27 130,27 C 150,27 168,34 170,46 L 176,118 C 160,114 100,114 84,118 Z', lx: 130, ly: 74 },
  { id: '10', d: 'M 104,162 C 120,159 140,159 156,162 L 156,260 C 140,263 120,263 104,260 Z', lx: 130, ly: 211 },
  { id: '9', d: 'M 84,302 C 100,306 160,306 176,302 L 172,352 C 170,362 152,366 130,366 C 108,366 90,362 88,352 Z', lx: 130, ly: 332 },
  ...IZQUIERDA,
  ...IZQUIERDA.map((p) => ({ ...p, id: PAREJA[p.id], d: espejo(p.d), lx: LIENZO.ancho - p.lx, ...(p.px ? { px: LIENZO.ancho - p.px } : {}) })),
];

const DECORADO_IZQ = [
  { d: 'M 6,55 C 20,57 20,85 6,87 Z', tipo: 'rueda' },
  { d: 'M 6,305 C 20,307 20,339 6,341 Z', tipo: 'rueda' },
  { d: 'M 48,126 L 48,208 L 60,208 L 60,152 C 60,141 56,131 48,126 Z', tipo: 'cristal' },  // ventanilla delantera
  { d: 'M 48,214 L 60,214 L 60,268 C 60,279 56,287 48,290 Z', tipo: 'cristal' },             // ventanilla trasera
  { d: 'M 84,130 L 72,126 C 67,126 66,137 71,138 L 84,138 Z' },                               // retrovisor
];

/** Lo que no se toca: paragolpes, cristales, retrovisores y ruedas. */
export const DECORADO = [
  { d: 'M 84,44 C 84,26 104,16 130,16 C 156,16 176,26 176,44 L 170,44 C 168,32 150,25 130,25 C 110,25 92,32 90,44 Z' },
  { d: 'M 88,356 C 90,366 108,370 130,370 C 152,370 170,366 172,356 L 178,358 C 178,374 156,384 130,384 C 104,384 82,374 82,358 Z' },
  { d: 'M 86,122 C 102,118 158,118 174,122 L 160,158 C 146,155 114,155 100,158 Z', tipo: 'cristal' },
  { d: 'M 100,264 C 114,267 146,267 160,264 L 174,298 C 158,302 102,302 86,298 Z', tipo: 'cristal' },
  ...DECORADO_IZQ,
  ...DECORADO_IZQ.map((x) => ({ ...x, d: espejo(x.d) })),
];

export const LADOS = [
  { texto: 'I', x: 28, y: 14 },
  { texto: 'D', x: 232, y: 14 },
];

/** Trazado → segmentos [{c:'M'|'L'|'C'|'Z', p:[…]}]. */
export function trazos(d) {
  const t = d.match(/[MLCZ]|-?\d+(?:\.\d+)?/g);
  const out = [];
  let cmd;
  for (let i = 0; i < t.length;) {
    if (/[MLCZ]/.test(t[i])) {
      cmd = t[i++];
      if (cmd === 'Z') { out.push({ c: 'Z', p: [] }); continue; }
    }
    const n = cmd === 'C' ? 6 : 2;
    out.push({ c: cmd, p: t.slice(i, i + n).map(Number) });
    i += n;
  }
  return out;
}

/**
 * Los montantes son demasiado estrechos para escribir en horizontal: el
 * número y el precio van girados, a lo largo de la pieza (se leen de abajo arriba).
 */
function textoVertical(g, precio) {
  const girar = (y) => `transform="rotate(-90 ${g.lx} ${y})"`;
  if (precio == null) return `<text class="num estrecha" x="${g.lx}" y="${g.ly}" ${girar(g.ly)}>${g.id}</text>`;
  return `<text class="num estrecha" x="${g.lx}" y="${g.ly + 30}" ${girar(g.ly + 30)}>${g.id}</text>
      <text class="precio" x="${g.lx}" y="${g.ly - 12}" ${girar(g.ly - 12)}>${precioCorto.format(precio)} €</text>`;
}

const precioCorto = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });

/**
 * El coche en SVG.
 * @param {object} o
 * @param {Object<string, number>} [o.precios]  piezas con daño → su precio
 * @param {string|null} [o.seleccionada]
 * @param {boolean} [o.interactivo]             piezas tocables (Calcular) o solo dibujo (detalle)
 * @param {(id:string)=>string} [o.nombre]      nombre de la pieza, para lectores de pantalla
 */
export function svgCoche({ precios = {}, seleccionada = null, interactivo = true, nombre = (id) => id } = {}) {
  const decorado = DECORADO.map((x) => `<path class="decorado${x.tipo ? ' ' + x.tipo : ''}" d="${x.d}"/>`).join('');
  const piezas = GEOMETRIA.map((g) => {
    const precio = precios[g.id];
    const danada = precio != null;
    const conPrecio = danada;
    const clase = ['pieza', danada && 'danada', g.id === seleccionada && 'sel'].filter(Boolean).join(' ');
    const etiqueta = `${g.id}, ${nombre(g.id)}${danada ? `, ${precioCorto.format(precio)} euros` : ''}`;
    const accesible = interactivo
      ? `role="button" tabindex="0" aria-pressed="${g.id === seleccionada}" aria-label="${etiqueta}"`
      : `aria-label="${etiqueta}"`;
    return `<g class="${clase}" data-pieza="${g.id}" ${accesible}>
      <path d="${g.d}"/>
      ${g.estrecha ? textoVertical(g, conPrecio ? precio : null) : `
      <text class="num" x="${g.lx}" y="${conPrecio && !g.py ? g.ly - 8 : g.ly}">${g.id}</text>
      ${conPrecio ? `<text class="precio" x="${g.px ?? g.lx}" y="${g.py ?? g.ly + 10}">${precioCorto.format(precio)} €</text>` : ''}`}
    </g>`;
  }).join('');
  const lados = LADOS.map((l) => `<text class="lado" x="${l.x}" y="${l.y}">${l.texto}</text>`).join('');
  return `<svg viewBox="0 0 ${LIENZO.ancho} ${LIENZO.alto}" role="group" aria-label="Piezas del coche">${decorado}${piezas}${lados}</svg>`;
}
