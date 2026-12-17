import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SERVICE_FEE_RATE = 0.10;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function appendLineItem(
  params: URLSearchParams,
  index: number,
  name: string,
  amount: number,
  quantity: number,
  metadataKey: string,
) {
  params.set(`line_items[${index}][price_data][currency]`, "mxn");
  params.set(`line_items[${index}][price_data][unit_amount]`, String(Math.round(amount * 100)));
  params.set(`line_items[${index}][price_data][product_data][name]`, name);
  params.set(`line_items[${index}][price_data][product_data][metadata][kind]`, metadataKey);
  params.set(`line_items[${index}][quantity]`, String(quantity));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Stripe no está configurado para tickets." }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: stripeConfig } = await admin.rpc("stripe_runtime_config");
  const stripeSecretKey = stripeConfig?.secret_key || Deno.env.get("STRIPE_SECRET_KEY");
  const siteUrl = String(stripeConfig?.site_url || Deno.env.get("SITE_URL") || "").replace(/\/+$/, "");
  if (!stripeSecretKey || !siteUrl) {
    return json({ error: "Stripe no está configurado para tickets." }, 500);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  let authUser: any = null;

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }

  const eventKey = cleanText(body.event_key, 80).toUpperCase();
  const ticketType = cleanText(body.ticket_type, 40).toUpperCase();
  const promoCode = normalizePromoCode(body.promo_code);
  const promoEnabled = body.promo_enabled === true;
  const promoUnits = promoEnabled ? Number(body.promo_units) : 1;
  const requestedTicketName = cleanText(body.ticket_name, 120);
  const requestedPromoPrice = promoEnabled ? Number(body.promo_price) : null;
  const effectivePromoCode = promoEnabled ? promoCode : "";
  const quantity = Number(body.quantity);
  const customer = (body.customer ?? {}) as Record<string, unknown>;
  const name = cleanText(customer.name, 120);
  const email = cleanText(customer.email, 254).toLowerCase();
  const phone = cleanText(customer.phone, 30);
  if (!eventKey || !ticketType || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || !Number.isInteger(promoUnits) || promoUnits < 1 || promoUnits > 20) {
    return json({ error: "Evento, tipo y cantidad inválidos." }, 400);
  }
  if (promoEnabled && (!Number.isFinite(requestedPromoPrice) || requestedPromoPrice <= 0)) {
    return json({ error: "La promoción seleccionada no es válida." }, 400);
  }
  if (ticketType === "COVER") return json({ error: "Los boletos de cover no se venden en línea." }, 409);
  if (!name || !email || !phone || !validEmail(email)) {
    return json({ error: "Nombre, correo, teléfono y un correo válido son obligatorios." }, 400);
  }

  let profile: any = null;
  if (bearerToken) {
    const { data: authData, error: authError } = await admin.auth.getUser(bearerToken);
    authUser = authData?.user;
    if (authError || !authUser) return json({ error: "Tu sesión no es válida. Inicia sesión nuevamente." }, 401);
    const { data: loadedProfile, error: profileError } = await admin
      .from("users")
      .select("user_id,roles")
      .eq("id", authUser.id)
      .maybeSingle();
    if (profileError) return json({ error: "No se pudo preparar tu perfil de compra." }, 500);
    profile = loadedProfile;
  }
  const isAdmin = hasAdminRole(profile?.roles);
  if (ticketType === "TEST" && !isAdmin) {
    return json({ error: "Este tipo de boleto solo está disponible para administradores." }, 403);
  }
  const { data: event, error: eventError } = await admin
    .from("events")
    .select("event_key,name,event_date,event_time,venue,city,visibility,status")
    .eq("event_key", eventKey)
    .eq("visibility", "public")
    .neq("status", "cancelled")
    .maybeSingle();
  if (eventError || !event) return json({ error: "El evento no está disponible." }, 404);

  const { data: available, error: inventoryError } = await admin
    .from("event_tickets")
    .select("price,ticket_name,promo_code,promo_codes,promo_artist,promo_enabled,promo_units,promo_price,reserved_until,store_order_id,sold_at")
    .eq("event_key", eventKey)
    .eq("ticket_type", ticketType)
    .neq("ticket_type", "COVER")
    .eq("status", "valid");
  if (inventoryError) return json({ error: "No se pudo validar el inventario." }, 500);

  const now = Date.now();
  const priced = (available ?? []).filter((row: any) => {
    const reservationExpired = row.store_order_id && row.reserved_until
      ? new Date(row.reserved_until).getTime() <= now
      : false;
    const rowPromoCode = normalizePromoCode(row.promo_code);
    const rowPromoCodes = Array.isArray(row.promo_codes)
      ? row.promo_codes.map(normalizePromoCode).filter(Boolean)
      : (rowPromoCode ? [rowPromoCode] : []);
    const rowPromoEnabled = row.promo_enabled === true || Boolean(rowPromoCode) || rowPromoCodes.length > 0;
    const rowPromoUnits = rowPromoEnabled ? Math.max(1, Number.parseInt(String(row.promo_units ?? 1), 10) || 1) : 1;
    const rowPrice = Number(rowPromoEnabled ? (row.promo_price ?? row.price) : row.price);
    const codeMatches = !rowPromoEnabled || rowPromoCodes.length === 0 || (Boolean(effectivePromoCode) && rowPromoCodes.includes(effectivePromoCode));
    const nameMatches = !requestedTicketName || cleanText(row.ticket_name, 120) === requestedTicketName;
    const priceMatches = !promoEnabled || rowPrice === requestedPromoPrice;
    return rowPromoEnabled === promoEnabled &&
      rowPromoUnits === promoUnits &&
      codeMatches &&
      nameMatches &&
      priceMatches &&
      Number.isFinite(rowPrice) && !row.sold_at &&
      (!row.store_order_id || reservationExpired);
  });
  if (priced.length < quantity) return json({ error: "Ya no hay suficientes tickets disponibles." }, 409);

  const unitPrice = Number(promoEnabled ? (priced[0].promo_price ?? priced[0].price) : priced[0].price);
  if (unitPrice <= 0) return json({ error: "Este lote no está habilitado para venta en línea." }, 409);
  if (priced.some((row: any) => Number(promoEnabled ? (row.promo_price ?? row.price) : row.price) !== unitPrice)) {
    return json({ error: "El precio de este lote necesita revisión de Admin." }, 409);
  }
  const promoArtist = cleanText(priced[0]?.promo_artist, 120) || null;
  const ticketName = cleanText(priced[0]?.ticket_name, 120) || ticketType;

  const subtotal = roundMoney(unitPrice * quantity);
  const serviceFee = roundMoney(subtotal * SERVICE_FEE_RATE);
  const total = roundMoney(subtotal + serviceFee);
  const reference = `hr_ticket_${crypto.randomUUID()}`;
  const { data: storeOrder, error: orderError } = await admin
    .from("store_orders")
    .insert({
      user_id: authUser?.id ?? null,
      customer_name: name,
      customer_email: email,
      customer_phone: phone,
      status: "pending",
      subtotal,
      service_fee: serviceFee,
      total,
      currency: "MXN",
      provider: "stripe",
      external_reference: reference,
      ticket_event_key: eventKey,
      ticket_type: ticketType,
      ticket_name: ticketName,
      ticket_promo_code: effectivePromoCode || null,
      ticket_promo_artist: promoArtist,
      ticket_promo_units: promoUnits,
      ticket_promo_price: promoEnabled ? unitPrice : null,
    })
    .select("id")
    .single();
  if (orderError || !storeOrder) return json({ error: "No se pudo crear la orden." }, 500);

  const { error: reserveError } = await admin.rpc("reserve_event_tickets_v2", {
    p_event_key: eventKey,
    p_ticket_type: ticketType,
    p_promo_enabled: promoEnabled,
    p_promo_code: effectivePromoCode || null,
    p_promo_units: promoUnits,
    p_unit_price: unitPrice,
    p_quantity: quantity,
    p_store_order_id: storeOrder.id,
  });
  if (reserveError) {
    await admin.from("store_orders").delete().eq("id", storeOrder.id);
    return json({ error: reserveError.message || "No hay suficientes tickets disponibles." }, 409);
  }

  const { error: genericError } = await admin.from("orders").insert({
    user_id: authUser?.id ?? null,
    store_order_id: storeOrder.id,
    status: "pending",
    reference,
    provider: "stripe",
    amount: total,
    currency: "MXN",
    metadata: {
      kind: "event_ticket",
      event_key: eventKey,
      ticket_type: ticketType,
      ticket_name: ticketName,
      promo_code: effectivePromoCode || null,
      promo_artist: promoArtist,
      promo_enabled: promoEnabled,
      promo_units: promoUnits,
      promo_price: promoEnabled ? unitPrice : null,
      physical_quantity: quantity * promoUnits,
      quantity,
      subtotal,
      service_fee: serviceFee,
      service_fee_rate: SERVICE_FEE_RATE,
    },
  });
  if (genericError) {
    await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id);
    return json({ error: "No se pudo registrar la orden." }, 500);
  }

  const params = new URLSearchParams({
    mode: "payment",
    locale: "es",
    customer_email: email,
    client_reference_id: reference,
    success_url: `${siteUrl}/tickets/success.html?event=${encodeURIComponent(eventKey)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/tickets/buy.html?event=${encodeURIComponent(eventKey)}`,
    "metadata[order_id]": storeOrder.id,
    "metadata[kind]": "event_ticket",
    "metadata[event_key]": eventKey,
    "metadata[ticket_type]": ticketType,
    "metadata[ticket_name]": ticketName,
    "metadata[quantity]": String(quantity),
    "metadata[promo_code]": effectivePromoCode,
    "metadata[promo_enabled]": String(promoEnabled),
    "metadata[promo_units]": String(promoUnits),
    "metadata[promo_price]": promoEnabled ? String(unitPrice) : "",
  });
  const lineItemName = promoEnabled
    ? `${ticketName} · ${promoUnits} boleto${promoUnits === 1 ? "" : "s"} · Promoción`
    : ticketName;
  appendLineItem(params, 0, lineItemName, unitPrice, quantity, "ticket");
  if (serviceFee > 0) appendLineItem(params, 1, "Comisión de servicio", serviceFee, 1, "service_fee");

  try {
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": reference,
      },
      body: params,
    });
    const session = await stripeResponse.json().catch(() => ({}));
    if (!stripeResponse.ok || !session?.url || !session?.id) {
      await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id);
      console.error("Stripe ticket checkout error", session?.error?.type, session?.error?.code);
      return json({ error: session?.error?.message || "Stripe rechazó la solicitud de checkout." }, 502);
    }

    const { error: sessionUpdateError } = await admin
      .from("store_orders")
      .update({ stripe_session_id: session.id, provider_order_id: session.id })
      .eq("id", storeOrder.id);
    if (sessionUpdateError) {
      console.error("Could not save Stripe ticket session", sessionUpdateError.message);
      return json({ error: "La sesión se creó, pero no pudo vincularse a la orden." }, 500);
    }

    return json({ order_id: storeOrder.id, reference, provider: "stripe", url: session.url, total });
  } catch (error) {
    await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id);
    console.error("Stripe ticket network error", error instanceof Error ? error.message : "unknown");
    return json({ error: "No se pudo conectar con Stripe." }, 502);
  }
});
