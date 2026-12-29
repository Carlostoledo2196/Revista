# Bulla: revista digital de cultura y política

Sitio en español (Colombia). HTML, CSS y JavaScript sin framework, sin dependencias y sin paso de compilación, con un servidor propio en Node. "Bulla" es un nombre provisional.

## Archivos

- `index.html`: portada.
- `historias/`: una página por historia. `plantilla.html` es la base para crear otras.
- `styles.css`: todos los estilos, por secciones. No usar estilos en línea.
- `script.js`: filtro de historias, juego del año, cacerolazo, avisos y formulario. Lo comparten la portada y los artículos.
- `api.js`: único punto de contacto de las páginas con el servidor. Va antes de `script.js`.
- `cuenta.html` y `cuenta.js`: registro, entrada, datos del lector e historias guardadas.
- `admin.html` y `admin.js`: panel para historias, usuarios y boletín.
- `historia.html` y `historia.js`: muestra una historia de la base (`?h=direccion`).
- `servidor/`: servidor (`servidor.mjs`), estructura de la base (`esquema.sql`), tareas de terminal (`gestion.mjs`) y prueba (`prueba.mjs`).
- `datos/`: base SQLite e imágenes subidas. Se crea sola. No publicarla ni subirla a un repositorio; es lo que hay que respaldar.
- `fonts/`: las tres fuentes, alojadas en el proyecto, con sus licencias.

Para verlo en local, con Node 22.13 o superior: `node servidor/servidor.mjs` y abrir `http://localhost:8000`.

## Usuarios, admin y base de datos

- Roles: `lector` (toda cuenta nueva) y `admin`. Las rutas `/api/admin/` exigen admin en el servidor.
- Primer admin: crear la cuenta en `/cuenta.html` y ejecutar `node servidor/gestion.mjs admin correo@ejemplo.com`.
- Contraseña olvidada: no se envían correos. Un admin crea un enlace en el panel, o `node servidor/gestion.mjs clave correo@ejemplo.com`.
- Tras cambiar el servidor: `node servidor/prueba.mjs`. Usa una base temporal.
- Al publicar con https: `BULLA_HTTPS=1`. `PORT` cambia el puerto y `BULLA_DATOS` la carpeta de datos. El alojamiento necesita disco persistente. Detrás de un proxy, los límites por IP cuentan a todos como uno: hay que ajustarlos.
- Michael descartó Supabase para este proyecto (2026-12-29).

## Agregar una historia

En el panel de admin. Al publicar la primera, la portada muestra solo las historias publicadas; antes de eso muestra las seis tarjetas de ejemplo, que abren los archivos de `historias/`. Si una historia de la base no tiene imagen, la portada usa el dibujo de su tarjeta de ejemplo (misma dirección).

La cabecera y el pie se repiten en cada página: un cambio en ellos va en `index.html`, `cuenta.html`, `admin.html`, `historia.html`, en todas las historias y en la plantilla. Los artículos enlazan a las secciones con `index.html?filtro=cultura#archivo`.

## Dirección de diseño

Referencias: la estética de Arzamas (bloques redondeados, palabra gigante como título de sección) y el carácter tipográfico de The Pudding. Son inspiración: no copiar sus logos, textos, ilustraciones ni fuentes comerciales.

### Color

| Variable | Valor | Uso |
|---|---|---|
| `--negro` | `#0b0b0b` | Fondos y texto |
| `--hueso` | `#ede8dc` | Fondos y texto; reemplaza al blanco puro |
| `--hueso-oscuro` | `#d3ccbd` | Solo ilustraciones |
| `--vino` | `#7b1730` | Solo transiciones, acciones y estados activos |

- En reposo la página es negra y hueso. El vino aparece al pasar el cursor, tocar, seleccionar o revelar.
- No usar vino para texto sobre negro: el contraste es insuficiente. Sobre vino, el texto va en hueso.
- No agregar otros colores de acento.

### Tipografía

- Títulos: Caprasimo, en minúscula, interlineado y espaciado apretados.
- Textos y botones: Schibsted Grotesk.
- Números y etiquetas: Spline Sans Mono.

### Interacción

- Botones (`.btn`): se llenan de vino de abajo hacia arriba. Sobre un fondo vino se usa `.btn.neg`, que se llena de negro.
- Cambio de filtro: cortina vino sobre `#lista` (`.wa` y `.wb` se alternan para repetir la animación).
- Respetar `prefers-reduced-motion`, el foco visible y áreas táctiles de 44 px.
- Revisar cada cambio a 390 px y a 1280 px de ancho.

## Estado

Funciona: cuentas, panel de admin, base de datos, menú, filtros, juego del año, sonido, páginas de historia con sus enlaces y diseño adaptable.

Pendiente:

1. Texto, autoría, fecha, imágenes y fuentes de las seis historias. Los huecos llevan la clase `pendiente`.
2. Página de episodios y reproductor. Los enlaces con clase `pronto` muestran "Próximamente".
3. Boletín: guarda los correos, pero todavía no los envía. La tabla `episodios` existe y aún no tiene pantallas.
4. Reemplazar nombre, titulares e ilustraciones de ejemplo, y quitar el aviso del pie de página.

No inventar datos, citas ni testimonios en los artículos. Si falta contenido, dejarlo marcado como pendiente.

<!-- BEGIN AWS Agent Toolkit rules -->

Región del proyecto de AWS de Michael: `us-east-2`. Experiencia: la nueva experiencia de AWS.

# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion

<!-- END AWS Agent Toolkit rules -->
