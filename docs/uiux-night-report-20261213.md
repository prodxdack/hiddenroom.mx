# Hidden Room — informe UI/UX local

Fecha: 13 de diciembre de 2026  
Rama: `codex/night-frontend-tickets-media-20261213`  
Base: `5926af0`

## Alcance y seguridad

- Trabajo exclusivamente frontend y local.
- No se hizo `git push`, despliegue, migración remota, escritura en Supabase ni modificación de producción.
- Se preservó el reproductor musical y el archivo histórico de eventos.
- Se trabajó en una copia independiente del repositorio para no sobreescribir el checkout principal, que ya tenía cambios previos.

## Skills auditadas y utilizadas como criterio

Se revisaron desde AI Tools, en modo lectura:

- UI UX Pro Max: tokens, jerarquía, CTA primario, WCAG AA, objetivos táctiles y responsive.
- Impeccable: consistencia de superficies, estados y ritmo visual. No se adoptó su paleta “Paper and Instruments” porque rompería la identidad negra/roja de Hidden Room.
- Awesome Design Skills: composición expresiva, tipografía fuerte, estados claros y accesibilidad.
- 21st.dev: revisión determinista de responsive, overflow, foco, semántica y no-regresión; se conservó la identidad existente.

Playwright quedó habilitado para capturas locales mediante su CLI y Chromium. No se añadió `@playwright/test` como dependencia del proyecto.

## Interfaces intervenidas o auditadas

### Tickets

- Reproductor cargado compacto en móvil para que no cubra título, datos ni CTA.
- La tarjeta desktop reserva espacio inferior dinámico para que “Comprar boletos” no quede detrás del reproductor.
- La subnavegación ahora muestra “Próximos eventos” y “Mis boletos”; “Comprar” aparece en el flujo de compra.
- Si un flyer remoto tarda o falla, la tarjeta sustituye el hueco vacío por un placeholder accesible y conserva el flujo de compra.

### Media

- Se aplicó el mismo estado compacto del reproductor en móvil para proteger la lectura editorial.
- Se verificó la portada, filtros, archivo y tarjetas en escritorio y móvil.

### Tienda general

- Corrección estructural: las secciones “Beats” y “Catálogo” estaban siendo tratadas como tarjetas del grid padre y quedaban comprimidas a la izquierda.
- Cada sección ahora ocupa todo el ancho disponible.
- En escritorio los seis beats visibles se distribuyen en tres columnas; en móvil se conserva el carril horizontal de escucha.
- El reproductor activo se compacta en móvil.

### Studio

- Se evitó que el título hero cortara `ESTUDIOS` como `ESTUDI / OS`.
- Se conservaron la tipografía, el logo, la imagen y los CTAs existentes.

### Empresas y Jingles

- Se reparó un bloqueo de carga: `empresas/index.html` enlazaba `empresas/empresas.css` y `empresas/empresas.js`, pero ambos recursos no estaban presentes en la copia de trabajo.
- Se restauró la capa frontend original de la página comercial: hero, tarjetas de servicios, proceso, FAQ y formulario de cotización.
- El formulario vuelve a tener controles legibles, espaciado responsive, focos visibles y CTA de 44 px; mantiene la preparación local del mensaje y la apertura de WhatsApp solo después de la revisión del usuario.
- Se verificó también `/empresas/jingles/` en escritorio y móvil para evitar que la reparación rompiera la subpágina comercial.

### Chrome global

- Se corrigió el selector responsive que ocultaba accidentalmente el contenedor del logotipo en Home, Media y Empresas.
- El logo móvil vuelve a aparecer en las rutas globales; Playwright confirmó que conserva 39 × 32 px, mientras Beat Store mantiene 84 × 34 px y el menú 32 × 32 px, sin solapamiento.

### Eventos, Beat Store y Portal

- Eventos: auditado en escritorio y móvil; CTA de boletería visible y reproductor compacto móvil.
- Beat Store: auditado; los rieles por género son intencionales y funcionan como exploración horizontal en móvil.
- Portal/Dashboard: sin sesión local muestra correctamente el acceso; no se intentó saltar autenticación ni introducir credenciales.

### Minijuegos

- Flappy Ñero: la ruta pública devolvía 404 para `game.js` y `style.css` porque los recursos estaban en una carpeta con nombre codificado incorrectamente. Se restauraron en la ruta pública sin retirar la copia anterior.
- Kien Gana: se corrigió la referencia a la hoja local `styles.css`, que estaba apuntando a un archivo inexistente.
- Ambos fueron comprobados en móvil con Playwright; Flappy muestra su pantalla de inicio y Kien Gana conserva sus controles y estados de invitado.

### Academia y Kairen

- Se auditaron ambas superficies en escritorio y móvil.
- Academia conserva una entrada clara al curso disponible y el estado de sesión sin errores visuales deterministas.
- Kairen conserva su acceso autenticado y el formulario de inicio de sesión; no se usaron credenciales ni se modificó su integración.

## Commits locales

