# Flex Scanner (versión gratis: tu PC + ngrok)

Escaneás el QR de la etiqueta de Mercado Envíos Flex con el celu y los datos del cliente (nombre, apellido, teléfono, dirección y productos) aparecen en un panel web en la PC. Todo queda guardado en tu computadora y se puede bajar a Excel.

**Costo: $0.** El programa corre en tu PC y ngrok (gratis) le da una dirección https fija para que el celu lo abra desde cualquier lado, con WiFi o datos.
**Única condición:** la PC tiene que estar prendida y con `iniciar.bat` abierto mientras escaneás.

## ☁️ Publicarlo en Vercel (gratis, sin la PC prendida)

El panel también anda en **Vercel** (plan Hobby, gratis) con tu cuenta de GitHub. Ahí los datos se guardan en una base **Upstash Redis** gratis y los archivos (manuales, recibos, logo) en **Vercel Blob**; las dos se crean desde Vercel en dos clics.

**Diferencias con la versión de la PC (por los límites del plan gratis):**
- Las ventas, pedidos web, costos y manuales se actualizan **cuando alguien usa el panel** (como mucho cada 15 minutos) y **una vez por día** de forma automática (7 de la mañana), aunque nadie lo abra.
- Las tareas largas (traer el historial de 12 meses, muchos manuales) se hacen **en tandas de unos 4 minutos**: con el panel abierto siguen solas hasta terminar.
- El plan Hobby de Vercel es, según sus reglas, para uso personal / no comercial. Si lo usan muchas personas o el negocio crece, el plan Pro sale US$ 20 por mes.

### Paso 1 · Subir el proyecto a GitHub
1. Entrá a https://github.com → **New repository**. Nombre: `biogate-panel`. Marcá **Private**. **Create repository**.
2. En la página nueva tocá **uploading an existing file**.
3. Descomprimí `biogate-panel-vercel.zip`, abrí la carpeta `biogate-panel` y **arrastrá todo lo que hay adentro** (carpetas `lib`, `public`, `views` y los archivos sueltos). **No subas** el archivo `.env` ni la carpeta `data` (tienen tus claves y datos).
4. Abajo, **Commit changes**.

### Paso 2 · Crear el proyecto en Vercel
1. https://vercel.com → **Add New… → Project** → elegí el repositorio `biogate-panel` → **Import**.
2. En **Environment Variables** cargá:
   - `ADMIN_PASSWORD` → la contraseña para entrar al panel.
   - `ML_CLIENT_ID` y `ML_CLIENT_SECRET` → los de tu aplicación de Mercado Libre (los mismos del `.env` de la PC).
   - `CRON_SECRET` → cualquier texto largo inventado (protege la actualización diaria).
3. **Deploy**. Al terminar, anotá la dirección (por ejemplo `https://biogate-panel.vercel.app`). Si la abrís ahora, va a decir "Falta configurar": es normal, sigue el paso 3.

### Paso 3 · Crear la base y el almacenamiento (gratis)
En el proyecto de Vercel → pestaña **Storage**:
1. **Create Database → Upstash → Redis** (plan **Free**, región **São Paulo** si aparece) → **Connect** al proyecto.
2. **Create → Blob** → acceso **Public** → **Connect** al proyecto.
3. Pestaña **Deployments** → en el último, menú **⋯ → Redeploy**.

### Paso 4 · Mercado Libre
En https://developers.mercadolibre.com.ar → tu aplicación → **URI de redirect**, agregá: `https://TU-PROYECTO.vercel.app/auth/callback`. Guardá.

### Paso 5 · Pasar tus datos de la PC (cuentas, ventas, recibos, manuales…)
1. **Cerrá el panel de la PC** (la ventana de `iniciar.bat`).
2. En Vercel → **Storage** → tu base Upstash → **.env.local** → copiá `KV_REST_API_URL` y `KV_REST_API_TOKEN`. En tu Blob store → **.env.local** → copiá `BLOB_READ_WRITE_TOKEN`.
3. Pegá esas 3 líneas al final del archivo `.env` de la carpeta del panel en la PC.
4. Reemplazá en la PC los archivos del panel con los de este zip y abrí una ventana de comandos en la carpeta: `npm install` y después `node migrar.js`.
5. Al terminar dice "Listo". Abrí tu dirección de Vercel y entrá con tu contraseña: está todo.

**Importante:** desde ese momento usá **solo** el panel de Vercel. Si volvés a prender el de la PC, los dos renuevan el permiso de Mercado Libre por separado y las cuentas se pueden desconectar.

Si preferís empezar de cero (sin pasar datos), salteá el paso 5 y conectá las cuentas desde el panel de Vercel con **Conectar cuenta**.

---

## Qué datos se obtienen

| Dato | ¿Viene? |
|---|---|
| Nombre y apellido (facturación) | Sí |
| Quién recibe, dirección, referencias | Sí |
| DNI | Si el comprador cargó datos de facturación |
| Teléfono | Depende del envío: Mercado Libre a veces lo oculta |
| Email real | No: Mercado Libre no lo comparte |
| Productos | Sí |

---

## Instalación (una sola vez, unos 20 minutos)

### 1. Descomprimir
Descomprimí `flex-scanner.zip` en una carpeta fija, por ejemplo `Documentos\flex-scanner`.

### 2. Instalar Node.js
Bajalo de https://nodejs.org (botón **LTS**) e instalalo con todas las opciones por defecto.

### 3. Crear la cuenta de ngrok (gratis)
1. Registrate en https://ngrok.com.
2. En el panel de ngrok:
   - **Getting Started → Your Authtoken:** copiá el token.
   - **Domains** (o *Universal Gateway → Domains*): vas a ver tu **dominio gratis**, algo como `pepito-algo.ngrok-free.app`. Si no aparece, tocá **Create Domain**. Anotalo.
3. **Download → Windows:** bajá el zip, sacá `ngrok.exe` y copialo **adentro de la carpeta flex-scanner**.

### 4. Crear la aplicación en Mercado Libre
1. Entrá a https://developers.mercadolibre.com.ar con tu cuenta de vendedor.
2. **Mis aplicaciones → Crear aplicación.** Completá nombre y descripción (por ejemplo "Flex Scanner", "Uso interno").
3. **URI de redirect:** `https://TU-DOMINIO-NGROK/auth/callback` (ejemplo: `https://pepito-algo.ngrok-free.app/auth/callback`).
4. **PKCE:** desactivado.
5. **Permisos:** lectura en **Ventas/Órdenes** y **Envíos**, más **offline access**.
6. Guardá y copiá el **App ID** y la **Clave secreta**.

### 5. Configurar
Doble clic en **`configurar.bat`** y completá lo que te pide: App ID, clave secreta, dominio de ngrok, una contraseña y el authtoken de ngrok. Usá solo letras y números en la contraseña.

---

## Uso diario

### Menú lateral
Ventas · Resultado del mes · Stock · Full · Envíos Flex · Ranking · Lista de precios · Presupuestos · Gastos del local · Estados de WhatsApp · Sugerencias · Ventas web. El panel abre en **Ventas**.
Las ventas de Mercado Libre de hoy y ayer se actualizan solas cada 15 minutos (y los pedidos de la web también).

### 📊 Resultado del mes
Arriba, **Traer historial de 12 meses** baja de una vez las ventas de todas las cuentas (hacelo la primera vez; después se mantiene solo). El **Detalle del mes** muestra el **neto neto**: ventas brutas de Mercado Libre − canceladas y devueltas − comisiones − envíos − impuestos − costo de mercadería = ganancia ML; + ganancia de la web; − gastos del local = **NETO NETO**. Se compara con el mes anterior y con el mismo mes del año pasado, y abajo está el histórico de 12 meses (gráfico y tabla; tocá un mes para verlo). Si a un mes le faltan ventas guardadas, aparece el botón para traerlas. Avisa si hay ventas sin costo cargado (su mercadería no se resta). Abajo, **Unidades vendidas mes a mes**: tildá las cuentas (y la web) que querés sumar; muestra gráfico y tabla por cuenta con la variación contra el mes anterior.

### 📘 Manuales
Lee la pestaña **MANUALES** de tu Google Sheets de manuales: columna A el SKU (las filas sin documentos y sin números, como MÁSCARAS o VARITAS, son categorías) y en las columnas siguientes el título de cada documento con su link. El panel baja cada archivo (PDF o imagen) y guarda una copia en tu PC, así siguen andando aunque un link cambie. Cada producto muestra su SKU, el nombre de la lista de precios y sus documentos con **Ver**, **Descargar**, **WhatsApp** (en el celu manda el archivo; en la PC, un link para el cliente que no necesita contraseña) y 🔗 copiar link. Buscador por SKU o nombre y filtro por categoría. Tocá **Actualizar manuales** cuando agregues uno a la planilla (también se actualiza al abrir el panel). Si un documento no baja, el panel dice por qué (archivo privado, link a carpeta, etc.). La planilla y los archivos tienen que estar compartidos como "Cualquier persona con el enlace: Lector".

**Subir manuales a mano:** en Manuales, **⬆ Subir manual** → elegís uno o varios PDF o imágenes, el SKU, el título y (opcional) la categoría. Quedan guardados en tu PC y aparecen junto a los de la planilla (si el SKU ya existe, se suman a ese producto) con la marca "subido"; esos se pueden editar (✎) o borrar (🗑).

### 🛵 Envíos por mensajería de recibos y ventas web
El PDF que le llega al cliente ahora dice **RECIBO** (número de recibo, archivo "Recibo - Nombre.pdf"); el resto del diseño no cambia.
En **Presupuestos**, cada recibo tiene la columna **Envío** con el botón **🛵 + Envío**; en **Ventas web**, cada pedido tiene el mismo botón. Cargás dirección, localidad, provincia y fecha del envío: el panel detecta la zona (CABA, GBA 1, 2 o 3) con el mismo esquema que Mercado Libre Flex y muestra el costo; si no la reconoce, la elegís a mano. Esos envíos aparecen en **Envíos Flex** (con la marca "Recibo" o "Pedido web"), suman al total a pagar a la mensajería y salen en el Excel. En Envíos Flex se les puede cambiar la zona igual que a los demás; la ✕ quita el envío sin borrar el recibo ni el pedido.

