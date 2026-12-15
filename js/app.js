// Interfaz: pantallas, formularios y navegación. La fórmula NO está aquí:
// vive entera en formula.js.

import {
  TAMANOS, ORIENTACIONES, PIEZAS, TARIFAS, VERSION_FORMULA,
  tarifasPorDefecto, precioReparacion, conceptoReparacion, calcular,
} from './formula.js';
import { totales, numeroPresupuesto, hoyISO, sumarDias, fechaLegible, euros, numero } from './presupuesto.js';
import * as db from './db.js';
import { pdfComoFichero } from './pdf.js';
import { compartirFichero } from './compartir.js';
import { crearCopia, importarCopia } from './copia.js';

const VERSION_APP = '0.3.1';

const EMPRESA_DEFECTO = {
  nombre: '', nif: '', direccion: '', telefono: '', email: '', instagram: '', logo: '',
  ivaPct: 21, validezDias: 30,
  condiciones: 'Forma de pago: a convenir.\nPresupuesto sin compromiso. Los trabajos no incluidos se presupuestarán aparte.',
};

const estado = {
  empresa: { ...EMPRESA_DEFECTO },
  tarifas: tarifasPorDefecto(),
  fotos: [],        // fotos del presupuesto que se está escribiendo (dataURL JPEG)
  actual: null,     // presupuesto abierto en el detalle
  copia: null,      // File de la copia, preparado de antemano (iOS exige compartir sin esperas)
  lista: [],
};

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];

