// ============================================================================
//  FÓRMULA DE PRECIO — el único sitio que hay que tocar para cambiarla.
// ============================================================================
//
//  ⚠ ESTA FÓRMULA ES PROVISIONAL. Está inventada para poder montar la app
//    mientras no sepamos cómo calcula él sus trabajos. Hay que sustituirla
//    por la real (idealmente sacada de un presupuesto suyo hecho a mano).
//
//  Este fichero define tres cosas, y el resto de la app se adapta solo:
//
//   1. CAMPOS   → los datos del trabajo que se piden en la pantalla Calcular.
//                 Añadir, quitar o renombrar un campo aquí cambia el formulario.
//   2. TARIFAS  → los precios unitarios que se pueden editar en Ajustes sin
//                 tocar código. Cada tarifa sale como un campo en Ajustes.
//   3. calcular → recibe los valores de CAMPOS y de TARIFAS y devuelve las
//                 líneas del presupuesto (sin IVA; el IVA se aplica fuera).
//
//  Cada línea devuelta tiene la forma:
//    { concepto: 'Texto', cantidad: 12, unidad: 'golpe', precio: 2.5, importe: 30 }
//  `importe` debe ir redondeado a céntimos (usa `redondear`).
//
//  Si cambias CAMPOS o TARIFAS de forma incompatible, sube VERSION_FORMULA:
//  queda guardada en cada presupuesto para saber con qué fórmula se hizo.
// ============================================================================

import { redondear } from './presupuesto.js';

export const VERSION_FORMULA = 'provisional-1';

/**
 * Datos del trabajo que se piden en Calcular.
 * tipo: 'entero' | 'decimal'  (los dos sacan el teclado numérico del iPhone)
 */
export const CAMPOS = [
  { id: 'golpes',   etiqueta: 'Golpes',         unidad: 'golpes', tipo: 'entero',  defecto: '', obligatorio: true },
  { id: 'diametro', etiqueta: 'Diámetro',       unidad: 'mm',     tipo: 'decimal', defecto: '', obligatorio: true },
  { id: 'km',       etiqueta: 'Desplazamiento', unidad: 'km',     tipo: 'decimal', defecto: '', ayuda: 'Ida y vuelta. Déjalo vacío si no cobras desplazamiento.' },
];

/** Precios unitarios editables en Ajustes. */
export const TARIFAS = [
  { id: 'precioGolpe',        etiqueta: 'Precio por golpe',              unidad: '€/golpe', defecto: 2.5 },
  { id: 'diametroReferencia', etiqueta: 'Diámetro al que va ese precio', unidad: 'mm',      defecto: 10,
    ayuda: 'Con más diámetro el golpe sale proporcionalmente más caro.' },
  { id: 'precioKm',           etiqueta: 'Precio por km',                 unidad: '€/km',    defecto: 0.4 },
  { id: 'importeMinimo',      etiqueta: 'Importe mínimo por trabajo',    unidad: '€',       defecto: 60,
    ayuda: 'Si el trabajo sale por menos, se cobra este importe. Pon 0 para no tener mínimo.' },
];

export function tarifasPorDefecto() {
  return Object.fromEntries(TARIFAS.map((t) => [t.id, t.defecto]));
}

/**
 * @param {Record<string, number>} v  valores de CAMPOS (los vacíos llegan como 0)
 * @param {Record<string, number>} t  valores de TARIFAS
 * @returns {{ lineas: Array<{concepto:string,cantidad:number,unidad:string,precio:number,importe:number}>, avisos: string[] }}
 */
export function calcular(v, t) {
  const lineas = [];
  const avisos = [];

  if (!(v.golpes > 0)) avisos.push('Indica el número de golpes.');
  if (!(v.diametro > 0)) avisos.push('Indica el diámetro.');

  if (v.golpes > 0 && v.diametro > 0) {
    const precio = redondear(t.precioGolpe * (v.diametro / t.diametroReferencia));
    lineas.push({
      concepto: `Golpes, Ø ${decimal(v.diametro)} mm`,
      cantidad: v.golpes,
      unidad: 'golpes',
      precio,
      importe: redondear(v.golpes * precio),
    });
  }

  if (v.km > 0) {
    lineas.push({
      concepto: 'Desplazamiento',
      cantidad: v.km,
      unidad: 'km',
      precio: t.precioKm,
      importe: redondear(v.km * t.precioKm),
    });
  }

  const suma = redondear(lineas.reduce((s, l) => s + l.importe, 0));
  if (lineas.length && t.importeMinimo > 0 && suma < t.importeMinimo) {
    const ajuste = redondear(t.importeMinimo - suma);
    lineas.push({ concepto: 'Ajuste a importe mínimo', cantidad: 1, unidad: '', precio: ajuste, importe: ajuste });
  }

  return { lineas, avisos };
}

const decimal = (n) => String(n).replace('.', ',');
