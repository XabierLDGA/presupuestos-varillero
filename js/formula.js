// ============================================================================
//  FÓRMULA DE PRECIO (PDR, desabollado sin pintura). El único sitio que hay
//  que tocar para cambiarla.
// ============================================================================
//
//  Cómo se calcula un presupuesto, igual que en su plantilla en papel:
//
//   1. Cada PIEZA del coche (0 a 10, montantes MD y MI) con daño tiene un nº
//      de impactos y un diámetro. Su precio sale de una de sus TABLAS
//      (tablas.js): granizo en pieza horizontal, granizo en pieza vertical o
//      golpes de parking. Fila = nº de impactos (si cae entre dos filas, la
//      siguiente); columna = diámetro. Si la pieza es de aluminio, se suma un %.
//      El precio de una pieza se puede poner a mano y manda sobre la tabla.
//   2. Desmontaje, otras líneas a mano, descuento P.T.P. (% sobre las piezas)
//      y suplementos (urgencia, desplazamiento, pintura especial).
//   3. calcular() lo junta en las líneas del presupuesto, sin IVA (el IVA y
//      los totales están en presupuesto.js).
//
//  Los números se cambian en la app, en Ajustes → Precios. Si cambias la forma
//  de los datos, sube VERSION_FORMULA: queda guardada en cada presupuesto.
// ============================================================================

import { redondear } from './presupuesto.js';
import { GRANIZO_HORIZONTAL, GRANIZO_VERTICAL, PARKING } from './tablas.js';

export const VERSION_FORMULA = 'pdr-escuela-1';

/** Las piezas de su plantilla, con la orientación que tienen normalmente. */
export const PIEZAS = [
  { id: '0', nombre: 'Capó', orientacion: 'horizontal' },
  { id: '1', nombre: 'Aleta delantera derecha', orientacion: 'vertical' },
  { id: '2', nombre: 'Puerta delantera derecha', orientacion: 'vertical' },
  { id: '3', nombre: 'Puerta trasera derecha', orientacion: 'vertical' },
  { id: '4', nombre: 'Aleta trasera derecha', orientacion: 'vertical' },
  { id: '5', nombre: 'Aleta delantera izquierda', orientacion: 'vertical' },
  { id: '6', nombre: 'Puerta delantera izquierda', orientacion: 'vertical' },
  { id: '7', nombre: 'Puerta trasera izquierda', orientacion: 'vertical' },
  { id: '8', nombre: 'Aleta trasera izquierda', orientacion: 'vertical' },
  { id: '9', nombre: 'Maletero', orientacion: 'horizontal' },
  { id: '10', nombre: 'Techo', orientacion: 'horizontal' },
  { id: 'MD', nombre: 'Montante derecho', orientacion: 'vertical' },
  { id: 'MI', nombre: 'Montante izquierdo', orientacion: 'vertical' },
];
export const pieza = (id) => PIEZAS.find((p) => p.id === String(id));

export const TIPOS = [
  { id: 'granizo', etiqueta: 'Granizo' },
  { id: 'parking', etiqueta: 'Parking' },
];

export const ORIENTACIONES = [
  { id: 'horizontal', etiqueta: 'Horizontal' },
  { id: 'vertical', etiqueta: 'Vertical' },
];

/** Las tablas que se pueden editar en Ajustes. */
export const TABLAS = [
  { id: 'granizoH', etiqueta: 'Granizo horiz.', titulo: 'Granizo, piezas horizontales' },
  { id: 'granizoV', etiqueta: 'Granizo vert.', titulo: 'Granizo, piezas verticales' },
  { id: 'parking', etiqueta: 'Parking', titulo: 'Golpes de parking' },
];

const copiaTabla = (t) => ({ columnas: [...t.columnas], filas: [...t.filas], precios: t.precios.map((f) => [...f]) });