- `1d73341` — `fix(ui): keep tickets actions clear of beat player`
- `3903c4e` — `fix(store): restore full catalogue grid`
- `f73d342` — `fix(studio): keep hero title words intact`
- `bf1199b` — `fix(empresas): restore commercial page assets`
- `11e309e` — `fix(games): restore public minigame assets`
- `09ec31c` — `fix(tickets): show fallback when flyer fails`

## Pruebas realizadas

- `git diff --check` sin errores.
- `node --check site.js`.
- `node --check store/store.js`.
- `node --check tickets/tickets.js`.
- `node --check studio/studio.js`.
- `node --check empresas/empresas.js`.
- `node --check minijuegos/flappy_ñero/game.js`.
- `node --check minijuegos/kien_gana/app.js`.
- Capturas Playwright desktop y móvil de Tickets, Media, Tienda, Studio, Eventos, Beat Store y Portal.
- Capturas Playwright desktop y móvil de Empresas y Jingles, incluyendo captura completa del formulario de cotización.
- Capturas Playwright móviles de Flappy Ñero y Kien Gana.
- Capturas Playwright desktop y móvil de Academia y Kairen como auditoría sin cambios.
- Verificación HTTP 200 de `http://127.0.0.1:8880/tickets/`.
- Verificación HTTP 200 de la raíz, Tickets, Empresas, `empresas.css` y `empresas.js` en el preview LAN sanitizado.
- Verificación HTTP 200 de los recursos públicos corregidos de ambos minijuegos, también en el preview LAN.

### Verificación de producción autorizada

- Se publicó únicamente frontend en `production/main`, de `5926af0` a `c4e80f6` y después a `e39aba0` para el arreglo del logo móvil.
- El workflow `Build and deploy production Pages` terminó `completed / success` con `head_sha e39aba0`.
- Producción respondió 200 en raíz, Tickets, Media, Empresas, `empresas.css`, `empresas.js`, `tickets/home.js`, Flappy Ñero y Kien Gana.
- Producción respondió 200 para Academia, `academia-uiux.css?v=20261213-course-cta-v1` y `academia.js`.
- Playwright móvil en producción confirmó Academia sin overflow, CTA rojo de 48 px completamente encima del reproductor y sin errores de consola.
- Las hojas base publicadas usan `?v=20261213-no-emoji-icons-v1`; la hoja responde 200 y ya no contiene el separador Unicode anterior.
- Q&A final en producción: Home, Tickets, Media, Eventos, Academia, Kien Gana y Flappy respondieron 200, sin overflow, sin errores de consola y con cero emojis renderizados. Kien Gana muestra iconos Phosphor de bandera.
- Q&A específico de Media tras `46955c2`: portada y los tres artículos estáticos respondieron 200 en móvil y escritorio; cero emojis y cero `↗` renderizados; los cards enlazan a `/media/articles/.../`; no hubo errores de consola. La única solicitud fallida fue el preview de audio externo del reproductor, ya conocido y no relacionado con Media.
- Q&A específico del Portal tras `fa7f7ba`: con Supabase simulado y viewport móvil, tocar el segundo usuario seleccionó `target-uuid`, mostró “Usuario Prueba”, ocultó el menú y dejó cero errores de consola; producción sirvió el nuevo cache-buster.
- Q&A específico de Cloud tras `27d64ea`: producción respondió 200 y sirvió `dashboard.js?v=20261213-cloud-picker-touch-v1`; el flujo táctil abrió el picker, seleccionó `demo.wav`, confirmó la fuente y cerró el modal sin errores. El archivo fue simulado y no se escribió en Cloud real.
- Q&A específico de carpetas Cloud tras `ba40385`: producción respondió 200 y sirvió `dashboard.js?v=20261213-cloud-picker-folder-touch-v1`; tocar `Projects` abrió la carpeta, cambió la ruta a `Cloud / Projects` y cargó `inside.wav`, sin errores. Los datos fueron simulados.
- Q&A final tras `2677f1f`: tocar la fila `Projects` conserva `Cloud` y el listado; tocar sólo `Abrir` cambia a `Cloud / Projects`. El preview LAN fue actualizado con el mismo cache-buster.
- Q&A tras `9d96750`: el recorrido sintético de una carpeta emitió progreso (`1 carpeta · 1 archivo`), encontró `inside.wav` y quedó protegido contra esperas indefinidas; Pages terminó `completed / success`.
- Q&A tras `60fb691`: el bundle publicado sirve `dashboard.js?v=20261213-cloud-folder-transfer-progress-v1`; el flujo sintético cubre lectura, descarga y subida por archivo con estados progresivos y timeout recuperable.
- Q&A específico del entregable Mes 6 de Jeshu MK: se reprodujo con Supabase y Cloud simulados una carpeta de 6 archivos; cinco nombres ya existían en el destino y uno era nuevo. El flujo conservó los duplicados, subió el archivo nuevo y registró `Descarga creada.`. La causa corregida era que Cloud usa creación exclusiva (`wx`) y el dashboard convertía el conflicto en el mensaje genérico `Error al subir`.
- La transferencia ahora consulta cada carpeta destino antes de subir, omite archivos ya presentes sin sobrescribirlos, muestra `Ya existe N de M` y agrega el nombre/etapa al error si Cloud rechaza una descarga o subida. También se eliminó una llave extra que impedía al navegador cargar `dashboard.js` en el preview local.
- Q&A de selector en PC: la selección de usuario ahora se confirma en `pointerdown` para mouse, touch y stylus antes de que `focusout` cierre el menú; el `click` posterior queda marcado para no duplicar la selección.
- Q&A de Cloud en PC y móvil: `Seleccionar desde Cloud` abrió el picker en ambos viewports con `pointerdown`; el `click` posterior quedó protegido contra doble apertura. No se observaron errores de consola en ese recorrido sintético.
- Corrección posterior de subida Cloud: `/api/folders` puede devolver `500` al pedir una carpeta que ya existe en el runtime legacy. `createCloudFolderAt` ahora lista primero, omite carpetas existentes y verifica el destino después de un `5xx`; así el primer archivo no queda detenido en `Descargando 1 de 6 · 24%`.
- Para carpetas seleccionadas desde Cloud, la transferencia ahora intenta `/api/copy` dentro del propio Cloud antes de usar el fallback descarga/subida del navegador. Esto evita mover archivos grandes por el navegador y deja visible el estado `Copiando N de M`.
- Q&A cruzado final: 58 combinaciones de ruta y viewport entre local, LAN y producción; las rutas respondieron 200, sin overflow ni imágenes visibles rotas.
- La única señal local fue el `501` esperado del servidor estático al recibir el POST de analítica; en producción no aparece ese error. Las solicitudes abortadas de audio/telemetría en Flappy son comportamiento del navegador durante la prueba, no recursos 404.
- La interacción móvil del menú global abrió correctamente en las rutas prioritarias; Eventos conserva el enlace `event.html?event=HRCDMX18-21`, Academia abre el detalle del curso y el CTA de compra de Tickets permanece disponible.
- Se capturaron Home desktop, Tickets mobile, Empresas mobile y Media desktop directamente desde `https://hiddenroom.mx`.
- No se probaron pagos, autenticación real, dashboard autenticado ni escrituras remotas; se dejaron fuera deliberadamente.