/** "12,5" → 12.5; vacío o inválido → 0 */
const aNumero = (s) => {
  const n = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const aTexto = (n) => (n === '' || n == null ? '' : String(n).replace('.', ','));
const html = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONO_QUITAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function campoNumerico({ nombre, etiqueta, unidad, valor, ayuda }) {
  return `
    <label class="campo"><span>${html(etiqueta)}</span>
      <span class="con-unidad">
        <input name="${nombre}" inputmode="decimal" value="${html(aTexto(valor))}">
        ${unidad ? `<span class="unidad">${html(unidad)}</span>` : ''}
      </span>
      ${ayuda ? `<small class="ayuda">${html(ayuda)}</small>` : ''}
    </label>`;
}

let avisoTimer;
function aviso(texto) {
  const el = $('#aviso-flotante');
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

/** Reduce una imagen y la pasa a JPEG con fondo blanco (pesa poco y jsPDF la incrusta sin problemas). */
async function reducirImagen(fichero, maximo, calidad) {
  const url = URL.createObjectURL(fichero);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(img.naturalWidth * escala), height: Math.round(img.naturalHeight * escala),
    });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', calidad);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ════════════════════════════ Calcular ════════════════════════════

const BORRADOR = 'borrador';
const borradorVacio = () => ({
  cliente: { nombre: '', telefono: '', email: '', nif: '' },
  vehiculo: { modelo: '', matricula: '' },
  asistente: { pieza: '', abolladuras: '', tamano: TAMANOS[0], orientacion: 'horizontal' },
  reparaciones: [],
  suplementos: { urgencia: false, desplazamiento: '', pintura: '' },
  notas: '',
  // Al editar: id y número del presupuesto, y los precios con los que se hizo.
  editandoId: null, editandoNumero: null, tarifas: null, ivaPct: null,
});

let borrador = borradorVacio();

function pintarAsistente() {
  $('#lista-piezas').innerHTML = PIEZAS.map((p) => `<option value="${html(p)}">`).join('');
  $('#select-tamano').innerHTML = TAMANOS.map((mm) => `<option value="${mm}">${mm} mm</option>`).join('');
  $('#segmentos-orientacion').innerHTML = ORIENTACIONES.map((o) => `
    <label><input type="radio" name="a.orientacion" value="${o.id}"><span>${html(o.etiqueta)}</span></label>`).join('');
}

function filaReparacion(r = {}) {
  const div = document.createElement('div');
  div.className = 'reparacion';
  div.innerHTML = `
    <input class="r-concepto" placeholder="Pieza o reparación" aria-label="Concepto" value="${html(r.concepto)}" autocapitalize="sentences">
    <div class="r-numeros">
      <span class="con-unidad"><input class="r-precio" inputmode="decimal" placeholder="0,00" aria-label="Precio" value="${html(aTexto(r.precio))}"><span class="unidad">€</span></span>
      <button type="button" class="boton-icono r-quitar" aria-label="Quitar línea">${ICONO_QUITAR}</button>
    </div>`;
  return div;
}

function leerCalculadora() {
  const f = $('#form-calcular').elements;
  const v = (n) => f[n].value.trim();
  return {
    ...borrador,
    cliente: { nombre: v('cliente.nombre'), telefono: v('cliente.telefono'), email: v('cliente.email'), nif: v('cliente.nif') },
    vehiculo: { modelo: v('vehiculo.modelo'), matricula: v('vehiculo.matricula').toUpperCase() },
    asistente: {
      pieza: v('a.pieza'), abolladuras: v('a.abolladuras'),
      tamano: Number(f['a.tamano'].value), orientacion: f['a.orientacion'].value || 'horizontal',
    },
    reparaciones: $$('.reparacion').map((fila) => ({ concepto: $('.r-concepto', fila).value.trim(), precio: $('.r-precio', fila).value })),
    suplementos: { urgencia: f['s.urgencia'].checked, desplazamiento: v('s.desplazamiento'), pintura: v('s.pintura') },
    notas: v('notas'),
  };
}

function rellenarCalculadora(b) {
  const vacio = borradorVacio();
  borrador = {
    ...vacio, ...b,
    cliente: { ...vacio.cliente, ...b.cliente },
    vehiculo: { ...vacio.vehiculo, ...b.vehiculo },
    asistente: { ...vacio.asistente, ...b.asistente },
    suplementos: { ...vacio.suplementos, ...b.suplementos },
  };
  const f = $('#form-calcular').elements;
  for (const k of Object.keys(vacio.cliente)) f[`cliente.${k}`].value = borrador.cliente[k] ?? '';
  for (const k of Object.keys(vacio.vehiculo)) f[`vehiculo.${k}`].value = borrador.vehiculo[k] ?? '';
  f['a.pieza'].value = borrador.asistente.pieza;
  f['a.abolladuras'].value = borrador.asistente.abolladuras;
  f['a.tamano'].value = String(borrador.asistente.tamano);
  f['a.orientacion'].value = borrador.asistente.orientacion;
  f['s.urgencia'].checked = Boolean(borrador.suplementos.urgencia);
  f['s.desplazamiento'].value = aTexto(borrador.suplementos.desplazamiento);
  f['s.pintura'].value = aTexto(borrador.suplementos.pintura);
  f.notas.value = borrador.notas ?? '';
  $('#reparaciones').replaceChildren(...borrador.reparaciones.map(filaReparacion));
  pintarModoEdicion();
  recalcular();
}

/** Precios con los que se calcula: los del presupuesto si se está editando, si no los actuales. */
const tarifasDe = (b) => (b.tarifas?.tabla ? b.tarifas : estado.tarifas);

function sugerido(b) {
  const a = b.asistente;
  return precioReparacion({ abolladuras: aNumero(a.abolladuras), tamano: a.tamano, orientacion: a.orientacion }, tarifasDe(b));
}

/** Aplica la fórmula y suma el IVA. */
function calcularTodo(b) {
  const tarifas = tarifasDe(b);
  const ivaPct = b.ivaPct ?? estado.empresa.ivaPct;
  const r = calcular({
    reparaciones: b.reparaciones.map((x) => ({ concepto: x.concepto, precio: aNumero(x.precio) })),
    suplementos: {
      urgencia: b.suplementos.urgencia,
      desplazamiento: aNumero(b.suplementos.desplazamiento),
      pintura: aNumero(b.suplementos.pintura),
    },
  }, tarifas);
  return { lineas: r.lineas, avisos: r.avisos, ivaPct, tarifas, ...totales(r.lineas, ivaPct) };
}

const lineaHTML = (l) => `
  <li><span class="concepto">${html(l.concepto)}${l.cantidad !== 1 || l.unidad
    ? `<small>${numero(l.cantidad)}${l.unidad ? ' ' + html(l.unidad) : ''} × ${euros(l.precio)}</small>` : ''}</span>
      <span class="importe">${euros(l.importe)}</span></li>`;

function recalcular() {
  borrador = leerCalculadora();
  localStorage.setItem(BORRADOR, JSON.stringify(borrador));
  const c = calcularTodo(borrador);
  const s = sugerido(borrador);

  // Asistente
  $('#precio-sugerido').value = euros(s.precio);
  $('#avisos-asistente').innerHTML = borrador.asistente.abolladuras
    ? s.avisos.map((a) => `<li>${html(a)}</li>`).join('') : '';
  $('#boton-anadir-reparacion').disabled = !(s.precio > 0);
  $('#etiqueta-urgencia').textContent = `+${euros(tarifasDe(borrador).urgencia)}`;

  // Desglose
  const pendiente = s.precio > 0
    ? `<p class="aviso">Tienes ${euros(s.precio)} en el asistente sin añadir a reparaciones.</p>` : '';
  $('#desglose').innerHTML = pendiente + (c.lineas.length
    ? `<ul class="lineas">${c.lineas.map(lineaHTML).join('')}</ul>
       <dl class="totales">
         <div><dt>Base imponible</dt><dd>${euros(c.base)}</dd></div>
         <div><dt>IVA ${numero(c.ivaPct)} %</dt><dd>${euros(c.iva)}</dd></div>
         <div class="total"><dt>Total</dt><dd>${euros(c.total)}</dd></div>
       </dl>`
    : `<ul class="pendiente">${c.avisos.map((a) => `<li>${html(a)}</li>`).join('')}</ul>`);

  $('#total-importe').value = euros(c.total);
  $('#boton-crear').disabled = !c.lineas.length && !(s.precio > 0);
}

function anadirReparacion() {
  const b = leerCalculadora();
  const s = sugerido(b);
  if (!(s.precio > 0)) return false;
  $('#reparaciones').append(filaReparacion({ concepto: conceptoReparacion(b.asistente), precio: s.precio }));
  const f = $('#form-calcular').elements;
  f['a.pieza'].value = '';
  f['a.abolladuras'].value = '';
  recalcular();
  return true;
}

function pintarModoEdicion() {
  const editando = Boolean(borrador.editandoId);
  $('#boton-crear').textContent = editando ? 'Guardar cambios' : 'Crear presupuesto';
  $('#boton-vaciar').textContent = editando ? 'Cancelar edición' : 'Empezar de nuevo';
  $('#vista-calcular').dataset.titulo = editando ? `Editando ${borrador.editandoNumero}` : 'Calcular';
  if (location.hash.startsWith('#/calcular') || !location.hash) $('#titulo').textContent = $('#vista-calcular').dataset.titulo;
}

// ── Fotos del presupuesto en curso
function pintarFotos(contenedor = $('#fotos'), fotos = estado.fotos, quitables = true) {
  contenedor.innerHTML = fotos.map((src, i) => `
    <figure class="foto">
      <img src="${src}" alt="Foto ${i + 1}">
      ${quitables ? `<button type="button" class="foto-quitar" data-i="${i}" aria-label="Quitar foto ${i + 1}">${ICONO_QUITAR}</button>` : ''}
    </figure>`).join('');
}

async function anadirFotos(ficheros) {
  let fallos = 0;
  for (const f of ficheros) {
    try { estado.fotos.push(await reducirImagen(f, 1280, 0.72)); } catch { fallos++; }
  }
  await db.guardarAjuste('borradorFotos', estado.fotos);
  pintarFotos();
  if (fallos) aviso(fallos === 1 ? 'Una foto no se pudo leer' : `${fallos} fotos no se pudieron leer`);
}

async function ponerFotos(fotos) {
  estado.fotos = [...fotos];
  await db.guardarAjuste('borradorFotos', estado.fotos);
  pintarFotos();
}

async function crearPresupuesto() {
  // Precio calculado en el asistente pero sin añadir: el olvido más fácil.
  const s = sugerido(leerCalculadora());
  if (s.precio > 0 && confirm(`Hay ${euros(s.precio)} en el asistente sin añadir. ¿Lo añado a reparaciones?`)) anadirReparacion();

  const b = leerCalculadora();
  const c = calcularTodo(b);
  if (!c.lineas.length) { aviso('Añade al menos una reparación'); return; }
  $('#boton-crear').disabled = true;

  try {
    const ahora = new Date();
    const previo = b.editandoId ? await db.leerPresupuesto(b.editandoId) : null;
    const fecha = previo?.fecha ?? hoyISO(ahora);
    const numeroP = previo?.numero ?? numeroPresupuesto(ahora.getFullYear(), await db.siguienteNumero(ahora.getFullYear()));
    const { logo, ivaPct, validezDias, condiciones, ...datosEmpresa } = estado.empresa;

    const p = {
      id: previo?.id ?? crypto.randomUUID(),
      numero: numeroP,
      fecha,
      validoHasta: previo?.validoHasta ?? sumarDias(fecha, validezDias),
      creado: previo?.creado ?? ahora.toISOString(),
      modificado: ahora.toISOString(),
      cliente: b.cliente,
      vehiculo: b.vehiculo,
      reparaciones: b.reparaciones,
      suplementos: b.suplementos,
      notas: b.notas,
      fotos: [...estado.fotos],
      lineas: c.lineas,
      ivaPct: c.ivaPct,
      base: c.base, iva: c.iva, total: c.total,
      condiciones: previo?.condiciones ?? condiciones,
      empresa: previo?.empresa ?? datosEmpresa,
      formula: previo?.formula ?? VERSION_FORMULA,
      tarifas: c.tarifas,
    };
    await db.guardarPresupuesto(p);
    if (!previo) db.pedirPersistencia();

    localStorage.removeItem(BORRADOR);
    await ponerFotos([]);
    rellenarCalculadora(borradorVacio());
    location.hash = `#/presupuesto/${p.id}`;
    aviso(previo ? 'Cambios guardados' : `Presupuesto ${p.numero} creado`);
    if (!estado.empresa.nombre) setTimeout(() => aviso('Pon tus datos en Ajustes para que salgan en el PDF'), 3400);
  } catch (err) {
    aviso(`No se pudo guardar: ${err.message}`);
    $('#boton-crear').disabled = false;
  }
}

async function cargarEnCalculadora(p, editar) {
  // Los presupuestos de antes del cambio a PDR no tienen reparaciones: se toman sus líneas.
  const reparaciones = p.reparaciones ?? (p.lineas ?? []).map((l) => ({ concepto: l.concepto, precio: l.importe }));
  rellenarCalculadora({
    cliente: p.cliente, vehiculo: p.vehiculo, reparaciones,
    suplementos: p.suplementos, notas: p.notas ?? p.obra ?? '',
    // Al editar se recalcula con los precios e IVA con los que se hizo; al duplicar, con los actuales.
    ...(editar ? { editandoId: p.id, editandoNumero: p.numero, tarifas: p.tarifas, ivaPct: p.ivaPct } : {}),
  });
  await ponerFotos(editar ? (p.fotos ?? []) : []);
  location.hash = '#/calcular';
  window.scrollTo(0, 0);
}

// ════════════════════════════ Presupuestos ════════════════════════════

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s-]+/g, '');
const vehiculoTexto = (v) => [v?.modelo, v?.matricula].filter(Boolean).join(', ');

