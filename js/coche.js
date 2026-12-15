// Dibujo del coche visto desde arriba, con los laterales abiertos como en su
// plantilla en papel: izquierda (I) a la izquierda y derecha (D) a la
// derecha, con el frente arriba. La misma geometría sirve para la app (SVG)
// y para el PDF (pdf.js), así los dos dibujos son iguales.

export const LIENZO = { ancho: 240, alto: 374 };

/** Piezas que se pueden tocar. x, y, ancho (w), alto (h) y radio (r) en unidades del lienzo. */
export const GEOMETRIA = [
  { id: '0', x: 64, y: 22, w: 112, h: 80, r: 16 },
  { id: '10', x: 86, y: 136, w: 68, h: 108, r: 10 },
  { id: '9', x: 64, y: 274, w: 112, h: 78, r: 16 },
  { id: 'MI', x: 62, y: 136, w: 20, h: 108, r: 8 },
  { id: 'MD', x: 158, y: 136, w: 20, h: 108, r: 8 },
  { id: '5', x: 6, y: 30, w: 46, h: 66, r: 12 },
  { id: '6', x: 6, y: 102, w: 46, h: 78, r: 8 },
  { id: '7', x: 6, y: 186, w: 46, h: 78, r: 8 },
  { id: '8', x: 6, y: 270, w: 46, h: 70, r: 12 },
  { id: '1', x: 188, y: 30, w: 46, h: 66, r: 12 },
  { id: '2', x: 188, y: 102, w: 46, h: 78, r: 8 },
  { id: '3', x: 188, y: 186, w: 46, h: 78, r: 8 },
  { id: '4', x: 188, y: 270, w: 46, h: 70, r: 12 },
];

/** Lo que no se toca: paragolpes y cristales. */
export const DECORADO = [
  { x: 72, y: 6, w: 96, h: 12, r: 6 },
  { x: 72, y: 356, w: 96, h: 12, r: 6 },
  { x: 74, y: 106, w: 92, h: 26, r: 8, cristal: true },
  { x: 74, y: 248, w: 92, h: 22, r: 8, cristal: true },
];

export const LADOS = [
  { texto: 'I', x: 29, y: 15 },
  { texto: 'D', x: 211, y: 15 },
];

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
  const r = (g) => `x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${g.r}"`;
  const decorado = DECORADO.map((d) => `<rect class="decorado${d.cristal ? ' cristal' : ''}" ${r(d)}/>`).join('');
  const piezas = GEOMETRIA.map((g) => {
    const precio = precios[g.id];
    const danada = precio != null;
    const conPrecio = danada && g.w >= 40;
    const cx = g.x + g.w / 2;
    const cy = g.y + g.h / 2;
    const clase = ['pieza', danada && 'danada', g.id === seleccionada && 'sel'].filter(Boolean).join(' ');
    const etiqueta = `${g.id}, ${nombre(g.id)}${danada ? `, ${precioCorto.format(precio)} euros` : ''}`;
    const accesible = interactivo
      ? `role="button" tabindex="0" aria-pressed="${g.id === seleccionada}" aria-label="${etiqueta}"`
      : `aria-label="${etiqueta}"`;
    return `<g class="${clase}" data-pieza="${g.id}" ${accesible}>
      <rect ${r(g)}/>
      <text class="num${g.w < 30 ? ' estrecha' : ''}" x="${cx}" y="${conPrecio ? cy - 8 : cy}">${g.id}</text>
      ${conPrecio ? `<text class="precio" x="${cx}" y="${cy + 10}">${precioCorto.format(precio)} €</text>` : ''}
    </g>`;
  }).join('');
  const lados = LADOS.map((l) => `<text class="lado" x="${l.x}" y="${l.y}">${l.texto}</text>`).join('');
  return `<svg viewBox="0 0 ${LIENZO.ancho} ${LIENZO.alto}" role="group" aria-label="Piezas del coche">${decorado}${piezas}${lados}</svg>`;
}