**Origen y entrega de cada recibo:** en Presupuestos cada recibo tiene **Origen** (Pacientes de Lara, WhatsApp, Local, Mail, Instagram) y **Entrega** (Retiro en el local, Entrega Lara o 🛵 Envío). Se eligen en el editor o directo en la lista. Al elegir **Envío** se abre el formulario de dirección y zona, y ese envío suma en Envíos Flex; si después lo cambiás a Retiro o Entrega Lara, deja de sumar. Arriba hay filtros por origen (con cantidad y total de cada uno) y por tipo de entrega. Esto no aparece en el PDF que le llega al cliente.

**Filtro por fechas en Presupuestos:** botones Todo, Hoy, 7 días, 30 días, Este mes, Mes pasado y Elegir fechas (Desde / Hasta). Debajo se ve cuánto se vendió en ese período: total de los recibos confirmados (cantidad de recibos y unidades), ticket promedio y lo que quedó sin confirmar. Se combina con la búsqueda y los filtros de origen y entrega.

### 🏷️ Etiquetas de envío (10 × 15, horizontal)
Para los recibos/presupuestos y pedidos web que tienen **Envío** (no para los Flex de Mercado Libre, que ya traen su etiqueta). Botón **🏷️ Etiqueta** en Presupuestos, en Ventas web y en Envíos Flex. Se abre una vista previa con destinatario, teléfono, dirección, localidad y CP, aclaraciones y el teléfono del local; lo que corrijas queda guardado en el envío. **Descargar etiqueta (PDF)** baja un PDF de 15 × 10 cm en blanco y negro, con el logo de Biogate. En Envíos Flex, **🏷️ Etiquetas del período** junta en un PDF todas las de ese día, semana o mes (una por página).

### 👥 Usuarios (solo dueño)
Cada persona del equipo entra con **su usuario y su contraseña** y ve solo las secciones que le diste. Vos entrás como siempre: **usuario vacío** y tu contraseña (ADMIN_PASSWORD de Vercel), y ves todo.
1. Menú → **Usuarios** → **＋ Nuevo usuario**: nombre, usuario para entrar, (opcional) quién es en Tareas, y qué secciones ve (tocando el nombre del grupo se tilda entero). "Datos del negocio" (Resultado del mes, Gastos, Salud de cuentas) dalo solo a gente de confianza.
2. Se genera un **link de activación**: copialo o tocá **Mandar por WhatsApp**. La persona lo abre, crea su contraseña y entra. Nadie más conoce su contraseña.
3. Si se olvida la contraseña: **🔑 Link para nueva contraseña** (cierra sus sesiones abiertas). **Desactivar** le corta el acceso al instante sin tocar a los demás.
- **Sueldos, Usuarios, Configuración y conectar/quitar cuentas** son siempre solo tuyos. El servidor bloquea además Resultado del mes, Gastos, Salud de cuentas, Mis publicaciones, Publicar, Competencia, Embudo, TUYO, Reclamos e Impresión de etiquetas a quien no tenga ese permiso; las demás secciones se ocultan del menú.
- Las respuestas a preguntas y los cambios de precio/stock quedan con el nombre de quien los hizo. Cada persona puede cambiar su contraseña tocando su nombre arriba a la derecha.
- **Tu contraseña (dueño):** arriba a la derecha → **🔒 Mi contraseña**. Al cambiarla se cierran todas las otras sesiones abiertas con tu usuario (los empleados siguen entrando con el suyo). Si te la olvidás: cambiá **ADMIN_PASSWORD** en Vercel → Environment Variables y hacé Redeploy; vuelve a valer esa.

### 📋 Actividad del equipo (solo dueño)
Registra automáticamente **quién hizo cada cosa** desde que cada persona tiene su usuario: responder preguntas (con la pregunta y la respuesta), cambios de precio/stock/estado, descuentos y campañas, fichas, fotos y descripciones, publicaciones nuevas, recibos, gastos, tareas, envíos escaneados, etiquetas descargadas, mensajes, recompras, configuración, usuarios y sueldos.
- Arriba, **resumen por persona**: preguntas respondidas, **tiempo promedio de respuesta** de cada uno, cantidad de acciones y en qué. Las respondidas directamente en Mercado Libre aparecen como "Desde Mercado Libre (fuera del panel)".
- Abajo, la lista de acciones con fecha y hora. Filtros: hoy, 7, 30 o 90 días y por persona.
- El nombre lo pone el servidor según el usuario que entró (no se puede cambiar desde la pantalla). Se guardan los últimos 4 meses.

### 💼 Sueldos (solo dueño)
**Cada mes se carga aparte**, porque todo varía mes a mes. Por persona: **sueldo**, **cargas sociales** (tildás si tiene y ponés cuánto), **diferencia de obra social**, **comisiones** y una nota. Elegís el mes arriba, cargás los montos y tocás **Guardar mes**. Un mes sin guardar aparece vacío y **no se descuenta**; para ahorrar tiempo está el botón **Copiar montos del mes anterior**, que los trae para editarlos. "＋ Agregar persona" solo pide el nombre; la ✕ da de baja (los meses anteriores quedan). El total del mes guardado **se descuenta en Resultado del mes** (línea "Sueldos, cargas sociales y comisiones", baja el NETO NETO) y en el informe PDF, y en **Gastos del local** aparece el total del mes. Todo eso **solo lo ves vos**: aunque un empleado tenga permiso para Resultado o Gastos, no ve los sueldos.

### 📈 Embudo de ventas
Al final del menú lateral. Para cada publicación: **visitas, ventas y conversión** (ventas cada 100 visitas) de los últimos 30 días, comparadas con los 30 anteriores. Arriba, los totales de todas las cuentas (o de la elegida). Diagnóstico de cada publicación:
- **🔴 Visitas sin ventas:** tiene muchas visitas y convierte menos de la mitad que tus publicaciones normales → el problema es la publicación. Dice por qué puede ser: precio arriba de la competencia, calidad baja, pocas fotos, la competencia tiene Full, falta de cuotas (Premium), stock muy bajo, entrega a plazo.
- **🟡 Pocas visitas:** problema de exposición → título corto, sin Full ni Flex, existe en catálogo, probar publicidad.
- **📉 Cayeron:** bajaron 30% o más las visitas o las ventas frente al mes anterior.
- **⭐ Convierten bien:** las que más venden por visita; si tienen pocas visitas son las mejores para publicidad.
- **Sin stock.**
El botón **Mejorar** abre la publicación (ficha, fotos, descripción, precio). Las visitas se actualizan solas una vez por día o con "↻ Actualizar visitas" (si son muchas publicaciones, se traen en partes: el cartel avisa cuántas faltan).

**Acciones con un botón** (en Embudo y en Comparar): **🛵 Activar Flex** en la publicación (la cuenta tiene que tener Flex habilitado en ML; si no, avisa cómo), **💳 Pasar a Premium (cuotas)** (pide confirmar: cobra más comisión y no se puede volver a Clásica si ya vendió) y **🏷️ Poner descuento** (abre los descuentos de esa publicación).

**🔍 Comparar con el que más vende** (en Embudo y en Competencia): busca a los que venden el mismo producto en el catálogo de ML y compara tu publicación lado a lado con el que gana el catálogo, el que más vende y el más barato: precio y descuento, vendidos, Full/Flex/envío gratis, cuotas (Premium), entrega inmediata o a plazo, fotos, clip, datos de la ficha técnica (y cuáles te faltan), palabras del título, largo de la descripción, opiniones, catálogo y reputación. Arriba arma la lista de **qué cambiar**, ordenada por importancia, con un botón para editar la publicación.

### 🛡️ Salud de cuentas
Reputación oficial de Mercado Libre de cada cuenta (termómetro, MercadoLíder) y, sobre las ventas de los últimos 60 días: **reclamos, cancelaciones y despachos con demora**, con barra contra el límite y cuántos "quedan" antes de pasarlo. Guarda el historial diario y **avisa** (con notificación a la compu, una vez por día) si una cuenta baja de color, pierde MercadoLíder o se acerca al límite. Se revisa sola cada 6 horas. Los límites de alerta (por defecto prudentes: reclamos 1%, cancelaciones 1%, demoras 10%, avisar al 70%) se cambian en "Límites para las alertas".

### 📋 Copiar publicaciones entre cuentas
En **Publicaciones y precios → Copiar publicaciones**. Elegís **desde qué cuenta** y **hacia cuál o cuáles**, y te trae todas las publicaciones activas o pausadas de la cuenta de origen (de entrada, solo las que todavía **faltan** en el destino: mismo SKU o mismo título; "Todas" muestra también las que ya están). Tildás todas o las que quieras, podés ajustar el precio para todas (+5 %, +10 %, etc.) o una por una, y el stock (las que eran Full vienen con stock 1 para que lo cambies). **Copiar** publica cada una igual que la original: título, fotos, ficha técnica, variantes, descripción, garantía, envío y tipo de publicación (o el que elijas); si la original es de catálogo, la copia entra al mismo producto de catálogo. Avanza solo y muestra el progreso, las publicadas (con link) y los errores con el motivo. Lo ven el dueño y quienes tienen permiso de Publicar.

### 🏷️ Etiquetas de envío (manuales)
En **Stock y envíos → Etiquetas de envío**. Para hacer la etiqueta 10 × 15 de un envío que no es presupuesto ni venta: **＋ Nueva etiqueta**, cargás destinatario, teléfono, dirección, localidad, CP, aclaraciones (y opcional provincia, fecha y qué lleva), ves la vista previa y **⬇ Descargar etiqueta (PDF)**. Quedan guardadas en la lista (numeradas), se pueden editar, borrar, y descargar varias juntas tildándolas (**Descargar seleccionadas**, una etiqueta por hoja). Con **Sumarlo a Envíos Flex** (tildado de entrada) el envío aparece también en Envíos Flex con su zona y costo para la moto, y entra en "Etiquetas del período". Lo ven el dueño y quienes tienen Envíos Flex o Impresión de etiquetas.

