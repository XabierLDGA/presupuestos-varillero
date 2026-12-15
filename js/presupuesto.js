// Utilidades del presupuesto que NO dependen de la fórmula de precio:
// redondeo, IVA, numeración, fechas y formatos.

/** Redondea a céntimos evitando los errores de coma flotante (1.005 → 1.01). */
export function redondear(x) {
  const n = Number(x) || 0;
  const signo = n < 0 ? -1 : 1;
  return (signo * Math.round(Number((Math.abs(n) * 100).toPrecision(12)))) / 100;
}

export function totales(lineas, ivaPct) {
  const base = redondear(lineas.reduce((s, l) => s + (Number(l.importe) || 0), 0));
  const iva = redondear((base * (Number(ivaPct) || 0)) / 100);
  return { base, iva, total: redondear(base + iva) };
}

export function numeroPresupuesto(anio, n) {
  return `${anio}-${String(n).padStart(4, '0')}`;
}

/** Fechas como 'AAAA-MM-DD'. */
export function hoyISO(fecha = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}`;
}

export function sumarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + Number(dias || 0)));
  return f.toISOString().slice(0, 10);
}

export function fechaLegible(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

// useGrouping 'always': en español, sin él, 1402,39 € no lleva punto de miles.
const formatoEuros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

export const euros = (n) => formatoEuros.format(Number(n) || 0);
export const numero = (n) => formatoNumero.format(Number(n) || 0);

export function nombreFichero(numero, cliente) {
  const limpio = String(cliente || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `Presupuesto-${numero}${limpio ? '-' + limpio : ''}.pdf`;
}
