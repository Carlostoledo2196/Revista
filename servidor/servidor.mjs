// Servidor de Bulla: entrega las páginas y responde en /api. Sin dependencias (Node 22.13 o superior).
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { RAIZ, IMAGENES, db, uno, todos, hacer, cifrar, coincide, huella, nuevoToken, enlaceClave } from './base.mjs';

const PUERTO = Number(process.env.PORT || 8000);
const HTTPS = process.env.BULLA_HTTPS === '1'; // ponlo en 1 al publicar con https
const DIAS = 30;

class Falla extends Error { constructor(codigo, texto) { super(texto); this.codigo = codigo; } }
const falla = (codigo, texto) => { throw new Falla(codigo, texto); };

// ---------- Validación ----------
const texto = (v, max, nombre) => {
  if (v == null) return '';
  if (typeof v !== 'string' || v.length > max) falla(400, `Revisa el campo ${nombre}: es demasiado largo o no es texto.`);
  return v.trim();
};
const correoDe = (v) => {
  const c = texto(v, 254, 'correo').toLowerCase();
  return /^[^@\s,;"<>]+@[^@\s,;"<>]+\.[^@\s,;"<>]+$/.test(c) ? c : falla(400, 'Escribe un correo válido.');
};
const claveDe = (v) => (typeof v === 'string' && v.length >= 10 && v.length <= 200 ? v : falla(400, 'La contraseña debe tener al menos 10 caracteres.'));
const aSlug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Límite de intentos, en memoria
const intentos = new Map();
function limitar(k, max, minutos) {
  const ahora = Date.now();
  if (intentos.size > 10000) for (const [c, v] of intentos) if (v.hasta < ahora) intentos.delete(c);
  let i = intentos.get(k);
  if (!i || i.hasta < ahora) intentos.set(k, i = { n: 0, hasta: ahora + minutos * 60e3 });
  if (++i.n > max) falla(429, 'Demasiados intentos. Espera unos minutos y vuelve a probar.');
}

// ---------- Sesiones ----------
const cookie = (valor, edad) => `bulla=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${edad}${HTTPS ? '; Secure' : ''}`;
const tokenDe = (req) => /(?:^|;\s*)bulla=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
function quien(req) {
  const t = tokenDe(req);
  return t ? uno(`select u.id, u.correo, u.nombre, u.rol from sesiones s join usuarios u on u.id = s.usuario_id
    where s.token = ? and s.vence_en > ?`, huella(t), Date.now()) : undefined;
}
function abrirSesion(res, usuarioId) {
  hacer('delete from sesiones where vence_en < ?', Date.now());
  const t = nuevoToken();
  hacer('insert into sesiones values (?, ?, ?)', huella(t), usuarioId, Date.now() + DIAS * 864e5);
  res.setHeader('Set-Cookie', cookie(t, DIAS * 86400));
}
const SENUELO = await cifrar(nuevoToken()); // iguala el tiempo de respuesta cuando el correo no existe

// ---------- Historias ----------
const TARJETA = 'h.id, h.numero, h.slug, h.seccion, s.nombre as seccion_nombre, h.titulo, h.bajada, h.imagen_url, h.imagen_alt, h.publicada_en';
const DESDE = 'from historias h join secciones s on s.slug = h.seccion';

function guardarHistoria(d, previa) {
  const h = {
    titulo: texto(d.titulo, 200, 'título') || falla(400, 'Escribe un título.'),
    seccion: texto(d.seccion, 60, 'sección'),
    bajada: texto(d.bajada, 400, 'bajada'),
    autoria: texto(d.autoria, 200, 'autoría'),
    cuerpo: texto(d.cuerpo, 200000, 'texto'),
    fuentes: texto(d.fuentes, 20000, 'fuentes'),
    imagen_url: texto(d.imagen_url, 200, 'imagen'),
    imagen_alt: texto(d.imagen_alt, 300, 'descripción de la imagen'),
    estado: d.estado === 'publicada' ? 'publicada' : 'borrador',
  };
  if (!uno('select 1 from secciones where slug = ?', h.seccion)) falla(400, 'Elige una sección.');
  if (h.imagen_url && !/^\/imagenes\/[\w-]+\.(jpg|png|webp)$/.test(h.imagen_url)) falla(400, 'Sube la imagen desde este formulario.');
  h.slug = aSlug(texto(d.slug, 120, 'dirección') || h.titulo) || falla(400, 'Escribe una dirección con letras o números.');
  h.numero = d.numero ? Number(d.numero) : previa?.numero ?? uno('select coalesce(max(numero), 0) + 1 as n from historias').n;
  if (!Number.isInteger(h.numero) || h.numero < 1 || h.numero > 1e6) falla(400, 'El número debe ser un entero mayor que cero.');
  if (h.estado === 'publicada') {
    const faltan = [['bajada', 'la bajada'], ['autoria', 'la autoría'], ['cuerpo', 'el texto']].filter(([k]) => !h[k]).map(([, n]) => n);
    if (faltan.length) falla(400, `Para publicar falta ${new Intl.ListFormat('es').format(faltan)}.`);
  }
  const ahora = new Date().toISOString();
  h.publicada_en = previa?.publicada_en ?? (h.estado === 'publicada' ? ahora : null);
  h.actualizado_en = ahora;
  const id = previa?.id ?? randomUUID(), campos = Object.keys(h);
  if (uno('select 1 from historias where slug = ? and id <> ?', h.slug, id)) falla(409, 'Ya hay otra historia con esa dirección.');
  if (uno('select 1 from historias where numero = ? and id <> ?', h.numero, id)) falla(409, 'Ya hay otra historia con ese número.');
  if (previa) hacer(`update historias set ${campos.map((c) => `${c} = ?`).join(', ')} where id = ?`, ...Object.values(h), id);
  else hacer(`insert into historias (id, ${campos.join(', ')}) values (?${', ?'.repeat(campos.length)})`, id, ...Object.values(h));
  return uno('select * from historias where id = ?', id);
}

const FORMATOS = [
  ['jpg', (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff'],
  ['png', (b) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'],
  ['webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
];

// ---------- Rutas ----------
// Todo lo que empieza por /api/admin/ exige rol admin; se revisa en un solo lugar, en atender().
const rutas = {
  'GET /api/yo': ({ yo }) => ({ usuario: yo ?? null }),
  'POST /api/registro': async ({ d, res, ip }) => {
    limitar(`registro ${ip}`, 20, 60);
    const correo = correoDe(d.correo), clave = claveDe(d.clave);
    const nombre = texto(d.nombre, 80, 'nombre') || falla(400, 'Escribe tu nombre.');
    const id = randomUUID(), cifrada = await cifrar(clave);
    if (uno('select 1 from usuarios where correo = ?', correo)) falla(409, 'Ya hay una cuenta con ese correo. Entra con tu contraseña.');
    hacer('insert into usuarios (id, correo, nombre, clave) values (?, ?, ?, ?)', id, correo, nombre, cifrada);
    abrirSesion(res, id);
    return { usuario: { id, correo, nombre, rol: 'lector' } };
  },
  'POST /api/entrar': async ({ d, res, ip }) => {
    const correo = correoDe(d.correo);
    limitar(`entrar ${ip}`, 100, 15);
    limitar(`entrar ${correo}`, 10, 15);
    const u = uno('select * from usuarios where correo = ?', correo);
    const bien = await coincide(typeof d.clave === 'string' ? d.clave.slice(0, 200) : '', u?.clave ?? SENUELO);
    if (!u || !bien) falla(401, 'El correo o la contraseña no coinciden.');
    intentos.delete(`entrar ${correo}`);
    abrirSesion(res, u.id);
    return { usuario: { id: u.id, correo, nombre: u.nombre, rol: u.rol } };
  },
  'POST /api/salir': ({ req, res }) => {
    const t = tokenDe(req);
    if (t) hacer('delete from sesiones where token = ?', huella(t));
    res.setHeader('Set-Cookie', cookie('', 0));
  },
  'POST /api/clave': async ({ d, res, ip }) => {
    limitar(`clave ${ip}`, 20, 15);
    const cifrada = await cifrar(claveDe(d.clave));
    const e = uno('delete from enlaces_clave where token = ? returning *', huella(texto(d.token, 100, 'enlace')));
    if (!e || e.vence_en < Date.now()) falla(400, 'Este enlace ya se usó o venció. Pide uno nuevo.');
    hacer('update usuarios set clave = ? where id = ?', cifrada, e.usuario_id);
    hacer('delete from sesiones where usuario_id = ?', e.usuario_id);
    abrirSesion(res, e.usuario_id);
  },
  'PUT /api/yo': ({ d, yo }) => {
    if (!yo) falla(401, 'Entra a tu cuenta.');
    hacer('update usuarios set nombre = ? where id = ?', texto(d.nombre, 80, 'nombre') || falla(400, 'Escribe tu nombre.'), yo.id);
  },
  'GET /api/historias': () => todos(`select ${TARJETA} ${DESDE} where h.estado = 'publicada' order by h.numero desc`),
  'GET /api/historias/:x': ({ x, yo }) => {
    const h = uno(`select ${TARJETA}, h.autoria, h.cuerpo, h.fuentes, h.estado ${DESDE} where h.slug = ?`, x);
    if (!h || (h.estado !== 'publicada' && yo?.rol !== 'admin')) falla(404, 'No encontramos esa historia.');
    return { ...h, guardada: !!(yo && uno('select 1 from guardadas where usuario_id = ? and historia_id = ?', yo.id, h.id)) };
  },
  'GET /api/guardadas': ({ yo }) => {
    if (!yo) falla(401, 'Entra a tu cuenta.');
    return todos(`select ${TARJETA} ${DESDE} join guardadas g on g.historia_id = h.id
      where g.usuario_id = ? and h.estado = 'publicada' order by g.creado_en desc`, yo.id);
  },
  'PUT /api/guardadas/:x': ({ x, yo }) => {
    if (!yo) falla(401, 'Entra a tu cuenta para guardar historias.');
    if (!uno("select 1 from historias where id = ? and estado = 'publicada'", x)) falla(404, 'No encontramos esa historia.');
    hacer('insert or ignore into guardadas (usuario_id, historia_id) values (?, ?)', yo.id, x);
  },
  'DELETE /api/guardadas/:x': ({ x, yo }) => {
    if (!yo) falla(401, 'Entra a tu cuenta.');
    hacer('delete from guardadas where usuario_id = ? and historia_id = ?', yo.id, x);
  },
  'POST /api/suscripcion': ({ d, ip }) => {
    limitar(`boletin ${ip}`, 20, 60);
    hacer('insert or ignore into suscriptores (id, correo) values (?, ?)', randomUUID(), correoDe(d.correo));
  },

  'GET /api/admin/historias': () => ({
    secciones: todos('select slug, nombre from secciones order by orden'),
    historias: todos('select * from historias order by numero desc'),
  }),
  'POST /api/admin/historias': ({ d }) => guardarHistoria(d),
  'PUT /api/admin/historias/:x': ({ d, x }) => guardarHistoria(d, uno('select * from historias where id = ?', x) ?? falla(404, 'Esa historia ya no existe.')),
  'DELETE /api/admin/historias/:x': ({ x }) => { hacer('delete from historias where id = ?', x); },
  'POST /api/admin/imagenes': ({ cuerpo }) => {
    const f = FORMATOS.find(([, es]) => es(cuerpo)) ?? falla(400, 'La imagen debe ser JPG, PNG o WebP.');
    const nombre = `${randomUUID()}.${f[0]}`;
    writeFileSync(join(IMAGENES, nombre), cuerpo);
    return { url: `/imagenes/${nombre}` };
  },
  'GET /api/admin/usuarios': () => todos('select id, correo, nombre, rol, creado_en from usuarios order by creado_en desc'),
  'PUT /api/admin/usuarios/:x': ({ d, x }) => {
    if (!['lector', 'admin'].includes(d.rol)) falla(400, 'Ese rol no existe.');
    if (d.rol !== 'admin' && !uno("select 1 from usuarios where rol = 'admin' and id <> ?", x)) falla(409, 'La revista necesita al menos un admin.');
    hacer('update usuarios set rol = ? where id = ?', d.rol, x);
  },
  'POST /api/admin/usuarios/:x': ({ x }) => {
    if (!uno('select 1 from usuarios where id = ?', x)) falla(404, 'Esa cuenta ya no existe.');
    return { enlace: enlaceClave(x) };
  },
  'GET /api/admin/suscriptores': () => todos('select id, correo, creado_en from suscriptores order by creado_en desc'),
  'DELETE /api/admin/suscriptores/:x': ({ x }) => { hacer('delete from suscriptores where id = ?', x); },
};

async function leer(req, max) {
  const partes = []; let n = 0;
  for await (const p of req) { if ((n += p.length) > max) falla(413, 'El archivo o el texto pesa demasiado.'); partes.push(p); }
  return Buffer.concat(partes);
}

async function atender(req, res, ruta) {
  const metodo = req.method === 'HEAD' ? 'GET' : req.method;
  let accion = rutas[`${metodo} ${ruta}`], x;
  if (!accion) {
    const corte = ruta.lastIndexOf('/');
    x = ruta.slice(corte + 1);
    accion = x && !x.startsWith(':') ? rutas[`${metodo} ${ruta.slice(0, corte)}/:x`] : null;
  }
  const yo = quien(req);
  if (ruta.startsWith('/api/admin/') && yo?.rol !== 'admin') falla(yo ? 403 : 401, 'Esta parte es solo para el equipo de Bulla.');
  if (!accion) falla(404, 'Esa dirección no existe.');
  let d = {}, cuerpo;
  if (metodo !== 'GET') {
    // Otra web no puede actuar con la sesión de un lector
    const origen = req.headers.origin;
    if (origen && URL.parse(origen)?.host !== req.headers.host) falla(403, 'Petición no permitida.');
    const imagen = ruta === '/api/admin/imagenes';
    cuerpo = await leer(req, imagen ? 5 * 1024 * 1024 : 1024 * 1024);
    if (!imagen && cuerpo.length) {
      try { d = JSON.parse(cuerpo); } catch { falla(400, 'Petición mal formada.'); }
      if (!d || typeof d !== 'object') falla(400, 'Petición mal formada.');
    }
  }
  const r = await accion({ d, x, yo, req, res, cuerpo, ip: req.socket.remoteAddress });
  responder(res, 200, r ?? { bien: true });
}
function responder(res, codigo, datos) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}

// ---------- Archivos: solo lo que forma parte de la web ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
function archivo(req, res, ruta) {
  if (ruta === '/') ruta = '/index.html';
  const m = /^\/(?:(historias|fonts|imagenes)\/)?([\w-]+\.(?:html|css|js|woff2|jpg|png|webp))$/.exec(ruta);
  const donde = m && (m[1] === 'imagenes' ? join(IMAGENES, m[2]) : join(RAIZ, m[1] ?? '', m[2]));
  const info = donde && statSync(donde, { throwIfNoEntry: false });
  if (!info?.isFile()) falla(404, 'Esa página no existe.');
  res.writeHead(200, { 'Content-Type': TIPOS[extname(donde)], 'Content-Length': info.size, 'Cache-Control': m[1] === 'fonts' || m[1] === 'imagenes' ? 'public, max-age=604800' : 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(donde).on('error', () => res.destroy()).pipe(res);
}

createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  try {
    const ruta = req.url.split('?')[0];
    if (ruta.startsWith('/api/')) await atender(req, res, ruta);
    else if (req.method === 'GET' || req.method === 'HEAD') archivo(req, res, ruta);
    else falla(405, 'Petición no permitida.');
  } catch (e) {
    if (!(e instanceof Falla)) console.error(e);
    if (res.headersSent) return res.destroy();
    if (e.codigo === 413) res.setHeader('Connection', 'close');
    responder(res, e instanceof Falla ? e.codigo : 500, { error: e instanceof Falla ? e.message : 'Algo falló de nuestro lado. Vuelve a intentarlo.' });
  }
}).listen(PUERTO, () => console.log(`Bulla está en http://localhost:${PUERTO}`));
process.on('SIGTERM', () => { db.close(); process.exit(0); });
