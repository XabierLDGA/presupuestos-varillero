// Interfaz: pantallas, formularios y navegación. La fórmula NO está aquí:
// vive entera en formula.js.

import { CAMPOS, TARIFAS, VERSION_FORMULA, tarifasPorDefecto, calcular } from './formula.js';
import { redondear, totales, numeroPresupuesto, hoyISO, sumarDias, fechaLegible, euros, numero } from './presupuesto.js';
import * as db from './db.js';
import { pdfComoFichero } from './pdf.js';
import { compartirFichero } from './compartir.js';
import { crearCopia, importarCopia } from './copia.js';

const VERSION_APP = '0.2.0';

const EMPRESA_DEFECTO = {
  nombre: '', nif: '', direccion: '', telefono: '', email: '', logo: '',
  ivaPct: 21, validezDias: 30,
  condiciones: 'Forma de pago: a convenir.\nPresupuesto sin compromiso. Los trabajos no incluidos se presupuestarán aparte.',
};

const estado = {
  empresa: { ...EMPRESA_DEFECTO },
  tarifas: tarifasPorDefecto(),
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

function campoNumerico({ nombre, etiqueta, unidad, tipo, valor, ayuda }) {
  const teclado = tipo === 'entero' ? 'inputmode="numeric" pattern="[0-9]*"' : 'inputmode="decimal"';
  return `
    <label class="campo"><span>${html(etiqueta)}</span>
      <span class="con-unidad">
        <input name="${nombre}" ${teclado} value="${html(aTexto(valor))}" enterkeyhint="next">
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

// ════════════════════════════ Calcular ════════════════════════════

const BORRADOR = 'borrador';
const borradorVacio = () => ({
  trabajo: Object.fromEntries(CAMPOS.map((c) => [c.id, c.defecto ?? ''])),
  cliente: { nombre: '', telefono: '', email: '', nif: '', direccion: '' },
  obra: '',
  lineasExtra: [],
  editandoId: null, editandoNumero: null, tarifas: null, ivaPct: null,
});

let borrador = borradorVacio();

function pintarCamposTrabajo() {
  $('#campos-trabajo').innerHTML = CAMPOS
    .map((c) => campoNumerico({ nombre: `t.${c.id}`, etiqueta: c.etiqueta, unidad: c.unidad, tipo: c.tipo, ayuda: c.ayuda }))
    .join('');
}

function filaLineaExtra(l = {}) {
  const div = document.createElement('div');
  div.className = 'linea-extra';
  div.innerHTML = `
    <input class="le-concepto" placeholder="Concepto" aria-label="Concepto" value="${html(l.concepto)}" autocapitalize="sentences">
    <div class="le-numeros">
      <span class="con-unidad"><input class="le-cantidad" inputmode="decimal" placeholder="1" aria-label="Cantidad" value="${html(aTexto(l.cantidad))}"><span class="unidad">uds.</span></span>
      <span class="con-unidad"><input class="le-precio" inputmode="decimal" placeholder="0,00" aria-label="Precio por unidad" value="${html(aTexto(l.precio))}"><span class="unidad">€</span></span>
      <button type="button" class="le-quitar" aria-label="Quitar línea">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>`;
  return div;
}

function leerCalculadora() {
  const f = $('#form-calcular').elements;
  return {
    ...borrador,
    trabajo: Object.fromEntries(CAMPOS.map((c) => [c.id, f[`t.${c.id}`].value])),
    cliente: Object.fromEntries(Object.keys(borrador.cliente).map((k) => [k, f[`cliente.${k}`].value.trim()])),
    obra: f.obra.value.trim(),
    lineasExtra: $$('.linea-extra').map((fila) => ({
      concepto: $('.le-concepto', fila).value.trim(),
      cantidad: $('.le-cantidad', fila).value,
      precio: $('.le-precio', fila).value,
    })),
  };
}

function rellenarCalculadora(b) {
  borrador = { ...borradorVacio(), ...b };
  const f = $('#form-calcular').elements;
  for (const c of CAMPOS) f[`t.${c.id}`].value = aTexto(borrador.trabajo[c.id] ?? '');
  for (const k of Object.keys(borradorVacio().cliente)) f[`cliente.${k}`].value = borrador.cliente?.[k] ?? '';
  f.obra.value = borrador.obra ?? '';
  $('#lineas-extra').replaceChildren(...(borrador.lineasExtra ?? []).map(filaLineaExtra));
  pintarModoEdicion();
  recalcular();
}

/** Aplica la fórmula y suma las líneas manuales y el IVA. */
function calcularTodo(b) {
  const tarifas = b.tarifas ?? estado.tarifas;
  const ivaPct = b.ivaPct ?? estado.empresa.ivaPct;
  const valores = Object.fromEntries(CAMPOS.map((c) => [c.id, aNumero(b.trabajo[c.id])]));
  const r = calcular(valores, tarifas);
  const extra = b.lineasExtra
    .filter((l) => l.concepto || aNumero(l.precio))
    .map((l) => {
      const cantidad = l.cantidad === '' ? 1 : aNumero(l.cantidad);
      const precio = aNumero(l.precio);
      return { concepto: l.concepto || 'Otros', cantidad, unidad: '', precio, importe: redondear(cantidad * precio) };
    });
  const lineas = [...r.lineas, ...extra];
  return { lineas, avisos: r.lineas.length ? [] : r.avisos, ivaPct, tarifas, ...totales(lineas, ivaPct) };
}

function recalcular() {
  borrador = leerCalculadora();
  localStorage.setItem(BORRADOR, JSON.stringify(borrador));
  const c = calcularTodo(borrador);

  const lineas = c.lineas.map((l) => `
    <li><span class="concepto">${html(l.concepto)}<small>${numero(l.cantidad)}${l.unidad ? ' ' + html(l.unidad) : ''} × ${euros(l.precio)}</small></span>
        <span class="importe">${euros(l.importe)}</span></li>`).join('');
  const avisos = c.avisos.map((a) => `<li>${html(a)}</li>`).join('');

  $('#desglose').innerHTML = c.lineas.length
    ? `<ul class="lineas">${lineas}</ul>
       <dl class="totales">
         <div><dt>Base imponible</dt><dd>${euros(c.base)}</dd></div>
         <div><dt>IVA ${numero(c.ivaPct)} %</dt><dd>${euros(c.iva)}</dd></div>
         <div class="total"><dt>Total</dt><dd>${euros(c.total)}</dd></div>
       </dl>`
    : `<ul class="pendiente">${avisos || '<li>Rellena el trabajo o añade una línea.</li>'}</ul>`;

  $('#total-importe').value = euros(c.total);
  $('#boton-crear').disabled = !c.lineas.length;
}

function pintarModoEdicion() {
  const editando = Boolean(borrador.editandoId);
  $('#boton-crear').textContent = editando ? 'Guardar cambios' : 'Crear presupuesto';
  $('#boton-vaciar').textContent = editando ? 'Cancelar edición' : 'Empezar de nuevo';
  $('#vista-calcular').dataset.titulo = editando ? `Editando ${borrador.editandoNumero}` : 'Calcular';
  if (location.hash.startsWith('#/calcular') || !location.hash) $('#titulo').textContent = $('#vista-calcular').dataset.titulo;
}

async function crearPresupuesto() {
  const b = leerCalculadora();
  const c = calcularTodo(b);
  if (!c.lineas.length) return;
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
      obra: b.obra,
      trabajo: b.trabajo,
      lineasExtra: b.lineasExtra,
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
    rellenarCalculadora(borradorVacio());
    location.hash = `#/presupuesto/${p.id}`;
    aviso(previo ? 'Cambios guardados' : `Presupuesto ${p.numero} creado`);
    if (!estado.empresa.nombre) setTimeout(() => aviso('Pon tus datos en Ajustes para que salgan en el PDF'), 3400);
  } catch (err) {
    aviso(`No se pudo guardar: ${err.message}`);
    $('#boton-crear').disabled = false;
  }
}