### ☰ Menú por categorías
El menú lateral está agrupado: **Ventas**, **Atención al cliente**, **Publicaciones y precios**, **Stock y envíos**, **Cuentas**, **Equipo** y **Administración** (gastos, sueldos y usuarios: solo el dueño). Al tocar una categoría se despliegan sus secciones; la de la sección actual se abre sola y el panel recuerda cuáles dejaste abiertas. Con una categoría cerrada, su número rojo suma los avisos de adentro. Cada empleado ve solo las categorías donde tiene algo habilitado. En el celular el menú queda en un botón **☰ Menú** arriba.

### 🔔 Notificaciones en el celular y la compu
En **Preguntas** (o Recompras) → **🔔 Activar notificaciones**. Se elige qué avisar en cada aparato:
- 💬 Pregunta nueva · 💰 **Venta nueva** (Mercado Libre, un aviso por carrito con cuenta, productos y total; y la web, cuando el pedido queda pagado) · ✉️ Mensaje de un comprador · 🚨 Última unidad o sin stock · 🔔 Recompras del día.
- **iPhone:** abrí el panel en Safari → Compartir → **Agregar a pantalla de inicio**; abrilo desde el ícono Biogate, iniciá sesión y activá las notificaciones ahí (regla de Apple, iOS 16.4 o más nuevo).
- Las ventas de ML se revisan cada 5 minutos. Para que avise al instante, activá el tópico **Orders** (orders_v2) en developers de Mercado Libre, en la misma app de las preguntas.
- Con el panel cerrado en todos lados, los avisos siguen si está armada la tarea de cron-job.org que abre cada minuto el link de Preguntas → Horario laboral y avisos.

### ⭐ Opiniones
En el menú, debajo de Recompras/Horarios. Mercado Libre no avisa cuando entra una opinión, así que el panel revisa de a tandas (cada 30 minutos, 60 publicaciones por vez) las publicaciones que vendieron algo; cada una se vuelve a mirar cada 12 horas.
- **Malas (3★ o menos):** opinión, estrellas, texto, publicación y cuenta. Llega aviso al celular. **✓ Visto** las marca.
- **Todas:** las opiniones recientes. **Publicaciones con promedio bajo:** las que tienen menos de 4 estrellas de promedio.
- La primera revisión de cada publicación solo guarda el historial del último mes, sin avisar. ML no deja responder opiniones.

### 📈 Tendencias
En el menú, debajo de Competencia. Para las categorías donde más vendés (hasta 6): **lo más buscado esta semana** en Mercado Libre y **los 20 más vendidos** de la categoría, marcando ✓ lo que ya tenés publicado y "No lo vendés" lo que no (sirve para elegir productos nuevos). También lo más buscado en todo ML. Se actualiza una vez por día (o con ↻ Actualizar). "Solo lo que no vendés" filtra las oportunidades.

### 🛡️ Reclamos y reputación: avisos
Además de las secciones Reclamos y Salud de la cuenta: aviso al celular cuando entra un **reclamo nuevo**, cuando el comprador o el mediador escribe y **te toca responder**, y cuando la **reputación está en riesgo** (una vez por día por cuenta). Los reclamos se revisan cada 10-20 minutos.

### ✨ Respuestas sugeridas a preguntas
Si está cargada GEMINI_API_KEY en Vercel, cada pregunta nueva ya llega con una **respuesta sugerida por la IA** escrita en el cuadro (con la ficha, descripción, fotos y respuestas anteriores de esa publicación). Nunca se envía sola: hay que revisarla y tocar Responder. El botón ✨ Sugerir respuesta la vuelve a armar.

### 📋 Resumen del día
Todos los días a las 21 h (Argentina) llega al celular: ventas del día (ML y web, total y neto de ML), preguntas y mensajes sin responder, reclamos para responder, publicaciones sin stock o con la última unidad y opiniones malas del día. Se activa en 🔔 Notificaciones (📋 Resumen del día); el dueño tiene el botón **📋 Resumen ahora** para mandarlo en el momento.

### 🚨 Alertas de stock
En el menú, arriba de Stock. Cada 15 minutos revisa el stock de las publicaciones de Mercado Libre de todas las cuentas (activas y pausadas por falta de stock) y avisa:
- **⚠️ Queda la última:** la publicación bajó a 1 unidad (por ejemplo tenía 2 y vendiste una).
- **⛔ Sin stock:** la publicación bajó a 0.
- Cada aviso dice qué publicación es, en qué cuenta, el SKU, si es Full y cómo bajó el stock (2 → 1). Llega notificación a las compus y celulares que las tengan activadas (se puede apagar en 🔔 Notificaciones) y el número rojo del menú cuenta los avisos sin ver. **✓ Visto** los marca.
- Pestañas **Última unidad ahora** y **Sin stock ahora**: todas las publicaciones que hoy tienen 1 o 0 unidades, ordenadas por las que más se venden.
- La primera revisión solo anota el stock de cada publicación; los avisos empiezan desde ahí. Las publicaciones nuevas se suman cuando se actualiza Mis publicaciones.
- **Cargar stock:** en cada fila escribís cuántas unidades hay y tocás **Guardar en ML**: cambia el stock en Mercado Libre al instante (si tiene variantes, una casilla por variante; si estaba pausada por falta de stock, se activa). Queda en el registro de cambios de Mis publicaciones (se puede deshacer ahí). En Full no se puede: el stock lo maneja ML.
- Lo ven el dueño y los usuarios con permiso de Stock, Mis publicaciones o Alertas de stock.

### ✉️ Mensajes (mensajería de la compra)
En el menú, debajo de Preguntas. Junta los mensajes que mandan los compradores por la mensajería de la compra de todas las cuentas de Mercado Libre:
- Lista con comprador, cuenta, producto y último mensaje. Pestañas **Para responder** (el último mensaje es del comprador), **Sin leer** y **Todos**; filtro por cuenta y buscador.
- Al abrir una conversación se ve todo el chat con la venta (producto, cantidad, total y link a la venta en ML) y se responde desde ahí (Mercado Libre deja hasta 350 caracteres por mensaje). Los archivos que manda el comprador se ven en Mercado Libre.
- El número rojo en el menú son los mensajes sin leer. Llega notificación a las compus y celulares que activaron las notificaciones.
- El panel revisa los mensajes sin leer de cada cuenta cada 5 minutos (y con **Buscar mensajes nuevos**). Para que lleguen al instante, en developers de Mercado Libre activá también el tópico **Messages** en la misma app de las preguntas.
- Lo ven el dueño y los usuarios con permiso de **Preguntas** o **Mensajes de compradores**.

### 🔎 Competencia
Al final del menú lateral. Para cada producto tuyo (agrupado por SKU entre cuentas) busca **quién más lo vende en el catálogo de Mercado Libre** y, **una vez por día**, anota cuántos vendidos tiene cada competidor y a qué precio. Con eso calcula:
- **Cuántas vendió cada competidor** en los últimos 7, 30 o 60 días y si subió o bajó el precio. Las ventas por período se completan a medida que pasan los días desde que se empezó a medir (no hay datos de antes).
- **Tus ventas** del mismo período (de todas tus cuentas o de la elegida), precio mínimo y mediana de la competencia, y si ganás el catálogo.
- Una **recomendación**: bajar (y a cuánto), subir sin perder el primer lugar, o mantener.
- Se siguen hasta 40 productos: los que más vendés más los que fijes (📌). Con "Seguir otro producto" agregás más.
- Si el producto no es de catálogo, el panel busca el más parecido por título: revisalo y, si no es el mismo, usá **Cambiar producto vinculado**.
- Limitación: solo ve a los vendedores del catálogo de ML (ML cerró el buscador general a las aplicaciones).

**Buscar competencia de un producto** (arriba de todo en Competencia): escribís el producto (por ejemplo "magnesio citrato") y en el momento muestra:
- **Tus publicaciones** que coinciden, en todas las cuentas: título, categoría, precio, vendidos, stock, envío y costo.
- **Precio para ganarle:** para ser el más barato, para ganarle al que más vende y al que gana el catálogo (1% menos que cada uno, terminado en 99). Si el producto tiene costo cargado, dice cuánto te queda a cada precio (descuenta comisión de ML, impuestos, envío estimado y costo) o cuánto perdés.
- **La competencia:** vendedor (tienda oficial, MercadoLíder, quién gana el catálogo), título, categoría, precio, vendidos (total histórico), stock, envío y precio para ganarle a cada uno.
- Si ML encuentra varios productos de catálogo parecidos, se elige cuál con los botones de arriba.
- **📌 Seguir este producto todos los días** lo agrega a la lista para medir las ventas de la competencia por día.

### 📝 Publicar (en una o varias cuentas)
Al final del menú lateral. Cuatro pasos:
1. **De dónde sale:** link de una publicación de Mercado Libre (tuya o de otro vendedor; también links de catálogo /p/MLA…), link de Amazon, o desde cero. Trae título, categoría, fotos, ficha técnica y descripción. Amazon suele bloquear la lectura: si pasa, se cargan a mano título, precio en US$, peso y fotos.
2. **Producto:** título (máx. 60), categoría (buscador de ML), SKU, stock, Clásica o Premium, **código universal** (EAN/UPC del código de barras, o tildar que no tiene) y **medidas y peso del paquete** (ML los exige en suplementos; desde Amazon se completan solos cuando la página los trae), fotos (ordenar, quitar, subir o pegar link), ficha técnica de la categoría (los obligatorios con *) y descripción. **✨ Título y descripción con IA** los escribe en español para Argentina (sirve para productos de Amazon en inglés).
3. **Costo y precio:** en Amazon, costo = (precio US$ + peso en kg × US$ 32) × $1.550 (los mismos valores de TUYO). **Calcular precio** busca el precio que deja el neto elegido (15%, 18%, 20% u otro, sobre el precio de venta) después del 23% de impuestos, la comisión real de ML para esa categoría y el envío gratis si pasa los $33.000. Se puede poner otro precio y ver el neto. Abajo, **Quién más lo vende**: como ML cerró su buscador general a las aplicaciones, busca el producto en el catálogo de ML y muestra los vendedores que lo ofrecen, con precio, envío y vendidos cuando ML lo informa, y cómo queda tu precio frente a la mediana.
4. **Entrega y cuentas:** hay que elegir siempre **entrega inmediata** o **a plazo** (por defecto 20 días, ML lo muestra como "disponible en X días"), y las cuentas. Antes de publicar se muestra un resumen para confirmar ahí mismo; después aparece el resultado de cada cuenta con el número de publicación (MLA…) y el link, o el motivo si ML la rechazó. Abajo están las últimas publicaciones hechas desde el panel. Si una cuenta es TUYO y el producto es de Amazon, el costo queda cargado en TUYO.
Ojo: publicar el mismo producto en varias cuentas va contra las reglas de ML (publicaciones repetidas).

