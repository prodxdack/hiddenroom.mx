# Correos transaccionales de tickets

El checkout de tickets queda preparado para enviar correos mediante Resend después de que Stripe confirme el pago. También se envía un correo cuando un ticket se asigna o se transfiere a otra persona.

## Secretos que debes configurar

En Supabase, abre el proyecto de producción `rpcunbkstadgngqrjafp` y ve a **Project Settings → Edge Functions → Secrets**. Agrega:

```text
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
TICKETS_EMAIL_FROM=Hidden Room Tickets <tickets@hiddenroom.mx>
PUBLIC_SITE_URL=https://hiddenroom.mx
```

`RESEND_API_KEY` es la única credencial. `TICKETS_EMAIL_FROM` debe usar un remitente o dominio verificado en Resend. No pegues esta clave en Admin, GitHub Pages ni archivos del frontend.

## Qué correos se envían

- Compra confirmada: se dispara una sola vez cuando el webhook de Stripe marca la orden como pagada por primera vez.
- Ticket enviado: se envía al completar una transferencia desde Portal o una asignación desde Admin.
- Si Resend no está configurado o falla, la compra/transferencia no se revierte; el error queda registrado para diagnóstico.

Los correos usan la identidad de Hidden Room: fondo negro, superficies carbón, rojo para la acción principal, tipografía segura para correo y folios en estilo monoespaciado. Incluyen evento, fecha, venue, nombre público del ticket, folios, total y acceso al Portal.