/** Precios que se editan en Ajustes. Devuelve siempre una copia nueva. */
export function tarifasPorDefecto() {
  return {
    granizoH: copiaTabla(GRANIZO_HORIZONTAL),
    granizoV: copiaTabla(GRANIZO_VERTICAL),
    parking: copiaTabla(PARKING),
    urgencia: 60,         // de su tabla de golpes de parking
    desplazamiento: 60,   // ídem
    aluminioPct: 25,      // ⚠ supuesto nuestro: él pone el suyo en Ajustes
  };
}

/** Tarifas sueltas (además de las tablas) que salen como campos en Ajustes. */
export const TARIFAS = [
  { id: 'urgencia', etiqueta: 'Urgencia', unidad: '€' },
  { id: 'desplazamiento', etiqueta: 'Desplazamiento', unidad: '€' },
  { id: 'aluminioPct', etiqueta: 'Recargo aluminio', unidad: '%', ayuda: 'Se suma al precio de la tabla en las piezas marcadas como de aluminio.' },
];

export function tablaDe({ tipo, orientacion }, t) {
  if (tipo === 'parking') return t.parking;
  return orientacion === 'vertical' ? t.granizoV : t.granizoH;
}

const columnaValida = (tabla, col) => Math.min(Math.max(0, Math.round(Number(col)) || 0), tabla.columnas.length - 1);

/** Grupos de impactos de una pieza. Las piezas de antes de la 0.6 tienen impactos y col sueltos. */
export function gruposDe(d) {
  if (Array.isArray(d?.grupos) && d.grupos.length) return d.grupos;
  return [{ impactos: d?.impactos ?? '', col: d?.col ?? 0 }];
}

/**
 * Precio de un grupo de impactos del mismo diámetro según su tabla.
 * @param {{tipo:string, impactos:number, col:number, orientacion?:string, aluminio?:boolean}} d
 * @returns {{precio:number, avisos:string[], fila?:number, sinPrecio?:boolean}}
 */
export function precioGrupo({ tipo = 'granizo', impactos, col = 0, orientacion = 'horizontal', aluminio = false }, t) {
  const n = Math.round(Number(impactos));
  if (!(n > 0)) return { precio: 0, avisos: [] };
  const tabla = tablaDe({ tipo, orientacion }, t);
  const c = columnaValida(tabla, col);

  const avisos = [];
  let fila = tabla.filas.findIndex((f) => n <= f);
  if (fila < 0) {
    fila = tabla.filas.length - 1;
    avisos.push(`La tabla llega hasta ${tabla.filas[fila]}: se usa ese precio. Revísalo.`);
  }
  const base = tabla.precios[fila]?.[c];
  if (base == null || base === '') {
    avisos.push(`La tabla no tiene precio para ${tabla.filas[fila]} de ${tabla.columnas[c]}. Ponlo a mano.`);
    return { precio: 0, avisos, fila: tabla.filas[fila], sinPrecio: true };
  }
  const recargo = aluminio ? Number(t.aluminioPct) || 0 : 0;
  return { precio: redondear(Number(base) * (1 + recargo / 100)), avisos, fila: tabla.filas[fila] };
}

/**
 * Precio de una pieza: la suma de sus grupos (cada diámetro con su fila de la tabla).
 * @returns {{precio:number, avisos:string[], grupos:object[], fila?:number, sinPrecio?:boolean}}
 */
export function precioPieza(d, t) {
  const grupos = gruposDe(d).map((g) => ({
    ...precioGrupo({ ...d, impactos: g.impactos, col: g.col }, t),
    impactos: Math.round(Number(g.impactos)) || 0,
    diametro: diametroDe({ ...d, col: g.col }, t),
  }));
  const conDatos = grupos.filter((g) => g.impactos > 0);
  return {
    precio: redondear(grupos.reduce((s, g) => s + g.precio, 0)),
    avisos: grupos.flatMap((g) => g.avisos),
    grupos,
    fila: conDatos.length === 1 ? conDatos[0].fila : undefined,
    sinPrecio: grupos.some((g) => g.sinPrecio) || undefined,
  };
}

export function diametroDe(d, t) {
  const tabla = tablaDe(d, t);
  return tabla.columnas[columnaValida(tabla, d.col)];
}