### 🗂️ Mis publicaciones (todas las cuentas)
Al final del menú lateral. Trae todas las publicaciones activas y pausadas de todas las cuentas (botón **↻ Actualizar desde ML**; la primera vez tarda un poco). Filtros: cuenta, activas/pausadas, sin stock, stock bajo, con descuento, Full, calidad baja, con plazo de entrega, y buscador por título, SKU, marca o número MLA.
- **Precio y stock uno por uno:** cambiás el número en la tabla, la fila queda marcada y abajo aparece **Guardar en Mercado Libre** (con confirmación). Nada se cambia en ML hasta que guardás.
- **Cambios masivos:** tildás publicaciones (o **＋ Mismo SKU en todas las cuentas**) y aparece la barra de acciones: subir/bajar/fijar precio en % o $ con redondeo (a $100, $1.000 o terminado en 999), fijar/sumar/restar stock, pausar o activar. Primero se previsualiza en la tabla y después se guarda.
- **Descuentos masivos:** tildás las publicaciones (o la casilla de arriba para todas las del filtro), elegís **% de descuento** (atajos 10/15/20%) o **precio final**, desde/hasta, y **Previsualizar descuento**: cada publicación muestra 🏷️ el precio que va a quedar. Abajo aparece **Aplicar descuento en Mercado Libre** (se manda de a 100, con avance). Si una ya tenía un descuento tuyo se reemplaza; las que quedan fuera del rango de ML (5% a 80%) se saltean y se avisa.
- **🏷️ Campañas de ML:** las campañas que Mercado Libre te ofrece en cada cuenta, con las publicaciones que podés sumar y el rango de precio permitido; se suman de a varias.
- **↩️ Deshacer último cambio:** vuelve precios, stock y estados del último guardado a como estaban.
- **Editar** (en cada fila) abre el detalle: **Calidad y ficha** (puntaje de ML, qué sugiere y los datos que faltan de la ficha técnica para completarlos ahí), **Descripción** (editar o escribir con IA), **Fotos** (ordenar, elegir la principal, quitar, subir nuevas y revisarlas con IA), **Descuentos** (activos, campañas para sumarse y crear el tuyo) y **Variantes** (stock de cada una).
- En el detalle, si el mismo producto (mismo SKU) está en otras cuentas, se puede tildar **Aplicar también en las otras cuentas**.
- Las publicaciones Full no permiten cambiar stock (lo maneja ML). El precio mayorista todavía no está.

### ⚠️ Reclamos (Mercado Libre, todas las cuentas)
En el menú lateral, **Reclamos** junta los reclamos de todas las cuentas. El número rojo del menú indica cuántos esperan tu respuesta.
- **Te toca responder**: reclamos abiertos donde el último mensaje es del comprador o de Mercado Libre, o donde ML te pide una acción obligatoria. Muestra qué tenés que hacer y hasta cuándo ("quedan X h").
- **Abiertos**: todos los que siguen abiertos (reclamo o mediación), con los últimos mensajes y si afectan tu reputación.
- **Cerrados**: los de los últimos 4 meses, con cómo se resolvieron y a favor de quién.
- Cada reclamo muestra la cuenta, el comprador, el producto, el monto, el motivo y el link "Ver en Mercado Libre" para responder ahí.
- Filtros por cuenta y buscador. Se actualiza solo cada 20 minutos (con el panel abierto) o con "↻ Actualizar".

### 🖨️ Impresión de etiquetas (Mercado Libre, todas las cuentas)
En el menú lateral, **Impresión de etiquetas** junta los pedidos **listos para despachar** de todas las cuentas de Mercado Libre: Flex, Colecta y Drop off (Full no, porque lo despacha ML). Se ve la cuenta, el número de venta, el comprador, los productos, el tipo de envío, el destino, hasta cuándo hay que despacharlo y si la etiqueta ya se imprimió.
- Por defecto están todas marcadas. Podés filtrar por cuenta, tipo de envío o "Por imprimir / Ya impresas" y destildar las que no quieras.
- **⬇️ Descargar etiquetas** baja en **un solo PDF** las etiquetas oficiales de Mercado Libre (las mismas que da ML), de todas las cuentas juntas. Mercado Libre las marca como impresas.
- Los carritos (varias ventas en un mismo envío) llevan una sola etiqueta.
- Los pedidos que esperan la factura no aparecen hasta que ML habilita la etiqueta. Si ML no da alguna, el resto baja igual y arriba se avisa cuál faltó.
- Se miran las ventas de los últimos 30 días. Si Mercado Libre se satura, el panel reintenta solo; en "Ver detalle de la búsqueda" se ve qué encontró en cada cuenta.

### 🧮 Calculadora
Para productos de Amazon: cargás el precio en dólares y el peso (kg, onzas o libras). Envío = peso en kg × costo por kilo (US$ 32); costo total = (precio + envío) × tipo de cambio. El precio de venta sale de: precio − 23% de IVA + IIBB − costo total = 40% del precio (ganancia neta). Costo por kilo, tipo de cambio, % de impuestos, % de ganancia y redondeo se pueden cambiar y quedan guardados. Con "Vender en Mercado Libre" también descuenta la comisión y el envío de ML y te dice a cuánto publicarlo. "Copiar resumen" copia el resultado.

### 🕐 Horarios de compra
Mapa de calor de día y hora (hora de Argentina) con las ventas, unidades o $ del período elegido, filtrable por cuentas, canal (Full, Flex, web…) y producto. Dice cuándo compran más, el mejor horario y día, el % por momento del día, ventas por hora, por día de la semana y por día del mes, cómo evoluciona mes a mes, qué franjas subieron o bajaron contra el período anterior, y sugerencias (a qué hora subir estados, qué días lanzar ofertas, en qué horario responder).

### 📦 Stock
La primera vez tocá **Cargar stock desde la lista de precios**: toma la columna STOCK de la planilla. Desde ese momento baja solo con cada venta de Mercado Libre (menos Full, que sale del depósito de ML) y de la web; si una venta se cancela o se devuelve, las unidades vuelven. Botones: **Entró mercadería**, **Venta en local / WhatsApp** y **Ajustar (conteo)**. Cada producto tiene mínimo (para el aviso de stock bajo) e **Historial** de movimientos. Con **Ordenar** elegís menos unidades primero (por defecto), más unidades, más vendidos o por SKU.

### 💡 Sugerencias
Lista ordenada por urgencia con cosas para cambiar: publicaciones que pierden plata o con margen bajo (con precio sugerido), productos que se agotan en Full o en el local, unidades no aptas o stock parado en Full, pausadas con stock, ventas sin SKU o sin costo, productos con muchas cancelaciones, candidatos a Full y, con **Analizar calidad de publicaciones**, lo que sugiere Mercado Libre para tus más vendidas (si lo informa).

### 🌐 Ventas web
Con la clave de WooCommerce cargada (Estados de WhatsApp → Configurar web → Probar clave), trae los pedidos de biogate.com.ar (la primera vez, los últimos 12 meses; después cada 15 minutos). Cada pedido tiene un estado **en el panel**: ⏳ Pendiente (así entran los nuevos), ✅ Completado o ❌ Cancelado. **Solo suman los que marcás como Completado** (en Ventas web, Resultado del mes, Stock y Horarios). Se pueden marcar varios a la vez con los tildes, y el filtro "Por revisar" muestra los que faltan marcar. El cambio queda solo en el panel: tu web no se toca. Al lado se ve el estado que tiene en WooCommerce como referencia. Los productos sin costo tienen el botón **cargar** para ponerle el costo a mano (por SKU, o por nombre si no tiene SKU). Muestra cliente, productos, pago, impuestos, comisión del medio de pago (poné tu % en "Comisión medio de pago"), costo y neto. Estas ventas descuentan stock y se suman al Resultado del mes.


1. Doble clic en **`iniciar.bat`**. Se abren dos ventanas negras (dejalas abiertas) y el panel en el navegador.
2. La primera vez, en el panel: **Conectar mi cuenta de Mercado Libre** y autorizá.
3. En el celu abrí `https://TU-DOMINIO-NGROK/escanear`, entrá con tu contraseña y permití la cámara.
   Consejo: en el menú del navegador elegí **Agregar a pantalla de inicio** y te queda como una app.
4. Escaneá etiquetas: suena un pitido, aparece el cliente en el celu y la tabla de la PC se actualiza sola.
5. **Descargar Excel** baja todo en un archivo que abre directo en Excel.
6. Para apagar, cerrá las dos ventanas negras. Los datos quedan guardados en la carpeta `data`.

> **Aviso de ngrok:** la primera vez que abras el sitio en cada navegador (y al volver de autorizar en Mercado Libre) ngrok muestra una página que dice *"You are about to visit…"*. Tocá **Visit Site**. Es normal en la versión gratis y después no vuelve a aparecer.

### Ventas (panel lateral → 💰 Ventas)
Elegí el período (este mes, mes anterior, últimos 3 meses, este año, un mes puntual o un rango) y tocá **Traer ventas de este período**. Trae las ventas de todas tus cuentas (o de una sola) y muestra, por venta: precio, comisión de Mercado Libre, envío cobrado por Mercado Libre, neto, lo recibido en Mercado Pago (si Mercado Pago lo informa), tu costo de envío Flex según la zona y el **neto final**. Arriba: facturación, comisiones, envíos, tu costo Flex, ticket promedio y neto final. Las canceladas no suman.
- Las ventas quedan guardadas: la próxima vez solo se actualizan las recientes (tildá "volver a traer las ya guardadas" para forzar).
- Mercado Libre suele dar el historial del último año aproximadamente.
- **Descargar Excel** baja las ventas del período con totales.