async function pintarLista() {
  estado.lista = await db.listarPresupuestos();
  filtrarLista();
  const ultima = await db.leerAjuste('ultimaCopia');
  const sinCopia = estado.lista.filter((p) => !ultima || p.modificado > ultima);
  const antiguo = sinCopia.some((p) => Date.now() - Date.parse(p.creado) > 7 * 864e5);
  const el = $('#aviso-copia');
  el.hidden = !antiguo;
  el.innerHTML = `${sinCopia.length === 1 ? 'Hay 1 presupuesto' : `Hay ${sinCopia.length} presupuestos`} sin copia de seguridad.
    <a href="#/ajustes">Exportar copia</a>`;
}

function filtrarLista() {
  const q = normalizar($('#buscar').value);
  const visibles = estado.lista.filter((p) =>
    !q || normalizar(`${p.numero} ${p.cliente?.nombre} ${p.vehiculo?.modelo} ${p.vehiculo?.matricula} ${fechaLegible(p.fecha)}`).includes(q));
  $('#lista-presupuestos').innerHTML = visibles.map((p) => `
    <li><a href="#/presupuesto/${p.id}">
      <span class="lista-cliente">${html(p.cliente?.nombre || 'Sin cliente')}</span>
      <span class="lista-total">${euros(p.total)}</span>
      ${vehiculoTexto(p.vehiculo) ? `<span class="lista-vehiculo">${html(vehiculoTexto(p.vehiculo))}</span>` : ''}
      <span class="lista-meta">${html(p.numero)}, ${fechaLegible(p.fecha)}</span>
    </a></li>`).join('');
  $('#lista-vacia').hidden = estado.lista.length > 0;
}