function cargarEnCalculadora(p, editar) {
  rellenarCalculadora({
    trabajo: p.trabajo, cliente: p.cliente, obra: p.obra, lineasExtra: p.lineasExtra,
    // Al editar se recalcula con los precios e IVA con los que se hizo; al duplicar, con los actuales.
    ...(editar ? { editandoId: p.id, editandoNumero: p.numero, tarifas: p.tarifas, ivaPct: p.ivaPct } : {}),
  });
  location.hash = '#/calcular';
  window.scrollTo(0, 0);
}

// ════════════════════════════ Presupuestos ════════════════════════════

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
    !q || normalizar(`${p.numero} ${p.cliente?.nombre} ${p.obra}`).includes(q));
  $('#lista-presupuestos').innerHTML = visibles.map((p) => `
    <li><a href="#/presupuesto/${p.id}">
      <span class="lista-cliente">${html(p.cliente?.nombre || 'Sin cliente')}</span>
      <span class="lista-total">${euros(p.total)}</span>
      <span class="lista-meta">${html(p.numero)}, ${fechaLegible(p.fecha)}</span>
    </a></li>`).join('');
  $('#lista-vacia').hidden = estado.lista.length > 0;
}

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ════════════════════════════ Detalle ════════════════════════════

async function pintarDetalle(id) {
  const p = await db.leerPresupuesto(id);
  estado.actual = p ?? null;
  if (!p) { $('#detalle').innerHTML = '<p class="vacio">Este presupuesto ya no existe.</p>'; return; }
  const c = p.cliente ?? {};
  $('#titulo').textContent = `Nº ${p.numero}`;
  $('#detalle').innerHTML = `
    <div class="bloque">
      <p class="detalle-total">${euros(p.total)}</p>
      <p class="dato">${fechaLegible(p.fecha)}, válido hasta el ${fechaLegible(p.validoHasta)}</p>
    </div>
    <div class="bloque">
      <h2>${html(c.nombre || 'Sin cliente')}</h2>
      ${[c.telefono, c.email, c.nif && 'NIF ' + c.nif, c.direccion].filter(Boolean).map((d) => `<p class="dato">${html(d)}</p>`).join('')}
      ${p.obra ? `<p class="obra">${html(p.obra)}</p>` : ''}
    </div>
    <div class="bloque">
      <ul class="lineas">${p.lineas.map((l) => `
        <li><span class="concepto">${html(l.concepto)}<small>${numero(l.cantidad)}${l.unidad ? ' ' + html(l.unidad) : ''} × ${euros(l.precio)}</small></span>
            <span class="importe">${euros(l.importe)}</span></li>`).join('')}
      </ul>
      <dl class="totales">
        <div><dt>Base imponible</dt><dd>${euros(p.base)}</dd></div>
        <div><dt>IVA ${numero(p.ivaPct)} %</dt><dd>${euros(p.iva)}</dd></div>
        <div class="total"><dt>Total</dt><dd>${euros(p.total)}</dd></div>
      </dl>
    </div>`;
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

const CAMPOS_EMPRESA = ['nombre', 'nif', 'direccion', 'telefono', 'email', 'condiciones'];

function pintarCamposTarifas() {
  $('#campos-tarifas').innerHTML = TARIFAS
    .map((t) => campoNumerico({ nombre: `tarifa.${t.id}`, etiqueta: t.etiqueta, unidad: t.unidad, tipo: 'decimal', ayuda: t.ayuda }))
    .join('');
}

function rellenarAjustes() {
  const f = $('#form-ajustes').elements;
  for (const k of CAMPOS_EMPRESA) f[k].value = estado.empresa[k] ?? '';
  f.ivaPct.value = aTexto(estado.empresa.ivaPct);
  f.validezDias.value = aTexto(estado.empresa.validezDias);
  for (const t of TARIFAS) f[`tarifa.${t.id}`].value = aTexto(estado.tarifas[t.id]);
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
  for (const t of TARIFAS) {
    const v = f[`tarifa.${t.id}`].value;
    estado.tarifas[t.id] = v === '' ? t.defecto : aNumero(v);
  }
  await Promise.all([db.guardarAjuste('empresa', estado.empresa), db.guardarAjuste('tarifas', estado.tarifas)]);
  recalcular();
}

function pintarLogo() {
  const img = $('#logo-vista');
  img.hidden = !estado.empresa.logo;
  img.src = estado.empresa.logo || '';
  $('#boton-quitar-logo').hidden = !estado.empresa.logo;
}

/** Reduce el logo y lo pasa a JPEG con fondo blanco: pesa poco y jsPDF lo incrusta sin problemas. */
async function cargarLogo(fichero) {
  const url = URL.createObjectURL(fichero);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(img.naturalWidth * escala), height: Math.round(img.naturalHeight * escala),
    });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    estado.empresa.logo = canvas.toDataURL('image/jpeg', 0.88);
    await db.guardarAjuste('empresa', estado.empresa);
    pintarLogo();
    aviso('Logo guardado');
  } catch {
    aviso('No se pudo leer esa imagen. Prueba con una foto o un PNG.');
  } finally {
    URL.revokeObjectURL(url);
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

async function importar(fichero) {
  if (!confirm('Se añadirán los presupuestos de la copia, y tus datos y precios se cambiarán por los de la copia. ¿Seguir?')) return;
  try {
    const n = await importarCopia(fichero);
    estado.empresa = { ...EMPRESA_DEFECTO, ...(await db.leerAjuste('empresa')) };
    estado.tarifas = { ...tarifasPorDefecto(), ...(await db.leerAjuste('tarifas')) };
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
  estado.tarifas = { ...tarifasPorDefecto(), ...(await db.leerAjuste('tarifas')) };

  pintarCamposTrabajo();
  pintarCamposTarifas();
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(BORRADOR)); } catch { /* borrador corrupto: se ignora */ }
  rellenarCalculadora(guardado ?? borradorVacio());
  rellenarAjustes();
  $('#version').textContent = `Versión ${VERSION_APP}, fórmula ${VERSION_FORMULA}`;

  // Calcular
  $('#form-calcular').addEventListener('input', recalcular);
  $('#form-calcular').addEventListener('submit', (e) => e.preventDefault());
  $('#boton-anadir-linea').addEventListener('click', () => {
    const fila = filaLineaExtra();
    $('#lineas-extra').append(fila);
    $('.le-concepto', fila).focus();
    recalcular();
  });
  $('#lineas-extra').addEventListener('click', (e) => {
    const quitar = e.target.closest('.le-quitar');
    if (quitar) { quitar.closest('.linea-extra').remove(); recalcular(); }
  });
  $('#boton-crear').addEventListener('click', crearPresupuesto);
  $('#boton-vaciar').addEventListener('click', () => {
    if (!borrador.editandoId && !confirm('¿Borrar todo lo que has escrito?')) return;
    localStorage.removeItem(BORRADOR);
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
