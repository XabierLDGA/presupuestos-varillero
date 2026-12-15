// ============================================================================
//  FÓRMULA DE PRECIO (PDR, desabollado sin pintura). El único sitio que hay
//  que tocar para cambiarla.
// ============================================================================
//
//  Cómo se calcula un presupuesto:
//
//   1. El ASISTENTE DE PRECIO da el precio de reparar una pieza a partir de
//      una TABLA: fila = tramo de nº de abolladuras («hasta 5», «hasta 10»…),
//      columna = tamaño de la abolladura (10 a 70 mm). Si la pieza es vertical,
//      se le suma un recargo en %. Ese precio se añade como una línea de
//      REPARACIONES y se puede retocar a mano.
//   2. Los SUPLEMENTOS (urgencia, desplazamiento, pintura especial) van en
//      líneas aparte.
//   3. calcular() junta todo en las líneas del presupuesto, sin IVA (el IVA y
//      los totales están en presupuesto.js).
//
//  ⚠ La TABLA DE SERIE ES PROVISIONAL. Está hecha para que cuadre con los
//    ejemplos del vídeo de su app (1 × 10 mm = 30 €, 130 × 10 mm = 260 €,
//    130 × 50 mm = 1.000 €), pero hay que sustituirla por la suya. Él la puede
//    editar en Ajustes → Precios sin tocar código.
//
//  Si cambias la forma de los datos, sube VERSION_FORMULA: queda guardada en
//  cada presupuesto.
// ============================================================================

import { redondear } from './presupuesto.js';

export const VERSION_FORMULA = 'pdr-provisional-1';

/** Tamaños de abolladura, en mm: las columnas de la tabla. */
export const TAMANOS = [10, 20, 30, 40, 50, 60, 70];

export const ORIENTACIONES = [
  { id: 'horizontal', etiqueta: 'Horizontal' },
  { id: 'vertical', etiqueta: 'Vertical' },
];

/** Sugerencias para el campo Pieza (se puede escribir cualquier otra). */
export const PIEZAS = [
  'Capó', 'Techo', 'Maletero', 'Portón trasero',
  'Aleta delantera izq.', 'Aleta delantera dcha.',
  'Puerta delantera izq.', 'Puerta delantera dcha.',
  'Puerta trasera izq.', 'Puerta trasera dcha.',
  'Aleta trasera izq.', 'Aleta trasera dcha.',
  'Montante izq.', 'Montante dcha.',
];

// Tabla provisional: precio a 10 mm por tramo y multiplicador por tamaño.
const TRAMOS = [5, 10, 20, 30, 50, 75, 100, 150, 200, 300];
const PRECIO_10MM = [30, 45, 65, 85, 120, 160, 210, 260, 320, 420];
const POR_TAMANO = [1, 1.6, 2.3, 3, 3.85, 4.6, 5.4];
const aCinco = (n) => Math.round(n / 5) * 5;

/** Precios que se editan en Ajustes. Devuelve siempre una copia nueva. */
export function tarifasPorDefecto() {
  return {
    tabla: {
      filas: [...TRAMOS],
      tamanos: [...TAMANOS],
      precios: PRECIO_10MM.map((base) => POR_TAMANO.map((m) => aCinco(base * m))),
    },
    recargoVerticalPct: 0,
    urgencia: 60,
  };
}

/** Tarifas sueltas (además de la tabla) que salen como campos en Ajustes. */
export const TARIFAS = [
  { id: 'recargoVerticalPct', etiqueta: 'Recargo pieza vertical', unidad: '%',
    ayuda: 'Se suma al precio de la tabla cuando la pieza es vertical. 0 si cuesta igual.' },
  { id: 'urgencia', etiqueta: 'Urgencia', unidad: '€' },
];

/** Los suplementos de cada presupuesto. */
export const SUPLEMENTOS = [
  { id: 'urgencia', etiqueta: 'Urgencia', tipo: 'casilla' },   // importe: tarifas.urgencia
  { id: 'desplazamiento', etiqueta: 'Desplazamiento', tipo: 'importe' },
  { id: 'pintura', etiqueta: 'Pintura especial', tipo: 'importe' },
];

/**
 * Precio de reparar una pieza según la tabla.
 * @param {{abolladuras:number, tamano:number, orientacion:string}} r
 * @returns {{precio:number, avisos:string[]}}
 */
export function precioReparacion({ abolladuras, tamano, orientacion }, t) {
  if (!(abolladuras > 0)) return { precio: 0, avisos: ['Indica el número de abolladuras.'] };
  const col = t.tabla.tamanos.indexOf(Number(tamano));
  if (col < 0) return { precio: 0, avisos: ['Elige el tamaño de las abolladuras.'] };

  const avisos = [];
  let fila = t.tabla.filas.findIndex((hasta) => abolladuras <= hasta);
  if (fila < 0) {
    fila = t.tabla.filas.length - 1;
    avisos.push(`La tabla llega hasta ${t.tabla.filas[fila]} abolladuras: se usa esa fila. Revisa el precio.`);
  }
  const base = Number(t.tabla.precios[fila][col]) || 0;
  const recargo = orientacion === 'vertical' ? (Number(t.recargoVerticalPct) || 0) : 0;
  return { precio: redondear(base * (1 + recargo / 100)), avisos };
}

export function conceptoReparacion({ pieza, abolladuras, tamano }) {
  const n = Number(abolladuras);
  return `${pieza || 'Reparación'}: ${n} ${n === 1 ? 'abolladura' : 'abolladuras'} de ${tamano} mm`;
}

/**
 * Líneas del presupuesto (sin IVA).
 * @param {{reparaciones: Array<{concepto:string, precio:number}>, suplementos: {urgencia?:boolean, desplazamiento?:number, pintura?:number}}} d
 */
export function calcular({ reparaciones = [], suplementos = {} }, t) {
  const linea = (concepto, precio) => ({ concepto, cantidad: 1, unidad: '', precio: redondear(precio), importe: redondear(precio) });

  const lineas = reparaciones
    .filter((r) => r.concepto || r.precio > 0)
    .map((r) => linea(r.concepto || 'Reparación', Number(r.precio) || 0));

  if (suplementos.urgencia) lineas.push(linea('Urgencia', Number(t.urgencia) || 0));
  if (suplementos.desplazamiento > 0) lineas.push(linea('Desplazamiento', suplementos.desplazamiento));
  if (suplementos.pintura > 0) lineas.push(linea('Pintura especial', suplementos.pintura));

  const avisos = reparaciones.some((r) => r.concepto || r.precio > 0) ? [] : ['Añade al menos una reparación.'];
  return { lineas, avisos };
}