export function conceptoPieza(id, d, t) {
  const p = pieza(id);
  const alu = d.aluminio ? ' (aluminio)' : '';
  const partes = gruposDe(d).filter((g) => Math.round(Number(g.impactos)) > 0).map((g) => {
    const n = Math.round(Number(g.impactos));
    const que = d.tipo === 'parking' ? (n === 1 ? 'golpe' : 'golpes') : (n === 1 ? 'impacto' : 'impactos');
    return `${n} ${que} de ${diametroDe({ ...d, col: g.col }, t)}`;
  });
  return partes.length ? `${p.nombre}: ${partes.join(' y ')}${alu}` : `${p.nombre}${alu}`;
}

/**
 * Líneas del presupuesto (sin IVA).
 * @param {{
 *   piezas?: Object<string, {tipo, impactos:number, col:number, orientacion, aluminio, precio?:number|null}>,
 *   otras?: Array<{concepto:string, precio:number}>,
 *   suplementos?: {urgencia?:boolean, desplazamiento?:boolean, desmontaje?:number, pintura?:number},
 *   descuentoPct?: number,
 * }} d
 * @returns {{lineas:object[], avisos:string[], porPieza:Object<string, object>}}
 */
export function calcular({ piezas = {}, otras = [], suplementos = {}, descuentoPct = 0 }, t) {
  const linea = (concepto, precio, extra) => ({
    concepto, cantidad: 1, unidad: '', precio: redondear(precio), importe: redondear(precio), ...extra,
  });
  const lineas = [];
  const avisos = [];
  const porPieza = {};

  for (const p of PIEZAS) {
    const d = piezas[p.id];
    if (!d) continue;
    const tabla = precioPieza(d, t);
    const manual = d.precio != null && d.precio !== '' && Number.isFinite(Number(d.precio)) ? Number(d.precio) : null;
    const precio = manual ?? tabla.precio;
    porPieza[p.id] = { ...tabla, precio, precioTabla: tabla.precio, manual: manual != null };
    const grupos = tabla.grupos.filter((g) => g.impactos > 0);
    const n = grupos.reduce((s, g) => s + g.impactos, 0);
    if (!(n > 0) && manual == null) continue;
    if (manual == null) avisos.push(...tabla.avisos.map((a) => `${p.id}, ${p.nombre}: ${a}`));
    lineas.push(linea(conceptoPieza(p.id, d, t), precio, {
      pieza: p.id, impactos: n > 0 ? n : '',
      diametro: grupos.length === 1 ? grupos[0].diametro : grupos.length > 1 ? 'Varios' : '',
      aluminio: Boolean(d.aluminio),
      ...(grupos.length > 1 ? { grupos: grupos.map((g) => ({ impactos: g.impactos, diametro: g.diametro, precio: g.precio })) } : {}),
    }));
  }
  const sumaPiezas = lineas.reduce((s, l) => s + l.importe, 0);

  if (suplementos.desmontaje > 0) lineas.push(linea('Desmontaje', suplementos.desmontaje, { pieza: 'DES' }));
  for (const o of otras) {
    if (o.concepto || o.precio > 0) lineas.push(linea(o.concepto || 'Otro concepto', Number(o.precio) || 0));
  }
  if (descuentoPct > 0 && sumaPiezas > 0) {
    lineas.push(linea(`Descuento P.T.P. (${String(descuentoPct).replace('.', ',')} %)`, -sumaPiezas * descuentoPct / 100));
  }
  if (suplementos.urgencia) lineas.push(linea('Urgencia', Number(t.urgencia) || 0));
  if (suplementos.desplazamiento) lineas.push(linea('Desplazamiento', Number(t.desplazamiento) || 0));
  if (suplementos.pintura > 0) lineas.push(linea('Pintura especial', suplementos.pintura));

  if (!lineas.length) avisos.push('Toca en el coche la pieza dañada para empezar.');
  return { lineas, avisos, porPieza };
}
