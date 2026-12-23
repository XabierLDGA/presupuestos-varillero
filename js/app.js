// Interfaz: pantallas, formularios y navegación. La fórmula NO está aquí:
// vive entera en formula.js.

import {
  TIPOS, ORIENTACIONES, TABLAS, TARIFAS, VERSION_FORMULA,
  tarifasPorDefecto, tablaDe, pieza, gruposDe, calcular,
} from './formula.js';
import { svgCoche } from './coche.js';
import { hacerDeRogar, iniciarSorpresa } from './sorpresa.js';
import { totales, numeroPresupuesto, hoyISO, sumarDias, fechaLegible, euros, numero } from './presupuesto.js';
import * as db from './db.js';
import { pdfComoFichero } from './pdf.js';
import { compartirFichero } from './compartir.js';
import { crearCopia, importarCopia } from './copia.js';

const VERSION_APP = '0.9.0';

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
  cliente: { nombre: '', telefono: '', email: '', nif: '', direccion: '' },
  vehiculo: { modelo: '', matricula: '', bastidor: '', color: '', aseguradora: '', fechaReparacion: '' },
  // Piezas con daño: { '0': { tipo, impactos, col, orientacion, aluminio, precio } }
  piezas: {},
  seleccionada: null,
  ultimo: { tipo: 'granizo', col: 0 },  // para rellenar la siguiente pieza igual
  otras: [],
  suplementos: { urgencia: false, desplazamiento: false, desmontaje: '', pintura: '' },
  descuentoPct: '',
  notas: '',
  // Al editar: id y número del presupuesto, y los precios con los que se hizo.
  editandoId: null, editandoNumero: null, tarifas: null, ivaPct: null,
});

let borrador = borradorVacio();

const nombrePieza = (id) => pieza(id)?.nombre ?? id;
const conDano = (d) => d && (gruposDe(d).some((g) => aNumero(g.impactos) > 0) || (d.precio !== '' && d.precio != null));

function pintarOpcionesFijas() {
  $('#segmentos-tipo').innerHTML = TIPOS.map((o) => `
    <label><input type="radio" name="p.tipo" value="${o.id}"><span>${html(o.etiqueta)}</span></label>`).join('');
  $('#segmentos-orientacion').innerHTML = ORIENTACIONES.map((o) => `
    <label><input type="radio" name="p.orientacion" value="${o.id}"><span>${html(o.etiqueta)}</span></label>`).join('');
}

/** Las opciones de diámetro dependen del tipo de daño (mm en granizo, cm en parking). */
function sincronizarEditor() {
  const f = $('#form-calcular').elements;
  const tipo = f['p.tipo'].value || 'granizo';
  const columnas = tablaDe({ tipo, orientacion: 'horizontal' }, tarifasDe(borrador)).columnas;
  for (const select of $$('#grupos-pieza .g-col')) {
    if (select.dataset.tipo === tipo) continue;
    const previa = Number(select.value) || 0;
    select.innerHTML = columnas.map((c, i) => `<option value="${i}">${html(c)}</option>`).join('');
    select.value = String(Math.min(previa, columnas.length - 1));
    select.dataset.tipo = tipo;
  }
  $('#campo-orientacion').hidden = tipo === 'parking';
  $('#etiqueta-impactos').textContent = tipo === 'parking' ? 'Golpes' : 'Impactos';
}

/** Una fila de la ficha: impactos y diámetro de un grupo (el precio se pinta en recalcular). */
function filaGrupo(g = {}) {
  const div = document.createElement('div');
  div.className = 'grupo';
  div.innerHTML = `
    <input class="g-impactos" inputmode="numeric" pattern="[0-9]*" aria-label="Número de impactos" value="${html(g.impactos ?? '')}">
    <select class="g-col" aria-label="Diámetro"></select>
    <output class="g-precio"></output>
    <button type="button" class="boton-icono g-quitar" aria-label="Quitar este diámetro">${ICONO_QUITAR}</button>`;
  return div;
}

