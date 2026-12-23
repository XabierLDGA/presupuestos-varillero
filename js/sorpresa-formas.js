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
  tarjeta.fillStyle = NARANJA;
  tarjeta.fillRect(0, 0, W, H);
  escribir(tarjeta, W, H, GRAFITO);

  const cx = W * 0.56;
  const cy = H * 0.4;
  const RAYOS = 12;
  const lejos = Math.hypot(W, H);
  const radios = [0, 0.09, 0.22, 0.42, 1].map((r) => r * lejos);
  const angulos = Array.from({ length: RAYOS }, (_, i) => ((i + azar(-0.3, 0.3)) / RAYOS) * Math.PI * 2);
  const punto = radios.map((r, i) => angulos.map((a) => {
    const rr = r * (i === 0 || i === radios.length - 1 ? 1 : azar(0.75, 1.2));
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  }));
  const trozos = [];
  for (let i = 0; i < radios.length - 1; i++) {
    for (let j = 0; j < RAYOS; j++) {
      const k = (j + 1) % RAYOS;
      const p = i === 0 ? [punto[0][0], punto[1][j], punto[1][k]] : [punto[i][j], punto[i + 1][j], punto[i + 1][k], punto[i][k]];
      trozos.push({
        p, anillo: i, giro: azar(-1.6, 1.6), vx: azar(-70, 70), sale: azar(0, 550), entra: azar(0, 160),
        x: p.reduce((s, q) => s + q[0], 0) / p.length, y: p.reduce((s, q) => s + q[1], 0) / p.length,
      });
    }
  }
  const camino = (p) => { ctx.beginPath(); p.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); };

  await bucle(7600, (t) => {
    ctx.clearRect(0, 0, W, H);
    const golpe = 1 - tramo(t, 0, 380);
    capa.style.transform = golpe > 0 ? `translate(${Math.sin(t / 14) * 9 * golpe}px, ${Math.cos(t / 11) * 7 * golpe}px)` : '';
    const alcance = frenar(tramo(t, 0, 650)) * lejos;
    for (const z of trozos) {
      const cara = frenar(tramo(t, 1250 + z.anillo * 200 + z.entra, 1650 + z.anillo * 200 + z.entra));
      const cae = Math.max(0, t - 5700 - z.sale) / 1000;
      ctx.save();
      ctx.translate(z.x + z.vx * cae, z.y + 1500 * cae * cae);
      ctx.rotate(z.giro * cae);
      if (cara > 0) {
        ctx.save();
        ctx.scale(cara, 1);
        ctx.translate(-z.x, -z.y);
        camino(z.p);
        ctx.clip();
        ctx.drawImage(tarjeta.canvas, 0, 0, W, H);
        ctx.restore();
      }
      ctx.translate(-z.x, -z.y);
      camino(z.p);
      ctx.restore();
      // Las grietas crecen desde el golpe.
      ctx.save();
      if (alcance < lejos) { const r = new Path2D(); r.arc(cx, cy, alcance, 0, 7); ctx.clip(r); }
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgb(27 35 43 / .55)'; ctx.stroke();
      ctx.lineWidth = 1.3; ctx.strokeStyle = '#fff'; ctx.stroke();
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
  const luz = chapa.createLinearGradient(0, 0, W, H);
  luz.addColorStop(0, '#F7A562'); luz.addColorStop(0.5, NARANJA); luz.addColorStop(1, '#D9762B');
  chapa.fillStyle = luz;
  chapa.fillRect(0, 0, W, H);

  // Se escribe aparte y se mira dónde hay letra: ahí va cada abolladura.
  const muestra = document.createElement('canvas');
  muestra.width = W; muestra.height = H;
  const m = muestra.getContext('2d', { willReadFrequently: true });
  const cuerpo = escribir(m, W, H, '#000');
  const { data } = m.getImageData(0, 0, W, H);
  const paso = cuerpo / 10.5;
  const bolas = [];
  for (let y = paso / 2; y < H; y += paso) {
    for (let x = paso / 2; x < W; x += paso) {
      if (data[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 120) bolas.push({ x, y, r: paso * 0.6 });
    }
  }
  for (const b of bolas) { b.t = 500 + 3700 * Math.sqrt(Math.random()); b.dx = azar(-60, 60); b.giro = azar(0, 6); b.gira = azar(-5, 5); }
  const abollar = ({ x, y, r }) => {
    const g = chapa.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, '#3A1B06'); g.addColorStop(0.7, '#7A3B10'); g.addColorStop(1, '#C96A24');
    chapa.fillStyle = g;
    chapa.beginPath(); chapa.arc(x, y, r, 0, 7); chapa.fill();
    chapa.strokeStyle = 'rgb(255 226 196 / .9)'; chapa.lineWidth = 1;
    chapa.beginPath(); chapa.arc(x, y, r, 0.3, 1.9); chapa.stroke();
  };

  anima(capa, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], 450, { easing: 'cubic-bezier(.2,.8,.3,1)' });
  const CAIDA = 420;
  const BOTE = 380;
  await bucle(6600, (t) => {
    cielo.clearRect(0, 0, W, H);
    for (const b of bolas) {
      if (t < b.t - CAIDA || t > b.t + BOTE) continue;
      let { x, y } = b;
      let r = b.r * 1.3;
      if (t < b.t) {
        const q = 1 - tramo(t, b.t - CAIDA, b.t);
        x += b.dx * q; y -= H * 0.7 * q; r *= 1 + q * 2.2;
      } else {
        if (!b.dado) { b.dado = true; abollar(b); }
        const q = tramo(t, b.t, b.t + BOTE);
        x -= b.dx * q; y += -90 * q + 200 * q * q; r *= 1 - q;
      }
      cielo.fillStyle = '#fff'; cielo.strokeStyle = '#8FA3B2'; cielo.lineWidth = 1;
      const giro = b.giro + (b.gira * (t - b.t)) / CAIDA;
      cielo.beginPath();
      for (let k = 0; k < 6; k++) cielo.lineTo(x + Math.cos(giro + (k * Math.PI) / 3) * r * 1.1, y + Math.sin(giro + (k * Math.PI) / 3) * r * 1.1);
      cielo.closePath(); cielo.fill(); cielo.stroke();
    }
  });
  await anima(capa, [{ transform: 'none' }, { transform: 'translateY(100%)' }], 600, { easing: 'ease-in' });
}

// ── varilla: la frase está hundida en la chapa y la varilla la va sacando ──
async function varilla(capa) {
  const letras = (s) => s.split(' ').map((p) => `<span class="sx-palabra">${[...p].map((l) => `<i>${l}</i>`).join('')}</span>`).join(' ');
  capa.innerHTML = `<div class="sx-chapa"><p>${letras(`${INTRO} ${FRASE}`)}</p></div>
    <svg class="sx-varilla" width="700" height="60" viewBox="0 0 700 60"><path d="M4 8 Q8 32 34 32 H560" fill="none" stroke="#12181D" stroke-width="11" stroke-linecap="round"/><path d="M4 8 Q8 32 34 32 H560" fill="none" stroke="#DCE3E8" stroke-width="6" stroke-linecap="round"/><rect x="545" y="18" width="150" height="28" rx="12" fill="${NARANJA}"/></svg>`;
  const [chapa, barra] = capa.children;
  await anima(chapa, [{ transform: 'translateX(-100%)' }, { transform: 'none' }], 500, { easing: 'cubic-bezier(.2,.8,.3,1)' });
  await esperar(500);
  const en = (x, y, a = 24) => `translate(${x}px, ${y}px) rotate(${a}deg)`;
  let antes = en(capa.clientWidth + 40, capa.clientHeight * 0.6);
  for (const letra of chapa.querySelectorAll('i')) {
    const r = letra.getBoundingClientRect();
    const aqui = en(r.left + r.width / 2, r.top + r.height * 0.62);
    await anima(barra, [{ transform: antes }, { transform: aqui }], letra.previousSibling ? 75 : 170, { easing: 'ease-in-out' });
    antes = aqui;
    letra.className = 'sx-sacada';
    anima(letra, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 260);
  }
  anima(barra, [{ transform: antes }, { transform: en(capa.clientWidth + 60, capa.clientHeight * 0.8) }], 500, { easing: 'ease-in' });
  await esperar(2300);
  await anima(chapa, [{ transform: 'none' }, { transform: 'translateX(100%)' }], 500, { easing: 'ease-in' });
}

// ── grua: una grúa trae el cartel a remolque, frena, y se lo lleva ──
async function grua(capa) {
  const rueda = (x) => `<g class="sx-rueda" style="transform-origin:${x}px 78px"><circle cx="${x}" cy="78" r="13" fill="#12181D"/><circle cx="${x}" cy="78" r="6" fill="#C9CFD5"/><path d="M${x - 6} 78h12M${x} 72v12" stroke="#12181D" stroke-width="2"/></g>`;
  capa.innerHTML = `<div class="sx-convoy">
    <div class="sx-remolque"><p>${INTRO}<b>${FRASE}</b></p><svg width="210" height="30" viewBox="0 61 210 30">${rueda(40)}${rueda(72)}</svg></div>
    <svg class="sx-grua" width="150" height="92" viewBox="0 0 150 92">
      <path d="M0 58H22" stroke="#12181D" stroke-width="5"/><path d="M24 62 L6 14 M24 62 L52 34" stroke="#56616B" stroke-width="6" stroke-linecap="round"/><path d="M6 14V54" stroke="#12181D" stroke-width="2"/>
      <rect x="16" y="56" width="126" height="16" rx="3" fill="#12181D"/><path d="M74 60V22q0-6 6-6h24q5 0 8 5l12 19 14 4q6 2 6 8v14H74Z" fill="${NARANJA}"/>
      <path d="M84 24h18q3 0 4 2l9 15H84Z" fill="#DDEBF2"/><rect x="136" y="48" width="8" height="8" rx="2" fill="#FFF3C4"/><rect class="sx-luz" x="84" y="8" width="14" height="8" rx="3" fill="#FFC400"/>
      ${rueda(42)}${rueda(118)}</svg></div>`;
  const convoy = capa.firstElementChild;
  const { clientWidth: W } = capa;
  const w = convoy.offsetWidth;
  const parada = (W - w) / 2;
  const en = (x) => ({ transform: `translateX(${x}px)` });
  const ruedas = [...capa.querySelectorAll('.sx-rueda')];
  const rodar = (px, ms, easing) => ruedas.forEach((r) => anima(r, [{ transform: 'none' }, { transform: `rotate(${px / 13}rad)` }], ms, { easing }));
  const remolque = capa.querySelector('.sx-remolque');
  rodar(parada + w, 2200, 'cubic-bezier(.2,.7,.3,1)');
  await anima(convoy, [en(-w), en(parada)], 2200, { easing: 'cubic-bezier(.2,.7,.3,1)' });
  anima(remolque, [{ transform: 'none' }, { transform: 'rotate(2.5deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'none' }], 500);
  await esperar(3200);
  // Arranca: el remolque se encabrita y salen los dos a toda pastilla.
  anima(remolque, [{ transform: 'none' }, { transform: 'rotate(-7deg)', offset: 0.35 }, { transform: 'rotate(-3deg)' }], 1000);
  rodar(W, 1000, 'cubic-bezier(.7,0,.9,.6)');
  await anima(convoy, [en(parada), { ...en(parada - 14), offset: 0.2 }, en(W + 40)], 1000, { easing: 'cubic-bezier(.7,0,.9,.6)' });
}

// ── vaho: un dedo lo escribe en el cristal empañado y pasa el limpiaparabrisas ──
async function vaho(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const ctx = crearLienzo(W, H);
  capa.append(ctx.canvas);
  const noche = crearLienzo(W, H);
  noche.fillStyle = '#141B28';
  noche.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [azar(0, W), azar(H * 0.1, H), azar(14, 46)];
    noche.fillStyle = ['rgb(239 140 63 / .22)', 'rgb(255 214 140 / .16)', 'rgb(120 160 210 / .2)', 'rgb(214 60 50 / .25)'][i % 4];
    noche.beginPath(); noche.arc(x, y, r, 0, 7); noche.fill();
  }
  const niebla = crearLienzo(W, H);
  niebla.fillStyle = '#B9C6CF';
  niebla.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) {
    niebla.fillStyle = `rgb(255 255 255 / ${azar(0.08, 0.3)})`;
    niebla.beginPath(); niebla.arc(azar(0, W), azar(0, H), azar(0.6, 2.4), 0, 7); niebla.fill();
  }
  const dedo = crearLienzo(W, H);
  const cuerpo = Math.min(W * 0.185, H * 0.19, 120);
  dedo.font = `700 ${cuerpo}px "Bradley Hand", "Noteworthy", "Segoe Print", "Comic Sans MS", cursive`;
  dedo.textBaseline = 'middle'; dedo.lineWidth = cuerpo * 0.05; dedo.lineJoin = 'round';
  const renglones = LINEAS.map((l, i) => {
    const ancho = dedo.measureText(l).width;
    return { l, ancho, x: (W - ancho) / 2, y: H / 2 + (i - 1.5) * cuerpo * 1.2 };
  });
  const gotas = renglones.flatMap((r) => [0.2, 0.75].map((q) => ({ x: r.x + r.ancho * (q + azar(-0.1, 0.1)), y: r.y + cuerpo * 0.25, largo: azar(30, 110), t: azar(3300, 4200) })));
  const RENGLON = 750;
  const largo = Math.hypot(W / 2, H) * 1.06;
  const pie = H + 20;

  await bucle(7000, (t) => {
    const n = Math.floor(t < 700 ? -1 : (t - 700) / RENGLON);
    dedo.clearRect(0, 0, W, H);
    renglones.forEach((r, i) => {
      if (i > n) return;
      dedo.save();
      dedo.beginPath();
      dedo.rect(r.x - cuerpo * 0.2, r.y - cuerpo, (r.ancho + cuerpo * 0.4) * tramo(t, 700 + i * RENGLON, 650 + (i + 1) * RENGLON), cuerpo * 2);
      dedo.clip();
      dedo.fillText(r.l, r.x, r.y); dedo.strokeText(r.l, r.x, r.y);
      dedo.restore();
    });
    dedo.lineCap = 'round';
    for (const g of gotas) {
      const q = frenar(tramo(t, g.t, g.t + 2200));
      if (q > 0) { dedo.beginPath(); dedo.moveTo(g.x, g.y); dedo.lineTo(g.x, g.y + g.largo * q); dedo.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = frenar(tramo(t, 0, 600));
    // La niebla sin lo escrito, y por los huecos se ve la noche.
    ctx.drawImage(niebla.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(dedo.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(noche.canvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
    if (t > 5900) {
      const p = tramo(t, 5900, 6900);
      const a = -Math.PI - 0.1 + (Math.PI + 0.2) * p * p * (3 - 2 * p);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.moveTo(W / 2, pie); ctx.arc(W / 2, pie, largo * 1.2, -Math.PI - 0.2, a); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      for (const [grueso, color, desde] of [[14, '#12181D', 0], [5, '#56616B', 0.35]]) {
        ctx.lineWidth = grueso; ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * largo * desde, pie + Math.sin(a) * largo * desde);
        ctx.lineTo(W / 2 + Math.cos(a) * largo, pie + Math.sin(a) * largo);
        ctx.stroke();
      }
    }
  });
}

// ── ticket: se imprime una cuenta a tirones, le cae el sello y la arrancan ──
async function ticket(capa) {
  const fila = (a, b) => `<div><span>${a}</span><span>${b}</span></div>`;
  capa.innerHTML = `<div class="sx-ticket"><p>${INTRO}</p>${fila('Buena gente', '100 %')}${fila('Arte', 'de sobra')}${fila('Modestia', 'agotada')}
    <strong>${FRASE}</strong><em>Comprobado</em></div>`;
  const papel = capa.firstElementChild;
  const sello = papel.querySelector('em');
  sello.style.opacity = 0;
  const alto = papel.offsetHeight;
  const TIRONES = 9;
  for (let i = 1; i <= TIRONES; i++) {
    const y = (n) => ({ transform: `translate(-50%, ${-alto + (alto * n) / TIRONES}px)` });
    await anima(papel, [y(i - 1), y(i)], 130, { easing: 'ease-out' });
    await esperar(i % 3 ? 90 : 260);
  }
  await esperar(500);
  sello.style.opacity = 1;
  await anima(sello, [{ transform: 'rotate(-14deg) scale(4)', opacity: 0 }, { transform: 'rotate(-14deg) scale(1)', opacity: 1 }], 220, { easing: 'ease-in' });
  await anima(papel, [{ transform: 'translate(-50%, 0)' }, { transform: 'translate(-50%, 9px) rotate(.8deg)' }, { transform: 'translate(-50%, 0)' }], 180);
  await esperar(3000);
  await anima(papel, [
    { transform: 'translate(-50%, 0)' }, { transform: 'translate(-50%, 14px) rotate(-5deg)', offset: 0.3 },
    { transform: `translate(60%, ${capa.clientHeight + 80}px) rotate(38deg)` },
  ], 900, { easing: 'ease-in' });
}

// ── faros: un coche en la oscuridad enciende las luces y alumbra la frase ──
async function faros(capa) {
  const { clientWidth: W, clientHeight: H } = capa;
  const ctx = crearLienzo(W, H);
  capa.append(ctx.canvas);
  const letrero = crearLienzo(W, H);
  escribir(letrero, W, H * 0.8, '#FFB26B');
  const haz = crearLienzo(W, H);
  const y0 = H * 0.9;
  const sep = Math.min(W * 0.32, 150);
  const lados = [-1, 1];

  await bucle(7200, (t) => {
    ctx.globalAlpha = tramo(t, 0, 500);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#070B12';
    ctx.fillRect(0, 0, W, H);
    // Primero prende un faro y luego el otro; barren y se quedan en la frase.
    const fuerza = lados.map((_, i) => tramo(t, 900 + i * 450, 1100 + i * 450));
    const barrido = 1 - frenar(tramo(t, 1500, 3300));
    const viene = tramo(t, 5600, 6600) ** 2;
    haz.globalCompositeOperation = 'source-over';
    haz.clearRect(0, 0, W, H);
    lados.forEach((s, i) => {
      if (!fuerza[i]) return;
      const x = W / 2 + s * sep;
      const a = -Math.PI / 2 - s * 0.16 + s * barrido * 0.75;
      const g = haz.createRadialGradient(x, y0, 0, x, y0, H);
      g.addColorStop(0, `rgb(255 244 214 / ${fuerza[i]})`); g.addColorStop(1, `rgb(255 244 214 / ${0.75 * fuerza[i]})`);
      haz.fillStyle = g;
      haz.beginPath(); haz.moveTo(x, y0); haz.arc(x, y0, H * 1.3, a - 0.42, a + 0.42); haz.closePath(); haz.fill();
    });
    ctx.globalAlpha = 0.2;
    ctx.drawImage(haz.canvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
    haz.globalCompositeOperation = 'source-in';
    haz.drawImage(letrero.canvas, 0, 0, W, H);
    ctx.drawImage(haz.canvas, 0, 0, W, H);
    // Al final pone las largas y se lee entera también en horizontal.
    ctx.globalAlpha = tramo(t, 3000, 3400);
    ctx.drawImage(letrero.canvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
    // Morro del coche.
    ctx.fillStyle = '#1E2935';
    ctx.beginPath(); ctx.roundRect(W / 2 - sep * 1.35, y0 - 24, sep * 2.7, H * 0.2, 26); ctx.fill();
    ctx.fillStyle = '#0B1017';
    ctx.beginPath(); ctx.roundRect(W / 2 - sep * 0.55, y0 - 9, sep * 1.1, 24, 8); ctx.fill();
    lados.forEach((s, i) => {
      const x = W / 2 + s * sep;
      ctx.fillStyle = fuerza[i] ? '#FFF6DC' : '#46525F';
      ctx.beginPath(); ctx.ellipse(x, y0, 24, 14, 0, 0, 7); ctx.fill();
      const r = 60 + viene * Math.hypot(W, H) * 1.5;
      const g = ctx.createRadialGradient(x, y0, 0, x, y0, r);
      g.addColorStop(0, `rgb(255 246 220 / ${fuerza[i] * (0.7 + viene * 0.3)})`); g.addColorStop(viene * 0.8, `rgb(255 246 220 / ${fuerza[i] * (0.7 + viene * 0.3)})`); g.addColorStop(1, 'rgb(255 246 220 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    capa.style.opacity = 1 - tramo(t, 6600, 7200);
  });
}

// ── capo: la propia app se levanta como un capó y debajo está el motor ──
async function capo(capa) {
  capa.innerHTML = `<div class="sx-vano"><svg viewBox="0 0 340 420">
    <g fill="none" stroke-linecap="round"><path d="M40 60C40 140 90 90 90 160M300 50C300 120 250 110 250 160M60 380C20 330 40 290 80 270M285 385C325 340 300 300 262 275" stroke="#0A0E12" stroke-width="20"/><path d="M40 60C40 140 90 90 90 160M300 50C300 120 250 110 250 160" stroke="#3B4752" stroke-width="5"/></g>
    <rect x="110" y="24" width="120" height="70" rx="8" fill="#38444F"/><path d="M122 38h96M122 50h96M122 62h96M122 74h96" stroke="#1B232B" stroke-width="5"/>
    <rect x="24" y="330" width="86" height="66" rx="6" fill="#26313B"/><circle cx="44" cy="344" r="7" fill="#B3261E"/><circle cx="90" cy="344" r="7" fill="#7D8A95"/>
    <circle cx="270" cy="352" r="34" fill="#38444F"/><g class="sx-polea"><circle cx="270" cy="352" r="24" fill="#7D8A95"/><path d="M270 328v48M246 352h48" stroke="#26313B" stroke-width="6"/></g>
    <g class="sx-motor"><rect x="38" y="136" width="264" height="164" rx="20" fill="#7D8A95"/><rect x="48" y="146" width="244" height="144" rx="14" fill="${NARANJA}"/>
      <g fill="#1B232B" text-anchor="middle" font-weight="900" letter-spacing="-.5"><text x="170" y="184" font-size="20">${INTRO}</text><text x="170" y="228" font-size="44" letter-spacing="-1.5">Xabi es</text><text x="170" y="271" font-size="44" letter-spacing="-1.5">un crack</text></g>
      <g fill="#C9CFD5"><circle cx="62" cy="160" r="5"/><circle cx="278" cy="160" r="5"/><circle cx="62" cy="276" r="5"/><circle cx="278" cy="276" r="5"/></g></g></svg></div>`;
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
    anima(sombra, poses.map((p) => ({ opacity: Math.sin(p.g) * 0.75 })), ms);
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
  const en = (g, r) => { const a = ((g - 90) * Math.PI) / 180; return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r]; };
  const rayas = Array.from({ length: 25 }, (_, i) => {
    const g = -120 + i * 10;
    return `<path d="M${en(g, 128)}L${en(g, i % 4 ? 119 : 108)}" stroke="${g >= 80 ? NARANJA : '#fff'}" stroke-width="${i % 4 ? 2 : 5}"/>`;
  }).join('');
  const nombres = [['majo', -100], ['bueno', -40], ['muy bueno', 25], ['crack', 95]]
    .map(([n, g]) => { const [x, y] = en(g, 84); return `<text x="${x}" y="${y + 5}" font-size="${n === 'crack' ? 19 : 14}" fill="${n === 'crack' ? NARANJA : '#C9CFD5'}">${n}</text>`; }).join('');
  capa.innerHTML = `<div class="sx-reloj"><svg viewBox="0 0 300 300"><circle cx="150" cy="150" r="146" fill="#1B232B" stroke="#C9CFD5" stroke-width="7"/>${rayas}
    <g text-anchor="middle" font-weight="800">${nombres}</g>
    <g class="sx-aguja"><path d="M145 164L148 42h4l3 122Z" fill="${NARANJA}"/><circle cx="150" cy="150" r="13" fill="#E6E9EC"/></g>
    <g class="sx-lema" text-anchor="middle" font-weight="900" fill="#fff"><text x="150" y="206" font-size="16">${INTRO}</text><text x="150" y="233" font-size="25" fill="${NARANJA}" letter-spacing="-.6">Xabi es</text><text x="150" y="259" font-size="25" fill="${NARANJA}" letter-spacing="-.6">un crack</text></g></svg></div>`;
  const reloj = capa.firstElementChild;
  const aguja = capa.querySelector('.sx-aguja');
  const lema = capa.querySelector('.sx-lema');
  lema.style.opacity = 0;
  const g = (n, offset) => ({ transform: `rotate(${n}deg)`, ...(offset ? { offset } : {}) });
  aguja.style.transform = 'rotate(-120deg)';
  await anima(reloj, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'none' }], 500, { easing: 'cubic-bezier(.3,1.5,.5,1)' });
  // Tres acelerones, como cambiando de marcha, y a tope.
  await anima(aguja, [g(-120), g(-60, 0.2), g(-85, 0.28), g(0, 0.5), g(-30, 0.58), g(126)], 2600, { easing: 'ease-in-out' });
  anima(lema, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 300, { easing: 'cubic-bezier(.3,1.6,.5,1)' });
  anima(aguja, [g(126), g(119), g(125), g(120), g(126)], 260, { iterations: 13 });
  await anima(reloj, [{ transform: 'none' }, { transform: 'translate(3px,-2px) rotate(.8deg)' }, { transform: 'translate(-3px,2px) rotate(-.8deg)' }, { transform: 'none' }], 130, { iterations: 26 });
  await anima(reloj, [{ transform: 'none' }, { transform: 'scale(1.12)', offset: 0.35 }, { transform: 'scale(0) rotate(60deg)' }], 500, { easing: 'ease-in' });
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
