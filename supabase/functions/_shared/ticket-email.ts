type TicketEmailEvent = {
  public_name?: string | null;
  name?: string | null;
  event_date?: string | null;
  event_time?: string | null;
  venue?: string | null;
  city?: string | null;
};

type TicketEmailTicket = {
  folio?: string | null;
  ticket_name?: string | null;
  price?: number | string | null;
};

type TicketEmailContent = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

type TicketEmailResult = {
  sent: boolean;
  skipped?: boolean;
  message_id?: string | null;
  error?: string;
};

type TicketEmailRuntimeConfig = {
  api_key?: string | null;
  from?: string | null;
  site_url?: string | null;
};

const DEFAULT_FROM = "Hidden Room Tickets <tickets@hiddenroom.mx>";
const SITE_URL = (runtimeConfig?: TicketEmailRuntimeConfig | null) =>
  (clean(runtimeConfig?.site_url, Deno.env.get("PUBLIC_SITE_URL") || "https://hiddenroom.mx")).replace(/\/+$/, "");

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function clean(value: unknown, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function formatMoney(value: unknown) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value) || 0);
}

function formatDate(value: unknown) {
  const raw = clean(value);
  if (!raw) return "Fecha por confirmar";
  const date = new Date(`${raw}T12:00:00-06:00`);
  if (Number.isNaN(date.getTime())) return "Fecha por confirmar";
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Mexico_City",
  }).format(date);
}

function formatTime(value: unknown) {
  const match = clean(value).match(/^(\d{2}:\d{2})/);
  return match ? match[1] : "Hora por confirmar";
}

function eventTitle(event: TicketEmailEvent, fallback = "Tu evento") {
  return clean(event.public_name || event.name, fallback);
}

function eventMeta(event: TicketEmailEvent) {
  const date = formatDate(event.event_date);
  const time = formatTime(event.event_time);
  const place = [clean(event.venue, "Sede por confirmar"), clean(event.city)].filter(Boolean).join(" · ");
  return [date, time, place].filter(Boolean).join(" · ");
}

function ticketName(ticket: TicketEmailTicket) {
  return clean(ticket.ticket_name, "Ticket");
}

function ticketRows(tickets: TicketEmailTicket[]) {
  const visible = tickets.slice(0, 30);
  const rows = visible.map((ticket) => `
    <tr>
      <td style="padding:14px 0;border-bottom:1px solid #2c2c30;color:#f5f2ec;font-size:15px;font-weight:700;">${escapeHtml(ticketName(ticket))}</td>
      <td style="padding:14px 0;border-bottom:1px solid #2c2c30;color:#9fa0a6;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;text-align:right;">${escapeHtml(clean(ticket.folio, "—"))}</td>
    </tr>
  `).join("");
  const overflow = tickets.length > visible.length
    ? `<tr><td colspan="2" style="padding:14px 0;color:#9fa0a6;font-size:13px;">${tickets.length - visible.length} tickets adicionales disponibles en tu Portal.</td></tr>`
    : "";
  return rows + overflow;
}

function ticketTextRows(tickets: TicketEmailTicket[]) {
  return tickets.map((ticket) => `- ${ticketName(ticket)} · ${clean(ticket.folio, "sin folio")}`).join("\n");
}