function leerEditor() {
  const f = $('#form-calcular').elements;
  return {
    tipo: f['p.tipo'].value || 'granizo',
    grupos: $$('#grupos-pieza .grupo').map((fila) => ({
      impactos: $('.g-impactos', fila).value.trim(), col: Number($('.g-col', fila).value) || 0,
    })),
    orientacion: f['p.orientacion'].value || 'horizontal',
    aluminio: f['p.aluminio'].checked,
    precio: f['p.precio'].value.trim(),
  };
}

function filaReparacion(r = {}) {
  const div = document.createElement('div');
  div.className = 'reparacion';
  div.innerHTML = `
    <input class="r-concepto" placeholder="Concepto" aria-label="Concepto" value="${html(r.concepto)}" autocapitalize="sentences">
    <div class="r-numeros">
      <span class="con-unidad"><input class="r-precio" inputmode="decimal" placeholder="0,00" aria-label="Precio" value="${html(aTexto(r.precio))}"><span class="unidad">€</span></span>
      <button type="button" class="boton-icono r-quitar" aria-label="Quitar línea">${ICONO_QUITAR}</button>
    </div>`;
  return div;
}

function leerCalculadora() {
  const f = $('#form-calcular').elements;
  const v = (n) => f[n].value.trim();
  const piezas = { ...borrador.piezas };
  let { ultimo } = borrador;
  if (borrador.seleccionada) {
    piezas[borrador.seleccionada] = leerEditor();
    const sel = piezas[borrador.seleccionada];
    ultimo = { tipo: sel.tipo, col: sel.grupos.at(-1)?.col ?? 0 };
  }
  return {
    ...borrador,
    cliente: Object.fromEntries(Object.keys(borradorVacio().cliente).map((k) => [k, v(`cliente.${k}`)])),
    vehiculo: {
      ...Object.fromEntries(Object.keys(borradorVacio().vehiculo).map((k) => [k, v(`vehiculo.${k}`)])),
      matricula: v('vehiculo.matricula').toUpperCase(),
      bastidor: v('vehiculo.bastidor').toUpperCase(),
    },
    piezas,
    ultimo,
    otras: $$('.reparacion').map((fila) => ({ concepto: $('.r-concepto', fila).value.trim(), precio: $('.r-precio', fila).value })),
    suplementos: {
      urgencia: f['s.urgencia'].checked, desplazamiento: f['s.desplazamiento'].checked,
      desmontaje: v('s.desmontaje'), pintura: v('s.pintura'),
    },
    descuentoPct: v('descuentoPct'),
    notas: v('notas'),
  };
}

function rellenarEditor() {
  const id = borrador.seleccionada;
  $('#editor-pieza').hidden = !id;
  $('#ayuda-coche').textContent = id ? 'Toca otra pieza para pasar a ella.' : 'Toca la pieza dañada.';
  if (!id) return;
  const d = borrador.piezas[id] ?? {
    tipo: borrador.ultimo.tipo, grupos: [{ impactos: '', col: borrador.ultimo.col }],
    orientacion: pieza(id).orientacion, aluminio: false, precio: '',
  };
  const f = $('#form-calcular').elements;
  f['p.tipo'].value = d.tipo;
  $('#grupos-pieza').replaceChildren(...gruposDe(d).map(filaGrupo));
  sincronizarEditor();
  gruposDe(d).forEach((g, i) => { $$('#grupos-pieza .g-col')[i].value = String(g.col ?? 0); });
  f['p.orientacion'].value = d.orientacion;
  f['p.aluminio'].checked = Boolean(d.aluminio);
  f['p.precio'].value = aTexto(d.precio);
  $('#editor-num').textContent = id;
  $('#editor-nombre').textContent = nombrePieza(id);
}

function seleccionarPieza(id) {
  borrador = leerCalculadora();
  // Una pieza que se deja sin datos no cuenta como dañada.
  for (const [k, d] of Object.entries(borrador.piezas)) if (!conDano(d)) delete borrador.piezas[k];
  borrador.seleccionada = id;
  rellenarEditor();
  recalcular();
  if (id) centrarEditor();
}

