// Conexión a la base de datos, contraseñas y enlaces. Lo usan el servidor y gestion.mjs.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const RAIZ = join(import.meta.dirname, '..');
export const DATOS = process.env.BULLA_DATOS || join(RAIZ, 'datos');
export const IMAGENES = join(DATOS, 'imagenes');
mkdirSync(IMAGENES, { recursive: true });

export const db = new DatabaseSync(join(DATOS, 'bulla.db'));
db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 5000;');
db.exec(readFileSync(join(import.meta.dirname, 'esquema.sql'), 'utf8'));

export const uno = (sql, ...v) => db.prepare(sql).get(...v);
export const todos = (sql, ...v) => db.prepare(sql).all(...v);
export const hacer = (sql, ...v) => db.prepare(sql).run(...v);

// Primera vez: secciones y las seis historias de ejemplo, en borrador
if (!uno('select 1 from secciones')) {
  db.exec('begin');
  [['cultura', 'Cultura'], ['politica', 'Política'], ['datos', 'Datos']]
    .forEach(([slug, nombre], i) => hacer('insert into secciones values (?, ?, ?)', slug, nombre, i + 1));
  [
    ['instrucciones-para-leer-una-ley', 'politica', 'instrucciones para leer una ley', 'Artículo, parágrafo, inciso: dónde se esconde lo importante.'],
    ['la-ciudad-en-cinco-buses', 'datos', 'la ciudad en cinco buses', 'Cinco rutas, cinco horas de salida y una misma pregunta.'],
    ['el-lado-b-del-himno', 'cultura', 'el lado b del himno', 'Qué cantamos cuando decimos que cantamos lo mismo.'],
    ['quien-habla-en-el-congreso', 'datos', 'quién habla en el congreso', 'Explora los debates palabra por palabra y busca a tu representante.'],
    ['muros-que-contestan', 'cultura', 'muros que contestan', 'Un paseo por los murales que discuten entre sí en la misma cuadra.'],
    ['anatomia-de-un-voto', 'politica', 'anatomía de un voto', 'Sigue una papeleta desde la imprenta hasta el conteo final.'],
  ].forEach((h, i) => hacer('insert into historias (id, numero, slug, seccion, titulo, bajada) values (?, ?, ?, ?, ?, ?)', randomUUID(), i + 1, ...h));
  db.exec('commit');
}

const derivar = promisify(scrypt);
const COSTO = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function cifrar(clave) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${(await derivar(clave, sal, 32, COSTO)).toString('hex')}`;
}
export async function coincide(clave, guardada) {
  const [sal, huella] = guardada.split(':');
  return timingSafeEqual(await derivar(clave, Buffer.from(sal, 'hex'), 32, COSTO), Buffer.from(huella, 'hex'));
}

export const huella = (token) => createHash('sha256').update(token).digest('hex');
export const nuevoToken = () => randomBytes(32).toString('base64url');

export function enlaceClave(usuarioId) {
  const token = nuevoToken();
  hacer('insert or replace into enlaces_clave values (?, ?, ?)', huella(token), usuarioId, Date.now() + 24 * 3600e3);
  return `/cuenta.html#clave=${token}`;
}
