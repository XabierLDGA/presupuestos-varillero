// Almacenamiento en el propio iPhone (IndexedDB).
//  - presupuestos: un registro por presupuesto, clave `id`.
//  - ajustes:      registros sueltos por clave ('empresa', 'tarifas', 'contador').

const NOMBRE = 'presupuestos-varillero';
const VERSION = 1;

let abierta;

function abrir() {
  abierta ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('presupuestos')) {
        db.createObjectStore('presupuestos', { keyPath: 'id' }).createIndex('creado', 'creado');
      }
      if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return abierta;
}

async function operacion(almacen, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(almacen, modo);
    const res = fn(tx.objectStore(almacen), tx);
    // fn devuelve una IDBRequest, un { result } propio o nada.
    tx.oncomplete = () => resolve(res && 'result' in res ? res.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const leerAjuste = (clave) => operacion('ajustes', 'readonly', (s) => s.get(clave));
export const guardarAjuste = (clave, valor) => operacion('ajustes', 'readwrite', (s) => { s.put(valor, clave); });

/** Reserva el siguiente número correlativo del año (empieza en 1 cada año). */
export function siguienteNumero(anio) {
  return operacion('ajustes', 'readwrite', (s) => {
    const salida = { result: undefined };
    const req = s.get('contador');
    req.onsuccess = () => {
      const c = req.result ?? {};
      const n = (c[anio] ?? 0) + 1;
      s.put({ ...c, [anio]: n }, 'contador');
      salida.result = n;
    };
    return salida;
  });
}

export const guardarPresupuesto = (p) => operacion('presupuestos', 'readwrite', (s) => { s.put(p); });
export const leerPresupuesto = (id) => operacion('presupuestos', 'readonly', (s) => s.get(id));
export const borrarPresupuesto = (id) => operacion('presupuestos', 'readwrite', (s) => { s.delete(id); });

/** Todos los presupuestos, del más reciente al más antiguo. */
export async function listarPresupuestos() {
  const todos = await operacion('presupuestos', 'readonly', (s) => s.getAll());
  return todos.sort((a, b) => (a.creado < b.creado ? 1 : -1));
}

/** Pide a Safari que no borre los datos por falta de espacio (no siempre lo concede). */
export async function pedirPersistencia() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      return await navigator.storage.persist();
    }
  } catch { /* sin soporte: no pasa nada */ }
  return false;
}