/** Lleva la ficha de la pieza al centro del hueco libre entre la cabecera y la barra del total. */
function centrarEditor() {
  const ficha = $('#editor-pieza').getBoundingClientRect();
  const arriba = $('.cabecera').getBoundingClientRect().bottom;
  const barra = $('#barra-total');
  const abajo = barra.hidden ? window.innerHeight : barra.getBoundingClientRect().top;
  const hueco = abajo - arriba;
  // Si la ficha no cabe entera, se pega debajo de la cabecera para que se vea su título.
  const margen = Math.max(8, (hueco - ficha.height) / 2);
  const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: window.scrollY + ficha.top - arriba - margen, behavior: suave ? 'smooth' : 'auto' });
}

function rellenarCalculadora(b) {
  const vacio = borradorVacio();
  borrador = {
    ...vacio, ...b,
    cliente: { ...vacio.cliente, ...b.cliente },
    vehiculo: { ...vacio.vehiculo, ...b.vehiculo },
    suplementos: { ...vacio.suplementos, ...b.suplementos },
    ultimo: { ...vacio.ultimo, ...b.ultimo },
    piezas: { ...b.piezas },
  };
  const f = $('#form-calcular').elements;
  for (const k of Object.keys(vacio.cliente)) f[`cliente.${k}`].value = borrador.cliente[k] ?? '';
  for (const k of Object.keys(vacio.vehiculo)) f[`vehiculo.${k}`].value = borrador.vehiculo[k] ?? '';
  f['s.urgencia'].checked = Boolean(borrador.suplementos.urgencia);
  f['s.desplazamiento'].checked = Boolean(borrador.suplementos.desplazamiento);
  f['s.desmontaje'].value = aTexto(borrador.suplementos.desmontaje);
  f['s.pintura'].value = aTexto(borrador.suplementos.pintura);
  f.descuentoPct.value = aTexto(borrador.descuentoPct);
  f.notas.value = borrador.notas ?? '';
  $('#reparaciones').replaceChildren(...borrador.otras.map(filaReparacion));
  rellenarEditor();
  pintarModoEdicion();
  recalcular();
}

/** Precios con los que se calcula: los del presupuesto si se está editando, si no los actuales. */
const tarifasDe = (b) => (b.tarifas?.granizoH ? b.tarifas : estado.tarifas);

/** Aplica la fórmula y suma el IVA. */
function calcularTodo(b) {
  const tarifas = tarifasDe(b);
  const ivaPct = b.ivaPct ?? estado.empresa.ivaPct;
  const piezas = Object.fromEntries(Object.entries(b.piezas).map(([id, d]) => [id, {
    ...d, grupos: gruposDe(d).map((g) => ({ impactos: aNumero(g.impactos), col: g.col })),
    precio: d.precio === '' || d.precio == null ? null : aNumero(d.precio),
  }]));
  const r = calcular({
    piezas,
    otras: b.otras.map((x) => ({ concepto: x.concepto, precio: aNumero(x.precio) })),
    suplementos: {
      urgencia: b.suplementos.urgencia,
      desplazamiento: b.suplementos.desplazamiento,
      desmontaje: aNumero(b.suplementos.desmontaje),
      pintura: aNumero(b.suplementos.pintura),
    },
    descuentoPct: aNumero(b.descuentoPct),
  }, tarifas);
  return { lineas: r.lineas, avisos: r.avisos, porPieza: r.porPieza, ivaPct, tarifas, ...totales(r.lineas, ivaPct) };
}

const lineaHTML = (l) => `
  <li><span class="concepto">${html(l.concepto)}${l.cantidad !== 1 || l.unidad
    ? `<small>${numero(l.cantidad)}${l.unidad ? ' ' + html(l.unidad) : ''} × ${euros(l.precio)}</small>` : ''}</span>
      <span class="importe">${euros(l.importe)}</span></li>`;

/** Piezas con daño → precio, para pintarlas en el coche. */
const preciosDePiezas = (lineas) => Object.fromEntries(
  (lineas ?? []).filter((l) => l.pieza && l.pieza !== 'DES').map((l) => [l.pieza, l.importe]));

