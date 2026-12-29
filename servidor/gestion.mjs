// Tareas desde la terminal, en el computador donde corre el servidor:
//   node servidor/gestion.mjs admin correo@ejemplo.com   convierte una cuenta en admin
//   node servidor/gestion.mjs clave correo@ejemplo.com   crea un enlace para cambiar su contraseña
import { uno, hacer, enlaceClave } from './base.mjs';

const [tarea, correo = ''] = process.argv.slice(2);
if (!['admin', 'clave'].includes(tarea) || !correo) {
  console.log('Uso: node servidor/gestion.mjs admin|clave correo@ejemplo.com');
  process.exit(1);
}
const u = uno('select id from usuarios where correo = ?', correo.trim().toLowerCase());
if (!u) {
  console.log('No hay una cuenta con ese correo. Créala primero en /cuenta.html.');
  process.exit(1);
}
if (tarea === 'admin') {
  hacer("update usuarios set rol = 'admin' where id = ?", u.id);
  console.log('Listo: esa cuenta ya es admin. Abre /admin.html.');
} else {
  console.log(`Enlace de un solo uso, vence en 24 horas. Ponlo después de la dirección de la web:\n${enlaceClave(u.id)}`);
}
