// Genera el PDF del presupuesto en el propio móvil con jsPDF.
// Es síncrono a propósito: en iOS, navigator.share() tiene que llamarse en el
// mismo gesto del usuario, sin `await` de por medio, o Safari lo bloquea.

import { euros, numero, fechaLegible, nombreFichero } from './presupuesto.js';
import { PIEZAS } from './formula.js';
import { GEOMETRIA, DECORADO, LADOS, LIENZO, trazos } from './coche.js';

const A4 = { ancho: 210, alto: 297 };
const M = 16; // margen
const TINTA = [27, 35, 43];
const SUAVE = [86, 97, 107];
const LINEA = [201, 207, 213];
const ACENTO = [239, 140, 63]; // naranja del logo
const GRIS_PIEZA = [243, 245, 246];
const GRIS_DECORADO = [211, 216, 221];
const CRISTAL = [184, 196, 207];
const ROJO = [179, 38, 30];

/**
 * @param {object} p        presupuesto guardado
 * @param {string} [logo]   dataURL JPEG del logo
 * @param {Function} JsPDF  constructor jsPDF (window.jspdf.jsPDF en el navegador)
 */
export function generarPDF(p, logo, JsPDF) {
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const e = p.empresa ?? {};
  const ancho = A4.ancho - 2 * M;
  let y = M;

  doc.setProperties({ title: `Presupuesto ${p.numero}`, author: e.nombre || '' });

  // ── Cabecera: logo y datos de la empresa a la izquierda, número a la derecha
  let yIzq = y;
  if (logo) {
    try {
      const props = doc.getImageProperties(logo);
      const alto = Math.min(30, (props.height / props.width) * 60);
      const anchoLogo = (props.width / props.height) * alto;
      doc.addImage(logo, 'JPEG', M, yIzq, anchoLogo, alto);
      yIzq += alto + 4;
    } catch { /* logo ilegible: seguimos sin él */ }
  }
  doc.setTextColor(...TINTA).setFont('helvetica', 'bold').setFontSize(12);
  if (e.nombre) { doc.text(e.nombre, M, yIzq + 4); yIzq += 6; }
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...SUAVE);
  for (const l of [e.nif && `NIF ${e.nif}`, ...lineasDe(e.direccion), e.telefono, e.email, e.instagram].filter(Boolean)) {
    doc.text(l, M, yIzq + 4); yIzq += 4.2;
  }

  const xDer = A4.ancho - M;
  doc.setTextColor(...TINTA).setFont('helvetica', 'bold').setFontSize(20);
  doc.text('Presupuesto', xDer, y + 7, { align: 'right' });
  doc.setFontSize(11).text(`Nº ${p.numero}`, xDer, y + 14, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...SUAVE);
  doc.text(`Fecha: ${fechaLegible(p.fecha)}`, xDer, y + 20, { align: 'right' });
  if (p.validoHasta) doc.text(`Válido hasta: ${fechaLegible(p.validoHasta)}`, xDer, y + 24.5, { align: 'right' });

  y = Math.max(yIzq, y + 28) + 4;
  doc.setFillColor(...ACENTO).rect(M, y, ancho, 1.2, 'F');
  y += 8;

  // ── Datos del vehículo (izquierda) y del cliente (derecha), como en su plantilla
  const c = p.cliente ?? {};
  const v = p.vehiculo ?? {};
  const anchoCol = (ancho - 8) / 2;
  const columnaDatos = (x, filas) => {
    let yy = y;
    for (const [etiqueta, valor] of filas) {
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...SUAVE).text(etiqueta, x, yy);
      const texto = doc.setFont('helvetica', 'bold').setFontSize(9.5).splitTextToSize(String(valor), anchoCol - 34);
      doc.setTextColor(...TINTA).text(texto, x + 34, yy);
      yy += Math.max(1, texto.length) * 4.2 + 1.2;
      doc.setDrawColor(...LINEA).setLineWidth(0.2).line(x, yy - 3.4, x + anchoCol, yy - 3.4);
      yy += 1.6;
    }
    return yy;
  };
  const datosVehiculo = [
    ['Matrícula', v.matricula], ['Bastidor', v.bastidor], ['Marca y modelo', v.modelo], ['Color', v.color],
    ['Fecha de reparación', v.fechaReparacion && fechaLegible(v.fechaReparacion)],
  ].filter(([, x]) => x);
  const datosCliente = [
    ['Cliente', c.nombre], ['NIF', c.nif], ['Teléfono', c.telefono], ['Correo', c.email],
    ['Dirección', c.direccion], ['Aseguradora', v.aseguradora],
  ].filter(([, x]) => x);
  y = Math.max(columnaDatos(M, datosVehiculo), columnaDatos(M + anchoCol + 8, datosCliente)) + 4;

  // ── Descripción de la reparación: el coche y la tabla de piezas
  const lineasPieza = new Map((p.lineas ?? []).filter((l) => l.pieza).map((l) => [l.pieza, l]));
  if (lineasPieza.size) {
    if (y > A4.alto - 120) { doc.addPage(); y = M + 6; }
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...TINTA).text('Descripción de la reparación', M, y + 2);
    y += 9;
    const anchoCoche = 56;
    const altoCoche = dibujarCoche(doc, M, y, anchoCoche, new Set(lineasPieza.keys()));

    const xT = M + anchoCoche + 8;
    const colT = { pieza: xT, impactos: xT + 74, diametro: xT + 92, precio: xDer };
    const altoFila = 6.4;
    let yt = y + 3;
    doc.setFont('helvetica', 'bold').setFontSize(8.5).setTextColor(...TINTA);
    doc.text('Pieza', colT.pieza, yt);
    doc.text('Impactos', colT.impactos, yt, { align: 'right' });
    doc.text('Diámetro', colT.diametro, yt, { align: 'right' });
    doc.text('Precio', colT.precio, yt, { align: 'right' });
    yt += 2;
    doc.setDrawColor(...TINTA).setLineWidth(0.4).line(xT, yt, xDer, yt);
    // El desmontaje solo sale si lleva precio.
    const filas = PIEZAS.map((pz) => [pz.id, pz.nombre]);
    if (lineasPieza.has('DES')) filas.push(['DES', 'Desmontaje']);
    for (const [id, nombre] of filas) {
      const l = lineasPieza.get(id);
      yt += altoFila;
      doc.setFont('helvetica', l ? 'bold' : 'normal').setFontSize(8.5).setTextColor(...(l ? TINTA : SUAVE));
      if (id !== 'DES') doc.text(id, colT.pieza, yt - 2);
      doc.text(`${nombre}${l?.aluminio ? ' (alu.)' : ''}`, colT.pieza + 8, yt - 2);
      if (l) {
        doc.setFont('helvetica', 'normal');
        if (l.impactos) doc.text(String(l.impactos), colT.impactos, yt - 2, { align: 'right' });
        if (l.diametro) doc.text(l.diametro, colT.diametro, yt - 2, { align: 'right' });
        doc.setFont('helvetica', 'bold').text(euros(l.importe), colT.precio, yt - 2, { align: 'right' });
        // Varios diámetros en la misma pieza: una subfila por diámetro, con su precio.
        doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...SUAVE);
        for (const g of l.grupos ?? []) {
          yt += altoFila - 1.6;
          doc.text(String(g.impactos), colT.impactos, yt - 2, { align: 'right' });
          doc.text(g.diametro, colT.diametro, yt - 2, { align: 'right' });
          doc.text(euros(g.precio), colT.precio, yt - 2, { align: 'right' });
        }
      }
      doc.setDrawColor(...LINEA).setLineWidth(0.2).line(xT, yt, xDer, yt);
    }
    y = Math.max(y + altoCoche, yt) + 8;
  }

  // ── Tabla de líneas. Si todas son de cantidad 1 (lo normal en PDR: precio por
  //    pieza), solo Concepto e Importe.
  const restantes = (p.lineas ?? []).filter((l) => !l.pieza);
  const conCantidad = restantes.some((l) => l.cantidad !== 1 || l.unidad);
  const anchoConcepto = conCantidad ? ancho * 0.6 - 26 : ancho - 40;
  const col = { concepto: M, cantidad: M + ancho * 0.6, precio: M + ancho * 0.8, importe: xDer };
  const cabeceraTabla = () => {
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...TINTA);
    doc.text('Concepto', col.concepto, y);
    if (conCantidad) {
      doc.text('Cantidad', col.cantidad, y, { align: 'right' });
      doc.text('Precio', col.precio, y, { align: 'right' });
    }
    doc.text('Importe', col.importe, y, { align: 'right' });
    y += 2.5;
    doc.setDrawColor(...TINTA).setLineWidth(0.4).line(M, y, xDer, y);
    y += 5.5;
  };
  if (restantes.length) {
    if (lineasPieza.size) {
      doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...TINTA).text('Otros conceptos', M, y);
      y += 7;
    }
    cabeceraTabla();
  }

  doc.setFont('helvetica', 'normal').setFontSize(9.5);
  for (const l of restantes) {
    const texto = doc.splitTextToSize(l.concepto || '', anchoConcepto);
    const altoFila = texto.length * 4.6 + 2.5;
    if (y + altoFila > A4.alto - 40) { doc.addPage(); y = M + 6; cabeceraTabla(); doc.setFont('helvetica', 'normal').setFontSize(9.5); }
    doc.setTextColor(...TINTA).text(texto, col.concepto, y);
    if (conCantidad) {
      doc.text(`${numero(l.cantidad)}${l.unidad ? ' ' + l.unidad : ''}`, col.cantidad, y, { align: 'right' });
      doc.text(euros(l.precio), col.precio, y, { align: 'right' });
    }
    doc.text(euros(l.importe), col.importe, y, { align: 'right' });
    y += altoFila;
    doc.setDrawColor(...LINEA).setLineWidth(0.2).line(M, y - 3, xDer, y - 3);
  }

  // ── Totales
  if (y > A4.alto - 60) { doc.addPage(); y = M + 6; }
  y += 3;
  const xEtiqueta = M + ancho * 0.6;
  const filaTotal = (etiqueta, valor, fuerte) => {
    doc.setFont('helvetica', fuerte ? 'bold' : 'normal').setFontSize(fuerte ? 12 : 10).setTextColor(...TINTA);
    doc.text(etiqueta, xEtiqueta, y);
    doc.text(valor, xDer, y, { align: 'right' });
    y += fuerte ? 8 : 6;
  };
  filaTotal(lineasPieza.size ? 'Subtotal' : 'Base imponible', euros(p.base));
  filaTotal(`IVA (${numero(p.ivaPct)} %)`, euros(p.iva));
  doc.setDrawColor(...TINTA).setLineWidth(0.4).line(xEtiqueta, y - 3, xDer, y - 3);
  y += 2;
  filaTotal('Total', euros(p.total), true);

  // ── Notas del presupuesto y condiciones generales
  const notas = p.notas ?? p.obra;
  if (notas) {
    y += 6;
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...TINTA);
    for (const l of doc.splitTextToSize(notas, ancho)) {
      if (y > A4.alto - 16) { doc.addPage(); y = M + 6; }
      doc.text(l, M, y); y += 5;
    }
  }
  if (p.condiciones) {
    y += 6;
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...SUAVE);
    for (const l of doc.splitTextToSize(p.condiciones, ancho)) {
      if (y > A4.alto - 16) { doc.addPage(); y = M + 6; }
      doc.text(l, M, y); y += 4.2;
    }
  }

  // ── Fotos del daño: en páginas aparte, dos por fila
  if (p.fotos?.length) {
    doc.addPage();
    y = M;
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...TINTA).text('Fotos del daño', M, y + 5);
    y += 12;
    const hueco = 6;
    const anchoFoto = (ancho - hueco) / 2;
    const altoMax = 75;
    let colFoto = 0;
    let altoFila = 0;
    for (const foto of p.fotos) {
      let props;
      try { props = doc.getImageProperties(foto); } catch { continue; }
      let w = anchoFoto;
      let h = (props.height / props.width) * w;
      if (h > altoMax) { h = altoMax; w = (props.width / props.height) * h; }
      if (colFoto === 0 && y + h > A4.alto - 16) { doc.addPage(); y = M; }
      doc.addImage(foto, 'JPEG', M + colFoto * (anchoFoto + hueco), y, w, h);
      altoFila = Math.max(altoFila, h);
      colFoto++;
      if (colFoto === 2) { y += altoFila + hueco; colFoto = 0; altoFila = 0; }
    }
  }

  // ── Pie con número de página
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(...SUAVE);
    doc.text(`Presupuesto ${p.numero}${paginas > 1 ? `, página ${i} de ${paginas}` : ''}`, A4.ancho / 2, A4.alto - 8, { align: 'center' });
  }
  return doc;
}

