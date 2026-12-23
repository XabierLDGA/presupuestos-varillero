// Diez formas más de la tarjeta sorpresa (ver sorpresa.js). Cada una es una
// función que recibe la capa vacía, la llena, hace su número y termina; la capa
// la quita sorpresa.js. Las que están en TAPAN ocupan la pantalla y no dejan
// tocar la app mientras duran; en las demás los toques pasan.

export const INTRO = 'No olvides que';
export const FRASE = 'Xabi es un crack';
const LINEAS = ['No olvides', 'que Xabi', 'es un', 'crack'];

const NARANJA = '#EF8C3F';
const GRAFITO = '#1B232B';
const LETRA = '-apple-system, system-ui, "Segoe UI", sans-serif';

const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });
const azar = (a, b) => a + Math.random() * (b - a);
/** Avance de 0 a 1 entre dos momentos. */
export const tramo = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const frenar = (p) => 1 - (1 - p) ** 3;
const anima = (el, pasos, duration, mas = {}) => el.animate(pasos, { duration, fill: 'both', ...mas }).finished;

/** Muelle: va de 0 a 1 pasándose y volviendo. t en segundos. */
export const muelle = (t, freno = 0.42, ritmo = 13) => {
  const w = ritmo * Math.sqrt(1 - freno * freno);
  return 1 - Math.exp(-freno * ritmo * t) * (Math.cos(w * t) + ((freno * ritmo) / w) * Math.sin(w * t));
};
/** Anima con una función del tiempo (en segundos) en vez de con curvas fijas. */
const animaCon = (el, ms, estilo, mas) => {
  const n = Math.ceil(ms / 25);
  return anima(el, Array.from({ length: n + 1 }, (_, i) => estilo(((i / n) * ms) / 1000)), ms, mas);
};

function crearLienzo(W, H) {
  const c = document.createElement('canvas');
  const escala = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(W * escala);
  c.height = Math.round(H * escala);
  c.style.cssText = `position:absolute;inset:0;width:${W}px;height:${H}px`;
  const ctx = c.getContext('2d');
  ctx.scale(escala, escala);
  return ctx;
}

/** Llama a pintar(ms) en cada fotograma hasta que pase la duración. */
const bucle = (duracion, pintar) => new Promise((listo, fallo) => {
  let inicio;
  const paso = (ahora) => {
    inicio ??= ahora;
    const t = Math.min(duracion, ahora - inicio);
    try { pintar(t); } catch (e) { fallo(e); return; }
    if (t < duracion) requestAnimationFrame(paso); else listo();
  };
  requestAnimationFrame(paso);
});

/** Escribe la frase centrada, en cuatro líneas, tan grande como quepa. */
function escribir(ctx, W, H, color, fuente = `900 {} ${LETRA}`) {
  const cuerpo = Math.min(W * 0.175, H * 0.19, 120);
  ctx.font = fuente.replace('{}', `${cuerpo}px`);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  LINEAS.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + (i - 1.5) * cuerpo * 1.08));
  return cuerpo;
}