**Impuestos:** a cada venta se le descuenta un % del precio por IVA + Ingresos Brutos (23% por defecto, editable en Configuración). Neto = precio − comisión − envío ML − impuestos; Neto final = Neto − tu costo de envío Flex. "Recibido MP" es solo referencia.
**Períodos:** Hoy, 7 días, 15 días, 1 mes, y el selector de mes con flechas ‹ › para ir mes por mes. También hay un rango de fechas a mano.

### Costos de productos y neto después de costos
Los costos se leen de tu lista de precios de Google Sheets (columnas "SKU" y "C TOTAL $PESO"), cada vez que entrás a Ventas o con **Actualizar costos**. También podés **Subir Excel de costos**. Si un SKU no tiene costo, tocá "cargar" y ponelo a mano.
En Ventas, las dos últimas columnas son **Neto** (precio − comisión − impuestos − envío) y **Neto después de costos** (Neto − costo del producto × cantidad), con el margen %. En ventas Flex solo se descuenta tu envío Flex, nunca el envío de Mercado Libre.
El link de la planilla se cambia en Configuración; tiene que estar compartida como "Cualquier persona con el enlace: Lector".

### Estado de las ventas
En Ventas podés filtrar por **Por enviar** (las nuevas que tenés que preparar), **En camino**, **Entregadas** y **Canceladas/devueltas**. Cada venta muestra su estado con color y las tarjetas se calculan sobre lo filtrado. Al entrar a Ventas, el programa actualiza solo el estado de las ventas no entregadas. Las ventas sin envío de Mercado Libre (retiro/acordar) cuentan como entregadas.

### Ranking y Lista de precios (panel lateral)
- **🏆 Ranking:** los SKU más vendidos en el período que elijas (Hoy, 7/15 días, 1 mes, mes a mes o rango), por cuenta, ordenados por unidades, facturación o ganancia. Usa las ventas ya traídas; si el período no está, ofrece traerlo.
- **📋 Lista de precios:** tu planilla (SKU, artículo, stock, costo), con buscador y filtros "sin costo", "cargados a mano" y "sin stock". Desde ahí podés cargar o editar costos a mano.

### Presupuestos (panel lateral → 🧾)
"+ Nuevo presupuesto": cliente, WhatsApp, fecha y productos por SKU (el nombre y el precio "WEB = CLÁSICA" se completan solos desde la lista de precios; el precio se puede cambiar), descuento y medio de pago. **Descargar PDF** genera "Presupuesto - Nombre Apellido.pdf" con el diseño de Biogate.
**Enviar por WhatsApp:** en el celu se abre el menú de compartir con el PDF adjunto (elegís WhatsApp y el contacto). En la PC se abre el chat del cliente con un mensaje y un link al PDF (funciona mientras la app esté prendida) y además se descarga el PDF por si lo querés adjuntar.

### Cuentas que pierden la conexión
Si una cuenta pierde la conexión con Mercado Libre, aparece un cartel rojo arriba y la cuenta se marca con "Reconectar". Casi siempre se debe a que la aplicación de developers no tiene activado **Refresh Token**: activalo y volvé a conectar la cuenta.

### Fecha de venta en Envíos Flex
La columna **Venta** muestra la fecha y hora en que se hizo la venta en Mercado Libre (debajo, en chico, cuándo se cargó en la web). Los filtros Hoy/Ayer/7 días usan la fecha de venta; si necesitás, cambiá a "por fecha de carga".

### Zonas y costo de envío
Cada envío muestra su zona (Capital, GBA 1, GBA 2, GBA 3) y lo que te cuesta, según la localidad del cliente. Arriba del panel ves el **total a pagar** y el detalle por zona, según el período y los filtros elegidos. En el Excel salen las columnas Zona y Costo envío, con el total al final.
- Si una localidad no se reconoce, aparece "Sin zona: elegir…". La elegís una vez y queda recordada para todos los envíos de esa localidad.
- Con "cambiar" podés corregir la zona de un envío puntual.
- Los precios se cambian en el engranaje (Configuración).

### Envío Flex que paga el comprador
En Mercado Libre, las ventas Flex de menos de **$ 33.000** tienen el envío a cargo del comprador. En esas ventas el panel **no descuenta tu costo de reparto** del neto: en la columna de envío se sigue viendo la zona, con el texto "lo paga el comprador". Las ventas de $ 33.000 o más siguen descontando el reparto según la zona, como siempre.
- El monto se cambia en el engranaje (Configuración), debajo del % de impuestos. Si ML cambia el mínimo de envío gratis, lo actualizás ahí y se recalculan todas las ventas.
- Si lo ponés en 0, se descuenta el reparto en todas las ventas Flex.

### Apariencia y logo
Con el botón de sol/luna cambiás entre modo claro y oscuro. En Configuración podés subir el logo de tu negocio (PNG, JPG, WEBP o SVG, hasta 2 MB): aparece en el panel, el escáner y el login.

### Traer envíos sin escanear (varias cuentas)
- **Traer envíos Flex de todas mis cuentas:** busca las ventas de los días que elijas en todas las cuentas conectadas y carga solo los envíos Flex pendientes (con "incluir ya entregados" trae también los entregados).
- **Subir Excel de ventas:** descargá el reporte de ventas de Mercado Libre (Ventas → Descargar/Exportar) y subilo. La app busca los números de venta o de envío que haya en el archivo y trae los datos de cada uno.

**Para conectar tus 6 cuentas:** en el panel, **Copiar link para otro vendedor**. Abrí ese link en una **ventana de incógnito** (Ctrl+Shift+N), entrá con la cuenta de Mercado Libre y autorizá. Cerrá la ventana y repetí con la siguiente cuenta. Así no tenés que cerrar sesión en tu navegador.

### Mensajes a clientes (uno o varios a la vez)
1. En tu aplicación de Mercado Libre (developers → Mis aplicaciones → Editar), en **Permisos** activá **Comunicaciones pre y post venta** (lectura y escritura) y guardá.
2. En el panel tocá **Desconectar** tu cuenta y después **Conectar mi cuenta de Mercado Libre** otra vez, para que el permiso nuevo quede activo.
3. Tildá los clientes (o el casillero de arriba para todos los que se ven), tocá **Mandar mensaje por Mercado Libre**, elegí un modelo o escribí el tuyo y **Enviar**. `{nombre}` se reemplaza por el nombre de cada cliente.

**Mensaje sugerido:** cada cliente tiene el botón "✉ Mensaje sugerido", y al escanear con el celu aparece el mensaje de bienvenida ya personalizado con el nombre del comprador, listo para enviar o copiar. En la ventana de mensajes, "Bienvenida Biogate" lo carga y la vista previa muestra cómo le llega a cada uno. El texto se edita en Configuración.

Reglas de Mercado Libre: máximo 350 caracteres, solo temas de la venta o la entrega, sin teléfonos, emails ni links. Si el comprador todavía no te escribió, el mensaje sale como "inicio de conversación", y Mercado Libre puede limitar cuántos de esos mandás por venta. Si algo falla, el panel muestra el motivo en cada cliente.

### Mensajes por WhatsApp (semiautomático)
Tildá los clientes y tocá **Mandar por WhatsApp**. Elegí el mensaje (la bienvenida completa, sin límite de caracteres, u otro modelo) y tocá **Abrir siguiente en WhatsApp**: se abre WhatsApp con el mensaje ya escrito y el nombre de ese cliente; tocás Enviar en WhatsApp, volvés y repetís. Solo aparecen los clientes con teléfono cargado. Queda anotado "WhatsApp abierto" en cada uno.
En el celu, al escanear, el mensaje sugerido tiene también el botón **WhatsApp**.
No es 100% automático a propósito: los envíos automáticos desde un WhatsApp común están prohibidos por WhatsApp y te pueden bloquear el número.

### Si repartís envíos de otros vendedores
En el panel tocá **Copiar link para otro vendedor** y mandáselo. El vendedor lo abre, autoriza su cuenta de Mercado Libre y desde ese momento sus envíos aparecen cuando los escaneás. No necesita tu contraseña y puede revocar el permiso cuando quiera desde su cuenta. Sin esa autorización, Mercado Libre no entrega los datos.

### Ventas Full
En **Ventas**, las ventas enviadas por Full tienen la etiqueta **⚡ FULL**, y el selector "Todos los envíos" permite ver solo Full, solo Flex o el resto.

### ⚡ Full (menú lateral)
- **Ventas Full**: elegí 7, 15 o 30 días, este mes, el anterior o **Elegir fechas** (desde/hasta). Arriba, **Vendido por producto**: cuántas unidades y ventas tuvo cada SKU por Full, con facturación y ganancia; se puede ordenar de más a menos vendido (o al revés, o por facturación/ganancia) y bajar en Excel. Tocando un producto se ven solo sus ventas.
- **Stock en el depósito**: tocá **Actualizar stock**. Se muestra igual que en Mercado Libre: una fila por producto del depósito (**Código ML**), aunque esté en varias publicaciones, con ventas Full de los últimos 30 días (unidades y $), no aptas para vender (con el motivo), aptas para vender y tiempo hasta agotar stock en semanas. Las ventas por variante se cuentan con las ventas traídas desde esta versión; para las anteriores, en Ventas tildá "volver a traer las ya guardadas".

### 🏪 Gastos del local
Cargá cada gasto con fecha, monto, **nombre del gasto** (el que quieras; te sugiere solo los nombres que ya usaste), un detalle opcional y cómo se pagó. Con las flechas pasás de mes; arriba ves el total, la comparación con el mes anterior y cuánto va a cada gasto y forma de pago. Tildá **Gasto fijo** en lo que se repite y al mes siguiente **Copiar gastos fijos** los carga de una. **Descargar Excel** baja el mes.

