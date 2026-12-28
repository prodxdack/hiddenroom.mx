import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildTransferTicketEmail, sendTicketEmail } from "../_shared/ticket-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function normalizeEmail(value: unknown) {
  return cleanText(value, 254).toLowerCase();
}

function normalizePhone(value: unknown) {
  return cleanText(value, 40).replace(/\D/g, "");
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function hasAdminRole(rawRoles: unknown) {
  return String(rawRoles ?? "")
    .split(",")
    .some((role) => role.trim().toLowerCase() === "admin");
}

function parseSourceLotKey(value: unknown) {
  const parts = cleanText(value, 240).split("::");
  if (parts.length < 4) return null;
  const [eventKey, createdAt, ticketType, ...nameParts] = parts;
  if (!eventKey || !createdAt || !ticketType || !nameParts.length) return null;
  return { eventKey, createdAt, ticketType, ticketName: nameParts.join("::") };
}

async function findRecipientProfile(admin: ReturnType<typeof createClient>, lookup: string) {
  const value = cleanText(lookup, 254);
  const email = normalizeEmail(value);
  const phone = normalizePhone(value);
  const queries = validEmail(email)
    ? [{ column: "email", value: email }]
    : [
      { column: "user_id", value },
      ...(phone.length >= 7 ? [{ column: "whatsapp", value: phone }] : []),
    ];

  for (const query of queries) {
    const { data, error } = await admin
      .from("users")
      .select("id,user_id,email,whatsapp,display_name,username")
      .eq(query.column, query.value)
      .limit(1);
    if (error) throw new Error("No se pudo localizar el perfil receptor.");
    if (data?.[0]) return data[0];
  }
  return null;
}

async function waitForRecipientProfile(admin: ReturnType<typeof createClient>, userId: string, email: string) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const profile = await findRecipientProfile(admin, email);
    if (profile?.id === userId && profile.user_id) return profile;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return findRecipientProfile(admin, email);
}

