// Tests de la fórmula de PDR (desabollado sin pintura).
// La tabla de serie es PROVISIONAL: cuando tengamos la suya, se cambian los
// números de estos casos por los de su tabla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tarifasPorDefecto, precioReparacion, conceptoReparacion, calcular, TAMANOS } from '../js/formula.js';

const t = tarifasPorDefecto();

test('la tabla de serie tiene una fila de precios por tramo y una columna por tamaño', () => {
  assert.equal(t.tabla.precios.length, t.tabla.filas.length);
  for (const fila of t.tabla.precios) assert.equal(fila.length, TAMANOS.length);
});

test('tarifasPorDefecto devuelve una copia nueva cada vez', () => {
  const a = tarifasPorDefecto();
  a.tabla.precios[0][0] = 999;
  assert.notEqual(tarifasPorDefecto().tabla.precios[0][0], 999);
});

test('coincide con los ejemplos del vídeo de su app', () => {
  const h = (abolladuras, tamano) => precioReparacion({ abolladuras, tamano, orientacion: 'horizontal' }, t).precio;
  assert.equal(h(1, 10), 30);
  assert.equal(h(130, 10), 260);
  assert.equal(h(130, 50), 1000);
});

test('busca el primer tramo que cubre el número de abolladuras', () => {
  const tabla = { filas: [5, 10], tamanos: [10, 20], precios: [[30, 50], [45, 70]] };
  const p = (abolladuras, tamano) => precioReparacion({ abolladuras, tamano, orientacion: 'horizontal' }, { ...t, tabla }).precio;
  assert.equal(p(5, 10), 30);
  assert.equal(p(6, 10), 45);
  assert.equal(p(10, 20), 70);
});

test('por encima del último tramo usa la última fila y avisa', () => {
  const r = precioReparacion({ abolladuras: 10_000, tamano: 10, orientacion: 'horizontal' }, t);
  assert.equal(r.precio, t.tabla.precios.at(-1)[0]);
  assert.ok(r.avisos.length > 0);
});

test('la pieza vertical aplica el recargo en %', () => {
  const r = precioReparacion({ abolladuras: 1, tamano: 10, orientacion: 'vertical' }, { ...t, recargoVerticalPct: 20 });
  assert.equal(r.precio, 36);
});

test('sin abolladuras no hay precio y avisa', () => {
  const r = precioReparacion({ abolladuras: 0, tamano: 10, orientacion: 'horizontal' }, t);
  assert.equal(r.precio, 0);
  assert.ok(r.avisos.length > 0);
});

test('el concepto lleva pieza, número y tamaño', () => {
  assert.equal(conceptoReparacion({ pieza: 'Capó', abolladuras: 130, tamano: 50 }), 'Capó: 130 abolladuras de 50 mm');
  assert.equal(conceptoReparacion({ pieza: '', abolladuras: 1, tamano: 10 }), 'Reparación: 1 abolladura de 10 mm');
});

test('calcular junta reparaciones y suplementos en líneas', () => {
  const r = calcular({
    reparaciones: [{ concepto: 'Capó', precio: 260 }, { concepto: '', precio: 0 }],
    suplementos: { urgencia: true, desplazamiento: 69, pintura: 0 },
  }, t);
  assert.deepEqual(r.lineas.map((l) => [l.concepto, l.importe]), [['Capó', 260], ['Urgencia', 60], ['Desplazamiento', 69]]);
});

test('sin reparaciones avisa', () => {
  const r = calcular({ reparaciones: [], suplementos: {} }, t);
  assert.equal(r.lineas.length, 0);
  assert.ok(r.avisos.length > 0);
});