// ════════════════════════════ Detalle ════════════════════════════

async function pintarDetalle(id) {
  const p = await db.leerPresupuesto(id);
  estado.actual = p ?? null;
  if (!p) { $('#detalle').innerHTML = '<p class="vacio">Este presupuesto ya no existe.</p>'; return; }
  const c = p.cliente ?? {};
  const notas = p.notas ?? p.obra;
  $('#titulo').textContent = `Nº ${p.numero}`;
  $('#detalle').innerHTML = `
    <div class="bloque">
      <p class="detalle-total">${euros(p.total)}</p>
      <p class="dato">${fechaLegible(p.fecha)}, válido hasta el ${fechaLegible(p.validoHasta)}</p>
    </div>
    <div class="bloque">
      <h2>${html(c.nombre || 'Sin cliente')}</h2>
      ${vehiculoTexto(p.vehiculo) ? `<p class="vehiculo">${html(vehiculoTexto(p.vehiculo))}</p>` : ''}
      ${[c.telefono, c.email, c.nif && 'NIF ' + c.nif, c.direccion].filter(Boolean).map((d) => `<p class="dato">${html(d)}</p>`).join('')}
    </div>
    <div class="bloque">
      <ul class="lineas">${p.lineas.map(lineaHTML).join('')}</ul>
      <dl class="totales">
        <div><dt>Base imponible</dt><dd>${euros(p.base)}</dd></div>
        <div><dt>IVA ${numero(p.ivaPct)} %</dt><dd>${euros(p.iva)}</dd></div>
        <div class="total"><dt>Total</dt><dd>${euros(p.total)}</dd></div>
      </dl>
      ${notas ? `<p class="obra">${html(notas)}</p>` : ''}
    </div>
    ${p.fotos?.length ? '<div class="bloque"><h2>Fotos</h2><div class="fotos" id="detalle-fotos"></div></div>' : ''}`;
  if (p.fotos?.length) pintarFotos($('#detalle-fotos'), p.fotos, false);
}

