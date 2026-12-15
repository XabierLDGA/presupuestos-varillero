// Tests de la fórmula de PDR con sus tablas (Escuela Varilleros).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tarifasPorDefecto, precioPieza, conceptoPieza, calcular, PIEZAS } from '../js/formula.js';

const t = tarifasPorDefecto();
const columna = (tabla, etiqueta) => t[tabla].columnas.indexOf(etiqueta);

test('las tablas tienen una fila de precios por fila de impactos y una casilla por columna', () => {
  for (const id of ['granizoH', 'granizoV', 'parking']) {
    assert.equal(t[id].precios.length, t[id].filas.length, id);
    for (const fila of t[id].precios) assert.equal(fila.length, t[id].columnas.length, id);
  }
});

test('tarifasPorDefecto devuelve una copia nueva cada vez', () => {
  const a = tarifasPorDefecto();
  a.granizoH.precios[0][0] = 999;
  a.parking.filas.push(7);
  assert.equal(tarifasPorDefecto().granizoH.precios[0][0], 30);
  assert.equal(tarifasPorDefecto().parking.filas.length, 5);
});

test('granizo horizontal: los ejemplos del vídeo cuadran con su tabla', () => {
  const g = (impactos, mm) => precioPieza({ tipo: 'granizo', orientacion: 'horizontal', impactos, col: columna('granizoH', `${mm} mm`) }, t).precio;
  assert.equal(g(1, 10), 30);
  assert.equal(g(130, 10), 260);
  assert.equal(g(130, 50), 1000);
});

test('granizo vertical usa su propia tabla', () => {
  const r = precioPieza({ tipo: 'granizo', orientacion: 'vertical', impactos: 20, col: columna('granizoV', '70 mm') }, t);
  assert.equal(r.precio, 505);
  assert.deepEqual(r.avisos, []);
});

test('si los impactos caen entre dos filas se usa la siguiente', () => {
  // horizontal: filas …10, 13… → 11 impactos de 10 mm = fila 13 = 80 €
  const r = precioPieza({ tipo: 'granizo', orientacion: 'horizontal', impactos: 11, col: 0 }, t);
  assert.equal(r.precio, 80);
  assert.equal(r.fila, 13);
});

test('casilla sin precio en la tabla: 0 € y aviso para ponerlo a mano', () => {
  const r = precioPieza({ tipo: 'granizo', orientacion: 'vertical', impactos: 21, col: columna('granizoV', '70 mm') }, t);
  assert.equal(r.precio, 0);
  assert.equal(r.sinPrecio, true);
  assert.match(r.avisos[0], /a mano/);
});

test('más impactos que la última fila: se usa la última y avisa', () => {
  const r = precioPieza({ tipo: 'granizo', orientacion: 'horizontal', impactos: 500, col: 0 }, t);
  assert.equal(r.precio, 665);
  assert.match(r.avisos[0], /400/);
});

test('golpes de parking: 4 golpes usan la fila de 5 (la tabla no tiene 4)', () => {
  const p = (golpes, cm) => precioPieza({ tipo: 'parking', impactos: golpes, col: columna('parking', cm) }, t);
  assert.equal(p(1, '1-3 cm').precio, 50);
  assert.equal(p(4, '3-5 cm').precio, 260);
  assert.equal(p(3, '20-30 cm').precio, 0);
});

test('aluminio suma su porcentaje al precio de la tabla', () => {
  const r = precioPieza({ tipo: 'granizo', orientacion: 'horizontal', impactos: 1, col: 0, aluminio: true }, { ...t, aluminioPct: 25 });
  assert.equal(r.precio, 37.5);
});

test('concepto de cada pieza', () => {
  assert.equal(conceptoPieza('0', { tipo: 'granizo', impactos: 130, col: 4 }, t), 'Capó: 130 impactos de 50 mm');
  assert.equal(conceptoPieza('6', { tipo: 'parking', impactos: 1, col: 1, aluminio: true }, t), 'Puerta delantera izquierda: 1 golpe de 3-5 cm (aluminio)');
});

test('las 13 piezas de su plantilla: 0 a 10, MD y MI', () => {
  assert.deepEqual(PIEZAS.map((p) => p.id), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'MD', 'MI']);
});

test('calcular: piezas en orden, precio a mano, desmontaje, descuento P.T.P. y suplementos', () => {
  const r = calcular({
    piezas: {
      10: { tipo: 'granizo', orientacion: 'horizontal', impactos: 130, col: 4 },      // 1000
      0: { tipo: 'granizo', orientacion: 'horizontal', impactos: 1, col: 0 },         // 30
      2: { tipo: 'parking', impactos: 2, col: 0, precio: 75 },                         // a mano
      5: { tipo: 'granizo', orientacion: 'vertical', impactos: 0, col: 0 },            // sin daño: no sale
    },
    otras: [{ concepto: 'Pulido', precio: 20 }],
    suplementos: { urgencia: true, desplazamiento: true, desmontaje: 40, pintura: 0 },
    descuentoPct: 10,
  }, t);
  assert.deepEqual(r.lineas.map((l) => [l.concepto, l.importe]), [
    ['Capó: 1 impacto de 10 mm', 30],
    ['Puerta delantera derecha: 2 golpes de 1-3 cm', 75],
    ['Techo: 130 impactos de 50 mm', 1000],
    ['Desmontaje', 40],
    ['Pulido', 20],
    ['Descuento P.T.P. (10 %)', -110.5],
    ['Urgencia', 60],
    ['Desplazamiento', 60],
  ]);
  assert.equal(r.lineas[0].pieza, '0');
  assert.equal(r.lineas[0].diametro, '10 mm');
  assert.equal(r.porPieza['2'].manual, true);
  assert.deepEqual(r.avisos, []);
});

test('sin daños ni líneas avisa de por dónde empezar', () => {
  const r = calcular({}, t);
  assert.deepEqual(r.lineas, []);
  assert.equal(r.avisos.length, 1);
});

test('varios diámetros en una pieza: cada grupo con su fila y se suman', () => {
  // aleta con 2 golpes de 1-3 cm (90 €) y 2 de 3-5 cm (150 €)
  const d = { tipo: 'parking', grupos: [{ impactos: 2, col: 0 }, { impactos: 2, col: 1 }] };
  const r = precioPieza(d, t);
  assert.equal(r.precio, 240);
  assert.deepEqual(r.grupos.map((g) => g.precio), [90, 150]);
  assert.equal(conceptoPieza('1', d, t), 'Aleta delantera derecha: 2 golpes de 1-3 cm y 2 golpes de 3-5 cm');
  const c = calcular({ piezas: { 1: d } }, t);
  assert.equal(c.lineas[0].importe, 240);
  assert.equal(c.lineas[0].impactos, 4);
  assert.equal(c.lineas[0].diametro, 'Varios');
  assert.equal(c.lineas[0].grupos.length, 2);
});

test('una pieza guardada antes de la 0.6 (impactos y col sueltos) sigue valiendo', () => {
  const r = precioPieza({ tipo: 'granizo', orientacion: 'horizontal', impactos: 130, col: 4 }, t);
  assert.equal(r.precio, 1000);
  assert.equal(r.fila, 130);
});
