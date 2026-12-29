// Prueba de cuentas y permisos con una base temporal: node servidor/prueba.mjs
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const BULLA_DATOS = mkdtempSync(join(tmpdir(), 'bulla-')), PORT = '8123', base = `http://localhost:${PORT}`;
const env = { ...process.env, BULLA_DATOS, PORT };
const srv = spawn(process.execPath, [join(import.meta.dirname, 'servidor.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.once('data', r));

async function pedir(metodo, ruta, datos, cookie = '', mas = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { cookie, ...mas }, body: datos instanceof Uint8Array ? datos : datos && JSON.stringify(datos) });
  return { n: r.status, d: await r.json().catch(() => null), c: (r.headers.get('set-cookie') || '').split(';')[0], h: r.headers };
}
const da = async (n, ...p) => { const r = await pedir(...p); assert.equal(r.n, n, `${p[0]} ${p[1]}: ${r.n} ${JSON.stringify(r.d)}`); return r; };
const clave = 'una clave larga';

try {
  // Cuentas
  const ana = await da(200, 'POST', '/api/registro', { nombre: 'Ana', correo: ' Ana@Prueba.test', clave, rol: 'admin' });
  assert.equal(ana.d.usuario.rol, 'lector');
  assert.match(ana.h.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const luz = await da(200, 'POST', '/api/registro', { nombre: 'Luz', correo: 'luz@prueba.test', clave });
  await da(409, 'POST', '/api/registro', { nombre: 'Ana', correo: 'ana@prueba.test', clave });
  await da(400, 'POST', '/api/registro', { nombre: 'B', correo: 'b@prueba.test', clave: 'corta' });
  await da(401, 'POST', '/api/entrar', { correo: 'ana@prueba.test', clave: 'otra' });
  await da(401, 'POST', '/api/entrar', { correo: 'nadie@prueba.test', clave });
  await da(200, 'POST', '/api/entrar', { correo: 'ANA@prueba.test', clave });
  await da(403, 'POST', '/api/entrar', { correo: 'ana@prueba.test', clave }, '', { origin: 'https://otra.test' });

  // Nadie sin rol admin entra al panel
  const rutasAdmin = [['GET', 'historias'], ['POST', 'historias'], ['PUT', 'historias/x'], ['DELETE', 'historias/x'], ['POST', 'imagenes'],
    ['GET', 'usuarios'], ['PUT', `usuarios/${luz.d.usuario.id}`], ['POST', `usuarios/${ana.d.usuario.id}`], ['GET', 'suscriptores'], ['DELETE', 'suscriptores/x']];
  for (const [m, r] of rutasAdmin) {
    await da(401, m, `/api/admin/${r}`, m === 'GET' ? undefined : { rol: 'admin' });
    await da(403, m, `/api/admin/${r}`, m === 'GET' ? undefined : { rol: 'admin' }, luz.c);
  }

  // Primer admin, desde la terminal
  execFileSync(process.execPath, [join(import.meta.dirname, 'gestion.mjs'), 'admin', 'ana@prueba.test'], { env });
  const { d: panel } = await da(200, 'GET', '/api/admin/historias', undefined, ana.c);
  assert.equal(panel.historias.length, 6);

  // Borrador, publicación y lectura
  const h = panel.historias[0];
  assert.deepEqual((await da(200, 'GET', '/api/historias')).d, []);
  await da(404, 'GET', `/api/historias/${h.slug}`, undefined, luz.c);
  await da(400, 'PUT', `/api/admin/historias/${h.id}`, { ...h, estado: 'publicada' }, ana.c);
  await da(200, 'PUT', `/api/admin/historias/${h.id}`, { ...h, autoria: 'A', cuerpo: 'B', estado: 'publicada' }, ana.c);
  await da(200, 'GET', `/api/historias/${h.slug}`);
  const nueva = await da(200, 'POST', '/api/admin/historias', { titulo: '¿Qué pasó, Bogotá?', seccion: 'cultura' }, ana.c);
  assert.equal(nueva.d.slug, 'que-paso-bogota');
  assert.equal(nueva.d.numero, 7);
  await da(409, 'POST', '/api/admin/historias', { titulo: 'Qué pasó Bogotá', seccion: 'cultura' }, ana.c);
  await da(200, 'DELETE', `/api/admin/historias/${nueva.d.id}`, undefined, ana.c);

  // Guardadas: cada quien ve las suyas
  await da(401, 'PUT', `/api/guardadas/${h.id}`);
  await da(200, 'PUT', `/api/guardadas/${h.id}`, undefined, luz.c);
  assert.equal((await da(200, 'GET', '/api/guardadas', undefined, luz.c)).d.length, 1);
  assert.equal((await da(200, 'GET', '/api/guardadas', undefined, ana.c)).d.length, 0);

  // Imágenes: se revisa el contenido, no el nombre
  await da(400, 'POST', '/api/admin/imagenes', Buffer.from('<svg onload=1>'), ana.c);
  const img = await da(200, 'POST', '/api/admin/imagenes', Buffer.from('89504e470d0a1a0a00', 'hex'), ana.c);
  await da(200, 'GET', img.d.url);

  // Roles y contraseña
  await da(409, 'PUT', `/api/admin/usuarios/${ana.d.usuario.id}`, { rol: 'lector' }, ana.c);
  const { d: { enlace } } = await da(200, 'POST', `/api/admin/usuarios/${luz.d.usuario.id}`, {}, ana.c);
  const token = enlace.split('=')[1];
  await da(200, 'POST', '/api/clave', { token, clave: 'clave nueva larga' });
  await da(400, 'POST', '/api/clave', { token, clave: 'clave nueva larga' });
  assert.equal((await da(200, 'GET', '/api/yo', undefined, luz.c)).d.usuario, null, 'cambiar la clave cierra las sesiones viejas');
  await da(401, 'POST', '/api/entrar', { correo: 'luz@prueba.test', clave });
  await da(200, 'POST', '/api/entrar', { correo: 'luz@prueba.test', clave: 'clave nueva larga' });

  // Boletín
  await da(200, 'POST', '/api/suscripcion', { correo: 'eva@prueba.test' });
  await da(200, 'POST', '/api/suscripcion', { correo: 'EVA@prueba.test' });
  await da(400, 'POST', '/api/suscripcion', { correo: 'eva' });
  assert.equal((await da(200, 'GET', '/api/admin/suscriptores', undefined, ana.c)).d.length, 1);

  // La base y el código del servidor no se pueden descargar
  for (const r of ['/datos/bulla.db', '/servidor/servidor.mjs', '/CLAUDE.md', '/imagenes/../bulla.db', '/..%2fbulla.db', '/.gitignore']) await da(404, 'GET', r);
  for (const r of ['/', '/cuenta.html', '/admin.html', '/historia.html', '/historias/plantilla.html', '/fonts/caprasimo.woff2']) await da(200, 'GET', r);

  // Límite de intentos
  for (let i = 0; i < 10; i++) await da(401, 'POST', '/api/entrar', { correo: 'freno@prueba.test', clave });
  await da(429, 'POST', '/api/entrar', { correo: 'freno@prueba.test', clave });

  // Salir
  await da(200, 'POST', '/api/salir', {}, ana.c);
  await da(401, 'GET', '/api/admin/usuarios', undefined, ana.c);
  console.log('Cuentas y permisos: todo bien');
} finally {
  srv.kill();
  rmSync(BULLA_DATOS, { recursive: true, force: true });
}