function emailShell({
  siteUrl,
  preheader,
  eyebrow,
  title,
  intro,
  content,
  ctaLabel,
  ctaUrl,
  secondaryCtaLabel,
  secondaryCtaUrl,
  footer,
}: {
  siteUrl: string;
  preheader: string;
  eyebrow: string;
  title: string;
  intro: string;
  content: string;
  ctaLabel: string;
  ctaUrl: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
  footer: string;
}) {
  const secondaryCta = secondaryCtaLabel && secondaryCtaUrl
    ? `<a href="${escapeHtml(secondaryCtaUrl)}" style="display:inline-block;margin:12px 0 0 10px;border:1px solid #5a5a60;color:#f5f2ec;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.2px;padding:15px 20px;">${escapeHtml(secondaryCtaLabel)} <span style="font-size:16px;">→</span></a>`
    : "";
  return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#090909;color:#f5f2ec;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#090909;">
    <tr><td align="center" style="padding:28px 14px 44px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background:#111113;border:1px solid #2b2b2f;">
        <tr><td style="padding:18px 28px;border-bottom:3px solid #ed1c24;background:#0d0d0e;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td width="46" valign="middle"><a href="${escapeHtml(siteUrl)}" style="text-decoration:none;"><img src="${escapeHtml(siteUrl)}/assets/img/white_logo.webp" width="38" alt="Hidden Room" style="display:block;width:38px;height:auto;border:0;"></a></td>
              <td width="1" style="width:1px;background:#3b3b3f;"></td>
              <td width="52" valign="middle" style="padding-left:14px;"><a href="${escapeHtml(siteUrl)}/tickets/" style="text-decoration:none;"><img src="${escapeHtml(siteUrl)}/assets/img/hidden_tickets_isotipo_1.png" width="38" alt="Hidden Tickets" style="display:block;width:38px;height:38px;object-fit:contain;border:0;filter:brightness(0) invert(1);"></a></td>
              <td valign="middle" style="padding-left:14px;"><div style="color:#ffffff;font-size:13px;font-weight:800;letter-spacing:2px;">HIDDEN ROOM</div><div style="margin-top:5px;color:#ed1c24;font-size:10px;font-weight:700;letter-spacing:2px;">TICKETS / LA CASA DEL UNDER</div></td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="padding:42px 28px 18px;">
          <div style="color:#ed1c24;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">${escapeHtml(eyebrow)}</div>
          <h1 style="margin:14px 0 16px;color:#f5f2ec;font-size:34px;line-height:1.08;letter-spacing:-1px;">${escapeHtml(title)}</h1>
          <p style="margin:0;color:#b8b6b1;font-size:16px;line-height:1.6;">${escapeHtml(intro)}</p>
        </td></tr>
        <tr><td style="padding:10px 28px 26px;">${content}</td></tr>
        <tr><td style="padding:0 28px 38px;">
          <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#ed1c24;color:#ffffff;text-decoration:none;font-size:14px;font-weight:800;letter-spacing:.3px;padding:16px 22px;">${escapeHtml(ctaLabel)} <span style="font-size:18px;">→</span></a>${secondaryCta}
        </td></tr>
        <tr><td style="padding:20px 28px;border-top:1px solid #2b2b2f;color:#77787d;font-size:12px;line-height:1.6;">${escapeHtml(footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function eventCard(event: TicketEmailEvent) {
  return `<div style="padding:20px;background:#1a1a1d;border-left:3px solid #ed1c24;">
    <div style="color:#f5f2ec;font-size:20px;font-weight:800;line-height:1.2;">${escapeHtml(eventTitle(event))}</div>
    <div style="margin-top:10px;color:#9fa0a6;font-size:13px;line-height:1.6;">${escapeHtml(eventMeta(event))}</div>
  </div>`;
}

function ticketTable(tickets: TicketEmailTicket[]) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;">
    <tr><td colspan="2" style="padding-bottom:8px;color:#77787d;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;">Tus tickets</td></tr>
    ${ticketRows(tickets)}
  </table>`;
}

export function buildPurchaseTicketEmail({
  recipientName,
  event,
  tickets,
  total,
  isGuest,
  runtimeConfig,
}: {
  recipientName?: string | null;
  event: TicketEmailEvent;
  tickets: TicketEmailTicket[];
  total: number | string;
  isGuest: boolean;
  runtimeConfig?: TicketEmailRuntimeConfig | null;
}): TicketEmailContent {
  const title = eventTitle(event);
  const portalUrl = `${SITE_URL(runtimeConfig)}/portal/`;
  const greeting = clean(recipientName, "Hola");
  const registrationNote = isGuest
    ? "Todavía no tienes una cuenta vinculada. Regístrate usando este mismo correo para que tus tickets aparezcan en tu Portal."
    : "Tus tickets también estarán disponibles en la sección Mis boletos de tu Portal.";
  const htmlContent = `${eventCard(event)}${ticketTable(tickets)}<div style="margin-top:24px;padding-top:18px;border-top:1px solid #2c2c30;"><span style="color:#9fa0a6;font-size:12px;">Total pagado</span><strong style="display:block;margin-top:6px;color:#f5f2ec;font-size:24px;">${escapeHtml(formatMoney(total))}</strong></div><p style="margin:22px 0 0;color:#b8b6b1;font-size:14px;line-height:1.6;">${escapeHtml(registrationNote)}</p>`;
  const text = [
    "HIDDEN ROOM / TICKETS",
    "REGÍSTRATE O INICIA SESIÓN PARA VER TUS TICKETS",
    "",
    `${greeting}, tu compra para ${title} fue confirmada. Usa este mismo correo para ver tus tickets.`,
    eventMeta(event),
    "",
    ticketTextRows(tickets),
    "",
    `Total pagado: ${formatMoney(total)}`,
    "",
    registrationNote,
    `Portal: ${portalUrl}`,
  ].join("\n");
  return {
    to: "",
    subject: `Tu compra fue exitosa · ${title}`,
    html: emailShell({
      siteUrl: SITE_URL(runtimeConfig),
      preheader: `Tu compra para ${title} fue confirmada.`,
      eyebrow: "Compra confirmada",
      title: "Regístrate o inicia sesión para ver tus tickets",
      intro: `${greeting}, usa este mismo correo para entrar a tu Portal y consultar tus accesos.`,
      content: htmlContent,
      ctaLabel: "Registrarme o iniciar sesión",
      ctaUrl: isGuest ? `${portalUrl}?mode=register` : `${SITE_URL(runtimeConfig)}/portal/dashboard.html#client-tickets`,
      secondaryCtaLabel: "Ir a mis tickets",
      secondaryCtaUrl: `${SITE_URL(runtimeConfig)}/portal/dashboard.html#client-tickets`,
      footer: "Conserva este correo y no compartas tus folios. Si necesitas ayuda, responde a este mensaje o contacta a Hidden Room.",
    }),
    text,
  };
}

