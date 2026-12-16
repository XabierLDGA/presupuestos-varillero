// 🥚 Easter egg: al abrir la app, entre 10 s y 1 min al azar, baja por la
// pantalla, muy despacio, una tarjeta opaca que ocupa toda la pantalla. Mientras
// pasa no deja tocar la app. Después espera 30 s fijos y otra vez entre 10 s y
// 1 min al azar (entre 40 s y 1 min 30 s desde que acaba una). Nunca sale en el PDF.
//
// Para poner una imagen en vez del texto: deja la imagen en assets/ y pon su
// ruta en IMAGEN (por ejemplo 'assets/sorpresa.jpg'); añádela también a sw.js.

export const TEXTO = 'No olvides que Xabi es un crack';
export const IMAGEN = '';

const MINIMO_MS = 10_000;
const MAXIMO_MS = 60_000;
const PAUSA_MS = 30_000;          // fija, tras cada pasada
const DURACION_MS = 10_000;

function mostrar() {
  return new Promise((listo) => {
    const capa = document.createElement('div');
    capa.className = 'sorpresa';
    capa.setAttribute('aria-hidden', 'true');
    capa.innerHTML = `<div class="sorpresa-tarjeta">${IMAGEN ? `<img src="${IMAGEN}" alt="">` : `<p>${TEXTO}</p>`}</div>`;
    // Mientras pasa, la capa se traga los toques y el desplazamiento.
    for (const ev of ['touchstart', 'touchmove', 'wheel']) capa.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.body.append(capa);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const tarjeta = capa.firstElementChild;
    const animacion = tarjeta.animate(
      [{ transform: 'translateY(-100%)' }, { transform: 'translateY(100%)' }],
      { duration: DURACION_MS, easing: 'linear', fill: 'forwards' },
    );
    animacion.finished.then(() => { capa.remove(); listo(); });
  });
}

function programar(pausa = 0) {
  const espera = pausa + MINIMO_MS + Math.random() * (MAXIMO_MS - MINIMO_MS);
  setTimeout(async () => {
    // Con la app en segundo plano no se ve: se deja para la próxima.
    if (document.hidden) { programar(); return; }
    await mostrar();
    programar(PAUSA_MS);
  }, espera);
}

export function iniciarSorpresa() {
  // ?sorpresa en la dirección la lanza al momento (para probarla).
  if (new URLSearchParams(location.search).has('sorpresa')) mostrar().then(() => programar(PAUSA_MS));
  else programar();
}