/** El PDF como File, listo para navigator.share. */
export function pdfComoFichero(p, logo, JsPDF) {
  const blob = generarPDF(p, logo, JsPDF).output('blob');
  const nombre = [p.vehiculo?.matricula, p.cliente?.nombre].filter(Boolean).join(' ');
  return new File([blob], nombreFichero(p.numero, nombre), { type: 'application/pdf' });
}

/** El coche de coche.js dibujado con jsPDF (vectorial). Devuelve el alto en mm. */
function dibujarCoche(doc, x0, y0, ancho, danadas) {
  const k = ancho / LIENZO.ancho;
  const trazar = (d, estilo) => {
    let inicio;
    let previo;
    const segmentos = [];
    for (const { c, p } of trazos(d)) {
      if (c === 'M') { inicio = p; previo = p; } else if (c === 'L') {
        segmentos.push([(p[0] - previo[0]) * k, (p[1] - previo[1]) * k]);
        previo = p;
      } else if (c === 'C') {
        // jsPDF: los puntos de control de la curva van relativos al inicio del tramo.
        segmentos.push(p.map((v, i) => (v - previo[i % 2]) * k));
        previo = p.slice(4);
      }
    }
    doc.lines(segmentos, x0 + inicio[0] * k, y0 + inicio[1] * k, [1, 1], estilo, true);
  };
  for (const d of DECORADO) {
    doc.setFillColor(...(d.tipo === 'cristal' ? CRISTAL : d.tipo === 'rueda' ? SUAVE : GRIS_DECORADO));
    trazar(d.d, 'F');
  }
  for (const g of GEOMETRIA) {
    const danada = danadas.has(g.id);
    doc.setFillColor(...(danada ? ACENTO : GRIS_PIEZA)).setDrawColor(...(danada ? TINTA : [142, 151, 159])).setLineWidth(danada ? 0.35 : 0.25);
    trazar(g.d, 'FD');
    doc.setFont('helvetica', 'bold').setFontSize(g.estrecha ? 7 : 9).setTextColor(...TINTA);
    if (g.estrecha) {
      // Montantes: texto girado a lo largo de la pieza, centrado a mano (jsPDF gira desde el punto de inicio).
      const ancho = doc.getTextWidth(g.id);
      doc.text(g.id, x0 + g.lx * k + 0.85, y0 + g.ly * k + ancho / 2, { angle: 90 });
    } else {
      doc.text(g.id, x0 + g.lx * k, y0 + g.ly * k, { align: 'center', baseline: 'middle' });
    }
  }
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...ROJO);
  for (const l of LADOS) doc.text(l.texto, x0 + l.x * k, y0 + l.y * k, { align: 'center', baseline: 'middle' });
  return LIENZO.alto * k;
}

const lineasDe = (texto) => String(texto || '').split('\n').map((s) => s.trim()).filter(Boolean);