async function sendTransferEmails(
  admin: ReturnType<typeof createClient>,
  tickets: Array<Record<string, any>>,
  recipientEmail: string,
  recipientName: string,
  senderName: string,
  isNewAccount: boolean,
) {
  const groups = new Map<string, Array<Record<string, any>>>();
  for (const ticket of tickets) {
    const eventKey = cleanText(ticket.event_key, 80) || "EVENTO";
    if (!groups.has(eventKey)) groups.set(eventKey, []);
    groups.get(eventKey)?.push(ticket);
  }

  let sent = false;
  let skipped = true;
  let failed = false;
  const { data: resendRuntime } = await admin.rpc("resend_runtime_config");
  for (const [eventKey, eventTickets] of groups) {
    const { data: event } = await admin
      .from("events")
      .select("public_name,name,event_date,event_time,venue,city")
      .eq("event_key", eventKey)
      .maybeSingle();
    const email = buildTransferTicketEmail({
      recipientName,
      senderName,
      event: event || { public_name: eventKey },
      tickets: eventTickets,
      isNewAccount,
      runtimeConfig: resendRuntime,
    });
    const result = await sendTicketEmail(email, recipientEmail, resendRuntime);
    sent = sent || result.sent;
    skipped = skipped && Boolean(result.skipped);
    if (!result.sent && !result.skipped) {
      failed = true;
      console.error("Ticket transfer email failed", result.error || "unknown error");
    }
  }
  return { sent, skipped: !sent && skipped, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Transferencias no configuradas." }, 500);

  const authorization = req.headers.get("Authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!bearerToken) return json({ error: "Debes iniciar sesión para transferir un ticket." }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: authData, error: authError } = await admin.auth.getUser(bearerToken);
  const authUser = authData?.user;
  if (authError || !authUser) return json({ error: "Tu sesión no es válida. Inicia sesión nuevamente." }, 401);

  if (body.action === "search_recipients") {
    const { data: actor, error: actorError } = await admin
      .from("users")
      .select("roles")
      .eq("id", authUser.id)
      .maybeSingle();
    if (actorError) return json({ error: "No se pudo validar el administrador." }, 500);
    if (!hasAdminRole(actor?.roles)) return json({ error: "No tienes permiso para buscar destinatarios." }, 403);

    const query = cleanText(body.query, 254);
    if (query.length < 2) return json({ matches: [], can_create: false });

    const match = await findRecipientProfile(admin, query);
    return json({ matches: match ? [match] : [], can_create: validEmail(normalizeEmail(query)) });
  }

  if (body.action === "admin_list_available") {
    const { data: actor, error: actorError } = await admin
      .from("users")
      .select("user_id,roles")
      .eq("id", authUser.id)
      .maybeSingle();
    if (actorError) return json({ error: "No se pudo validar el administrador." }, 500);
    if (!hasAdminRole(actor?.roles)) return json({ error: "No tienes permiso para administrar tickets." }, 403);

    const eventKey = cleanText(body.event_key, 80).toUpperCase();
    const queryText = cleanText(body.query, 120);
    const safeQuery = queryText.replace(/[^a-zA-Z0-9_-]/g, "");
    const requestedLimit = Number(body.limit);
    const limit = Number.isFinite(requestedLimit) ? Math.min(500, Math.max(1, Math.floor(requestedLimit))) : 250;
    let ticketQuery = admin
      .from("event_tickets")
      .select("id,event_key,folio,ticket_name,ticket_type,status,price,customer_name,customer_email,created_at")
      .eq("status", "valid")
      .is("user_id", null)
      .is("sold_at", null)
      .is("used_at", null)
      .is("store_order_id", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (eventKey) ticketQuery = ticketQuery.eq("event_key", eventKey);
    if (safeQuery) ticketQuery = ticketQuery.or(`event_key.ilike.%${safeQuery}%,folio.ilike.%${safeQuery}%,ticket_name.ilike.%${safeQuery}%,ticket_type.ilike.%${safeQuery}%`);
    const { data: tickets, error: ticketError } = await ticketQuery;
    if (ticketError) return json({ error: "No se pudieron cargar los tickets disponibles." }, 500);
    return json({ tickets: tickets ?? [] });
  }

  if (body.action === "admin_assign") {
    const { data: actor, error: actorError } = await admin
      .from("users")
      .select("user_id,email,roles")
      .eq("id", authUser.id)
      .maybeSingle();
    if (actorError) return json({ error: "No se pudo validar el administrador." }, 500);
    if (!hasAdminRole(actor?.roles)) return json({ error: "No tienes permiso para asignar tickets." }, 403);
    if (!actor?.user_id) return json({ error: "El perfil administrador aún no está listo." }, 409);

    const rawTicketIds = Array.isArray(body.ticket_ids)
      ? body.ticket_ids.map((value) => cleanText(value, 80)).filter(Boolean)
      : [];
    const ticketIds = rawTicketIds;
    const recipientLookup = cleanText(body.recipient_lookup || body.recipient_email, 254);
    const sourceLotKey = cleanText(body.source_lot_key, 240);
    const idempotencyKey = cleanText(body.idempotency_key, 240);
    const sourceLot = parseSourceLotKey(sourceLotKey);
    if (!ticketIds.length || ticketIds.length > 10 || new Set(ticketIds).size !== ticketIds.length || recipientLookup.length < 2 || !sourceLot || !idempotencyKey) {
      return json({ error: "La selección, el lote de origen o la clave de idempotencia no son válidos." }, 400);
    }

    let recipient = await findRecipientProfile(admin, recipientLookup);
    const recipientEmail = normalizeEmail(recipient?.email || body.recipient_email || (validEmail(normalizeEmail(recipientLookup)) ? recipientLookup : ""));
    if (!validEmail(recipientEmail)) {
      return json({ error: "No encontramos esa cuenta. Captura un correo completo para crearla e invitarla." }, 404);
    }
    if (recipient?.id === authUser.id) return json({ error: "No puedes asignarte el ticket a ti mismo." }, 400);

    const { data: selectedTickets, error: selectedTicketsError } = await admin
      .from("event_tickets")
      .select("id,event_key,folio,ticket_name,ticket_type,price,created_at")
      .in("id", ticketIds);
    if (selectedTicketsError || !selectedTickets?.length || selectedTickets.length !== ticketIds.length) {
      return json({ error: "No se pudieron preparar los datos de los tickets." }, 500);
    }

    const sameSourceLot = selectedTickets.every((ticket) => (
      String(ticket.event_key || "") === sourceLot.eventKey
      && String(ticket.created_at || "") === sourceLot.createdAt
      && String(ticket.ticket_type || "") === sourceLot.ticketType
      && (String(ticket.ticket_name || "Ticket").trim() || "Ticket") === sourceLot.ticketName
    ));
    if (!sameSourceLot) {
      return json({ error: "Los tickets seleccionados no pertenecen al lote elegido." }, 409);
    }

    let recipientCreated = false;
    if (!recipient?.id || !recipient.user_id) {
      const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") || "https://hiddenroom.mx").replace(/\/$/, "");
      const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(recipientEmail, {
        redirectTo: `${siteUrl}/portal/recovery.html`,
        data: { email: recipientEmail, roles: "client" },
      });
      if (inviteError || !invited.user) {
        console.error("Admin recipient invitation error", inviteError?.message || "missing invited user");
        return json({ error: "No se pudo crear la cuenta receptora ni enviar la invitación." }, 409);
      }
      recipient = await waitForRecipientProfile(admin, invited.user.id, recipientEmail);
      recipientCreated = true;
    }
    if (!recipient?.id || !recipient.user_id) {
      return json({ error: "La cuenta receptora se creó, pero su perfil aún no está listo." }, 503);
    }

    const { data: assignment, error: assignmentError } = await admin.rpc("admin_assign_event_tickets", {
      p_ticket_ids: ticketIds,
      p_actor_user_id: actor.user_id,
      p_actor_auth_user_id: authUser.id,
      p_actor_email: normalizeEmail(actor.email || authUser.email),
      p_to_user_id: recipient.user_id,
      p_to_auth_user_id: recipient.id,
      p_to_email: recipientEmail,
      p_to_name: recipient.display_name || recipient.username || recipient.email || recipientEmail,
      p_source_lot_key: sourceLotKey,
      p_idempotency_key: idempotencyKey,
    });
    if (assignmentError) {
      console.error("Admin ticket assignment error", assignmentError.message);
      return json({ error: assignmentError.message || "No se pudieron asignar los tickets." }, 409);
    }
    if (assignment?.idempotent) {
      return json({
        ...assignment,
        ticket_count: ticketIds.length,
        recipient_email: recipientEmail,
        recipient_created: false,
        email_sent: false,
        email_skipped: true,
        source_lot_key: sourceLotKey,
        idempotency_key: idempotencyKey,
      });
    }
    const emailResult = await sendTransferEmails(
      admin,
      selectedTickets,
      recipientEmail,
      recipient.display_name || recipient.username || recipient.email || recipientEmail,
      actor.email || authUser.email || "Hidden Room",
      recipientCreated,
    );
    return json({
      ...assignment,
      ticket_count: ticketIds.length,
      recipient_email: recipientEmail,
      recipient_created: recipientCreated,
      email_sent: emailResult.sent,
      email_skipped: emailResult.skipped,
      source_lot_key: sourceLotKey || null,
      idempotency_key: idempotencyKey,
    });
  }

  const ticketIds = Array.isArray(body.ticket_ids)
    ? [...new Set(body.ticket_ids.map((value) => cleanText(value, 80)).filter(Boolean))]
    : [cleanText(body.ticket_id, 80)].filter(Boolean);
  const recipientLookup = cleanText(body.recipient_lookup || body.recipient_email, 254);
  if (!ticketIds.length || ticketIds.length > 10 || recipientLookup.length < 2) {
    return json({ error: "Selecciona entre 1 y 10 tickets y captura un user ID, correo o WhatsApp." }, 400);
  }

  const { data: sender, error: senderError } = await admin
    .from("users")
    .select("id,user_id,email")
    .eq("id", authUser.id)
    .maybeSingle();
  if (senderError || !sender?.user_id) return json({ error: "Tu perfil aún no está listo para transferir tickets." }, 409);

  let recipient = await findRecipientProfile(admin, recipientLookup);
  let recipientEmail = normalizeEmail(recipient?.email || body.recipient_email || (validEmail(normalizeEmail(recipientLookup)) ? recipientLookup : ""));
  if (!validEmail(recipientEmail)) {
    return json({ error: "No encontramos esa cuenta. Captura el correo de la persona para enviarle una invitación." }, 404);
  }

  if (recipientEmail === String(sender.email || authUser.email || "").toLowerCase()) {
    return json({ error: "No puedes transferirte el ticket a ti mismo." }, 400);
  }

  const { data: tickets, error: ticketError } = await admin
    .from("event_tickets")
    .select("id,event_key,folio,ticket_name,price,ticket_type,status,used_at,sold_at,user_id")
    .in("id", ticketIds);
  if (ticketError) return json({ error: "No se pudo validar el ticket." }, 500);
  if (!tickets || tickets.length !== ticketIds.length || tickets.some((ticket) => ticket.user_id !== sender.user_id)) {
    return json({ error: "Ese ticket no pertenece a tu cuenta." }, 403);
  }
  if (tickets.some((ticket) => ["COVER", "TEST"].includes(String(ticket.ticket_type || "").toUpperCase()))) {
    return json({ error: "Los boletos de cover y test no se pueden transferir." }, 409);
  }
  if (tickets.some((ticket) => ticket.status !== "valid" || ticket.used_at)) {
    return json({ error: "Sólo puedes transferir tickets válidos que aún no hayan sido usados." }, 409);
  }

  let recipientCreated = false;

  if (!recipient?.id || !recipient.user_id) {
    const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") || "https://hiddenroom.mx").replace(/\/$/, "");
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(recipientEmail, {
      redirectTo: `${siteUrl}/portal/recovery.html`,
      data: { email: recipientEmail, roles: "client" },
    });

    if (inviteError || !invited.user) {
      console.error("Recipient invitation error", inviteError?.message || "missing invited user");
      return json({ error: "No se pudo crear la cuenta receptora ni enviar la invitación." }, 409);
    }

    recipient = await waitForRecipientProfile(admin, invited.user.id, recipientEmail);
    recipientCreated = true;
  }

  if (!recipient?.id || !recipient.user_id) {
    return json({ error: "La cuenta receptora se creó, pero su perfil aún no está listo. Intenta nuevamente en unos segundos." }, 503);
  }

  const { data: transfer, error: transferError } = await admin.rpc("transfer_event_tickets", {
    p_ticket_ids: ticketIds,
    p_from_user_id: sender.user_id,
    p_to_user_id: recipient.user_id,
    p_from_auth_user_id: authUser.id,
    p_to_auth_user_id: recipient.id,
    p_from_email: normalizeEmail(sender.email || authUser.email),
    p_to_email: recipientEmail,
  });
  if (transferError) {
    console.error("Ticket transfer error", transferError.message);
    return json({ error: transferError.message || "No se pudo transferir el ticket." }, 409);
  }

  const emailResult = await sendTransferEmails(
    admin,
    tickets,
    recipientEmail,
    recipient.display_name || recipient.username || recipient.email || recipientEmail,
    sender.email || authUser.email || "Hidden Room",
    recipientCreated,
  );
  return json({
    ...transfer,
    ticket_count: ticketIds.length,
    recipient_email: recipientEmail,
    recipient_created: recipientCreated,
    email_sent: emailResult.sent,
    email_skipped: emailResult.skipped,
  });
});


