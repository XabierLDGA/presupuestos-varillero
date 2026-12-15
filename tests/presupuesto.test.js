import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redondear, totales, numeroPresupuesto, sumarDias, nombreFichero, euros } from '../js/presupuesto.js';

test('redondear deja dos decimales sin errores de coma flotante', () => {
  assert.equal(redondear(1.005), 1.01);
  assert.equal(redondear(0.1 + 0.2), 0.3);
  assert.equal(redondear(2.675), 2.68);
});

test('totales suma la base y aplica el IVA', () => {
  const lineas = [{ importe: 100 }, { importe: 23.45 }];
  assert.deepEqual(totales(lineas, 21), { base: 123.45, iva: 25.92, total: 149.37 });
});

test('totales con IVA 0', () => {
  assert.deepEqual(totales([{ importe: 10 }], 0), { base: 10, iva: 0, total: 10 });
});

test('totales sin líneas da cero', () => {
  assert.deepEqual(totales([], 21), { base: 0, iva: 0, total: 0 });
});

test('el número de presupuesto lleva el año y cuatro cifras', () => {
  assert.equal(numeroPresupuesto(2026, 7), '2026-0007');
  assert.equal(numeroPresupuesto(2027, 1234), '2027-1234');
});

test('sumarDias calcula la fecha de validez', () => {
  assert.equal(sumarDias('2026-12-15', 30), '2027-01-14');
});

test('el nombre del fichero no lleva caracteres raros', () => {
  assert.equal(nombreFichero('2026-0007', 'Construcciones Ñúñez, S.L.'),
    'Presupuesto-2026-0007-Construcciones-Nunez-S-L.pdf');
  assert.equal(nombreFichero('2026-0007', ''), 'Presupuesto-2026-0007.pdf');
});

test('los euros llevan punto de miles también con cuatro cifras', () => {
  assert.equal(euros(1402.39).replace(/\s/g, ' '), '1.402,39 €');
  assert.equal(euros(30).replace(/\s/g, ' '), '30,00 €');
});