function enviarPDF() {
  const p = estado.actual;
  if (!p) return;
  let fichero;
  try {
    // Síncrono: el share tiene que salir en este mismo toque.
    fichero = pdfComoFichero(p, estado.empresa.logo, window.jspdf.jsPDF);
  } catch (err) {
    aviso(`No se pudo generar el PDF: ${err.message}`);
    return;
  }
  compartirFichero(fichero)
    .then((r) => { if (r === 'descargado') aviso('PDF descargado'); })
    .catch((err) => aviso(`No se pudo compartir: ${err.message}`));
}

async function borrarActual() {
  const p = estado.actual;
  if (!p || !confirm(`¿Borrar el presupuesto ${p.numero}? No se puede deshacer.`)) return;
  await db.borrarPresupuesto(p.id);
  location.hash = '#/presupuestos';
  aviso(`Presupuesto ${p.numero} borrado`);
}

// ════════════════════════════ Ajustes ════════════════════════════

const CAMPOS_EMPRESA = ['nombre', 'nif', 'direccion', 'telefono', 'email', 'instagram', 'condiciones'];

function pintarCamposTarifas() {
  $('#campos-tarifas').innerHTML = TARIFAS
    .map((t) => campoNumerico({ nombre: `tarifa.${t.id}`, etiqueta: t.etiqueta, unidad: t.unidad, ayuda: t.ayuda }))
    .join('');
}

