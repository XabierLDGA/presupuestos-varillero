# Presupuestos

PWA para calcular el precio de un trabajo, crear el presupuesto en PDF, enviarlo por WhatsApp o correo y guardar el histórico en el propio iPhone. Es una web estática sin backend.

La documentación completa está en [`docs/presupuestos-varillero.html`](https://xabierldga.github.io/presupuestos-varillero/docs/presupuestos-varillero.html).

## Cambiar la fórmula de precio

Todo está en **`js/formula.js`**, y la fórmula que hay ahora es **provisional**.

- `CAMPOS`: los datos que se piden en Calcular. El formulario se genera a partir de aquí.
- `TARIFAS`: los precios unitarios que se editan en Ajustes.
- `calcular(valores, tarifas)`: devuelve las líneas sin IVA. El IVA, los totales y el PDF se calculan aparte.

Al cambiarla, actualiza `tests/formula.test.js` con un caso real y sube `VERSION_FORMULA`.

## Probar en local

```sh
npm test     # tests de la fórmula y los totales
npm start    # http://localhost:8080
```

## Publicar cambios

La app se sirve con GitHub Pages desde la rama `main`. **Cada vez que publiques cambios, sube `VERSION` en `sw.js`**: si no, los iPhone en los que ya está instalada siguen usando la versión que tienen guardada.

## Instalar en el iPhone

1. Abre la dirección en **Safari**.
2. Toca Compartir y luego **Añadir a pantalla de inicio**.
3. Usa siempre la app desde el icono: lo que se guarda en Safari y lo que se guarda en la app instalada son almacenes distintos.

## Datos y copias

Los presupuestos se guardan en IndexedDB, dentro del iPhone. En **Ajustes → Exportar copia** se genera un `.json` con todo el histórico y los ajustes. **Importar copia** lo restaura y no duplica los presupuestos que ya estén.

## Piezas

| Fichero | Qué hace |
|---|---|
| `js/formula.js` | Fórmula de precio (lo único que depende del oficio) |
| `js/presupuesto.js` | Redondeo, IVA, numeración, fechas y formatos |
| `js/app.js` | Pantallas y navegación |
| `js/db.js` | IndexedDB |
| `js/pdf.js` | PDF con jsPDF (`vendor/`) |
| `js/compartir.js` | Menú de compartir del iPhone (Web Share API con ficheros) |
| `js/copia.js` | Exportar e importar la copia |
| `sw.js` | Funcionamiento sin conexión |
