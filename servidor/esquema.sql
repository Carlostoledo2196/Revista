-- Revista Bulla: estructura de la base de datos (SQLite).
-- Se aplica sola al arrancar el servidor. Las fechas van en UTC, formato ISO 8601.

create table if not exists usuarios (
  id text primary key,
  correo text not null unique check (correo = lower(correo)),
  nombre text not null check (length(nombre) between 1 and 80),
  clave text not null, -- scrypt, nunca la contraseña
  rol text not null default 'lector' check (rol in ('lector', 'admin')),
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) strict;

create table if not exists sesiones (
  token text primary key, -- huella SHA-256 de la cookie
  usuario_id text not null references usuarios (id) on delete cascade,
  vence_en integer not null
) strict;
create index if not exists sesiones_usuario on sesiones (usuario_id);

-- Enlaces de un solo uso para elegir una contraseña nueva
create table if not exists enlaces_clave (
  token text primary key,
  usuario_id text not null unique references usuarios (id) on delete cascade,
  vence_en integer not null
) strict;

create table if not exists secciones (
  slug text primary key,
  nombre text not null,
  orden integer not null default 0
) strict;

create table if not exists historias (
  id text primary key,
  numero integer not null unique check (numero > 0),
  slug text not null unique check (slug <> '' and slug not glob '*[^a-z0-9-]*'),
  seccion text not null references secciones (slug) on update cascade,
  titulo text not null check (titulo <> ''),
  bajada text not null default '',
  autoria text not null default '',
  cuerpo text not null default '',
  fuentes text not null default '',
  imagen_url text not null default '',
  imagen_alt text not null default '',
  estado text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  publicada_en text,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actualizado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  check (estado = 'borrador' or (bajada <> '' and autoria <> '' and cuerpo <> '' and publicada_en is not null))
) strict;
create index if not exists historias_seccion on historias (seccion);

-- Lista para la futura página de episodios; todavía no tiene pantallas
create table if not exists episodios (
  id text primary key,
  titulo text not null check (titulo <> ''),
  seccion text not null default '', -- libre: hay temas como "libros" que no son secciones
  descripcion text not null default '',
  audio_url text not null default '',
  duracion_seg integer check (duracion_seg > 0),
  estado text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  publicada_en text,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  check (estado = 'borrador' or (audio_url <> '' and publicada_en is not null))
) strict;

-- Historias que cada lector guarda para después
create table if not exists guardadas (
  usuario_id text not null references usuarios (id) on delete cascade,
  historia_id text not null references historias (id) on delete cascade,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  primary key (usuario_id, historia_id)
) strict;
create index if not exists guardadas_historia on guardadas (historia_id);

create table if not exists suscriptores (
  id text primary key,
  correo text not null unique check (correo = lower(correo)),
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) strict;
