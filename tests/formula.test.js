// Tests de la fórmula PROVISIONAL. Cuando tengamos la fórmula real,
// se sustituyen estos casos por los de un presupuesto suyo hecho a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPOS, TARIFAS, tarifasPorDefecto, calcular } from '../js/formula.js';

const tarifas = { precioGolpe: 2, diametroReferencia: 10, precioKm: 0.5, importeMinimo: 0 };

test('cada campo y cada tarifa tiene id, etiqueta y valor por defecto', () => {
  for (const c of [...CAMPOS, ...TARIFAS]) {
    assert.ok(c.id && c.etiqueta, `falta id o etiqueta en ${JSON.stringify(c)}`);
    assert.ok('defecto' in c, `falta defecto en ${c.id}`);
  }
});

test('tarifasPorDefecto devuelve un objeto id → valor', () => {
  const t = tarifasPorDefecto();
  for (const tarifa of TARIFAS) assert.equal(t[tarifa.id], tarifa.defecto);
});

test('golpes al diámetro de referencia cuestan golpes × precio por golpe', () => {
  const r = calcular({ golpes: 30, diametro: 10, km: 0 }, tarifas);
  assert.equal(r.lineas.length, 1);
  assert.equal(r.lineas[0].importe, 60);
});

test('el precio por golpe escala con el diámetro', () => {
  const r = calcular({ golpes: 10, diametro: 15, km: 0 }, tarifas);
  assert.equal(r.lineas[0].precio, 3);
  assert.equal(r.lineas[0].importe, 30);
});

test('el desplazamiento añade una línea por km', () => {
  const r = calcular({ golpes: 10, diametro: 10, km: 40 }, tarifas);
  assert.equal(r.lineas.length, 2);
  assert.equal(r.lineas[1].importe, 20);
});

test('si no llega al mínimo, añade una línea de ajuste hasta el mínimo', () => {
  const r = calcular({ golpes: 5, diametro: 10, km: 0 }, { ...tarifas, importeMinimo: 50 });
  const suma = r.lineas.reduce((s, l) => s + l.importe, 0);
  assert.equal(suma, 50);
  assert.match(r.lineas.at(-1).concepto, /mínimo/i);
});

test('sin golpes no hay líneas y avisa del dato que falta', () => {
  const r = calcular({ golpes: 0, diametro: 10, km: 0 }, tarifas);
  assert.equal(r.lineas.length, 0);
  assert.ok(r.avisos.length > 0);
});

test('los importes salen redondeados a céntimos', () => {
  const r = calcular({ golpes: 3, diametro: 11.1, km: 0 }, { ...tarifas, precioGolpe: 1.1 });
  const l = r.lineas[0];
  assert.equal(l.importe, Math.round(l.importe * 100) / 100);
});