function pintarTablaPrecios() {
  const t = estado.tarifas.tabla;
  $('#tabla-precios').innerHTML = `
    <table>
      <thead><tr><th scope="col">Hasta</th>${t.tamanos.map((mm) => `<th scope="col">${mm} mm</th>`).join('')}</tr></thead>
      <tbody>${t.filas.map((hasta, i) => `
        <tr>
          <th scope="row"><input name="tabla.f.${i}" inputmode="numeric" pattern="[0-9]*" value="${hasta}" aria-label="Fila ${i + 1}: hasta cuántas abolladuras"></th>
          ${t.precios[i].map((precio, j) => `<td><input name="tabla.p.${i}.${j}" inputmode="decimal" value="${html(aTexto(precio))}" aria-label="Hasta ${hasta} abolladuras de ${t.tamanos[j]} mm, en euros"></td>`).join('')}
        </tr>`).join('')}
      </tbody>
    </table>`;
}

function rellenarAjustes() {
  const f = $('#form-ajustes').elements;
  for (const k of CAMPOS_EMPRESA) f[k].value = estado.empresa[k] ?? '';
  f.ivaPct.value = aTexto(estado.empresa.ivaPct);
  f.validezDias.value = aTexto(estado.empresa.validezDias);
  for (const t of TARIFAS) f[`tarifa.${t.id}`].value = aTexto(estado.tarifas[t.id]);
  pintarTablaPrecios();
  pintarLogo();
}

let guardarTimer;
function guardarAjustesPronto() {
  clearTimeout(guardarTimer);
  guardarTimer = setTimeout(guardarAjustes, 400);
}

async function guardarAjustes() {
  const f = $('#form-ajustes').elements;
  for (const k of CAMPOS_EMPRESA) estado.empresa[k] = f[k].value.trim();
  estado.empresa.ivaPct = f.ivaPct.value === '' ? EMPRESA_DEFECTO.ivaPct : aNumero(f.ivaPct.value);
  estado.empresa.validezDias = f.validezDias.value === '' ? EMPRESA_DEFECTO.validezDias : Math.round(aNumero(f.validezDias.value));
  const defecto = tarifasPorDefecto();
  for (const t of TARIFAS) {
    const v = f[`tarifa.${t.id}`].value;
    estado.tarifas[t.id] = v === '' ? defecto[t.id] : aNumero(v);
  }
  // Tabla: una casilla vacía conserva su valor anterior.
  const tabla = estado.tarifas.tabla;
  tabla.filas = tabla.filas.map((h, i) => (f[`tabla.f.${i}`].value === '' ? h : Math.round(aNumero(f[`tabla.f.${i}`].value))));
  tabla.precios = tabla.precios.map((fila, i) => fila.map((p, j) => {
    const v = f[`tabla.p.${i}.${j}`].value;
    return v === '' ? p : aNumero(v);
  }));
  await Promise.all([db.guardarAjuste('empresa', estado.empresa), db.guardarAjuste('tarifas', estado.tarifas)]);
  recalcular();
}

function pintarLogo() {
  const img = $('#logo-vista');
  img.hidden = !estado.empresa.logo;
  img.src = estado.empresa.logo || '';
  $('#boton-quitar-logo').hidden = !estado.empresa.logo;
}

async function cargarLogo(fichero) {
  try {
    estado.empresa.logo = await reducirImagen(fichero, 800, 0.88);
    await db.guardarAjuste('empresa', estado.empresa);
    pintarLogo();
    aviso('Logo guardado');
  } catch {
    aviso('No se pudo leer esa imagen. Prueba con una foto o un PNG.');
  }
}