### Estados de WhatsApp
En el menú lateral, **📱 Estados de WhatsApp**. El panel lee los productos de biogate.com.ar (nombre, SKU, precio, foto y descripción) al arrancar y con **Actualizar productos de la web**.
1. Elegí el producto.
2. **Diseño**: Clásico, Oferta (estrella con el precio), Minimal (fondo blanco, foto grande), Diagonal, Beneficios (con 3 tildes), Nuevo ingreso o Combo (tocá 2 o 3 productos de la lista; el precio combo arranca con 10% menos y lo podés cambiar).
3. **Fondo**: foto difuminada, magenta, violeta, verde salud, negro, pastel, íconos de salud o **tu fondo** (subís una imagen).
4. **✨ Sugerir textos**: títulos cortos, beneficios y frases armados con el nombre y la descripción de tu web; tocá el que te guste.
5. Ajustes: tamaño y posición de la foto, tamaño del título, color del precio, sticker (Envío gratis, Cuotas sin interés, -15%…), frase y posición del logo.
6. **🎲 Sorprendeme** cambia diseño, fondo y colores para que no salgan todos iguales.
7. **Descargar imagen**, o en el celu **Compartir en WhatsApp → Mi estado**.
Si la web no deja leer la lista de productos, en "Configurar web" cargá una clave de WooCommerce de solo **Lectura** (WordPress → WooCommerce → Ajustes → Avanzado → API REST → Añadir clave).

### Recibos en el Resultado del mes
En **📊 Resultado del mes** se suman los presupuestos **confirmados** del mes (por su fecha), separados por origen. En **Presupuestos**, cada uno tiene el botón **✅ Confirmado / ⏳ Sin confirmar**: los nuevos arrancan sin confirmar y los tocás cuando se venden (los anteriores a este cambio quedaron confirmados). Los sin confirmar aparecen como aviso, sin sumar. Se separan por origen: **Pacientes de Lara**, **WhatsApp**, **Local** (y Mail, Instagram o "Sin origen" si hay). La ganancia se calcula igual que la web: total − impuestos (23%) − costo de mercadería de la lista de precios. Entran en el NETO NETO, en el histórico y en el Excel del resultado.

### Elegir qué cuentas ver (Ventas y Resultado del mes)
En **Resultado del mes** también está el selector de cuentas (al lado del mes), con **Todas / Todas menos TUYO / Ninguna** o tildando una por una, y además podés sacar **Ventas web** o **Presupuestos confirmados** del cálculo. **TUYO aparece en la lista pero viene destildada**: si la tildás, se suma con su propio bloque (bruto, comisiones, envíos, impuestos, costo Amazon y Neto TUYO), entra en la facturación total y el NETO NETO, aparece la columna TUYO en el histórico y también se incluye en el informe PDF. Si no la tildás, no se suma. En **Total del mes**, debajo de "Neto de todas las ventas", está **Neto Mercado Libre + comisiones**: el neto que paga Mercado Libre (el mismo "Neto antes del costo de mercadería" de Ventas) más las comisiones de Mercado Libre (y TUYO si está tildada). Debajo de "Ventas brutas" de Mercado Libre se ve cuánto vendió cada cuenta. Al lado de lo facturado de cada cuenta está su **Neto** = neto que paga Mercado Libre (antes del costo de mercadería) + comisiones; también sale en el informe PDF. Cada sección recuerda su propia elección.

### Ventas por cuenta
En **Ventas**, arriba de la lista, la tabla **Ventas por cuenta** muestra para el período elegido cuánto vendió cada cuenta de Mercado Libre: ventas, unidades, facturado, % del total, neto y neto después de costos, y canceladas.

### 📄 Informe del mes (PDF)
En **Resultado del mes** elegí el mes con las flechas y tocá **📄 Informe PDF**. Se descarga un PDF listo para imprimir o mandar con: un resumen en texto comparado con el mes anterior (facturación, ventas, ganancia, neto neto, la cuenta que más vendió, el producto más vendido, el mejor día), los indicadores principales, de dónde vino la facturación (Mercado Libre, web y presupuestos), Mercado Libre por cuenta, los 10 más vendidos (con las unidades del mes anterior) y los gastos del local por categoría. Incluye TUYO solo si está tildada en el selector de cuentas.

### Elegir qué cuentas ver y traer (Ventas)
En **Ventas**, la lista **Todas las cuentas** se abre y tiene una casilla por cuenta: tildá solo las que querés ver. **Traer ventas de este período** trae solo esas. Atajos: **Todas**, **Todas menos TUYO** y **Ninguna**. La elección queda guardada.

### 🛒 TUYO (productos de Amazon)
Cuenta de Mercado Libre con productos comprados en Amazon: sus ventas se traen igual que las demás, pero el costo no sale de la lista de precios.
1. Conectá la cuenta nueva (en TUYO → **Copiar link de invitación**, abrilo en incógnito y autorizá con esa cuenta).
2. En **TUYO** elegí esa cuenta. Arriba quedan el **envío por kilo (US$ 32)** y el **tipo de cambio (1550)**, editables.
3. Traé sus ventas desde **Ventas** (elegí la cuenta → Traer ventas).
4. En la tabla de productos cargá a cada publicación el **precio en Amazon (US$)** y el **peso** (kg, libras u onzas). El panel calcula: costo US$ = precio + peso en kilos × 32 (las ventas hasta septiembre 2026 se siguen calculando con 35); costo $ = costo US$ × 1550. Se guarda solo.
5. Arriba elegís el período: **Hoy**, **7 días**, **30 días**, un mes con las flechas, o un rango con las fechas **desde/hasta**. **Traer ventas de este período** trae todas las ventas pagadas de esa cuenta en esas fechas, aunque todavía no se hayan despachado.
6. **Cómo se pagó y cuánto queda**: facturación bruta − canceladas y devueltas − comisiones − envíos − impuestos − costo Amazon = neto después de costos. Abajo está la lista de ventas igual que en Ventas, con filtro Por enviar / En camino / Entregadas / Canceladas y devueltas.
7. En **Resultado del mes** (y en el informe PDF) TUYO se suma solo si la tildás en el selector de cuentas.

### 🔔 Notificaciones en el escritorio (aunque el panel esté cerrado)
En **Preguntas** o **Recompras** tocá **🔔 Activar notificaciones** → **Activar** → Permitir. Desde ese momento a esa compu (o celular) le llegan avisos de Windows/Android **aunque el panel esté cerrado**, mientras el navegador esté abierto o en segundo plano: cada **pregunta nueva** al instante, y a las **9 de la mañana** cuántos clientes hay para avisar en **Recompras**. Se activa en cada equipo; con **Probar** ves cómo llega y con **Desactivar** se apaga. Si no aparecen: Windows → Configuración → Sistema → Notificaciones → que el navegador esté activado y "No molestar" apagado.

### 💬 Preguntas (todas las cuentas)
Menú lateral → **Preguntas**: las preguntas de los compradores de todas tus cuentas de Mercado Libre (incluida TUYO; con el selector elegís cuáles ver). Cada una muestra la cuenta, el comprador, la publicación (foto, precio, stock y SKU) y la pregunta; respondés ahí mismo y se publica en Mercado Libre.
- **Al instante**: activá una vez las notificaciones de Mercado Libre (el cartel de la sección te guía): en developers.mercadolibre.com.ar → Mis aplicaciones → tu aplicación → Editar, en **URL de retornos de llamada de notificación** poné `https://<tu panel>/api/ml/notify` y tildá el tópico **Questions**. Además, por las dudas, el panel repasa las preguntas sin responder cada pocos minutos.
- **Aviso**: numerito rojo en el menú, sonido (🔊 se apaga desde la sección) y notificación del navegador (🔔 Activar avisos en esta compu) cuando entra una pregunta nueva con el panel abierto.
- **⚡ Respuestas rápidas**: textos guardados que se insertan con un toque (ej. Stock, Envío, Cómo se toma).
- **👤 Historial del comprador**: otras preguntas que te hizo y si ya te compró.

### ✏️ Corrector de ortografía
Solo en **Preguntas**: antes de mandar una respuesta, el panel revisa la ortografía con IA: corrige faltas, tildes, mayúsculas, signos (¿ ¡) y abreviaturas de chat ("q", "xq", "tmb"), sin cambiar lo que se dijo, el voseo, precios, nombres ni {nombre}. Si encontró algo, deja el texto corregido en el cuadro, muestra qué cambió (antes → después) y hay que tocar **Responder/Enviar de nuevo** (así se revisa antes de que salga). Si la IA no está disponible o quiso cambiar demasiado, avisa y se puede enviar igual con un segundo toque. Además, el cuadro de respuesta subraya las faltas mientras se escribe (corrector del navegador en español).

### ⏱️ Tiempo de respuesta y aviso de preguntas demoradas (Preguntas)
Arriba de la lista de preguntas está el bloque **Tiempo de respuesta**: cuánto se tarda en promedio desde que llega una pregunta hasta que se responde, sumando las respuestas del panel y las de Mercado Libre. Se puede ver de **hoy**, de los últimos 7, 15, 30 o 60 días, o de un **mes** puntual (selector "Por mes…", últimos 12 meses), de todas las cuentas o de una sola.
- **Promedio general**, **En horario laboral** (por defecto lunes a viernes de 9 a 18) y **Fuera de horario** (noches, fines de semana). Cada uno muestra también la mediana y el % de preguntas respondidas en menos de 1 hora. Una pregunta cuenta como "en horario" según la hora en que **llegó**.
- **Sin responder ahora**: cuántas hay y hace cuánto espera la más vieja.
- En "Por día de la semana y por cuenta" está el promedio de cada día (con su parte en horario y fuera de horario) y el de cada cuenta.
- En "Horario laboral y avisos" se cambian las horas y los días laborales.

