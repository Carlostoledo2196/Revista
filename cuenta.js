// Registro, entrada, datos del lector e historias guardadas
const avisar = (t) => { $('#mensaje').textContent = t; };

async function mostrarCuenta() {
  const { usuario } = await api('GET', 'yo');
  $('#fuera').hidden = !!usuario;
  $('#dentro').hidden = !usuario;
  $('#nueva-clave').hidden = true;
  $('#titulo').textContent = usuario ? `hola, ${usuario.nombre}` : 'mi cuenta';
  if (!usuario) return;
  $('#ir-admin').hidden = usuario.rol !== 'admin';
  $('#p-correo').textContent = usuario.correo;
  $('#p-nombre').value = usuario.nombre;
  const hs = await api('GET', 'guardadas');
  $('#sin-guardadas').hidden = hs.length > 0;
  $('#guardadas').replaceChildren(...hs.map((h) => tarjeta(h)));
}

// Envía un formulario, muestra el error si lo hay y evita envíos dobles
function alEnviar(id, accion) {
  $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, boton = f.querySelector('[type=submit]');
    boton.disabled = true;
    avisar('');
    try {
      await accion(Object.fromEntries(new FormData(f)));
      f.querySelectorAll('[type=password]').forEach((c) => { c.value = ''; });
    } catch (error) {
      avisar(error.message);
      $('#mensaje').scrollIntoView({ block: 'center' });
    }
    boton.disabled = false;
  });
}
alEnviar('#entrar', async (d) => { await api('POST', 'entrar', d); await mostrarCuenta(); });
alEnviar('#registro', async (d) => { await api('POST', 'registro', d); await mostrarCuenta(); });
alEnviar('#perfil', async (d) => { await api('PUT', 'yo', d); await mostrarCuenta(); avisar('Nombre guardado.'); });
alEnviar('#nueva-clave', async ({ clave }) => {
  await api('POST', 'clave', { token: location.hash.slice(7), clave });
  history.replaceState(null, '', location.pathname);
  await mostrarCuenta();
  avisar('Contraseña guardada. Ya estás dentro.');
});
$('#salir').addEventListener('click', async () => {
  try { await api('POST', 'salir'); await mostrarCuenta(); avisar('Cerraste la sesión.'); } catch (e) { avisar(e.message); }
});

function abrir() {
  if (location.hash.startsWith('#clave=')) {
    $('#fuera').hidden = $('#dentro').hidden = true;
    $('#nueva-clave').hidden = false;
  } else if ($('#fuera').hidden && $('#dentro').hidden) mostrarCuenta().catch((e) => avisar(e.message));
}
addEventListener('hashchange', abrir);
abrir();