async function prepararCopia() {
  estado.copia = null;
  const ultima = await db.leerAjuste('ultimaCopia');
  $('#ultima-copia').textContent = ultima
    ? `Última copia exportada: ${fechaLegible(ultima.slice(0, 10))}`
    : 'Todavía no has exportado ninguna copia.';
  estado.copia = await crearCopia();
}

function exportarCopia() {
  if (!estado.copia) { aviso('Preparando la copia, vuelve a tocar en un momento'); return; }
  compartirFichero(estado.copia)
    .then(async (r) => {
      if (r === 'cancelado') return;
      await db.guardarAjuste('ultimaCopia', new Date().toISOString());
      prepararCopia();
      aviso(r === 'descargado' ? 'Copia descargada' : 'Copia exportada');
    })
    .catch((err) => aviso(`No se pudo exportar: ${err.message}`));
}

async function cargarTarifas() {
  const guardadas = await db.leerAjuste('tarifas');
  // Las tarifas de antes del cambio a PDR no tienen tabla: se ignoran.
  return guardadas?.tabla ? { ...tarifasPorDefecto(), ...guardadas } : tarifasPorDefecto();
}

async function importar(fichero) {
  if (!confirm('Se añadirán los presupuestos de la copia, y tus datos y precios se cambiarán por los de la copia. ¿Seguir?')) return;
  try {
    const n = await importarCopia(fichero);
    estado.empresa = { ...EMPRESA_DEFECTO, ...(await db.leerAjuste('empresa')) };
    estado.tarifas = await cargarTarifas();
    rellenarAjustes();
    recalcular();
    prepararCopia();
    aviso(n === 1 ? '1 presupuesto importado' : `${n} presupuestos importados`);
  } catch (err) {
    aviso(err.message);
  }
}

// ════════════════════════════ Navegación ════════════════════════════