## Capturas comparativas

Las capturas están en el directorio de visualizaciones de la sesión:

- `tickets-desktop-before.png`, `tickets-desktop-after-player-v2.png`
- `tickets-mobile-before.png`, `tickets-mobile-after-nav.png`
- `media-desktop-before.png`, `media-desktop-after-player.png`
- `store-desktop-audit.png`, `store-desktop-after-grid.png`
- `store-mobile-after-grid.png`
- `studio-desktop-audit.png`, `studio-desktop-after-title-v2.png`
- `events-desktop-audit-v2.png`, `events-mobile-audit-v2.png`
- `empresas-desktop-audit.png`, `empresas-mobile-audit.png`
- `empresas-desktop-after-full.png`, `empresas-mobile-quote-after.png`
- `jingles-desktop-after-css.png`, `jingles-mobile-after-css.png`
- `lan-tickets-desktop.png`, `lan-tickets-mobile.png`
- `lan-empresas-mobile.png`, `lan-tickets-mobile-final.png`
- `lan-8765-empresas-mobile-final.png`, `lan-8765-tickets-mobile-final-v2.png`
- `production-home-desktop-after.png`, `production-tickets-mobile-after.png`
- `production-empresas-mobile-after.png`, `production-media-desktop-after.png`
- `production-home-mobile-brand-final.png`
- `flappy-mobile-after-assets.png`, `kien-gana-mobile-after-css.png`

## Pendientes

- El Dashboard requiere una sesión válida para auditar módulos autenticados; no se usaron credenciales.
- El recorrido de escritura se probó sólo con rutas Cloud, respuestas HTTP y registro Supabase simulados; no se creó el entregable real de Jeshu MK durante la QA.
- El proyecto no contiene `@playwright/test`; se usó la CLI de Playwright sin añadir una dependencia innecesaria.
- El Beat Store conserva rieles horizontales por género; conviene revisar con más inventario real antes de convertirlos en grid.
- El barrido de referencias también encontró archivos HTML operativos o copias históricas fuera de las rutas públicas; se dejaron intactos porque no forman parte del frontend público que se está auditando.
- La publicación a producción queda reservada para una aprobación posterior explícita.

## Revisión local

En el equipo anfitrión:

```text
http://127.0.0.1:8880/
```

Desde un celular conectado a la misma red LAN:

```text
http://192.168.1.178:8765/
```

La segunda URL sirve la copia allowlisted final del frontend, sin `.git`, `.codex`, `.aws`, `.agents`, `node_modules`, configuraciones operativas ni archivos de secretos. La copia LAN final contiene 264 archivos públicos y se sirve solo en la IP local `192.168.1.178`.
