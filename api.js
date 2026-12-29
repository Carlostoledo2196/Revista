// Único punto de contacto con el servidor. Si se cambia de servicio, se cambia aquí.
async function api(metodo, ruta, datos) {
  const esArchivo = datos instanceof Blob;
  let r;
  try {
    r = await fetch(`/api/${ruta}`, {
      method: metodo,
      headers: datos && !esArchivo ? { 'Content-Type': 'application/json' } : {},
      body: esArchivo ? datos : datos && JSON.stringify(datos),
    });
  } catch { throw new Error('No hay conexión. Revisa tu internet y vuelve a intentarlo.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw Object.assign(new Error(d?.error || 'El servidor de Bulla no está disponible.'), { codigo: r.status });
  return d;
}

// Crea un elemento. El contenido siempre entra como texto, nunca como HTML.
function crear(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...hijos.filter((h) => h != null));
  return e;
}

const fecha = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });

function tarjeta(h, dibujo) {
  const a = crear('article', { className: 'card historia' },
    crear('div', { className: 'ficha' }, crear('span', {}, `#${String(h.numero).padStart(2, '0')}`), crear('span', {}, h.seccion_nombre.toUpperCase())),
    h.imagen_url ? crear('img', { src: h.imagen_url, alt: '', loading: 'lazy' }) : dibujo ?? crear('div', { className: 'sin-imagen', 'aria-hidden': 'true' }, h.titulo[0]),
    crear('h3', {}, crear('a', { className: 't', href: `/historia.html?h=${encodeURIComponent(h.slug)}` }, h.titulo)),
    crear('p', {}, h.bajada));
  a.dataset.cat = h.seccion;
  return a;
}