**Aviso a los 5 minutos:** si una pregunta lleva 5 minutos sin responder, llega una notificación (queda en pantalla hasta que la tocás) a las compus y celulares donde se tocó "🔔 Activar notificaciones". Avisa una vez por pregunta. Con el panel abierto en cualquier dispositivo el aviso sale solo. Para que avise también con el panel cerrado en todos lados: crear una cuenta gratis en cron-job.org, una tarea nueva con el link que aparece en "Horario laboral y avisos", y que se ejecute **cada 1 minuto**. Ese link tiene una clave: no lo compartas.

### ✨ Sugerencias de respuesta con IA (Preguntas)
En cada pregunta sin responder hay un botón **"✨ Sugerir respuesta"**. Lo tocás y en unos segundos el cuadro se completa con un borrador. **No se envía nada solo**: lo revisás, lo corregís y tocás "Responder" como siempre.
- La IA mira la publicación de esa pregunta: título, precio, stock, variantes, ficha técnica, descripción y hasta 3 fotos (puede leer la etiqueta o la tabla nutricional). También las respuestas que ya diste en esa publicación (copia tu forma de contestar), lo que ya preguntó ese comprador y la duración del producto de la lista de precios.
- Si le falta un dato, no lo inventa: abajo aparece "⚠️ Revisá: …" con lo que no encontró.
- No promete efectos de salud y no pone teléfonos, links ni contactos.
- En el engranaje (Configuración) → "Sugerencias de respuesta con IA" podés escribir datos fijos que no están en las publicaciones (despacho, factura, garantía…). Ahí también ves si la IA está conectada.

**Cómo se activa (gratis, una sola vez):** usa Gemini, la IA de Google, con su plan gratuito.
1. Entrá a aistudio.google.com con tu cuenta de Google → "Get API key" → "Create API key". No pide tarjeta.
2. Copiá la clave y pegala en Vercel → proyecto biogatearg → Settings → Environment Variables, con el nombre `GEMINI_API_KEY`. No la mandes por chat.
3. En Vercel → Deployments, tocá los tres puntos del último → "Redeploy" para que tome la clave.
- El plan gratis tiene un límite por minuto y por día. Si lo pasás, el botón avisa "Llegaste al límite gratis" y en un rato vuelve a andar.
- En el plan gratis Google puede usar lo que se le manda para mejorar sus productos. Solo viajan los datos de la publicación y la pregunta, que ya son públicos.
- Si Google cambia el nombre del modelo, se puede forzar otro con la variable `GEMINI_MODEL` (opcional).

### 🔔 Recompras (cuándo se le termina el suplemento al cliente)
Usa la columna **DURACION** de la lista de precios (por ejemplo "60 DIAS"). Por cada venta de Mercado Libre, presupuesto confirmado o venta web, cruza el SKU con esa duración: fecha de compra + días (× unidades: 2 frascos de 30 días = 60 días). **Aviso del día:** a cada cliente le toca avisarle **1 día antes** de que se le termine; si ese día cae **sábado o domingo, el aviso pasa al lunes** (todos juntos). El numerito rojo del menú, el cartel de arriba y la notificación del navegador (🔔 Activar avisos en esta compu) cuentan **solo los de hoy**. Las dos cosas se cambian en **⚙️ Mensajes y aviso**.
- Pestañas: **Hoy** · **Próximos 7 días** (se terminan hoy, mañana o en los próximos días) · **Después** · **Avisados** · **Todos**, y **Día de aviso** para ver cualquier fecha.
- **Varios a la vez:** tildá los clientes (o el casillero de arriba para todos) y tocá **✉️ Mandar el mismo mensaje**. Elegís por dónde (ML a los de ML y WhatsApp al resto, WhatsApp a todos los que lo tienen, o solo ML) y a cada uno le cambia el nombre, el producto y la fecha. Los de Mercado Libre se mandan solos; los de WhatsApp se abren de a uno con **Abrir el siguiente**. También podés **marcar avisados** o **no avisar** a todos los tildados.
- **💬 Mercado Libre**: abre el mensaje ya armado (lo podés cambiar) y lo manda por la mensajería de la venta. Máximo 350 caracteres.
- **🟢 WhatsApp**: aparece si tenemos el teléfono (presupuestos, web, o compradores de ML que alguna vez pasaron por un envío Flex escaneado); abre WhatsApp con el mensaje listo. Si no está, tocá **➕ Agregar WhatsApp** debajo del nombre: queda guardado para todas las compras de ese cliente (con ✏️ se cambia o se borra).
- **✓** ya le avisaste por otro lado · **✕** no avisar. Si el cliente volvió a comprar el mismo producto antes de que se le termine, se marca solo como **🔁 volvió a comprar**.
- Los mensajes usan {nombre}, {producto}, {fecha}, {cuando}, {dias} y {hasta} (hoy + 7 días, para la validez del descuento). Los dos (WhatsApp y Mercado Libre) ofrecen un **cupón de 10% de descuento válido por 7 días** para reponer. En ML conviene mandarlos de a uno (Mercado Libre controla los mensajes con promociones) y, para aplicar el descuento, crear un cupón de vendedor en ML.
- **Nombre del cliente**: en ML se busca solo en los datos de facturación de la venta; si no aparece, tocá ✏️ al lado del nombre y cargalo (queda para todas sus compras). Los productos sin duración en la planilla no avisan.

### ✅ Tareas
Para repartir tareas al equipo (menú lateral → **Tareas**).
1. Tocá **👥 Encargados** y cargá los nombres (cada uno con su color).
2. **+ Nueva tarea**: qué hay que hacer, detalle, encargado, prioridad y, si querés, **fecha límite** (con hora opcional; si no la tildás, queda sin fecha). Podés sumar **fotos** (se achican solas para que suban rápido), **archivos** (PDF, Excel, etc.) y **links** (por ejemplo un Google Doc). También podés arrastrar fotos o archivos sobre la ventana.
3. Los encargados entran al panel con la contraseña de siempre, eligen su nombre arriba en **Soy** (queda guardado en ese celular o compu) y en cada tarea tocan **Sin revisar / En proceso / Terminada**. También pueden dejar comentarios con fotos. Todo queda en el **Historial** de la tarea con quién lo hizo.
4. Se ve **Por estado** (3 columnas) o **Por empleado** (una columna por encargado). Arriba: filtro por encargado, buscador y **Ocultar terminadas**. Las vencidas se marcan en rojo y los contadores muestran cuántas hay.

### 🌐 Productos de la web (categorías de biogate.com.ar)
Para ordenar en masa las categorías de los productos de la web. Necesita la clave de WooCommerce de **Lectura/Escritura** (Estados de WhatsApp → Configurar web → "Probar clave" tiene que decir que puede escribir).
- Elegí productos (filtrá por categoría, publicados/borradores o buscá por nombre/SKU), elegí **Agregar a**, **Mover a (solo esa)** o **Quitar de**, y la categoría.
- **Previsualizar** muestra en verde lo que se agrega y tachado lo que se quita. Recién con **Aplicar en la web** se cambia en la web.
- **✨ Sugerir categorías con IA** propone la categoría que mejor le queda a cada producto (podés reemplazar o solo agregar).
- **Nueva categoría** la crea en la web (puede ir dentro de otra). **Deshacer último cambio** vuelve los productos a como estaban.
- **📥 Acomodar desde Excel**: subí una planilla con SKU, nombre y categoría (una hoja por categoría con columna "Subcategoría", o columnas "Categoría" y "Subcategoría"). Crea las categorías que faltan, busca cada producto por SKU (o por nombre) y lo deja con las categorías del Excel. Antes de aplicar muestra qué cambia, cuáles no encontró y cuáles encontró por nombre parecido (esos quedan sin marcar para que los revises). Las categorías de marca que ya tiene la web (Horbaach, Sports Research, "Marcas"…) se detectan solas y se mantienen, para que en la web se siga pudiendo entrar por marca; podés elegir cuáles mantener. Los productos que no están en el Excel no se tocan. Si se corta por tiempo, tocá Aplicar de nuevo y sigue.
- **💲 Precio**: con productos tildados, subí o bajá un % (con redondeo opcional). "Previsualizar precios" muestra el precio actual y el nuevo; "Aplicar en la web" lo cambia (también el precio de oferta y cada variante). Si se corta, al tocar de nuevo sigue con los que faltan sin volver a subir los hechos. **Deshacer cambio de precios** vuelve todo a como estaba.
- Cada cambio queda en Actividad del equipo.

### 📦 Correo Argentino (Presupuestos)
En la columna de entrega de cada recibo podés elegir **📦 Correo Argentino**. Ahí cargás el **número de seguimiento** y **cuánto salió el envío**. Con el número cargado podés copiarlo o mandárselo al cliente por WhatsApp. Lo que salió el envío se resta en **Resultado del mes** (dentro de Presupuestos, como "Envíos por Correo Argentino"), solo en los recibos confirmados.

### Subir gastos desde Excel
En **🏪 Gastos del local** → **📥 Subir Excel**. El panel reconoce solo las columnas (Fecha, Gasto/Concepto, Monto/Importe, Forma de pago, Detalle), aunque el título no esté en la primera fila. Antes de importar muestra una vista previa; si alguna columna no se reconoció, la elegís en la lista. Si la planilla tiene varias hojas (por ejemplo una por mes), podés importar **Todas las hojas**. Las filas de TOTAL se ignoran y los gastos que ya estaban cargados (misma fecha, gasto y monto) se saltean.

### Etiquetas de producto
En el menú lateral, **🏷️ Etiquetas de producto**. Arma la etiqueta de 10 × 5 cm igual a los modelos de cada marca, pero dice **SKU** en lugar de MODELO.
1. Tocá la marca: **BIOGATE**, **PESTGATE**, **PETGO** o **PLAYFUSION** (logo, color de la barra y del borde de cada una).
2. Escribí el **SKU**. Podés elegir uno de la lista de precios o poner uno nuevo. Si es muy largo, la letra se achica sola para que entre.
3. **Cantidad** = cuántas copias. **Origen** viene en CHINA; cambialo si hace falta.
4. **Descargar PDF** baja esa etiqueta. Con **Agregar a la lista** juntás varias (distintas marcas y SKU) y las bajás todas juntas con **Descargar todas**:
   - **Rollo / impresora de etiquetas**: una etiqueta por página de 10 × 5 cm.
   - **Hoja A4**: 10 etiquetas por hoja.
