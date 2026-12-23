// 🥚 Easter egg: al abrir la app, entre 15 s y 2 min al azar, sale una tarjeta de
// una de doce formas, sin repetir ninguna hasta que hayan salido todas. Diez
// están en sorpresa-formas.js; las dos primeras, aquí:
//  · baja: ocupa toda la pantalla y baja muy despacio. Mientras pasa no deja
//    tocar la app.
//  · rebota: pequeña, rebota por los bordes, se va frenando hasta pararse y sale
//    de un salto hacia arriba. Los toques pasan a la app.
// Cuando acaba, espera 30 s fijos y vuelve a contar entre 15 s y 2 min al azar.
// Nunca sale en el PDF.
//
// Para poner una imagen en vez del texto (solo en «baja» y «rebota»): deja la imagen en assets/ y pon su
// ruta en IMAGEN (por ejemplo 'assets/sorpresa.jpg'); añádela también a sw.js.

import { FORMAS_NUEVAS, FRASE, INTRO, TAPAN } from './sorpresa-formas.js';

export const TEXTO = `${INTRO} ${FRASE}`;
export const IMAGEN = '';

const MINIMO_MS = 15_000;
const MAXIMO_MS = 120_000;
const PAUSA_MS = 30_000;          // fija, tras cada pasada
const BAJADA_MS = 10_000;
const REBOTE_MS = 8_000;          // rebotando y frenando
const SALTO_MS = 900;             // coge impulso y sale por arriba
const RECORRIDO = 5;              // altos de pantalla que recorre rebotando

/** Lleva una posición que avanza sin fin a un vaivén entre 0 y max (rebote en los bordes). */
function rebotar(u, max) {
  if (max <= 0) return 0;
  const r = u % (2 * max);
  return r <= max ? r : 2 * max - r;
}

/**
 * Posiciones de la tarjeta, repartidas por igual en el tiempo: entra por arriba,
 * rebota en los cuatro bordes y frena hasta quedarse quieta.
 * @param {{ancho:number, alto:number, w:number, h:number, x0:number, sentido:1|-1}} d
 */
export function trayectoria({ ancho, alto, w, h, x0, sentido }, pasos = 480) {
  const maxX = Math.max(0, ancho - w);
  const maxY = Math.max(0, alto - h);
  const inicioX = sentido > 0 ? x0 : 2 * maxX - x0;   // hacia la izquierda: la vuelta del vaivén
  return Array.from({ length: pasos + 1 }, (_, i) => {
    const avance = (1 - (1 - i / pasos) ** 2) * RECORRIDO * alto;
    const y = avance - h;
    return { x: rebotar(inicioX + avance * 0.6, maxX), y: y < 0 ? y : rebotar(y, maxY) };
  });
}

function crearCapa(forma) {
  const capa = document.createElement('div');
  capa.className = `sorpresa sorpresa-${forma}`;
  capa.setAttribute('aria-hidden', 'true');
  if (forma in FORMAS_NUEVAS) {
    if (TAPAN.includes(forma)) taparToques(capa); else capa.style.pointerEvents = 'none';
  } else capa.innerHTML = `<div class="sorpresa-tarjeta">${IMAGEN ? `<img src="${IMAGEN}" alt="">` : `<p>${TEXTO}</p>`}</div>`;
  document.body.append(capa);
  return capa;
}

