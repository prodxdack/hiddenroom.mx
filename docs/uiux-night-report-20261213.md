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