5. **Últimas generadas**: tocá una para volver a cargarla.
6. **Datos del importador** (nombre, dirección, CUIT, teléfono) se pueden editar y quedan guardados para todas las etiquetas.
Al imprimir el PDF, elegí **Tamaño real / 100 %** (no "Ajustar a la página").

---

- Marcas: BIOGATE, PESTGATE, PETGO, PLAYFUSION y WILO. Todas las etiquetas salen en **5 × 5 cm** (en hoja A4 entran 20). **BIOGATE** lleva su propia dirección y teléfono (Gervasio Artigas 5767 · 7558-6818), que se cambian en "Datos del importador" → "Dirección/Teléfono en las de BIOGATE"; las otras marcas usan los datos generales.

## Problemas comunes

- **La ventana del servidor dice "Falta la variable de entorno…":** corré `configurar.bat` de nuevo.
- **ngrok da error de dominio o de token:** revisá que el dominio escrito en `configurar.bat` sea exactamente el de tu panel de ngrok y que el authtoken esté cargado.
- **Mercado Libre dice "redirect_uri inválido":** la URI de tu aplicación en Mercado Libre tiene que ser exactamente `https://TU-DOMINIO-NGROK/auth/callback`.
- **"No pertenece a ninguna cuenta conectada":** el envío es de un vendedor que no autorizó la aplicación.
- **La cámara no abre:** la dirección tiene que empezar con https y el navegador tiene que tener permiso de cámara. Si no, usá "Cargar número de envío a mano".
- **Falta algún dato:** con sesión iniciada, abrí `https://TU-DOMINIO-NGROK/api/debug/NUMERO_DE_ENVIO` para ver qué responde Mercado Libre. Con eso se ajusta `lib/ml.js`.
- **Backup:** copiá la carpeta `data` de vez en cuando; ahí está todo.

## Privacidad
Guardás datos personales de compradores: usalos solo para gestionar la entrega y la atención de esa venta, como piden las políticas de Mercado Libre y la Ley 25.326 de protección de datos. El panel está protegido con contraseña; elegí una larga. No compartas el archivo `.env`.

**Avisos de compras en la web (cada 5 minutos):** el panel mira cada 5 minutos las últimas ventas pagas de todas las cuentas de Mercado Libre y los pedidos pagos de la web, y le manda a biogate.com.ar las más nuevas primero ("Alguien de Rosario compró … hace 4 minutos"). Son siempre compras reales; no se inventa ninguna. Funciona con el panel cerrado gracias a la tarea de cron-job.org cada 1 minuto (la misma de los avisos de preguntas).

**Informe mensual (jefe):** en Resultado del mes, el botón "📊 Informe mensual (jefe)" baja el PDF con el formato de siempre (FACTURACION_MES_AÑO.pdf): ventas brutas de cada cuenta de ML (el número "Ventas brutas ML" de la pantalla Ventas, con canceladas y devueltas incluidas), ventas netas de cada cuenta (neto de ML + comisiones), plataformas (clientes redes = presupuestos confirmados de WhatsApp, Instagram, Mail, Pacientes de Lara y sin origen; clientes local; página web), resultado bruto y neto, unidades vendidas de todas las cuentas y el cambio % contra el mes anterior. Usa el mes elegido arriba.

**Se compran juntos (web):** cada 6 horas el panel calcula qué productos se compraron juntos de verdad en el último año (Mercado Libre: mismo carrito o mismo comprador el mismo día; web: mismo pedido; presupuestos confirmados) y le manda a biogate.com.ar, para cada producto, los que más se llevaron con él (solo pares que se repitieron 2 veces o más). La web lo muestra en la página del producto con el botón "Agregar todos al carrito". Código en lib/together.js.

**Preguntas: link de publicación, firma y bloqueadas.** Al responder: botón "🔗 Agregar publicación" busca solo en las publicaciones activas con stock de la misma cuenta de la pregunta (Mercado Libre solo acepta links de esa cuenta) y pega el link. Selector de firma (Saludos, Facundo/Nahuel/Uriel de BIOGATE o de Tuyo, o sin firma): viene elegida según quién usa el panel y si la cuenta es TUYO; se recuerda la última elegida en esa compu. El corrector de ortografía no toca los links. Si Mercado Libre no deja responder una pregunta (publicación cerrada o en revisión, pregunta o usuario bloqueado), deja de contar como pendiente (contador, aviso de 5 minutos) y se muestra en gris con el motivo.

**Publicar desde China:** en Publicar → "Link de China" se pega un link de AliExpress, Alibaba o 1688. Lee título, fotos, precio (y escalones por cantidad), envío dentro de China y peso con ayuda de la IA, y traduce al español. Costo = 1 unidad + envío dentro de China + kilos × US$ por kilo (China → Argentina, 35 por defecto), con yuanes a dólares (6,6 por defecto) y el dólar de TUYO para pasar a pesos; los dos valores se cambian y guardan ahí mismo (settings.china). Si la página no deja leer (pasa seguido, sobre todo 1688), se avisa y se completa a mano. Código en lib/china.js.

**Tipos de publicación y cuotas como los ofrece Mercado Libre:** al elegir categoría y precio, Publicar le pide a Mercado Libre los planes de cuotas de esa categoría (special_installments/campaigns) y muestra cada uno agrupado por tipo, con el mismo texto que pone ML (por ejemplo Clásica: "Sin cuotas" o "3 a 12 cuotas con interés bajo"; Premium: "3 cuotas sin interés", "6 cuotas sin interés", "12 cuotas sin interés"…). Para cada plan muestra el cargo por venta, el cargo por cuotas y cuánto cobra en total a ese precio (listing_prices con el tag del plan). El plan elegido se usa para calcular el precio y se manda al publicar (tags del ítem). ML permite un solo plan por publicación.

## Ventas web: envío por Correo Argentino
En cada pedido web, además de **🛵 + Moto** (que lo manda a Envíos Flex con el costo por zona), está **📮 + Correo**: se elige si va **a sucursal o a domicilio**, se carga el **costo** y **quién lo paga** (nosotros o el cliente), y opcionalmente el número de seguimiento. Si lo pagamos nosotros, el costo se descuenta del neto del pedido. Un pedido va por moto o por correo, no por los dos (al elegir uno se quita el otro). Se guarda en `woo.correo` (`lib/deliveries.js → setWebCorreo`).

## Publicar: botón "📥 Mandar a Biogate" (Amazon, AliExpress, Alibaba, 1688)
Amazon y las páginas chinas bloquean seguido al servidor del panel (Vercel). El servidor ahora prueba 3 direcciones y navegadores distintos para Amazon, y si igual no puede, aparece el botón **📥 Mandar a Biogate**: se arrastra una vez a la barra de favoritos; después, con el producto abierto en Amazon/AliExpress/Alibaba/1688, se toca el favorito y se abre Publicar con los datos ya leídos (título, precio, fotos, peso, medidas, código). La página se lee desde el navegador de la persona, así que no la bloquean. El lector de Amazon entiende también la página en castellano (libras, onzas, pulgadas).

## Full: Antigüedad y descarte
Pestaña **🕒 Antigüedad y descarte** dentro de Full (todas las cuentas). Por cada Código ML muestra las unidades por antigüedad (hasta 2 meses, 2-4, 4-6, 6-12, más de 12, igual que "Cargos por stock antiguo" de ML), la última venta y qué pasa/qué hacer, con semáforo y orden por urgencia.
- **Antigüedad:** ML no la da por API; se calcula con los ingresos a Full (`/stock/fulfillment/operations/search`, tipo `inbound_reception`, ventanas de 60 días, ~14 meses) suponiendo que se venden primero las unidades más viejas. Desde 60 días (2 meses) pagan stock antiguo: así cobra ML en los productos de Biogate (`CHARGE_DAYS` en `lib/fullage.js`).
- **Sin ventas:** última venta = última `sale_confirmation` (120 días). Con 90 días sin vender, ML avisa y descarta a los 30 días.
- **No aptas:** se descartan si siguen 30 días así.
Se actualiza con "Actualizar desde Mercado Libre" (el mismo proceso que Stock en el depósito). Código en `lib/fullage.js`.

## Control de despacho
Stock y envíos → Control de despacho. Cada 10 minutos (de 7 a 23 h) el panel mira en Mercado Libre los envíos de los últimos 7 días de las 7 cuentas (Flex, centro de envíos / Correo, Places y Colecta; Full no) y los compara con lo escaneado:
- **Faltan escanear**: ML ya los muestra despachados hoy y no se escanearon. Con "＋ Marcar escaneado" se cargan en Envíos Flex.
- **Por despachar**: siguen listos para despachar, con el límite de despacho de ML (en rojo si ya pasó).
- **Escaneados que no salieron**: se escanearon pero ML todavía no los ve despachados.
En Envíos Flex cada envío muestra además su estado en ML (en camino, entregado, etc.).

## Dos versiones del mismo producto (sin cuotas + cuotas)
- **Publicar**: tildá "Publicar también otra versión al mismo tiempo", elegí el otro tipo (por defecto, 3 cuotas sin interés si la primera es sin cuotas) y su precio. "＝ Que me quede lo mismo" calcula el precio para que te quede lo mismo que en la primera. Se crean las 2 publicaciones con un solo toque.
- **Copiar publicaciones**: "Publicar también otra versión" + "Precio de esa versión" (% sobre el precio de la primera). El plan de 3 cuotas se busca en la categoría de cada publicación.

## Variantes al publicar
Publicar → fotos → "Tiene variantes": elegís qué cambia (sabor, color, talle; las opciones son las que permite la categoría) y cargás cada variante con sus fotos (hasta 10), stock, código universal y SKU. Las fotos generales van en todas. El panel le pregunta a Mercado Libre (sin publicar) qué forma acepta la categoría: una publicación con variantes, o una publicación por variante con el mismo nombre (ML las muestra juntas, como pasa en Suplementos). Las fotos de variantes se guardan en Vercel Blob y ML las baja de ese link.