function ir() {
  const [, vista = 'calcular', id] = (location.hash || '#/calcular').split('/');
  const seccion = vista === 'presupuesto' ? 'detalle' : vista;
  if (!$(`#vista-${seccion}`)) { location.hash = '#/calcular'; return; }

  for (const s of $$('.vista')) s.hidden = s.id !== `vista-${seccion}`;
  const pestana = seccion === 'detalle' ? 'presupuestos' : seccion;
  for (const a of $$('.pestanas a')) {
    if (a.dataset.vista === pestana) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('#titulo').textContent = $(`#vista-${seccion}`).dataset.titulo;
  document.body.dataset.vista = seccion;
  $('#boton-vaciar').hidden = seccion !== 'calcular';
  $('#boton-volver').hidden = seccion !== 'detalle';
  $('#barra-total').hidden = seccion !== 'calcular';

  if (seccion === 'presupuestos') pintarLista();
  if (seccion === 'detalle') pintarDetalle(decodeURIComponent(id ?? ''));
  if (seccion === 'ajustes') prepararCopia();
  window.scrollTo(0, 0);
}

// ════════════════════════════ Arranque ════════════════════════════

/** Primera vez que se abre la app: datos de serie del negocio (luego se cambian en Ajustes). */
async function datosDeSerie() {
  const empresa = { ...EMPRESA_DEFECTO, nombre: 'Varilleros Silvestre' };
  try {
    const blob = await (await fetch('assets/logo.jpg')).blob();
    empresa.logo = await new Promise((ok, mal) => {
      const lector = new FileReader();
      lector.onload = () => ok(lector.result);
      lector.onerror = () => mal(lector.error);
      lector.readAsDataURL(blob);
    });
  } catch { /* sin logo de serie: se puede elegir en Ajustes */ }
  await db.guardarAjuste('empresa', empresa);
  return empresa;
}

async function iniciar() {
  const guardada = await db.leerAjuste('empresa');
  estado.empresa = { ...EMPRESA_DEFECTO, ...(guardada ?? (await datosDeSerie())) };
  estado.tarifas = await cargarTarifas();
  estado.fotos = (await db.leerAjuste('borradorFotos')) ?? [];

  pintarAsistente();
  pintarCamposTarifas();
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(BORRADOR)); } catch { /* borrador corrupto: se ignora */ }
  // Un borrador de antes del cambio a PDR no sirve: se empieza de cero.
  rellenarCalculadora(guardado?.asistente ? guardado : borradorVacio());
  pintarFotos();
  rellenarAjustes();
  $('#version').textContent = `Versión ${VERSION_APP}, fórmula ${VERSION_FORMULA}`;

  // Calcular
  $('#form-calcular').addEventListener('input', recalcular);
  $('#form-calcular').addEventListener('change', recalcular);
  $('#form-calcular').addEventListener('submit', (e) => e.preventDefault());
  $('#boton-anadir-reparacion').addEventListener('click', () => { if (anadirReparacion()) aviso('Añadido a reparaciones'); });
  $('#boton-anadir-linea').addEventListener('click', () => {
    const fila = filaReparacion();
    $('#reparaciones').append(fila);
    $('.r-concepto', fila).focus();
    recalcular();
  });
  $('#reparaciones').addEventListener('click', (e) => {
    const quitar = e.target.closest('.r-quitar');
    if (quitar) { quitar.closest('.reparacion').remove(); recalcular(); }
  });
  $('#fotos-fichero').addEventListener('change', (e) => {
    const ficheros = [...e.target.files];
    e.target.value = '';
    if (ficheros.length) anadirFotos(ficheros);
  });
  $('#fotos').addEventListener('click', (e) => {
    const quitar = e.target.closest('.foto-quitar');
    if (!quitar) return;
    estado.fotos.splice(Number(quitar.dataset.i), 1);
    ponerFotos(estado.fotos);
  });
  $('#boton-crear').addEventListener('click', crearPresupuesto);
  $('#boton-vaciar').addEventListener('click', async () => {
    if (!borrador.editandoId && !confirm('¿Borrar todo lo que has escrito?')) return;
    localStorage.removeItem(BORRADOR);
    await ponerFotos([]);
    rellenarCalculadora(borradorVacio());
  });

  // Presupuestos y detalle
  $('#buscar').addEventListener('input', filtrarLista);
  $('#boton-volver').addEventListener('click', () => { location.hash = '#/presupuestos'; });
  $('#boton-enviar').addEventListener('click', enviarPDF);
  $('#boton-editar').addEventListener('click', () => estado.actual && cargarEnCalculadora(estado.actual, true));
  $('#boton-duplicar').addEventListener('click', () => estado.actual && cargarEnCalculadora(estado.actual, false));
  $('#boton-borrar').addEventListener('click', borrarActual);

  // Ajustes
  $('#form-ajustes').addEventListener('input', (e) => { if (e.target.type !== 'file') guardarAjustesPronto(); });
  $('#form-ajustes').addEventListener('submit', (e) => e.preventDefault());
  $('#logo-fichero').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) cargarLogo(f); });
  $('#boton-quitar-logo').addEventListener('click', async () => {
    estado.empresa.logo = '';
    await db.guardarAjuste('empresa', estado.empresa);
    pintarLogo();
  });
  $('#boton-tabla-serie').addEventListener('click', async () => {
    if (!confirm('¿Cambiar tu tabla por la de ejemplo? Se pierden los precios que hayas puesto.')) return;
    estado.tarifas.tabla = tarifasPorDefecto().tabla;
    await db.guardarAjuste('tarifas', estado.tarifas);
    pintarTablaPrecios();
    recalcular();
  });
  $('#boton-exportar').addEventListener('click', exportarCopia);
  $('#importar-fichero').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); });

  // Aviso de instalación: solo en iPhone/iPad dentro de Safari, no en la app instalada.
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#aviso-instalar').hidden = instalada || !/iPhone|iPad|iPod/.test(navigator.userAgent);

  window.addEventListener('hashchange', ir);
  ir();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar().catch((err) => {
  document.body.insertAdjacentHTML('afterbegin',
    `<p class="aviso">No se pudo arrancar la app: ${html(err.message)}. Cierra y vuelve a abrir.</p>`);
});
