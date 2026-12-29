const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const estado = { visto: false };

// Este archivo lo usan la portada y los artículos: cada parte revisa si sus elementos existen.

// Filtro de historias, con la cortina vino
const lista = $('#lista');
function filtrar(k) {
  $$('.chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filtro === k));
  $$('[data-cat]').forEach((a) => { a.hidden = k !== 'todo' && a.dataset.cat !== k; });
  const otra = lista.classList.contains('wa') ? 'wb' : 'wa';
  lista.classList.remove('wa', 'wb');
  lista.classList.add(otra);
}
// Las historias publicadas reemplazan a las tarjetas de ejemplo. Sin servidor, o sin nada publicado, quedan las de ejemplo.
async function cargarHistorias() {
  const hs = await api('GET', 'historias').catch(() => []);
  if (!hs.length) return;
  const dibujos = Object.fromEntries($$('#lista .historia').map((a) =>
    [a.querySelector('a').getAttribute('href').replace(/^.*\/|\.html$/g, ''), a.querySelector('svg')]));
  lista.replaceChildren(...hs.map((h) => tarjeta(h, dibujos[h.slug])));
  const activo = $('.chip[aria-pressed=true]').dataset.filtro;
  if (activo !== 'todo') filtrar(activo);
}
if (lista) {
  cargarHistorias();
  $$('[data-filtro]').forEach((b) => b.addEventListener('click', () => filtrar(b.dataset.filtro)));
  // Los artículos enlazan a la portada con ?filtro=cultura, politica o datos
  const pedido = new URLSearchParams(location.search).get('filtro');
  if ($$('.chip').some((b) => b.dataset.filtro === pedido)) filtrar(pedido);
}

// Juego: adivina el año
const anio = $('#anio'), ver = $('#ver');
function pintarJuego() {
  const y = Number(anio.value), d = Math.abs(y - 1957);
  $('#numero').textContent = y;
  $('#panel').classList.toggle('visto', estado.visto);
  ver.classList.toggle('neg', estado.visto);
  $('#respuesta').textContent = !estado.visto ? '' :
    (d === 0 ? '¡Exacto!' : d <= 5 ? 'Fue en 1957: estuviste muy cerca.' : `Fue en 1957: estabas a ${d} años.`) +
    ' Ocurrió en el plebiscito del 1 de diciembre, tres años después de que se reconociera su derecho al voto.';
}
if (anio) {
  anio.addEventListener('input', () => { estado.visto = false; pintarJuego(); });
  ver.addEventListener('click', () => { estado.visto = true; pintarJuego(); });
  pintarJuego();
}

// Cacerolazo: el sonido se genera aquí, sin archivos de audio
let audio = null, fin = 0;
const sonar = $('#sonar');
function callar() {
  clearTimeout(fin);
  if (audio) { audio.close(); audio = null; }
  $('#ondas').classList.remove('suena');
  sonar.setAttribute('aria-pressed', 'false');
  sonar.textContent = 'Subir el volumen';
}
sonar?.addEventListener('click', () => {
  if (audio) return callar();
  try { audio = new AudioContext(); } catch { return; }
  const golpe = (t, base) => [1, 2.32, 3.87].forEach((m, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.value = base * m;
    g.gain.setValueAtTime(0.09 / (i + 1), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.25);
  });
  for (let c = 0; c < 4; c++) [0, 0.3, 0.6, 0.75, 0.9].forEach((p, i) => golpe(audio.currentTime + 0.05 + c * 1.2 + p, i % 2 ? 620 : 520));
  $('#ondas').classList.add('suena');
  sonar.setAttribute('aria-pressed', 'true');
  sonar.textContent = 'Bajar el volumen';
  fin = setTimeout(callar, 5000);
});

// Enlaces sin página todavía
let reloj = 0;
$$('.pronto').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  $('#pronto').textContent = 'Próximamente';
  $('#pronto').classList.add('ver');
  clearTimeout(reloj);
  reloj = setTimeout(() => $('#pronto').classList.remove('ver'), 2200);
}));

// Boletín
$('#alta')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const aviso = $('#aviso'), correo = $('#correo'), boton = e.target.querySelector('button');
  if (!correo.value || !correo.checkValidity()) {
    aviso.textContent = 'Escribe un correo válido, por ejemplo tu@correo.com.';
    return;
  }
  boton.disabled = true;
  try {
    await api('POST', 'suscripcion', { correo: correo.value });
    aviso.textContent = 'Listo, tu correo quedó en la lista.';
    correo.value = '';
  } catch (error) { aviso.textContent = error.message; }
  boton.disabled = false;
});
