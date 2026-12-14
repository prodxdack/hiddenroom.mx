import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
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
    const query = cleanText(body.query, 254);
    if (query.length < 2) return json({ matches: [], can_create: false });

    const match = await findRecipientProfile(admin, query);
    return json({ matches: match ? [match] : [], can_create: validEmail(normalizeEmail(query)) });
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
    .select("id,ticket_type,status,used_at,sold_at,user_id")
    .in("id", ticketIds);
  if (ticketError) return json({ error: "No se pudo validar el ticket." }, 500);
  if (!tickets || tickets.length !== ticketIds.length || tickets.some((ticket) => ticket.user_id !== sender.user_id)) {
    return json({ error: "Ese ticket no pertenece a tu cuenta." }, 403);
  }
  if (tickets.some((ticket) => ["COVER", "TEST"].includes(String(ticket.ticket_type || "").toUpperCase()))) {
    return json({ error: "Los boletos de cover y test no se pueden transferir." }, 409);
  }
  if (tickets.some((ticket) => ticket.status !== "valid" || ticket.used_at || !ticket.sold_at)) {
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

  return json({ ...transfer, ticket_count: ticketIds.length, recipient_email: recipientEmail, recipient_created: recipientCreated });
});

