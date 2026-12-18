import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const SERVICE_FEE_RATE = 0.10;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorJson(message: string, category: "validation" | "operational" | "technical", code: string, status: number) {
  return json({ error: message, category, code }, status);
}

function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function normalizePromoCode(value: unknown) {
  return cleanText(value, 48).toUpperCase().replace(/\s+/g, "");
}

function hasAdminRole(rawRoles: unknown) {
  return String(rawRoles ?? "")
    .split(",")
    .some((role) => role.trim().toLowerCase() === "admin");
}

async function isAdminRequest(req: Request, admin: ReturnType<typeof createClient>) {
  const authorization = req.headers.get("Authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!bearerToken) return false;

  const { data: authData, error: authError } = await admin.auth.getUser(bearerToken);
  if (authError || !authData?.user) return false;

  const { data: profile } = await admin
    .from("users")
    .select("roles")
    .eq("id", authData.user.id)
    .maybeSingle();
  return hasAdminRole(profile?.roles);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return errorJson("Método no permitido.", "validation", "method_not_allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return errorJson("La disponibilidad no está configurada.", "technical", "inventory_configuration_missing", 500);

  const eventKey = cleanText(new URL(req.url).searchParams.get("event_key"), 80).toUpperCase();
  const promoCode = normalizePromoCode(new URL(req.url).searchParams.get("promo_code"));
  if (!eventKey) return errorJson("No se encontró el evento seleccionado.", "validation", "event_missing", 400);

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const isAdmin = await isAdminRequest(req, admin);
  const { data: mpConfig } = await admin.rpc("mp_runtime_config");
  const { data: stripeConfig } = await admin.rpc("stripe_runtime_config");
  const providers = {
    mercadopago: Boolean(mpConfig?.access_token || Deno.env.get("MP_ACCESS_TOKEN")),
    stripe: Boolean(
      (stripeConfig?.secret_key || Deno.env.get("STRIPE_SECRET_KEY")) &&
        (stripeConfig?.webhook_secret || Deno.env.get("STRIPE_WEBHOOK_SECRET")) &&
        (stripeConfig?.site_url || Deno.env.get("SITE_URL")),
    ),
  };
  const { data: event, error: eventError } = await admin
    .from("events")
    .select("event_key,name,public_name,event_date,event_time,organizers,venue,city,status,visibility,flyer_url")
    .eq("event_key", eventKey)
    .eq("visibility", "public")
    .neq("status", "cancelled")
    .maybeSingle();
  if (eventError) return errorJson("No se pudo cargar el evento.", "technical", "event_lookup_failed", 500);
  if (!event) return errorJson("Este evento no está disponible para compra.", "operational", "event_unavailable", 404);

  const ticketsQuery = admin
    .from("event_tickets")
    .select("ticket_type,ticket_name,price,promo_code,promo_codes,promo_enabled,promo_units,promo_price,promo_artist,reserved_until,store_order_id,sold_at")
    .eq("event_key", eventKey)
    .eq("status", "valid")
    .neq("ticket_type", "COVER");
  if (!isAdmin) ticketsQuery.neq("ticket_type", "TEST");
  const { data: tickets, error: ticketsError } = await ticketsQuery;
  if (ticketsError) return errorJson("No se pudo cargar la disponibilidad.", "technical", "inventory_lookup_failed", 500);

  const now = Date.now();
  const groups = new Map<string, { ticket_type: string; ticket_name: string; price: number; promo_code: string | null; promo_artist: string | null; promo_enabled: boolean; promo_units: number; promo_price: number | null; physical_available: number }>();
  let promoUnlocked = false;
  for (const ticket of tickets ?? []) {
    const ticketPromoCode = normalizePromoCode(ticket.promo_code);
    const ticketPromoCodes = Array.isArray(ticket.promo_codes)
      ? ticket.promo_codes.map(normalizePromoCode).filter(Boolean)
      : (ticketPromoCode ? [ticketPromoCode] : []);
    const promoEnabled = ticket.promo_enabled === true || Boolean(ticketPromoCode) || ticketPromoCodes.length > 0;
    const codeMatches = !promoEnabled || ticketPromoCodes.length === 0 || (Boolean(promoCode) && ticketPromoCodes.includes(promoCode));
    if (!isAdmin && promoEnabled && !codeMatches) continue;
    const reservationExpired = ticket.reserved_until && new Date(ticket.reserved_until).getTime() <= now;
    const available = !ticket.sold_at && (!ticket.store_order_id || reservationExpired);
    if (!available) continue;
    const price = Number(promoEnabled ? (ticket.promo_price ?? ticket.price) : ticket.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    const promoUnits = promoEnabled ? Math.max(1, Number.parseInt(String(ticket.promo_units ?? 1), 10) || 1) : 1;
    const selectedCode = promoEnabled && ticketPromoCodes.length
      ? (promoCode && ticketPromoCodes.includes(promoCode) ? promoCode : (ticketPromoCodes[0] || null))
      : null;
    const ticketName = cleanText(ticket.ticket_name, 120) || ticket.ticket_type;
    if (promoCode && promoEnabled && ticketPromoCodes.includes(promoCode)) promoUnlocked = true;
    const key = `${ticketName}::${ticket.ticket_type}::${price.toFixed(2)}::${selectedCode || ""}::${promoEnabled ? "promo" : "regular"}::${promoUnits}`;
    const current = groups.get(key) ?? {
      ticket_type: ticket.ticket_type,
      ticket_name: ticketName,
      price,
      promo_code: selectedCode,
      promo_artist: cleanText(ticket.promo_artist, 120) || null,
      promo_enabled: promoEnabled,
      promo_units: promoUnits,
      promo_price: promoEnabled ? price : null,
      physical_available: 0,
    };
    current.physical_available += 1;
    groups.set(key, current);
  }

  const inventory = [...groups.values()].map((group) => ({
    ...group,
    available: Math.floor(group.physical_available / group.promo_units),
  })).filter((group) => group.available > 0).map(({ physical_available, ...group }) => group);
  return json({ providers, service_fee_rate: SERVICE_FEE_RATE, event, promo_code: promoCode || null, promo_unlocked: promoUnlocked, inventory: inventory.sort((a, b) => a.price - b.price || a.ticket_type.localeCompare(b.ticket_type) || String(a.promo_artist || '').localeCompare(String(b.promo_artist || ''))) });
});