function recalcular() {
  sincronizarEditor();
  borrador = leerCalculadora();
  localStorage.setItem(BORRADOR, JSON.stringify(borrador));
  const c = calcularTodo(borrador);
  const tarifas = tarifasDe(borrador);
  const precios = preciosDePiezas(c.lineas);

  // Coche y lista de piezas con daño
  $('#coche').innerHTML = svgCoche({ precios, seleccionada: borrador.seleccionada, nombre: nombrePieza });
  const conDanos = c.lineas.filter((l) => l.pieza && l.pieza !== 'DES');
  $('#piezas-danadas').innerHTML = conDanos.map((l) => `
    <li><button type="button" data-pieza="${l.pieza}"${l.pieza === borrador.seleccionada ? ' aria-current="true"' : ''}>
      <span class="insignia">${html(l.pieza)}</span>
      <span class="pd-texto">${html(nombrePieza(l.pieza))}<small>${l.grupos ? l.grupos.map((g) => `${g.impactos} × ${html(g.diametro)}`).join(' + ') : l.impactos ? `${l.impactos} × ${html(l.diametro)}` : 'Precio a mano'}${l.aluminio ? ', aluminio' : ''}</small></span>
      <span class="pd-precio">${euros(l.importe)}</span>
    </button></li>`).join('');

  // Editor de la pieza tocada
  const id = borrador.seleccionada;
  if (id) {
    const r = c.porPieza[id] ?? { precioTabla: 0, avisos: [] };
    const d = borrador.piezas[id];
    $('#precio-tabla').value = euros(r.precioTabla);
    const filas = $$('#grupos-pieza .grupo');
    filas.forEach((fila, i) => {
      const g = r.grupos?.[i];
      $('.g-precio', fila).value = g?.impactos > 0 && !g.sinPrecio ? euros(g.precio) : '';
      $('.g-quitar', fila).hidden = filas.length === 1;
    });
    $('#explica-precio').textContent = r.fila
      ? `Según tu tabla (fila de ${r.fila}${d.tipo === 'parking' ? ' golpes' : ' impactos'})`
      : 'Según tu tabla';
    $('#avisos-pieza').innerHTML = (r.manual ? [] : r.avisos).map((a) => `<li>${html(a)}</li>`).join('');
    $('#etiqueta-aluminio').textContent = `+${numero(tarifas.aluminioPct)} %`;
  }
  $('#etiqueta-urgencia').textContent = `+${euros(tarifas.urgencia)}`;
  $('#etiqueta-desplazamiento').textContent = `+${euros(tarifas.desplazamiento)}`;

  // Desglose
  const avisos = c.avisos.length ? `<ul class="pendiente">${c.avisos.map((a) => `<li>${html(a)}</li>`).join('')}</ul>` : '';
  $('#desglose').innerHTML = c.lineas.length
    ? `${avisos}<ul class="lineas">${c.lineas.map(lineaHTML).join('')}</ul>
       <dl class="totales">
         <div><dt>Base imponible</dt><dd>${euros(c.base)}</dd></div>
         <div><dt>IVA ${numero(c.ivaPct)} %</dt><dd>${euros(c.iva)}</dd></div>
         <div class="total"><dt>Total</dt><dd>${euros(c.total)}</dd></div>
       </dl>`
    : avisos;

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
  const b = leerCalculadora();
  const c = calcularTodo(b);
  if (!c.lineas.length) { aviso('Toca en el coche la pieza dañada'); return; }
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
      piezas: Object.fromEntries(Object.entries(b.piezas).filter(([, d]) => conDano(d))),
      otras: b.otras,
      suplementos: b.suplementos,
      descuentoPct: b.descuentoPct,
      notas: b.notas,
      fotos: [...estado.fotos],
      lineas: c.lineas,
      ivaPct: c.ivaPct,
      base: c.base, iva: c.iva, total: c.total,
      condiciones: previo?.condiciones ?? condiciones,
      empresa: previo?.empresa ?? datosEmpresa,
      formula: VERSION_FORMULA,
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
  // Presupuestos de versiones anteriores (sin piezas): sus líneas pasan a «Otros conceptos».
  const otras = p.otras ?? p.reparaciones ?? (p.piezas ? [] : (p.lineas ?? []).map((l) => ({ concepto: l.concepto, precio: l.importe })));
  const s = p.suplementos ?? {};
  rellenarCalculadora({
    cliente: p.cliente, vehiculo: p.vehiculo, piezas: p.piezas ?? {}, otras,
    suplementos: { ...s, desplazamiento: s.desplazamiento === true || aNumero(s.desplazamiento) > 0 },
    descuentoPct: p.descuentoPct ?? '', notas: p.notas ?? p.obra ?? '',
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
    !q || normalizar(`${p.numero} ${p.cliente?.nombre} ${p.vehiculo?.modelo} ${p.vehiculo?.matricula} ${p.vehiculo?.bastidor} ${p.vehiculo?.aseguradora} ${fechaLegible(p.fecha)}`).includes(q));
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
  const v = p.vehiculo ?? {};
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
      ${[c.telefono, c.email, c.nif && 'NIF ' + c.nif, c.direccion,
        v.bastidor && 'Bastidor ' + v.bastidor, v.color && 'Color ' + v.color.toLowerCase(),
        v.aseguradora && 'Aseguradora: ' + v.aseguradora,
        v.fechaReparacion && 'Reparación el ' + fechaLegible(v.fechaReparacion)]
        .filter(Boolean).map((d) => `<p class="dato">${html(d)}</p>`).join('')}
    </div>
    ${p.piezas ? `<div class="bloque"><h2>Daños</h2><div class="coche pequeno">${svgCoche({ precios: preciosDePiezas(p.lineas), interactivo: false, nombre: nombrePieza })}</div></div>` : ''}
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

// ── Tablas de precios: en Ajustes solo una lista; cada tabla se abre en su pantalla,
//    en solo lectura, y para cambiarla hay que pulsar «Editar precios».
let tablaPintada = 'granizoH';
let editandoTabla = false;

function pintarListaTablas() {
  $('#lista-tablas').innerHTML = TABLAS.map((x) => {
    const t = estado.tarifas[x.id];
    const que = x.id === 'parking' ? 'golpes' : 'impactos';
    return `<li><a href="#/tabla/${x.id}">
      <span class="lt-titulo">${html(x.titulo)}</span>
      <span class="lt-resumen">De ${t.filas[0]} a ${t.filas.at(-1)} ${que}, de ${html(t.columnas[0])} a ${html(t.columnas.at(-1))}</span>
    </a></li>`;
  }).join('');
}

function pintarTablaPrecios(id = tablaPintada) {
  tablaPintada = id;
  const t = estado.tarifas[id];
  const que = id === 'parking' ? 'golpes' : 'impactos';
  const celda = (precio) => (precio == null || precio === '' ? '<span class="sin-precio">—</span>' : html(aTexto(precio)));
  $('#tabla-titulo').textContent = TABLAS.find((x) => x.id === id).titulo;
  $('#tabla-ayuda').textContent = editandoTabla
    ? 'Toca una casilla para cambiar su precio; se guarda solo. Casilla vacía: sin precio (se pone a mano en el presupuesto). Valen para los presupuestos nuevos.'
    : `Fila: nº de ${que} (si cae entre dos filas, se usa la siguiente). Columna: diámetro. «—»: sin precio, se pone a mano.`;
  $('#tabla-precios').classList.toggle('editando', editandoTabla);
  $('#tabla-precios').innerHTML = `
    <table>
      <thead><tr><th scope="col">${que === 'golpes' ? 'Golpes' : 'Impactos'}</th>${t.columnas.map((c) => `<th scope="col">${html(c)}</th>`).join('')}</tr></thead>
      <tbody>${t.filas.map((n, i) => `
        <tr>
          <th scope="row">${editandoTabla
            ? `<input name="tabla.f.${i}" inputmode="numeric" pattern="[0-9]*" value="${n}" aria-label="Fila ${i + 1}: número de ${que}">`
            : n}</th>
          ${t.precios[i].map((precio, j) => `<td>${editandoTabla
            ? `<input name="tabla.p.${i}.${j}" inputmode="decimal" value="${html(aTexto(precio))}" aria-label="${n} ${que} de ${html(t.columnas[j])}, en euros">`
            : celda(precio)}</td>`).join('')}
        </tr>`).join('')}
      </tbody>
    </table>`;
  $('#boton-editar-tabla').textContent = editandoTabla ? 'Hecho' : 'Editar precios';
  $('#boton-tabla-serie').hidden = !editandoTabla;
}

/** Guarda la tabla que se está editando: fila vacía conserva su número; casilla vacía queda sin precio. */
async function guardarTabla() {
  const campo = (nombre) => $(`#tabla-precios [name="${nombre}"]`);
  if (!campo('tabla.f.0')) return;
  const tabla = estado.tarifas[tablaPintada];
  tabla.filas = tabla.filas.map((n, i) => (campo(`tabla.f.${i}`).value === '' ? n : Math.round(aNumero(campo(`tabla.f.${i}`).value))));
  tabla.precios = tabla.precios.map((fila, i) => fila.map((_p, j) => {
    const v = campo(`tabla.p.${i}.${j}`).value.trim();
    return v === '' ? null : aNumero(v);
  }));
  await db.guardarAjuste('tarifas', estado.tarifas);
  recalcular();
}

let guardarTablaTimer;
function guardarTablaPronto() {
  clearTimeout(guardarTablaTimer);
  guardarTablaTimer = setTimeout(guardarTabla, 400);
}

function rellenarAjustes() {
  const f = $('#form-ajustes').elements;
  for (const k of CAMPOS_EMPRESA) f[k].value = estado.empresa[k] ?? '';
  f.ivaPct.value = aTexto(estado.empresa.ivaPct);
  f.validezDias.value = aTexto(estado.empresa.validezDias);
  for (const t of TARIFAS) f[`tarifa.${t.id}`].value = aTexto(estado.tarifas[t.id]);
  pintarListaTablas();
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
  // Las tarifas de versiones anteriores (sin sus tablas) se ignoran.
  return guardadas?.granizoH ? { ...tarifasPorDefecto(), ...guardadas } : tarifasPorDefecto();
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
  const pestana = { detalle: 'presupuestos', tabla: 'ajustes' }[seccion] ?? seccion;
  for (const a of $$('.pestanas a')) {
    if (a.dataset.vista === pestana) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('#titulo').textContent = $(`#vista-${seccion}`).dataset.titulo;
  document.body.dataset.vista = seccion;
  $('#boton-vaciar').hidden = seccion !== 'calcular';
  $('#boton-volver').hidden = seccion !== 'detalle' && seccion !== 'tabla';
  $('#boton-volver').textContent = seccion === 'tabla' ? 'Ajustes' : 'Presupuestos';
  $('#barra-total').hidden = seccion !== 'calcular';

  if (seccion === 'presupuestos') pintarLista();
  if (seccion === 'detalle') pintarDetalle(decodeURIComponent(id ?? ''));
  if (seccion === 'ajustes') { prepararCopia(); pintarListaTablas(); }
  if (seccion === 'tabla') {
    if (!TABLAS.some((x) => x.id === id)) { location.hash = '#/ajustes'; return; }
    editandoTabla = false;
    pintarTablaPrecios(id);
  }
  window.scrollTo(0, 0);
}

// ════════════════════════════ Teclado ════════════════════════════

/**
 * Mientras se escribe en el móvil, la barra del total y las pestañas se
 * esconden: si no, iOS las sube y quedan pegadas encima del teclado.
 */
function vigilarTeclado() {
  const tactil = matchMedia('(pointer: coarse)');
  const escribe = (el) => el?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, select');
  const actualizar = () => document.body.classList.toggle('con-teclado', tactil.matches && escribe(document.activeElement));
  document.addEventListener('focusin', actualizar);
  // Al pasar de un campo a otro hay un instante sin foco: se espera un poco para no parpadear.
  document.addEventListener('focusout', () => setTimeout(actualizar, 80));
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

  pintarOpcionesFijas();
  pintarCamposTarifas();
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(BORRADOR)); } catch { /* borrador corrupto: se ignora */ }
  // Un borrador de una versión anterior (sin piezas) no sirve: se empieza de cero.
  rellenarCalculadora(guardado?.piezas ? guardado : borradorVacio());
  pintarFotos();
  rellenarAjustes();
  $('#version').textContent = `Versión ${VERSION_APP}, fórmula ${VERSION_FORMULA}`;

  // Calcular
  $('#form-calcular').addEventListener('input', recalcular);
  $('#form-calcular').addEventListener('change', recalcular);
  $('#form-calcular').addEventListener('submit', (e) => e.preventDefault());
  // Coche: tocar una pieza la abre en el editor (también con teclado).
  $('#coche').addEventListener('click', (e) => {
    const g = e.target.closest('[data-pieza]');
    if (g) seleccionarPieza(g.dataset.pieza === borrador.seleccionada ? null : g.dataset.pieza);
  });
  $('#coche').addEventListener('keydown', (e) => {
    const g = e.target.closest('[data-pieza]');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); seleccionarPieza(g.dataset.pieza); }
  });
  $('#piezas-danadas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pieza]');
    if (b) seleccionarPieza(b.dataset.pieza);
  });
  $('#boton-anadir-grupo').addEventListener('click', () => {
    const ultimaCol = $$('#grupos-pieza .g-col').at(-1)?.value ?? 0;
    const fila = filaGrupo({ impactos: '', col: ultimaCol });
    $('#grupos-pieza').append(fila);
    sincronizarEditor();
    $('.g-col', fila).value = String(Math.min(Number(ultimaCol) + 1, $('.g-col', fila).options.length - 1));
    $('.g-impactos', fila).focus();
    recalcular();
  });
  $('#grupos-pieza').addEventListener('click', (e) => {
    const boton = e.target.closest('.g-quitar');
    if (boton) { boton.closest('.grupo').replaceWith(); recalcular(); }
  });
  $('#boton-listo-pieza').addEventListener('click', () => {
    seleccionarPieza(null);
    $('#coche').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('#boton-quitar-pieza').addEventListener('click', () => {
    const id = borrador.seleccionada;
    borrador = leerCalculadora();
    delete borrador.piezas[id];
    borrador.seleccionada = null;
    rellenarEditor();
    recalcular();
  });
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
  hacerDeRogar($('#boton-crear'), () => !borrador.editandoId && !$('#boton-crear').disabled, crearPresupuesto);
  $('#boton-vaciar').addEventListener('click', async () => {
    if (!borrador.editandoId && !confirm('¿Borrar todo lo que has escrito?')) return;
    localStorage.removeItem(BORRADOR);
    await ponerFotos([]);
    rellenarCalculadora(borradorVacio());
  });

  // Presupuestos y detalle
  $('#buscar').addEventListener('input', filtrarLista);
  $('#boton-volver').addEventListener('click', () => {
    location.hash = document.body.dataset.vista === 'tabla' ? '#/ajustes' : '#/presupuestos';
  });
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
  $('#tabla-precios').addEventListener('input', guardarTablaPronto);
  $('#boton-editar-tabla').addEventListener('click', async () => {
    if (editandoTabla) { clearTimeout(guardarTablaTimer); await guardarTabla(); }
    editandoTabla = !editandoTabla;
    pintarTablaPrecios();
  });
  $('#boton-tabla-serie').addEventListener('click', async () => {
    const titulo = TABLAS.find((x) => x.id === tablaPintada).titulo;
    if (!confirm(`¿Volver a la tabla original de «${titulo}»? Se pierden los cambios que hayas hecho en esta tabla.`)) return;
    clearTimeout(guardarTablaTimer);
    estado.tarifas[tablaPintada] = tarifasPorDefecto()[tablaPintada];
    await db.guardarAjuste('tarifas', estado.tarifas);
    pintarTablaPrecios();
    recalcular();
  });
  $('#boton-exportar').addEventListener('click', exportarCopia);
  $('#importar-fichero').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); });

  // Aviso de instalación: solo en iPhone/iPad dentro de Safari, no en la app instalada.
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#aviso-instalar').hidden = instalada || !/iPhone|iPad|iPod/.test(navigator.userAgent);

  vigilarTeclado();
  iniciarSorpresa();
  window.addEventListener('hashchange', ir);
  ir();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar().catch((err) => {
  document.body.insertAdjacentHTML('afterbegin',
    `<p class="aviso">No se pudo arrancar la app: ${html(err.message)}. Cierra y vuelve a abrir.</p>`);
});
