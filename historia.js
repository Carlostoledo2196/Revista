// Página de una historia publicada: /historia.html?h=direccion
const slugPedido = new URLSearchParams(location.search).get('h') || '';

// Enlaces [texto](https://…) dentro de un párrafo
function conEnlaces(texto) {
  const partes = [], re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let i = 0;
  for (const m of texto.matchAll(re)) {
    partes.push(texto.slice(i, m.index), crear('a', { href: m[2] }, m[1]));
    i = m.index + m[0].length;
  }
  return [...partes, texto.slice(i)];
}
const bloques = (t) => t.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
function cuerpo(t) {
  return bloques(t).map((b, i) => {
    if (b.startsWith('## ')) return crear('h2', {}, b.slice(3));
    if (b.startsWith('>')) return crear('blockquote', {}, crear('p', {}, ...conEnlaces(b.replace(/^>\s?/gm, ''))));
    return crear('p', i ? {} : { className: 'arranque' }, ...conEnlaces(b));
  });
}

async function botonGuardar(h) {
  const b = crear('button', { id: 'guardar', className: 'btn chip', type: 'button' });
  const pintar = () => { b.textContent = h.guardada ? 'Guardada' : 'Guardar para después'; b.setAttribute('aria-pressed', h.guardada); };
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await api(h.guardada ? 'DELETE' : 'PUT', `guardadas/${h.id}`);
      h.guardada = !h.guardada;
      pintar();
    } catch (e) {
      if (e.codigo === 401) return void (location.href = 'cuenta.html');
      b.textContent = e.message;
    }
    b.disabled = false;
  });
  pintar();
  return b;
}

(async () => {
  const caja = $('#historia');
  try {
    const h = await api('GET', `historias/${encodeURIComponent(slugPedido)}`);
    document.title = `${h.titulo} | Bulla`;
    $('meta[name=description]').content = h.bajada;
    const borrador = h.estado !== 'publicada';
    caja.replaceChildren(...[
      borrador ? crear('p', { className: 'mensaje' }, 'Vista previa de un borrador. Solo la ve el equipo.') : null,
      crear('div', { className: 'ficha' }, crear('span', {}, `#${String(h.numero).padStart(2, '0')}`), crear('span', {}, h.seccion_nombre.toUpperCase())),
      crear('h1', {}, h.titulo),
      crear('div', { className: 'articulo-entrada' },
        crear('div', { className: 'articulo-datos' },
          crear('p', { className: 'bajada' }, h.bajada),
          crear('p', { className: 'firma' }, h.autoria ? `Por: ${h.autoria}` : 'Autoría pendiente', crear('br'), h.publicada_en ? fecha(h.publicada_en) : 'Sin publicar'),
          borrador ? null : await botonGuardar(h)),
        h.imagen_url ? crear('div', { className: 'articulo-dibujo' }, crear('img', { src: h.imagen_url, alt: h.imagen_alt })) : null),
      crear('div', { className: 'texto' }, ...cuerpo(h.cuerpo)),
      h.fuentes ? crear('section', { className: 'fuentes' }, crear('h2', {}, 'fuentes y créditos'), ...bloques(h.fuentes).map((b) => crear('p', {}, ...conEnlaces(b)))) : null,
    ].filter(Boolean));
    const otras = (await api('GET', 'historias')).filter((o) => o.id !== h.id).slice(0, 3);
    if (otras.length) {
      $('#seguir .rejilla').append(...otras.map((o) => tarjeta(o)));
      $('#seguir').hidden = false;
    }
  } catch (e) {
    caja.replaceChildren(crear('h1', {}, 'no está aquí'), crear('p', { className: 'bajada' }, e.message), crear('p', {}, crear('a', { href: 'index.html#archivo' }, 'Volver a las historias')));
  }
})();