// ── cristal: la pantalla se raja y los trozos se vuelven naranjas ──
async function cristal(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const ctx = crearLienzo(W, H);
  capa.append(ctx.canvas);
  const tarjeta = crearLienzo(W, H);
  const fondo = tarjeta.createLinearGradient(0, 0, W, H);
  fondo.addColorStop(0, '#F9A864'); fondo.addColorStop(0.5, NARANJA); fondo.addColorStop(1, '#D8752A');
  tarjeta.fillStyle = fondo;
  tarjeta.fillRect(0, 0, W, H);
  escribir(tarjeta, W, H, GRAFITO);

  const cx = W * 0.56;
  const cy = H * 0.4;
  const RAYOS = 15;
  const lejos = Math.hypot(W, H);
  const radios = [0, 0.035, 0.09, 0.17, 0.29, 0.48, 1].map((r) => r * lejos);
  const angulos = Array.from({ length: RAYOS }, (_, i) => ((i + azar(-0.32, 0.32)) / RAYOS) * Math.PI * 2);
  const punto = radios.map((r, i) => angulos.map((a) => {
    const borde = i === 0 || i === radios.length - 1;
    const [rr, aa] = borde ? [r, a] : [r * azar(0.72, 1.25), a + azar(-0.07, 0.07)];
    return [cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr];
  }));
  const trozos = [];
  for (let i = 0; i < radios.length - 1; i++) {
    for (let j = 0; j < RAYOS; j++) {
      const k = (j + 1) % RAYOS;
      const p = i === 0 ? [punto[0][0], punto[1][j], punto[1][k]] : [punto[i][j], punto[i + 1][j], punto[i + 1][k], punto[i][k]];
      const x = p.reduce((q, v) => q + v[0], 0) / p.length;
      const y = p.reduce((q, v) => q + v[1], 0) / p.length;
      const trazo = new Path2D();
      p.forEach(([a, b], n) => (n ? trazo.lineTo(a - x, b - y) : trazo.moveTo(a - x, b - y)));
      trazo.closePath();
      trozos.push({
        x, y, trazo, anillo: i, luz: azar(-0.13, 0.2), giro: azar(-2.2, 2.2), voltea: azar(1.5, 5), vx: (x - cx) * 0.35 + azar(-50, 50),
        sale: i * 95 + azar(0, 260), entra: i * 130 + azar(0, 190),
      });
    }
  }
  // Polvo de cristal en el golpe y grietas finas, dibujados una sola vez.
  const fino = crearLienzo(W, H);
  fino.strokeStyle = '#fff';
  for (let i = 0; i < 260; i++) {
    const a = azar(0, 7);
    const r = lejos * 0.075 * Math.random() ** 1.6;
    const l = azar(2, 9);
    fino.lineWidth = azar(0.4, 1.5); fino.globalAlpha = azar(0.3, 0.95);
    fino.beginPath(); fino.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    fino.lineTo(cx + Math.cos(a + azar(-0.4, 0.4)) * (r + l), cy + Math.sin(a + azar(-0.4, 0.4)) * (r + l)); fino.stroke();
  }
  for (let i = 0; i < 46; i++) {
    let a = azar(0, 7);
    let [x, y] = [cx + Math.cos(a) * azar(20, lejos * 0.4), cy + Math.sin(a) * azar(20, lejos * 0.4)];
    fino.lineWidth = 0.7; fino.globalAlpha = 0.6;
    fino.beginPath(); fino.moveTo(x, y);
    for (let n = 0; n < 4; n++) { a += azar(-0.5, 0.5); x += Math.cos(a) * azar(6, 22); y += Math.sin(a) * azar(6, 22); fino.lineTo(x, y); }
    fino.stroke();
  }
  const esquirlas = Array.from({ length: 110 }, (_, i) => {
    const a = azar(0, 7);
    const v = azar(80, 620);
    return { t: i < 50 ? 0 : azar(5450, 6000), x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 180, l: azar(2, 8), g: azar(-12, 12) };
  });

  await bucle(7400, (t) => {
    ctx.clearRect(0, 0, W, H);
    const golpe = (1 - tramo(t, 0, 420)) ** 2 + 0.6 * (t > 5450 ? (1 - tramo(t, 5450, 5750)) ** 2 : 0);
    capa.style.transform = golpe > 0 ? `translate(${Math.sin(t / 13) * 12 * golpe}px, ${Math.cos(t / 10) * 9 * golpe}px)` : '';
    const alcance = tramo(t, 0, 260) ** 0.6 * lejos;
    ctx.save();
    if (alcance < lejos) { ctx.beginPath(); ctx.arc(cx, cy, alcance, 0, 7); ctx.clip(); }
    for (const z of trozos) {
      const cara = tramo(t, 1050 + z.entra, 1500 + z.entra);
      const cae = Math.max(0, t - 5450 - z.sale) / 1000;
      const y = z.y + 1900 * cae * cae - 60 * cae;
      if (y > H + lejos * 0.5) continue;
      ctx.save();
      ctx.translate(z.x + z.vx * cae, y);
      ctx.rotate(z.giro * cae);
      // Medio giro sobre sí mismo: por delante cristal, por detrás naranja.
      ctx.scale(Math.max(0.03, Math.abs(Math.cos(cara * Math.PI)) * Math.abs(Math.cos(z.voltea * cae))), 1);
      if (cara > 0.5) {
        ctx.save();
        ctx.clip(z.trazo);
        ctx.drawImage(tarjeta.canvas, -z.x, -z.y, W, H);
        ctx.restore();
      }
      const brillo = z.luz + (cara > 0 && cara < 1 ? Math.sin(cara * Math.PI) * 0.5 : 0) + Math.sin(z.voltea * cae * 2) * 0.3;
      ctx.fillStyle = brillo > 0 ? `rgb(255 255 255 / ${Math.min(0.75, brillo)})` : `rgb(27 35 43 / ${-brillo * (cara > 0.5 ? 1 : 0.7)})`;
      ctx.fill(z.trazo);
      ctx.translate(0.8, 1); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgb(27 35 43 / .42)'; ctx.stroke(z.trazo);
      ctx.translate(-0.8, -1); ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgb(255 255 255 / .92)'; ctx.stroke(z.trazo);
      ctx.restore();
    }
    ctx.globalAlpha = 1 - tramo(t, 5450, 5600);
    ctx.drawImage(fino.canvas, 0, 0, W, H);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgb(27 35 43 / .4)'; ctx.lineWidth = 0.6;
    for (const e of esquirlas) {
      const q = (t - e.t) / 1000;
      if (q < 0 || q > 1.5) continue;
      ctx.save();
      ctx.translate(e.x + e.vx * q, e.y + e.vy * q + 900 * q * q);
      ctx.rotate(e.g * q);
      ctx.beginPath(); ctx.moveTo(-e.l, 0); ctx.lineTo(e.l * 0.6, -e.l * 0.5); ctx.lineTo(e.l, e.l * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  });
}

// ── granizo: caen piedras hexagonales sobre la chapa y las abolladuras escriben la frase ──
async function granizo(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const chapa = crearLienzo(W, H);
  const cielo = crearLienzo(W, H);
  capa.append(chapa.canvas, cielo.canvas);
  // Capó pintado: degradado, reflejo del cielo y dos nervios.
  const pinta = (x0, y0, x1, y1, ...paradas) => {
    const g = chapa.createLinearGradient(x0, y0, x1, y1);
    paradas.forEach(([p, c]) => g.addColorStop(p, c));
    chapa.fillStyle = g;
  };
  pinta(0, 0, W * 0.4, H, [0, '#FFC08A'], [0.22, '#F59A50'], [0.6, NARANJA], [1, '#B9591A']);
  chapa.fillRect(0, 0, W, H);
  pinta(0, 0, 0, H * 0.36, [0, 'rgb(255 255 255 / .5)'], [1, 'rgb(255 255 255 / 0)']);
  chapa.beginPath(); chapa.moveTo(0, 0); chapa.lineTo(W, 0); chapa.lineTo(W, H * 0.14); chapa.quadraticCurveTo(W * 0.5, H * 0.34, 0, H * 0.2); chapa.fill();
  for (const s of [-1, 1]) {
    for (const [d, color] of [[0, 'rgb(110 48 8 / .4)'], [2.5, 'rgb(255 232 208 / .65)']]) {
      chapa.strokeStyle = color; chapa.lineWidth = 2;
      chapa.beginPath(); chapa.moveTo(W / 2 + s * W * 0.3 + d, 0); chapa.quadraticCurveTo(W / 2 + s * W * 0.5 + d, H * 0.5, W / 2 + s * W * 0.43 + d, H); chapa.stroke();
    }
  }

  // Se escribe aparte y se mira dónde hay letra: ahí va cada abolladura.
  const muestra = document.createElement('canvas');
  muestra.width = W; muestra.height = H;
  const m = muestra.getContext('2d', { willReadFrequently: true });
  const cuerpo = escribir(m, W, H, '#000');
  const { data } = m.getImageData(0, 0, W, H);
  const paso = cuerpo / 11;
  const piedras = [];
  for (let y = paso / 2; y < H; y += paso) {
    for (let x = paso / 2; x < W; x += paso) {
      if (data[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 120) {
        piedras.push({
          x: x + azar(-0.5, 0.5), y: y + azar(-0.5, 0.5), r: paso * azar(0.56, 0.68), t: 550 + 3500 * Math.sqrt(Math.random()),
          dx: azar(-70, 20), giro: azar(0, 6), gira: azar(-6, 6), sx: azar(-130, 130), sy: azar(-420, -190),
        });
      }
    }
  }
  // La piedra de hielo y la abolladura se dibujan una vez y luego se estampan.
  const hielo = crearLienzo(64, 64);
  const v = (k, r) => [32 + Math.cos((k * Math.PI) / 3) * r, 32 + Math.sin((k * Math.PI) / 3) * r];
  ['#B4C9D8', '#8FAABD', '#A9C1D1', '#DCE8F0', '#FFFFFF', '#E6F0F6'].forEach((c, k) => {
    hielo.fillStyle = c; hielo.beginPath();
    [v(k, 30), v(k + 1, 30), v(k + 1, 17), v(k, 17)].forEach((p) => hielo.lineTo(...p));
    hielo.closePath(); hielo.fill();
  });
  const nucleo = hielo.createRadialGradient(27, 25, 1, 32, 32, 18);
  nucleo.addColorStop(0, '#fff'); nucleo.addColorStop(1, '#C6D8E4');
  hielo.fillStyle = nucleo; hielo.beginPath();
  for (let k = 0; k < 6; k++) hielo.lineTo(...v(k, 17.5));
  hielo.fill();
  const bollo = crearLienzo(48, 48);
  const hondo = bollo.createLinearGradient(12, 6, 34, 44);
  hondo.addColorStop(0, '#2E1303'); hondo.addColorStop(0.55, '#6E330C'); hondo.addColorStop(1, '#C4631F');
  bollo.fillStyle = 'rgb(255 226 198 / .8)'; bollo.beginPath(); bollo.arc(25.5, 26, 21, 0, 7); bollo.fill();
  bollo.fillStyle = hondo; bollo.beginPath(); bollo.arc(24, 24, 21, 0, 7); bollo.fill();

  anima(capa, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], 500, { easing: 'cubic-bezier(.2,.8,.3,1)' });
  const CAIDA = 330;
  const BOTE = 900;
  const estampar = (x, y, r, giro, alfa = 1) => {
    cielo.globalAlpha = alfa;
    cielo.translate(x, y); cielo.rotate(giro);
    cielo.drawImage(hielo.canvas, -r, -r, r * 2, r * 2);
    cielo.rotate(-giro); cielo.translate(-x, -y);
  };
  let sacudida = 0;
  await bucle(6700, (t) => {
    cielo.clearRect(0, 0, W, H);
    sacudida *= 0.86;
    for (const b of piedras) {
      if (t < b.t - CAIDA || t > b.t + BOTE) continue;
      const giro = b.giro + (b.gira * (t - b.t)) / 400;
      if (t < b.t) {
        const q = 1 - tramo(t, b.t - CAIDA, b.t);
        // Sombra que se acerca a la piedra y estela de la caída.
        cielo.globalAlpha = 0.22 * (1 - q); cielo.fillStyle = '#4A1E02';
        cielo.beginPath(); cielo.ellipse(b.x + 26 * q, b.y + 34 * q, b.r * (1.2 + q), b.r * (0.9 + q), 0, 0, 7); cielo.fill();
        const r = b.r * (1.5 + q * 2.4);
        for (const [cola, alfa] of [[0.1, 0.15], [0.05, 0.3], [0, 1]]) estampar(b.x + b.dx * (q + cola), b.y - H * 0.8 * (q + cola), r, giro, alfa);
      } else {
        if (!b.dado) {
          b.dado = true; sacudida = Math.min(2.6, sacudida + 0.7);
          chapa.drawImage(bollo.canvas, b.x - b.r * 1.14, b.y - b.r * 1.14, b.r * 2.28, b.r * 2.28);
        }
        const q = (t - b.t) / 1000;
        const p = tramo(t, b.t, b.t + BOTE);
        estampar(b.x + b.sx * q, b.y + b.sy * q + 1150 * q * q, b.r * (1.5 + Math.sin(p * 3) * 0.7), giro * 2, 1 - p ** 4);
      }
    }
    cielo.globalAlpha = 1;
    chapa.canvas.style.transform = sacudida > 0.1 ? `translate(${azar(-sacudida, sacudida)}px, ${azar(-sacudida, sacudida)}px) scale(1.012)` : 'scale(1.012)';
  });
  await anima(capa, [{ transform: 'none' }, { transform: 'translateY(100%)' }], 600, { easing: 'cubic-bezier(.6,0,.9,.5)' });
}

// ── varilla: la frase está hundida en la chapa y la varilla la va sacando ──
async function varilla(capa) {
  const letras = (s) => s.split(' ').map((p) => `<span class="sx-palabra">${[...p].map((l) => `<i>${l}</i>`).join('')}</span>`).join(' ');
  const gancho = 'M5 7 Q7 33 36 33 H575';
  capa.innerHTML = `<div class="sx-chapa"><div class="sx-lampara"></div><p>${letras(`${INTRO} ${FRASE}`)}</p><div class="sx-destello"></div></div>
    <svg class="sx-varilla" width="760" height="64" viewBox="0 0 760 64"><defs>
      <linearGradient id="sxAcero" x1="0" y1="26" x2="0" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6D7A85"/><stop offset=".3" stop-color="#fff"/><stop offset=".6" stop-color="#AEBAC4"/><stop offset="1" stop-color="#47525C"/></linearGradient>
      <linearGradient id="sxMango" x1="0" y1="16" x2="0" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFC08A"/><stop offset=".35" stop-color="${NARANJA}"/><stop offset="1" stop-color="#94480F"/></linearGradient></defs>
      <path d="${gancho}" transform="translate(5 9)" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="9" stroke-linecap="round"/>
      <path d="${gancho}" fill="none" stroke="#3A444D" stroke-width="10" stroke-linecap="round"/><path d="${gancho}" fill="none" stroke="url(#sxAcero)" stroke-width="8" stroke-linecap="round"/>
      <rect x="560" y="22" width="22" height="22" rx="4" fill="#2A333B"/><rect x="578" y="16" width="176" height="34" rx="15" fill="url(#sxMango)"/><path d="M604 18v30M620 18v30M636 18v30M652 18v30" stroke="#94480F" stroke-width="3" stroke-opacity=".55"/></svg>`;
  const [chapa, barra] = capa.children;
  const { clientWidth: W, clientHeight: H } = capa;
  await animaCon(chapa, 650, (t) => ({ transform: `translateX(${-100 * (1 - Math.min(1, muelle(t, 0.9, 9)))}%)` }));
  await esperar(350);
  // La punta recorre las letras de una vez, haciendo palanca en cada una.
  const LETRA_MS = 105;
  const sitios = [...chapa.querySelectorAll('i')].map((el) => { const r = el.getBoundingClientRect(); return { el, x: r.left + r.width / 2, y: r.top + r.height * 0.66 }; });
  const pasos = [{ x: W + 40, y: H * 0.62, a: 30 }];
  for (const p of sitios) pasos.push({ x: p.x, y: p.y + 7, a: 27 }, { x: p.x, y: p.y - 3, a: 21 });
  const ms = 500 + sitios.length * LETRA_MS;
  const momento = (i) => (i === 0 ? 0 : (500 + ((i - 1) / 2) * LETRA_MS) / ms);
  const recorrido = anima(barra, pasos.map((p, i) => ({ transform: `translate(${p.x}px, ${p.y}px) rotate(${p.a}deg)`, offset: Math.min(1, momento(i)), easing: 'ease-in-out' })), ms);
  sitios.forEach(({ el }, i) => setTimeout(() => {
    el.className = 'sx-sacada';
    animaCon(el, 600, (t) => ({ transform: `scale(${1 + 0.42 * (1 - muelle(t, 0.3, 24))})` }));
  }, 500 + (i + 0.45) * LETRA_MS));
  await recorrido;
  const fin = pasos.at(-1);
  await anima(barra, [{ transform: `translate(${fin.x}px, ${fin.y}px) rotate(21deg)` }, { transform: `translate(${W + 60}px, ${H * 0.9}px) rotate(34deg)` }], 550, { easing: 'cubic-bezier(.5,0,.8,.5)' });
  anima(capa.querySelector('.sx-destello'), [{ transform: 'translateX(-120%) skewX(-18deg)' }, { transform: 'translateX(260%) skewX(-18deg)' }], 1000, { easing: 'ease-in-out' });
  await esperar(2300);
  await anima(chapa, [{ transform: 'none' }, { transform: 'translateX(100%)' }], 550, { easing: 'cubic-bezier(.6,0,.9,.5)' });
}

// ── grua: una grúa trae el cartel a remolque, frena, y se lo lleva ──
async function grua(capa) {
  const rueda = (x, r = 15) => `<g transform="translate(${x} 104)"><circle r="${r}" fill="#0E1317"/><circle r="${r - 2}" fill="none" stroke="#2C363F" stroke-width="1.5"/><g class="sx-rueda"><circle r="${r * 0.6}" fill="url(#sxLlanta)"/>${[0, 72, 144, 216, 288].map((a) => `<path d="M0 -2V${-r * 0.54}" stroke="#4A555F" stroke-width="2.6" stroke-linecap="round" transform="rotate(${a})"/>`).join('')}<circle r="2.4" fill="#2C363F"/></g></g>`;
  capa.innerHTML = `<svg width="0" height="0"><defs>
      <radialGradient id="sxLlanta"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#BCC7D0"/><stop offset="1" stop-color="#77848F"/></radialGradient>
      <linearGradient id="sxPintura" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFBE85"/><stop offset=".3" stop-color="#F3954A"/><stop offset=".75" stop-color="#E07B2C"/><stop offset="1" stop-color="#A8541A"/></linearGradient>
      <linearGradient id="sxLuna" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5D7689"/><stop offset=".45" stop-color="#DCEBF3"/><stop offset=".55" stop-color="#7E98AA"/><stop offset="1" stop-color="#2C3C49"/></linearGradient>
      <linearGradient id="sxHaz"><stop offset="0" stop-color="#FFF1B8" stop-opacity=".85"/><stop offset="1" stop-color="#FFF1B8" stop-opacity="0"/></linearGradient></defs></svg>
    <div class="sx-convoy"><div class="sx-suelo"></div>
    <div class="sx-remolque"><div class="sx-cartel"><p>${INTRO}<b>${FRASE}</b></p></div><svg width="212" height="34" viewBox="0 86 212 34"><path d="M4 88H212" stroke="#1B232B" stroke-width="6"/><path d="M30 92h66l-8 8H38Z" fill="#2C363F"/>${rueda(46, 13)}${rueda(78, 13)}</svg></div>
    <svg class="sx-grua" width="178" height="120" viewBox="0 0 178 120">
      <g class="sx-carroceria"><path d="M0 88H34" stroke="#1B232B" stroke-width="6"/>
        <path d="M46 80 L10 24" stroke="#2C363F" stroke-width="9" stroke-linecap="round"/><path d="M46 80 L10 24" stroke="#7D8A95" stroke-width="3.5" stroke-linecap="round"/><path d="M62 80 L30 53" stroke="#4A555F" stroke-width="5" stroke-linecap="round"/><circle cx="10" cy="24" r="5" fill="#C9D2D9"/><path d="M10 26V80q0 6 5 6" fill="none" stroke="#1B232B" stroke-width="1.8"/>
        <path d="M24 80H92V97H28q-4 0-4-4Z" fill="url(#sxPintura)"/><path d="M24 87H92" stroke="#fff" stroke-width="3" stroke-opacity=".85"/><path d="M80 80V38" stroke="#7D8A95" stroke-width="5" stroke-linecap="round"/>
        <path d="M88 97V33q0-9 9-9h27q7 0 11 6l14 23 17 5q8 3 8 11v28Z" fill="url(#sxPintura)"/><path d="M118 31h6q4 0 6 4l11 18H118Z" fill="url(#sxLuna)"/><path d="M95 33q0-3 3-3h14v23H95Z" fill="url(#sxLuna)"/>
        <path d="M115 29V94M92 59H172" stroke="#8D4413" stroke-width="1.2" stroke-opacity=".7"/><path d="M101 64h8" stroke="#5D2B09" stroke-width="2.4" stroke-linecap="round"/><path d="M139 46v10h6V48Z" fill="#1B232B"/>
        <path d="M164 66h9v9h-7q-3 0-3-4Z" fill="#FFF7D8" stroke="#8D4413" stroke-width="1"/><rect x="154" y="90" width="23" height="9" rx="3" fill="#2C363F"/><path d="M88 97h66" stroke="#2C363F" stroke-width="5"/>
        <rect x="98" y="15" width="22" height="9" rx="4" fill="#FF9D00"/><rect class="sx-giro" x="98" y="15" width="22" height="9" rx="4" fill="#FFF0A8"/><circle class="sx-giro" cx="109" cy="18" r="20" fill="#FFC23A" fill-opacity=".35"/></g>
      ${rueda(54)}${rueda(146)}</svg>
      <svg class="sx-haz" width="120" height="60" viewBox="0 0 120 60"><path d="M0 22L120 0V60L0 30Z" fill="url(#sxHaz)"/></svg></div>`;
  const convoy = capa.querySelector('.sx-convoy');
  const remolque = capa.querySelector('.sx-remolque');
  const cabina = capa.querySelector('.sx-carroceria');
  const { clientWidth: W } = capa;
  const w = convoy.offsetWidth;
  const k = Math.min(1.25, (W - 8) / w);
  const parada = (W - w * k) / 2;
  const ruedas = [...capa.querySelectorAll('.sx-rueda')];
  // Posición y ruedas salen de la misma función: no patinan nunca.
  const mover = (ms, x) => {
    ruedas.forEach((r) => animaCon(r, ms, (t) => ({ transform: `rotate(${(x(t) - x(0)) / k / 15}rad)` })));
    return animaCon(convoy, ms, (t) => ({ transform: `translateX(${x(t)}px) scale(${k})` }));
  };
  const humo = (n, cada, fuerza) => {
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const h = document.createElement('div');
        h.className = 'sx-humo';
        const c = convoy.getBoundingClientRect();
        h.style.left = `${c.left + 292 * k}px`; h.style.top = `${c.bottom - 88 * k}px`;
        capa.append(h);
        anima(h, [{ transform: 'scale(.2)', opacity: 0.7 }, { transform: `translate(${-azar(20, 60) * fuerza}px, ${-azar(30, 70)}px) scale(${azar(1, 1.8) * fuerza})`, opacity: 0 }], azar(700, 1100), { easing: 'ease-out' }).then(() => h.remove());
      }, i * cada);
    }
  };
  humo(9, 170, 1);
  const LLEGA = 1.9;
  await mover(LLEGA * 1000, (t) => parada - (W + 40) * (1 - Math.min(1, t / LLEGA)) ** 2.4);
  // Frenazo: el morro se hunde y el cartel empuja por detrás.
  const vaiven = (t, a, w1 = 13) => a * Math.exp(-4 * t) * Math.sin(w1 * t);
  animaCon(cabina, 1300, (t) => ({ transform: `rotate(${vaiven(t, 3.4)}deg)` }));
  animaCon(remolque, 1500, (t) => ({ transform: `rotate(${vaiven(t, 4.5, 11)}deg)` }));
  await esperar(1500);
  animaCon(cabina, 1700, (t) => ({ transform: `translateY(${Math.sin(t * 62) * 0.5}px)` }));
  humo(6, 260, 0.7);
  await esperar(1700);
  humo(12, 60, 1.5);
  animaCon(cabina, 1100, (t) => ({ transform: `rotate(${-4 * Math.min(1, t * 6)}deg)` }));
  animaCon(remolque, 1100, (t) => ({ transform: `rotate(${-8 * Math.sin(Math.min(1, t * 2.2) * 2.2)}deg)` }));
  await mover(1150, (t) => parada + (W + 80) * (t / 1.15) ** 2.6);
}

