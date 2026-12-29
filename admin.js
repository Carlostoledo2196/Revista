// Panel de admin. El servidor revisa el rol en cada petición; aquí solo se dibuja.
const avisar = (t) => { $('#mensaje').textContent = t; };
let yo, historias = [], editando = null, imagenUrl = '';

const boton = (texto, accion, clase = 'btn chip') => {
  const b = crear('button', { className: clase, type: 'button' }, texto);
  b.addEventListener('click', async () => {
    b.disabled = true;
    avisar('');
    try { await accion(b); } catch (e) { avisar(e.message); $('#mensaje').scrollIntoView({ block: 'center' }); }
    b.disabled = false;
  });
  return b;
};
// Pide un segundo toque antes de borrar
const botonBorrar = (texto, accion) => {
  let seguro = 0;
  return boton(texto, async (b) => {
    if (!seguro) {
      b.textContent = 'Toca otra vez para confirmar';
      seguro = setTimeout(() => { seguro = 0; b.textContent = texto; }, 4000);
      return;
    }
    clearTimeout(seguro);
    seguro = 0;
    b.textContent = texto;
    await accion();
  });
};
const fila = (nombre, detalle, ...acciones) => crear('li', { className: 'fila' },
  crear('div', { className: 'fila-datos' }, crear('p', { className: 'fila-nombre' }, nombre), crear('p', { className: 'fila-detalle' }, detalle)),
  crear('div', { className: 'acciones' }, ...acciones));
const vacio = (texto) => [crear('li', { className: 'fila' }, texto)];

// ---------- Historias ----------
async function cargarPanelHistorias() {
  const d = await api('GET', 'admin/historias');
  historias = d.historias;
  const nombres = Object.fromEntries(d.secciones.map((s) => [s.slug, s.nombre]));
  $('#h-seccion').replaceChildren(...d.secciones.map((s) => crear('option', { value: s.slug }, s.nombre)));
  $('#lista-historias').replaceChildren(...(historias.length ? historias.map((h) => {
    const publicada = h.estado === 'publicada';
    return fila(h.titulo, `#${String(h.numero).padStart(2, '0')} · ${nombres[h.seccion]} · ${publicada ? `Publicada el ${fecha(h.publicada_en)}` : 'Borrador'}`,
      boton('Editar', () => abrirEditor(h)),
      crear('a', { className: 'btn chip', href: `historia.html?h=${encodeURIComponent(h.slug)}` }, publicada ? 'Ver' : 'Vista previa'),
      publicada ? boton('Despublicar', async () => { await api('PUT', `admin/historias/${h.id}`, { ...h, estado: 'borrador' }); await cargarPanelHistorias(); }) : null,
      botonBorrar('Borrar', async () => { await api('DELETE', `admin/historias/${h.id}`); await cargarPanelHistorias(); }));
  }) : vacio('Todavía no hay historias.')));
}

function pintarImagen() {
  $('#h-vista').hidden = $('#h-quitar').hidden = !imagenUrl;
  if (imagenUrl) $('#h-vista').src = imagenUrl;
}
function abrirEditor(h) {
  editando = h ?? null;
  const f = $('#editor');
  f.reset();
  if (h) for (const c of f.elements) if (c.name) c.value = h[c.name];
  imagenUrl = h?.imagen_url ?? '';
  pintarImagen();
  $('#editor-mensaje').textContent = '';
  $('#editor-titulo').textContent = h ? 'editar historia' : 'nueva historia';
  f.querySelector('[data-estado=borrador]').textContent = h?.estado === 'publicada' ? 'Pasar a borrador' : 'Guardar borrador';
  f.querySelector('[data-estado=publicada]').textContent = h?.estado === 'publicada' ? 'Guardar cambios' : 'Publicar';
  $('#parte-historias').hidden = true;
  f.hidden = false;
  $('#h-titulo').focus();
}
function cerrarEditor() {
  $('#editor').hidden = true;
  $('#parte-historias').hidden = false;
}
$('#nueva').addEventListener('click', () => abrirEditor());
$('#cancelar').addEventListener('click', cerrarEditor);
$('#h-quitar').addEventListener('click', () => { imagenUrl = ''; $('#h-imagen').value = ''; pintarImagen(); });
$('#editor').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, botones = f.querySelectorAll('button'), archivo = $('#h-imagen').files[0];
  const d = { ...Object.fromEntries(new FormData(f)), estado: e.submitter?.dataset.estado ?? 'borrador' };
  botones.forEach((b) => { b.disabled = true; });
  $('#editor-mensaje').textContent = '';
  try {
    if (archivo) {
      if (archivo.size > 5 * 1024 * 1024) throw new Error('La imagen pesa más de 5 MB.');
      imagenUrl = (await api('POST', 'admin/imagenes', archivo)).url;
      $('#h-imagen').value = '';
      pintarImagen();
    }
    await api(editando ? 'PUT' : 'POST', `admin/historias${editando ? `/${editando.id}` : ''}`, { ...d, imagen_url: imagenUrl });
    await cargarPanelHistorias();
    cerrarEditor();
    avisar(d.estado === 'publicada' ? 'Historia publicada.' : 'Borrador guardado.');
  } catch (error) { $('#editor-mensaje').textContent = error.message; }
  botones.forEach((b) => { b.disabled = false; });
});

