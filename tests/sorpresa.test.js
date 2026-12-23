import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barajar, trayectoria } from '../js/sorpresa.js';

test('la tarjeta sorpresa entra por arriba, no se sale de la pantalla y acaba parada', () => {
  for (const [ancho, alto] of [[375, 667], [430, 932], [844, 390]]) {
    for (const sentido of [1, -1]) {
      const [w, h, x0] = [150, 100, 60];
      const p = trayectoria({ ancho, alto, w, h, x0, sentido });
      assert.deepEqual(p[0], { x: x0, y: -h });
      assert.equal(Math.sign(p[1].x - p[0].x), sentido);
      assert.ok(p.every((q) => q.x >= 0 && q.x <= ancho - w && q.y >= -h && q.y <= alto - h));
      const paso = (i) => Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      assert.ok(paso(p.length - 1) < 0.1 && paso(1) > 5);
    }
  }
});

test('las formas de la sorpresa no se repiten hasta que han salido todas', () => {
  const nombres = ['a', 'b', 'c', 'd'];
  const siguiente = barajar(nombres);
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    assert.deepEqual(nombres.map(() => siguiente()).sort(), nombres);
  }
});