// ── vaho: un dedo lo escribe en el cristal empañado y pasa el limpiaparabrisas ──
async function vaho(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const ctx = crearLienzo(W, H);
  capa.append(ctx.canvas);
  const mancha = (c, x, y, r, color, ...paradas) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    paradas.forEach(([p, a]) => g.addColorStop(p, `rgb(${color} / ${a})`));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // Calle de noche desenfocada, detrás del cristal.
  const noche = crearLienzo(W, H);
  const cieloNoche = noche.createLinearGradient(0, 0, 0, H);
  cieloNoche.addColorStop(0, '#0C1420'); cieloNoche.addColorStop(1, '#1C2433');
  noche.fillStyle = cieloNoche; noche.fillRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) {
    mancha(noche, azar(0, W), azar(0, H), azar(16, 48), ['239 140 63', '255 214 140', '120 160 210', '214 60 50'][i % 4], [0, 0.16], [0.82, 0.18], [0.93, 0.3], [1, 0]);
  }
  // Vaho con nubes, viñeta y gotitas con su brillo.
  const niebla = crearLienzo(W, H);
  const base = niebla.createLinearGradient(0, 0, W * 0.3, H);
  base.addColorStop(0, '#C9D5DC'); base.addColorStop(1, '#9FB0BC');
  niebla.fillStyle = base; niebla.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) mancha(niebla, azar(0, W), azar(0, H), azar(50, 190), i % 2 ? '255 255 255' : '120 140 156', [0, 0.13], [1, 0]);
  const gotita = (c, x, y, r) => {
    c.fillStyle = 'rgb(60 78 92 / .5)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = 'rgb(255 255 255 / .9)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.38, 0, 7); c.fill();
  };
  for (let i = 0; i < 650; i++) gotita(niebla, azar(0, W), azar(0, H), 0.5 + 1.9 * Math.random() ** 3);

  const dedo = crearLienzo(W, H);
  const cuerpo = Math.min(W * 0.185, H * 0.19, 120);
  dedo.font = `700 ${cuerpo}px "Bradley Hand", "Noteworthy", "Segoe Print", "Comic Sans MS", cursive`;
  dedo.textBaseline = 'middle'; dedo.lineJoin = dedo.lineCap = 'round';
  const renglones = LINEAS.map((l, i) => {
    const ancho = dedo.measureText(l).width;
    return { l, ancho, x: (W - ancho) / 2, y: H / 2 + (i - 1.5) * cuerpo * 1.2 };
  });
  const RENGLON = 720;
  const gotas = renglones.flatMap((r, i) => [0.12, 0.46, 0.83].map((q) => ({
    x: r.x + r.ancho * (q + azar(-0.07, 0.07)), y: r.y + cuerpo * 0.22, largo: azar(40, 190), r: azar(1.8, 3.4), t: 700 + (i + 1) * RENGLON + azar(100, 1300), fase: azar(0, 6),
  })));
  const cae = (g, t) => { const q = tramo(t, g.t, g.t + 2600); return g.largo * (q + 0.055 * Math.sin(q * 19 + g.fase) * (1 - q)); };   // a tirones
  const largo = Math.hypot(W / 2, H) * 1.06;
  const pie = H + 20;

  await bucle(7300, (t) => {
    dedo.clearRect(0, 0, W, H);
    renglones.forEach((r, i) => {
      const p = tramo(t, 700 + i * RENGLON, 640 + (i + 1) * RENGLON);
      if (!p) return;
      dedo.save();
      dedo.beginPath();
      // Borde redondo: el corte es la yema del dedo, no una cuchilla.
      const punta = r.x - cuerpo * 0.2 + (r.ancho + cuerpo * 0.4) * p;
      dedo.rect(r.x - cuerpo * 0.3, r.y - cuerpo, punta - r.x + cuerpo * 0.3, cuerpo * 2);
      dedo.arc(punta, r.y, cuerpo * 0.3, 0, 7);
      dedo.clip();
      dedo.globalAlpha = 0.3; dedo.lineWidth = cuerpo * 0.17; dedo.strokeText(r.l, r.x, r.y);
      dedo.globalAlpha = 1; dedo.lineWidth = cuerpo * 0.06; dedo.strokeText(r.l, r.x, r.y); dedo.fillText(r.l, r.x, r.y);
      dedo.restore();
    });
    for (const g of gotas) {
      if (t < g.t) continue;
      dedo.lineWidth = g.r * 1.5;
      dedo.beginPath(); dedo.moveTo(g.x, g.y);
      const l = cae(g, t);
      for (let y = 0; y <= l; y += 6) dedo.lineTo(g.x + Math.sin(y / 17 + g.fase) * 1.4, g.y + y);
      dedo.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = frenar(tramo(t, 0, 650));
    // La niebla sin lo escrito, y por los huecos se ve la noche.
    ctx.drawImage(niebla.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(dedo.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(noche.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    for (const g of gotas) if (t > g.t) { const l = cae(g, t); gotita(ctx, g.x + Math.sin(l / 17 + g.fase) * 1.4, g.y + l, g.r * 1.5); }
    ctx.globalAlpha = 1;
    if (t > 6000) {
      const p = tramo(t, 6000, 6950);
      const a = -Math.PI - 0.1 + (Math.PI + 0.2) * p * p * (3 - 2 * p);
      const en = (r, d = 0) => [W / 2 + Math.cos(a + d) * r, pie + Math.sin(a + d) * r];
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.moveTo(W / 2, pie); ctx.arc(W / 2, pie, largo * 1.2, -Math.PI - 0.2, a); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // Película de agua que queda detrás de la goma y se seca.
      ctx.lineWidth = 1.4;
      for (let i = 1; i < 16; i++) {
        ctx.strokeStyle = `rgb(120 145 162 / ${0.34 * Math.sin(p * Math.PI) * ((i * 7) % 5) / 4})`;
        ctx.beginPath(); ctx.arc(W / 2, pie, largo * (0.25 + i * 0.049), Math.max(-Math.PI - 0.2, a - 0.32), a); ctx.stroke();
      }
      ctx.lineCap = 'round';
      const raya = (r0, r1, grueso, color, d = 0) => { ctx.lineWidth = grueso; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(...en(r0, d)); ctx.lineTo(...en(r1, d)); ctx.stroke(); };
      raya(largo * 0.24, largo, 15, 'rgb(0 0 0 / .18)', 0.02);
      raya(largo * 0.24, largo, 9, '#0E1317');
      raya(largo * 0.26, largo * 0.98, 2, '#7D8A95', 0.004);
      raya(0, largo * 0.62, 13, '#1B232B', 0.012); raya(0, largo * 0.6, 3, '#6D7A85', 0.016);
      raya(largo * 0.56, largo * 0.68, 17, '#1B232B', 0.004);
    }
  });
}

// ── ticket: se imprime una cuenta a tirones, le cae el sello y la arrancan ──
async function ticket(capa) {
  const fila = (a, b) => `<div><span>${a}</span><span>${b}</span></div>`;
  const ahora = new Date();
  const barras = Array.from({ length: 46 }, () => `<i style="width:${1 + Math.floor(Math.random() * 3)}px;margin-right:${1 + Math.floor(Math.random() * 3)}px"></i>`).join('');
  capa.innerHTML = `<div class="sx-salida"><div class="sx-ticket"><div class="sx-papel">
      <small>${ahora.toLocaleDateString('es-ES')} ${ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</small>
      <p>${INTRO}</p>${fila('Buena gente', '100 %')}${fila('Arte', 'de sobra')}${fila('Modestia', 'agotada')}${fila('Tonterías', 'incluidas')}
      <strong>${FRASE}</strong><div class="sx-barras">${barras}</div><em>Comprobado</em></div></div></div><div class="sx-ranura"></div>`;
  const [salida, ranura] = capa.children;
  const hoja = capa.querySelector('.sx-ticket');
  const sello = capa.querySelector('em');
  const arriba = document.querySelector('.cabecera').getBoundingClientRect().bottom;
  ranura.style.top = `${arriba - 4}px`;
  salida.style.top = `${arriba + 8}px`;
  const alto = hoja.offsetHeight;
  const k = Math.min(1, (capa.clientHeight - arriba - 24) / alto);
  const en = (y, giro = 0, x = 0) => ({ transform: `translate(${x}px, ${y}px) rotate(${giro}deg) scale(${k})` });
  sello.style.opacity = 0;
  await anima(ranura, [{ transform: 'translate(-50%, -30px)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], 260, { easing: 'ease-out' });
  // Línea a línea, con parones como una impresora de verdad.
  const RENGLONES = 30;
  const tiempos = [0];
  for (let i = 1; i <= RENGLONES; i++) tiempos.push(tiempos.at(-1) + 38 + (i % 6 ? azar(0, 14) : azar(90, 190)));
  const total = tiempos.at(-1);
  const pasos = tiempos.map((t, i) => ({ ...en(-alto * k * (1 - i / RENGLONES), i % 2 ? 0.12 : -0.12), offset: t / total, easing: 'cubic-bezier(0,.9,.2,1)' }));
  animaCon(ranura, total, () => ({ transform: `translate(calc(-50% + ${azar(-0.7, 0.7)}px), ${azar(-0.5, 0.5)}px)` }));
  await anima(hoja, pasos, total);
  animaCon(hoja, 1000, (t) => en(0, 1.6 * Math.exp(-3 * t) * Math.sin(9 * t)));
  await esperar(550);
  sello.style.opacity = 1;
  await anima(sello, [{ transform: 'rotate(-24deg) scale(3.4)', opacity: 0 }, { transform: 'rotate(-13deg) scale(.94)', opacity: 0.88 }], 190, { easing: 'cubic-bezier(.6,0,1,.6)' });
  anima(sello, [{ transform: 'rotate(-13deg) scale(.94)', opacity: 0.88 }, { transform: 'rotate(-13deg) scale(1)', opacity: 0.88 }], 140);
  await animaCon(hoja, 700, (t) => en(9 * Math.exp(-7 * t) * Math.cos(26 * t), 1.1 * Math.exp(-5 * t) * Math.sin(22 * t)));
  await esperar(2700);
  // Tirón, se suelta y cae planeando de lado a lado.
  await anima(hoja, [en(0), { ...en(10, -3.5), offset: 0.55 }, en(16, -5)], 240, { easing: 'ease-in' });
  salida.style.overflow = 'visible';
  anima(ranura, [{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, -30px)', opacity: 0 }], 300, { delay: 250 });
  const cae = capa.clientHeight + 60;
  await animaCon(hoja, 1350, (t) => {
    const p = t / 1.35;
    return en(16 + cae * p ** 1.9, -5 + 21 * Math.sin(p * 6.2) * Math.min(1, p * 2), 75 * Math.sin(p * 5.4));
  });
}

// ── faros: un coche en la oscuridad enciende las luces y alumbra la frase ──
async function faros(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const ctx = crearLienzo(W, H);
  capa.append(ctx.canvas);
  const letrero = crearLienzo(W, H);
  escribir(letrero, W, H * 0.63, '#FFB873');
  const haz = crearLienzo(W, H);
  const u = Math.min(W * 0.29, H * 0.19, 140);   // del centro del coche a cada faro
  const y0 = H * 0.84;
  const lados = [-1, 1];

  // Un haz calculado píxel a píxel: mismo color y solo cambia lo opaco, sin bandas.
  const R = H * 1.3;
  const luz = document.createElement('canvas');
  luz.width = luz.height = 256;
  const trama = luz.getContext('2d');
  const px = trama.createImageData(256, 256);
  for (let k = 0; k < 65536; k++) {
    const x = ((k % 256) / 255 - 0.5) * 1.6;
    const y = 1 - Math.floor(k / 256) / 255;
    const borde = 1 - tramo(Math.abs(Math.atan2(x, y)), 0.14, 0.52);
    const alfa = borde * borde * (3 - 2 * borde) * Math.max(0, 1 - 0.75 * Math.hypot(x, y));
    px.data.set([255, 224, 172, alfa * 255 + Math.random()], k * 4);
  }
  trama.putImageData(px, 0, 0);

  // El coche, de frente, dibujado una vez.
  const coche = crearLienzo(W, H);
  coche.translate(W / 2, y0); coche.scale(u / 100, u / 100);
  const forma = (relleno, ...p) => { coche.fillStyle = relleno; coche.beginPath(); coche.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) coche.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); coche.closePath(); coche.fill(); };
  const grad = (ya, yb, ...c) => { const g = coche.createLinearGradient(0, ya, 0, yb); c.forEach((x, i) => g.addColorStop(i / (c.length - 1), x)); return g; };
  forma('rgb(0 0 0 / .65)', -150, 74, 0, 56, 150, 74, 0, 104, -150, 74);
  for (const s of lados) { coche.fillStyle = '#05080C'; coche.beginPath(); coche.roundRect(s * 118 - 18, 34, 36, 48, 9); coche.fill(); }
  forma(grad(-128, -40, '#2C3A49', '#121A24'), -98, -42, -82, -112, -58, -122, 0, -134, 58, -122, 82, -112, 98, -42, 0, -50, -98, -42);
  forma(grad(-112, -44, '#0A1018', '#2B3D50'), -84, -44, -72, -100, -54, -110, 0, -120, 54, -110, 72, -100, 84, -44, 0, -52, -84, -44);
  forma('rgb(160 195 225 / .13)', -60, -46, -50, -100, -38, -112, -22, -114, -10, -115, -24, -80, -28, -48, -44, -47, -60, -46);
  for (const s of lados) forma('#18222D', s * 94, -52, s * 122, -66, s * 126, -50, s * 124, -38, s * 96, -40);
  forma(grad(-46, 62, '#46596D', '#1F2B38', '#0C1219'), -136, 20, -138, -26, -100, -42, 0, -58, 100, -42, 138, -26, 136, 20, 142, 58, 122, 62, 0, 70, -122, 62, -142, 58, -136, 20);
  coche.strokeStyle = 'rgb(180 208 232 / .28)'; coche.lineWidth = 1.4;
  for (const s of lados) { coche.beginPath(); coche.moveTo(s * 58, -46); coche.quadraticCurveTo(s * 50, -20, s * 46, -8); coche.stroke(); }
  coche.beginPath(); coche.moveTo(-130, 18); coche.quadraticCurveTo(-66, 26, -52, 20); coche.moveTo(130, 18); coche.quadraticCurveTo(66, 26, 52, 20); coche.stroke();
  forma('#04070A', -56, -6, 0, -12, 56, -6, 54, 20, 40, 26, 0, 30, -40, 26, -54, 20, -56, -6);
  coche.strokeStyle = '#3A4856'; coche.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) { coche.beginPath(); coche.moveTo(-50 + i * 2, -1 + i * 7); coche.quadraticCurveTo(0, -4 + i * 8, 50 - i * 2, -1 + i * 7); coche.stroke(); }
  forma('#070B10', -96, 42, 0, 48, 96, 42, 92, 58, 70, 58, 0, 62, -70, 58, -92, 58, -96, 42);
  coche.fillStyle = '#D5DCE2'; coche.beginPath(); coche.roundRect(-29, 32, 58, 15, 2.5); coche.fill();
  coche.fillStyle = '#1D4FA3'; coche.fillRect(-29, 33, 6, 13);
  coche.fillStyle = '#11181F'; coche.font = `800 11px ${LETRA}`; coche.textAlign = 'center'; coche.fillText('XABI', 3, 43.5);
  for (const s of lados) forma('#0A0F15', s * 72, 0, s * 96, -16, s * 128, -14, s * 132, 8, s * 122, 14, s * 90, 14, s * 72, 0);

  const motas = Array.from({ length: 70 }, () => ({ x: azar(0, W), y: azar(0, H), v: azar(4, 16), r: azar(0.5, 1.7), f: azar(0, 6) }));
  await bucle(7400, (t) => {
    ctx.globalAlpha = tramo(t, 0, 500);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#05080D';
    ctx.fillRect(0, 0, W, H);
    // El faro prende como una lámpara: un amago y luego sube.
    const fuerza = lados.map((_, i) => { const q = t - 950 - i * 330; return q < 0 ? 0 : q < 90 ? 0.35 : q < 190 ? 0.12 : 0.25 + 0.75 * frenar(tramo(q, 190, 700)); });
    const barrido = 1 - frenar(tramo(t, 1500, 3100));
    const viene = tramo(t, 5700, 6750) ** 2.4;
    haz.globalCompositeOperation = 'source-over';
    haz.clearRect(0, 0, W, H);
    lados.forEach((s, i) => {
      if (!fuerza[i]) return;
      const x = W / 2 + s * u;
      const a = -Math.PI / 2 - s * 0.14 + s * barrido * 0.7;
      haz.save();
      haz.globalAlpha = fuerza[i];
      haz.translate(x, y0); haz.rotate(a + Math.PI / 2);
      haz.drawImage(luz, -R * 0.8, -R, R * 1.6, R);
      haz.restore();
    });
    ctx.globalAlpha = 0.42;
    ctx.drawImage(haz.canvas, 0, 0, W, H);
    haz.globalCompositeOperation = 'source-in';
    haz.drawImage(letrero.canvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.drawImage(haz.canvas, 0, 0, W, H);
    // Al final pone las largas y se lee entera también en horizontal.
    ctx.globalAlpha = tramo(t, 2700, 3300);
    ctx.drawImage(letrero.canvas, 0, 0, W, H);
    ctx.fillStyle = '#FFEFCB';
    for (const m of motas) {
      ctx.globalAlpha = 0.4 * fuerza[1] * (0.5 + 0.5 * Math.sin(t / 700 + m.f)) * (1 - Math.abs(m.x / W - 0.5));
      ctx.beginPath(); ctx.arc(m.x + Math.sin(t / 1500 + m.f) * 14, (m.y - (t / 1000) * m.v + H) % H, m.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = tramo(t, 0, 500);
    // Al final se echa encima: el coche crece desde los faros.
    const z = 1 + viene * 2.2;
    const temblor = t > 700 ? Math.sin(t / 17) * 0.35 : 0;
    ctx.save();
    ctx.translate(W / 2, y0 + temblor); ctx.scale(z, z); ctx.translate(-W / 2, -y0);
    ctx.drawImage(coche.canvas, 0, 0, W, H);
    ctx.restore();
    ctx.globalAlpha = 1;
    lados.forEach((s, i) => {
      if (!fuerza[i]) return;
      const x = W / 2 + s * u * 1.02 * z;
      const y = y0 + temblor;
      const e = (u / 100) * z;
      ctx.fillStyle = `rgb(255 250 235 / ${fuerza[i]})`;
      ctx.beginPath(); ctx.ellipse(x - 9 * e, y, 9 * e, 8.5 * e, 0, 0, 7); ctx.ellipse(x + 12 * e, y - 1 * e, 9 * e, 8.5 * e, 0, 0, 7); ctx.fill();
      const r = u * 0.95 + viene * Math.hypot(W, H) * 1.6;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const alfa = fuerza[i] * (0.62 + viene * 0.38);
      g.addColorStop(0, `rgb(255 246 222 / ${alfa})`); g.addColorStop(0.12 + viene * 0.6, `rgb(255 244 215 / ${alfa * (0.55 + viene * 0.45)})`); g.addColorStop(0.45 + viene * 0.4, `rgb(255 236 195 / ${alfa * (0.13 + viene * 0.8)})`); g.addColorStop(1, 'rgb(255 236 195 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Destello alargado de lente.
      const d = ctx.createLinearGradient(x - u * 1.5, 0, x + u * 1.5, 0);
      d.addColorStop(0, 'rgb(190 215 255 / 0)'); d.addColorStop(0.5, `rgb(225 236 255 / ${0.55 * fuerza[i]})`); d.addColorStop(1, 'rgb(190 215 255 / 0)');
      ctx.fillStyle = d; ctx.fillRect(x - u * 1.5, y - 1, u * 3, 2);
    });
    capa.style.opacity = 1 - tramo(t, 6750, 7400);
  });
}

// ── capo: la propia app se levanta como un capó y debajo está el motor ──
async function capo(capa) {
  const tornillo = (x, y) => `<g transform="translate(${x} ${y})"><circle r="6.5" fill="#5E3008" fill-opacity=".45" cy="1.5"/><circle r="6" fill="url(#sxCromo)"/><path d="M-3 -1.7L0 -3.5L3 -1.7V1.7L0 3.5L-3 1.7Z" fill="#4A555F"/></g>`;
  const tubo = (d, grueso) => `<path d="${d}" stroke="#05080A" stroke-width="${grueso + 3}"/><path d="${d}" stroke="#222C35" stroke-width="${grueso}"/><path d="${d}" stroke="#5F6E7B" stroke-width="${grueso * 0.22}" transform="translate(-${grueso * 0.2} -${grueso * 0.15})"/>`;
  capa.innerHTML = `<div class="sx-vano"><svg viewBox="0 0 340 420"><defs>
      <linearGradient id="sxCromo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F7F9"/><stop offset=".45" stop-color="#A3B0BB"/><stop offset=".55" stop-color="#6D7A85"/><stop offset="1" stop-color="#C3CDD5"/></linearGradient>
      <linearGradient id="sxTapa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC48F"/><stop offset=".14" stop-color="#F59C54"/><stop offset=".6" stop-color="${NARANJA}"/><stop offset="1" stop-color="#B75A1B"/></linearGradient>
      <linearGradient id="sxNegro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#53616D"/><stop offset=".2" stop-color="#2E3943"/><stop offset="1" stop-color="#141B21"/></linearGradient>
      <filter id="sxSombra" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-opacity=".6"/></filter></defs>
    <path d="M14 20Q170 -6 326 20L334 400Q170 424 6 400Z" fill="#1A222A" stroke="#36434E" stroke-width="3"/>
    <g fill="none" stroke-linecap="round">${tubo('M60 52C26 90 30 128 62 150', 17)}${tubo('M288 48C318 92 312 126 276 152', 17)}${tubo('M66 372C16 352 22 306 62 284', 13)}${tubo('M214 398C196 372 206 330 226 300', 11)}</g>
    <g filter="url(#sxSombra)"><rect x="82" y="22" width="176" height="78" rx="12" fill="url(#sxNegro)"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((n) => `<path d="M${100 + n * 20} 34V88" stroke="#0C1115" stroke-width="7" stroke-linecap="round"/><path d="M${104 + n * 20} 34V88" stroke="#5F6E7B" stroke-width="1.2"/>`).join('')}</g>
    <g filter="url(#sxSombra)"><rect x="22" y="318" width="100" height="74" rx="7" fill="url(#sxNegro)"/><rect x="22" y="318" width="100" height="16" rx="6" fill="#0E1418"/><rect x="34" y="348" width="76" height="30" rx="3" fill="#E3E8EC"/><text x="72" y="369" text-anchor="middle" font-size="17" font-weight="900" fill="#1B232B">12 V</text><circle cx="42" cy="322" r="8" fill="#C5352B"/><circle cx="42" cy="320" r="4" fill="url(#sxCromo)"/><circle cx="102" cy="322" r="8" fill="#39454F"/><circle cx="102" cy="320" r="4" fill="url(#sxCromo)"/></g>
    <path d="M272 316Q312 330 308 362M246 372Q250 398 282 396" fill="none" stroke="#090D10" stroke-width="9"/>
    <g filter="url(#sxSombra)"><circle cx="274" cy="356" r="39" fill="#10161B"/><circle cx="274" cy="356" r="36" fill="none" stroke="#3D4A55" stroke-width="2"/><g class="sx-polea"><circle cx="274" cy="356" r="29" fill="url(#sxCromo)"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M274 349L268 332Q274 328 280 332Z" fill="#1B232B" transform="rotate(${a} 274 356)"/>`).join('')}<circle cx="274" cy="356" r="6" fill="#39454F"/></g></g>
    <g class="sx-motor">
      <g fill="none" stroke-linecap="round">${[0, 1, 2, 3].map((n) => tubo(`M${98 + n * 48} 142C${98 + n * 48} 118 ${108 + n * 41} 122 ${108 + n * 41} 98`, 12)).join('')}</g>
      <g filter="url(#sxSombra)"><rect x="34" y="134" width="272" height="170" rx="22" fill="url(#sxCromo)"/><rect x="44" y="143" width="252" height="152" rx="16" fill="url(#sxTapa)"/></g>
      <rect x="47" y="146" width="246" height="146" rx="14" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.5"/><path d="M60 146H280Q293 146 293 160V176Q170 196 47 176V160Q47 146 60 146Z" fill="#fff" fill-opacity=".2"/>
      ${[['#FFD2A6', 1.4], ['#1B232B', 0]].map(([c, dy]) => `<g fill="${c}" text-anchor="middle" font-weight="900" transform="translate(0 ${dy})"><text x="170" y="187" font-size="21" letter-spacing="-.5">${INTRO}</text><text x="170" y="231" font-size="46" letter-spacing="-1.8">Xabi es</text><text x="170" y="275" font-size="46" letter-spacing="-1.8">un crack</text></g>`).join('')}
      ${tornillo(62, 162)}${tornillo(278, 162)}${tornillo(62, 277)}${tornillo(278, 277)}</g></svg></div>`;
  // Se levanta una copia de lo que se ve, sin «name» para no desmarcar opciones.
  // El giro va calculado a mano con estirados planos: Safari tuerce el 3D.
  const app = document.querySelector('main');
  const sitio = app.getBoundingClientRect();
  const arriba = document.querySelector('.cabecera').getBoundingClientRect().bottom;
  const copia = app.cloneNode(true);
  copia.querySelectorAll('[name]').forEach((el) => el.removeAttribute('name'));
  copia.style.cssText = `position:absolute;left:0;top:${sitio.top - arriba}px;width:${sitio.width}px;height:${sitio.height}px`;
  const tapa = document.createElement('div');
  tapa.className = 'sx-tapa';
  tapa.style.top = `${arriba}px`;
  const sombra = document.createElement('div');
  sombra.className = 'sx-sombra';
  tapa.append(copia, sombra);
  const canto = document.createElement('div');
  canto.className = 'sx-canto';
  canto.style.top = `${arriba}px`;
  capa.firstElementChild.style.top = `${arriba}px`;
  capa.append(tapa, canto);
  const alto = tapa.offsetHeight;
  // Cada pose es un ángulo; entre dos poses se reparten 20 pasos intermedios.
  const girar = (desde, hasta, ms, curva) => {
    const poses = Array.from({ length: 21 }, (_, i) => {
      const g = ((desde + (hasta - desde) * curva(i / 20)) * Math.PI) / 180;
      const cerca = 1 / (1 - (alto * Math.sin(g)) / 2400);
      return { ancho: 1 + (cerca - 1) * 0.6, largo: Math.max(0, Math.cos(g)) * cerca, g };
    });
    anima(sombra, poses.map((p) => ({ opacity: Math.sin(Math.min(1.57, p.g * 2.2)) })), ms);
    anima(canto, poses.map((p) => ({ transform: `translateY(${alto * p.largo - 2}px) scaleY(${Math.sin(p.g)})` })), ms);
    return anima(tapa, poses.map((p) => ({ transform: `scale(${p.ancho}, ${p.largo})` })), ms);
  };
  const suave = (p) => p * p * (3 - 2 * p);
  app.style.visibility = 'hidden';
  try {
    // Salta el cierre, se levanta del todo, se deja ver y cae de golpe.
    await girar(0, 9, 160, frenar);
    await girar(9, 5, 200, suave);
    await esperar(250);
    await girar(5, 90, 1100, suave);
    await esperar(3700);
    await girar(90, 0, 480, (p) => p * p);
    await girar(0, 5, 100, frenar);
    await girar(5, 0, 110, (p) => p * p);
  } finally {
    app.style.visibility = '';
  }
}

// ── velocimetro: la aguja pasa de «majo» a «crack» y se sale de la escala ──
async function velocimetro(capa) {
  const en = (g, r) => { const a = ((g - 90) * Math.PI) / 180; return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r].map((n) => n.toFixed(2)); };
  const arco = (a, b, r) => `M${en(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${en(b, r)}`;
  const rayas = Array.from({ length: 49 }, (_, i) => {
    const g = -120 + i * 5;
    return `<path d="M${en(g, 124)}L${en(g, i % 8 === 0 ? 105 : i % 2 ? 119 : 114)}" stroke="${g >= 75 ? '#FF6A3D' : '#EAF0F4'}" stroke-width="${i % 8 === 0 ? 4 : 1.6}"/>`;
  }).join('');
  const nombres = [['majo', -98], ['bueno', -42], ['muy bueno', 24], ['crack', 92]]
    .map(([n, g]) => { const [x, y] = en(g, n === 'crack' ? 78 : 82); return `<text x="${x}" y="${Number(y) + 5}" font-size="${n === 'crack' ? 20 : 14}" fill="${n === 'crack' ? '#FF7A45' : '#DCE4EA'}">${n}</text>`; }).join('');
  capa.innerHTML = `<div class="sx-reloj"><div class="sx-bisel"></div><svg viewBox="0 0 300 300"><defs>
      <radialGradient id="sxEsfera" cx=".5" cy=".38"><stop offset="0" stop-color="#35424E"/><stop offset=".65" stop-color="#161E26"/><stop offset="1" stop-color="#070B0E"/></radialGradient>
      <linearGradient id="sxAguja" x1="0" x2="1"><stop offset="0" stop-color="#FFB27A"/><stop offset=".5" stop-color="#FF7A35"/><stop offset=".5" stop-color="#D4541A"/><stop offset="1" stop-color="#A93C0D"/></linearGradient>
      <radialGradient id="sxTapon" cx=".4" cy=".3"><stop offset="0" stop-color="#8B99A5"/><stop offset=".6" stop-color="#2C363F"/><stop offset="1" stop-color="#0E1317"/></radialGradient>
      <linearGradient id="sxReflejo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <circle cx="150" cy="150" r="137" fill="url(#sxEsfera)"/><path d="${arco(75, 120, 129)}" fill="none" stroke="#E23B1E" stroke-width="7"/><path d="${arco(-120, 73, 129)}" fill="none" stroke="#7D8A95" stroke-width="1.5"/>${rayas}
    <g text-anchor="middle" font-weight="750">${nombres}</g>
    <rect x="86" y="190" width="128" height="68" rx="9" fill="#04070A" stroke="#36434E" stroke-width="1.5"/>
    <g class="sx-lema" text-anchor="middle" font-weight="850" fill="#FF9A52"><text x="150" y="207" font-size="13" fill="#DCE4EA">${INTRO}</text><text x="150" y="229" font-size="23" letter-spacing="-.5">Xabi es</text><text x="150" y="251" font-size="23" letter-spacing="-.5">un crack</text></g>
    <g class="sx-aguja" opacity=".35" transform="translate(4 6)"><path d="M144 172L148.6 40h2.8L156 172Z"/></g>
    <g class="sx-aguja"><path d="M144 172L148.6 38h2.8L156 172Z" fill="url(#sxAguja)"/></g><circle cx="150" cy="150" r="17" fill="url(#sxTapon)"/><circle cx="150" cy="150" r="16" fill="none" stroke="#5F6E7B" stroke-width="1"/>
    <path d="M30 128A122 122 0 0 1 270 128Q150 78 30 128Z" fill="url(#sxReflejo)"/></svg></div>`;
  const reloj = capa.firstElementChild;
  const lema = capa.querySelector('.sx-lema');
  lema.style.opacity = 0;
  // La aguja es una masa con muelle que persigue al acelerador.
  const gas = [[0.55, -118], [0.95, -35], [1.25, -72], [1.75, 28], [2.05, -18], [6, 126]];
  const recorrido = [];
  for (let t = 0, x = -120, v = 0; t < 5.8; t += 0.005) {
    const meta = gas.find(([hasta]) => t < hasta)[1] + (t > 2.5 ? Math.sin(t * 57) * 5 + Math.sin(t * 91) * 4 : 0);
    v += ((meta - x) * 150 - v * 13) * 0.005;
    x += v * 0.005;
    if (x > 131) { x = 131; v *= -0.45; }   // topa con el final de la esfera
    if (recorrido.length * 0.02 <= t) recorrido.push({ transform: `rotate(${x}deg)` });
  }
  capa.querySelectorAll('.sx-aguja > path').forEach((a) => anima(a, recorrido, 5800));
  await animaCon(reloj, 700, (t) => { const m = muelle(t, 0.5, 12); return { transform: `scale(${Math.max(0, m)}) rotate(${-50 * (1 - m)}deg)` }; });
  // El tablero vibra con cada acelerón y más cuanto más arriba.
  const gana = (t) => 0.35 + 2.4 * tramo(t, 1.4, 2.2);
  const temblor = animaCon(reloj, 4500, (t) => ({ transform: `translate(${azar(-1, 1) * gana(t)}px, ${azar(-1, 1) * gana(t)}px) rotate(${azar(-0.25, 0.25) * gana(t)}deg)` }));
  await esperar(1750);
  // La pantallita se enciende con un parpadeo.
  anima(lema, [{ opacity: 0 }, { opacity: 0.8, offset: 0.25 }, { opacity: 0.25, offset: 0.45 }, { opacity: 1 }], 380);
  await temblor;
  await anima(reloj, [{ transform: 'none' }, { transform: 'scale(1.09) rotate(-5deg)', offset: 0.35 }, { transform: 'scale(0) rotate(70deg)' }], 480, { easing: 'ease-in' });
}

// ── avisos: llega un recordatorio, luego otro, y acaba en avalancha ──
const AVISOS = [
  ['Recordatorio', `${INTRO} ${FRASE}.`], ['Por si se te ha pasado', `${FRASE}.`], ['Han pasado dos segundos', 'Xabi sigue siendo un crack.'],
  ['Última hora', 'Fuentes cercanas lo confirman: es un crack.'], ['Actualización', 'Xabi ahora es un 12 % más crack.'],
  ['Consulta resuelta', '¿Xabi? Un crack.'], ['Tiempo para hoy', 'Granizo débil y Xabi, un crack.'], ['Nadie ha preguntado', `Pero ${FRASE}.`], ['Ya paro', `${INTRO} ${FRASE}.`],
];
async function avisos(capa) {
  const puestos = [];
  for (const [i, [titulo, texto]] of AVISOS.entries()) {
    const el = document.createElement('div');
    el.className = 'sx-aviso';
    el.innerHTML = `<img src="icons/icon-192.png" alt=""><div><b>${titulo}<small>ahora</small></b><span>${texto}</span></div>`;
    capa.append(el);
    const hueco = el.offsetHeight + 8;
    // El nuevo empuja a los demás y la onda baja de uno a otro.
    puestos.forEach((p, n) => {
      const antes = p.y;
      p.y += hueco;
      animaCon(p.el, 650, (t) => ({ transform: `translateY(${antes + hueco * muelle(t, 0.62, 15)}px)` }), { delay: (puestos.length - 1 - n) * 22, fill: 'forwards' });
    });
    puestos.push({ el, y: 0 });
    animaCon(el, 700, (t) => { const m = muelle(t, 0.6, 13); return { transform: `translateY(${-150 * (1 - m)}%) scale(${0.86 + 0.14 * m})`, opacity: Math.min(1, t * 8) }; });
    await esperar([1900, 1500, 1200][i] ?? 400);
  }
  await esperar(2100);
  // Se descartan deslizando, de abajo arriba.
  await Promise.all(puestos.map((p, i) => anima(p.el, [
    { transform: `translate(0, ${p.y}px)`, opacity: 1 }, { transform: `translate(-14px, ${p.y}px)`, opacity: 1, offset: 0.25 }, { transform: `translate(115%, ${p.y}px)`, opacity: 0.6 },
  ], 460, { delay: i * 50, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' })));
}

export const FORMAS_NUEVAS = { cristal, granizo, varilla, grua, vaho, ticket, faros, capo, velocimetro, avisos };
export const TAPAN = ['cristal', 'granizo', 'varilla', 'vaho', 'faros'];
