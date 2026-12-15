// Copia de seguridad (fase 1): todo el histórico y los ajustes en un JSON
// que el usuario se manda a sí mismo, y su importación en otro móvil o tras reinstalar.

import * as db from './db.js';

const FORMATO = 'presupuestos-varillero/copia';

export async function crearCopia() {
  const [presupuestos, empresa, tarifas, contador] = await Promise.all([
    db.listarPresupuestos(), db.leerAjuste('empresa'), db.leerAjuste('tarifas'), db.leerAjuste('contador'),
  ]);
  const datos = { formato: FORMATO, version: 1, exportado: new Date().toISOString(), empresa, tarifas, contador, presupuestos };
  const fecha = datos.exportado.slice(0, 10);
  return new File([JSON.stringify(datos)], `copia-presupuestos-${fecha}.json`, { type: 'application/json' });
}

/**
 * Añade los presupuestos de la copia a los que ya hay (los de mismo id se
 * sustituyen) y restaura los ajustes. El contador se queda con el número
 * más alto de los dos, para no repetir números.
 * @returns {Promise<number>} presupuestos importados
 */
export async function importarCopia(fichero) {
  let datos;
  try { datos = JSON.parse(await fichero.text()); } catch { datos = null; }
  if (datos?.formato !== FORMATO || !Array.isArray(datos.presupuestos)) {
    throw new Error('Ese fichero no es una copia de esta app. Elige el .json que exportaste desde Ajustes.');
  }
  for (const p of datos.presupuestos) await db.guardarPresupuesto(p);
  if (datos.empresa) await db.guardarAjuste('empresa', datos.empresa);
  if (datos.tarifas) await db.guardarAjuste('tarifas', datos.tarifas);
  const actual = (await db.leerAjuste('contador')) ?? {};
  const mezcla = { ...actual };
  for (const [anio, n] of Object.entries(datos.contador ?? {})) mezcla[anio] = Math.max(n, actual[anio] ?? 0);
  await db.guardarAjuste('contador', mezcla);
  return datos.presupuestos.length;
}
