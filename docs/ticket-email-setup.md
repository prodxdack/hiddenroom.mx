# Correos transaccionales de tickets

El checkout de tickets queda preparado para enviar correos mediante Resend después de que Stripe confirme el pago. También se envía un correo cuando un ticket se asigna o se transfiere a otra persona.

## Configuración desde Admin

Entra a `/tickets/admin.html` con una cuenta administradora y usa la tarjeta **Correo de tickets**. Solo necesitas pegar la API key de Resend. El remitente `Hidden Room Tickets <tickets@hiddenroom.mx>` y la URL `https://hiddenroom.mx` ya están configurados como valores predeterminados. La interfaz envía la clave al RPC protegido y la guarda en Supabase Vault; después de guardar la clave nunca vuelve a mostrarse.

Como alternativa operativa, la misma configuración puede existir como secretos de Edge Functions en el proyecto de producción `rpcunbkstadgngqrjafp`:

```text
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
TICKETS_EMAIL_FROM=Hidden Room Tickets <tickets@hiddenroom.mx>
PUBLIC_SITE_URL=https://hiddenroom.mx
```

`RESEND_API_KEY` es la única credencial. `TICKETS_EMAIL_FROM` debe usar un remitente o dominio verificado en Resend. No pegues esta clave en GitHub Pages ni archivos del frontend.

## Qué correos se envían

- Compra confirmada: se dispara una sola vez cuando el webhook de Stripe marca la orden como pagada por primera vez.
- Ticket enviado: se envía al completar una transferencia desde Portal o una asignación desde Admin.
- Si Resend no está configurado o falla, la compra/transferencia no se revierte; el error queda registrado para diagnóstico.

Los correos usan la identidad de Hidden Room: fondo negro, superficies carbón, rojo para la acción principal, tipografía segura para correo y folios en estilo monoespaciado. Incluyen evento, fecha, venue, nombre público del ticket, folios, total y acceso al Portal.