/** Mientras pasa, la capa se traga los toques y el desplazamiento. */
function taparToques(capa) {
  capa.style.touchAction = 'none';
  for (const ev of ['touchstart', 'touchmove', 'wheel']) capa.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

async function bajar(capa) {
  taparToques(capa);
  await capa.firstElementChild.animate(
    [{ transform: 'translateY(-100%)' }, { transform: 'translateY(100%)' }],
    { duration: BAJADA_MS, easing: 'linear', fill: 'forwards' },
  ).finished;
}

async function rebotarYSaltar(capa) {
  const tarjeta = capa.firstElementChild;
  const w = tarjeta.offsetWidth;
  const h = tarjeta.offsetHeight;
  const puntos = trayectoria({
    ancho: capa.clientWidth, alto: capa.clientHeight, w, h,
    x0: Math.random() * Math.max(0, capa.clientWidth - w), sentido: Math.random() < 0.5 ? 1 : -1,
  });
  const { x, y } = puntos.at(-1);
  const en = (dy, escala = '1, 1') => `translate(${x}px, ${y + dy}px) scale(${escala})`;
  await tarjeta.animate(
    puntos.map((p) => ({ transform: `translate(${p.x}px, ${p.y}px)` })),
    { duration: REBOTE_MS, fill: 'forwards' },
  ).finished;
  // Se agacha para coger impulso y sale disparada por arriba.
  await tarjeta.animate([
    { transform: en(0), easing: 'ease-out' },
    { transform: en(0, '1.12, 0.78'), offset: 0.4, easing: 'cubic-bezier(.5, 0, .9, .6)' },
    { transform: en(-y - h * 1.5, '0.92, 1.12') },
  ], { duration: SALTO_MS, fill: 'forwards' }).finished;
}

const FORMAS = { baja: bajar, rebota: rebotarYSaltar, ...FORMAS_NUEVAS };

/** Reparte los nombres como una baraja: al azar, sin repetir hasta acabarla. */
export function barajar(nombres) {
  let mazo = [];
  return () => {
    if (!mazo.length) mazo = [...nombres];
    return mazo.splice(Math.floor(Math.random() * mazo.length), 1)[0];
  };
}
const siguiente = barajar(Object.keys(FORMAS));

async function mostrar(forma = siguiente()) {
  const capa = crearCapa(forma);
  try {
    await FORMAS[forma](capa);
  } finally {
    capa.remove();
  }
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

// ── El botón que se hace de rogar ──
// «Crear presupuesto» siempre pregunta antes quién es un crack: el primer toque
// pregunta, el segundo da la respuesta y el tercero crea el presupuesto. Si se
// deja a medias, en unos segundos vuelve a su texto y el siguiente toque ya crea.
const PREGUNTA = '¿Quién es un crack?';
const RESPUESTA = 'Correcto, Xabi';
const VUELTA_MS = 8_000;

/** @param {() => boolean} puede  false cuando no toca bromear (editando o sin nada que crear) */
export function hacerDeRogar(boton, puede, accion) {
  let yaPregunto = false;
  let texto = '';
  let vuelta;
  const poner = (nuevo, pasos, duration) => {
    boton.textContent = nuevo;
    boton.animate(pasos.map((transform) => ({ transform })), { duration, easing: 'ease-out' });
    // Si entretanto se ha cambiado el texto (al ponerse a editar), no se toca.
    vuelta = setTimeout(() => { if (boton.textContent === nuevo) boton.textContent = texto; }, VUELTA_MS);
  };

  boton.addEventListener('click', () => {
    clearTimeout(vuelta);
    if (boton.textContent === PREGUNTA) {
      poner(RESPUESTA, ['scale(.9)', 'scale(1.1)', 'none'], 300);
    } else if (puede() && !yaPregunto) {
      yaPregunto = true;
      texto = boton.textContent;
      poner(PREGUNTA, ['none', 'translateX(-7px)', 'translateX(6px)', 'translateX(-4px)', 'translateX(2px)', 'none'], 380);
    } else {
      if (boton.textContent === RESPUESTA) boton.textContent = texto;
      yaPregunto = false;
      accion();
    }
  });
}

export function iniciarSorpresa() {
  // ?sorpresa en la dirección la lanza al momento (para probarla); con
  // ?sorpresa=cristal (o cualquier otro nombre de FORMAS) se elige la forma.
  const prueba = new URLSearchParams(location.search).get('sorpresa');
  // «boton» no es una tarjeta: es el enlace para probar hacerDeRogar.
  if (prueba !== null && prueba !== 'boton') mostrar(Object.hasOwn(FORMAS, prueba) ? prueba : undefined).then(() => programar(PAUSA_MS));
  else programar();
}