export function buildTransferTicketEmail({
  recipientName,
  senderName,
  event,
  tickets,
  isNewAccount,
  runtimeConfig,
}: {
  recipientName?: string | null;
  senderName?: string | null;
  event: TicketEmailEvent;
  tickets: TicketEmailTicket[];
  isNewAccount: boolean;
  runtimeConfig?: TicketEmailRuntimeConfig | null;
}): TicketEmailContent {
  const title = eventTitle(event);
  const portalUrl = `${SITE_URL(runtimeConfig)}/portal/`;
  const greeting = clean(recipientName, "Hola");
  const sender = clean(senderName, "Alguien de Hidden Room");
  const accountNote = isNewAccount
    ? "Se creó una cuenta para este correo. Regístrate usando este mismo correo para activar el acceso y ver tus tickets."
    : "Inicia sesión con este correo para ver tus tickets en el Portal.";
  const text = [
    "HIDDEN ROOM / TICKETS",
    "REGÍSTRATE O INICIA SESIÓN PARA VER TUS TICKETS",
    "",
    `${greeting}, ${sender} te envió tickets para ${title}. Regístrate o inicia sesión con este mismo correo para verlos.`,
    eventMeta(event),
    "",
    ticketTextRows(tickets),
    "",
    accountNote,
    `Portal: ${portalUrl}`,
  ].join("\n");
  return {
    to: "",
    subject: `Te han enviado tickets · ${title}`,
    html: emailShell({
      siteUrl: SITE_URL(runtimeConfig),
      preheader: `${sender} te envió tickets para ${title}.`,
      eyebrow: "Ticket recibido",
      title: "Regístrate o inicia sesión para ver tus tickets",
      intro: `${greeting}, ${sender} te compartió accesos. Usa este mismo correo para entrar a tu Portal.`,
      content: `${eventCard(event)}${ticketTable(tickets)}<p style="margin:22px 0 0;color:#b8b6b1;font-size:14px;line-height:1.6;">${escapeHtml(accountNote)}</p>`,
      ctaLabel: "Registrarme o iniciar sesión",
      ctaUrl: isNewAccount ? `${portalUrl}?mode=register` : `${SITE_URL(runtimeConfig)}/portal/dashboard.html#client-tickets`,
      secondaryCtaLabel: "Ir a mis tickets",
      secondaryCtaUrl: `${SITE_URL(runtimeConfig)}/portal/dashboard.html#client-tickets`,
      footer: "Los folios se mantienen bajo tu cuenta. Si no esperabas este envío, contacta a Hidden Room.",
    }),
    text,
  };
}

export async function sendTicketEmail(content: TicketEmailContent, recipient: string, runtimeConfig?: TicketEmailRuntimeConfig | null): Promise<TicketEmailResult> {
  const apiKey = clean(runtimeConfig?.api_key, Deno.env.get("RESEND_API_KEY"));
  if (!apiKey) return { sent: false, skipped: true, error: "RESEND_API_KEY no está configurada." };

  const from = clean(runtimeConfig?.from, clean(Deno.env.get("TICKETS_EMAIL_FROM"), DEFAULT_FROM));
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: content.subject,
        html: content.html,
        text: content.text,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { sent: false, error: clean(payload?.message || payload?.name, `Resend respondió ${response.status}.`) };
    }
    return { sent: true, message_id: clean(payload?.id) || null };
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : "No se pudo contactar a Resend." };
  }
}
