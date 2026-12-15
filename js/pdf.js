// Genera el PDF del presupuesto en el propio móvil con jsPDF.
// Es síncrono a propósito: en iOS, navigator.share() tiene que llamarse en el
// mismo gesto del usuario, sin `await` de por medio, o Safari lo bloquea.

import { euros, numero, fechaLegible, nombreFichero } from './presupuesto.js';

const A4 = { ancho: 210, alto: 297 };
const M = 16; // margen
const TINTA = [27, 35, 43];
const SUAVE = [86, 97, 107];
const LINEA = [201, 207, 213];
const ACENTO = [245, 184, 0];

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

  // ── Cliente (izquierda) y vehículo (derecha)
  const c = p.cliente ?? {};
  const v = p.vehiculo ?? {};
  const yBloque = y;
  const datosCliente = [c.nif && `NIF ${c.nif}`, ...lineasDe(c.direccion), c.telefono, c.email].filter(Boolean);
  if (c.nombre || datosCliente.length) {
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...SUAVE).text('Cliente', M, y);
    y += 5;
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...TINTA);
    if (c.nombre) { doc.text(c.nombre, M, y); y += 5; }
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...SUAVE);
    for (const l of datosCliente) { doc.text(l, M, y); y += 4.2; }
    y += 4;
  }
  if (v.modelo || v.matricula) {
    const xVeh = M + ancho * 0.55;
    let yv = yBloque;
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...SUAVE).text('Vehículo', xVeh, yv);
    yv += 5;
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...TINTA);
    if (v.modelo) { doc.text(v.modelo, xVeh, yv); yv += 5; }
    if (v.matricula) { doc.setFont('helvetica', 'normal').setFontSize(10).text(`Matrícula ${v.matricula}`, xVeh, yv); yv += 5; }
    y = Math.max(y, yv + 4);
  }

  // ── Tabla de líneas. Si todas son de cantidad 1 (lo normal en PDR: precio por
  //    pieza), solo Concepto e Importe.
  const conCantidad = (p.lineas ?? []).some((l) => l.cantidad !== 1 || l.unidad);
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
  cabeceraTabla();

  doc.setFont('helvetica', 'normal').setFontSize(9.5);
  for (const l of p.lineas ?? []) {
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
  filaTotal('Base imponible', euros(p.base));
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

const lineasDe = (texto) => String(texto || '').split('\n').map((s) => s.trim()).filter(Boolean);