// ---------- Usuarios ----------
async function cargarUsuarios() {
  const us = await api('GET', 'admin/usuarios');
  $('#lista-usuarios').replaceChildren(...us.map((u) => {
    const esAdmin = u.rol === 'admin';
    const f = fila(u.nombre, `${u.correo} · ${esAdmin ? 'Admin' : 'Lector'} · desde el ${fecha(u.creado_en)}`,
      boton('Enlace de contraseña', async () => {
        const { enlace } = await api('POST', `admin/usuarios/${u.id}`);
        f.querySelector('.campo')?.remove();
        const c = crear('input', { readOnly: true, value: location.origin + enlace, 'aria-label': `Enlace para ${u.nombre}` });
        f.append(crear('div', { className: 'campo' }, c, crear('span', { className: 'ayuda' }, 'Cópialo y envíaselo solo a esa persona. Sirve una vez y vence en 24 horas.')));
        c.select();
      }),
      u.id === yo.id ? null : botonBorrar(esAdmin ? 'Quitar admin' : 'Hacer admin', async () => {
        await api('PUT', `admin/usuarios/${u.id}`, { rol: esAdmin ? 'lector' : 'admin' });
        await cargarUsuarios();
      }));
    return f;
  }));
}

// ---------- Boletín ----------
let correos = [];
async function cargarSuscriptores() {
  correos = await api('GET', 'admin/suscriptores');
  $('#descargar').hidden = !correos.length;
  $('#lista-suscriptores').replaceChildren(...(correos.length ? correos.map((s) =>
    fila(s.correo, `Desde el ${fecha(s.creado_en)}`, botonBorrar('Quitar', async () => { await api('DELETE', `admin/suscriptores/${s.id}`); await cargarSuscriptores(); })))
    : vacio('Todavía no hay correos en la lista.')));
}
$('#descargar').addEventListener('click', () => {
  // Un correo que empiece por =, +, - o @ se marca como texto para que la hoja de cálculo no lo ejecute
  const filas = correos.map((s) => `${/^[=+\-@]/.test(s.correo) ? "'" : ''}${s.correo},${s.creado_en}`);
  const url = URL.createObjectURL(new Blob([['correo,desde', ...filas].join('\n')], { type: 'text/csv' }));
  crear('a', { href: url, download: 'suscriptores-bulla.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ---------- Partes ----------
const cargar = { historias: cargarPanelHistorias, usuarios: cargarUsuarios, suscriptores: cargarSuscriptores };
async function abrirParte(k) {
  avisar('');
  $$('[data-parte]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.parte === k));
  $('#editor').hidden = true;
  Object.keys(cargar).forEach((p) => { $(`#parte-${p}`).hidden = p !== k; });
  try { await cargar[k](); } catch (e) { avisar(e.message); }
}
$$('[data-parte]').forEach((b) => b.addEventListener('click', () => abrirParte(b.dataset.parte)));

(async () => {
  try {
    yo = (await api('GET', 'yo')).usuario;
    if (!yo) return location.replace('cuenta.html');
    if (yo.rol !== 'admin') return avisar('Esta parte es solo para el equipo de Bulla.');
    $('#panel-admin').hidden = false;
    await abrirParte('historias');
  } catch (e) { avisar(e.message); }
})();
