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
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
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
  if (req.method !== "POST") return errorJson("Método no permitido.", "validation", "method_not_allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return errorJson("Stripe no está configurado para tickets.", "technical", "stripe_configuration_missing", 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: stripeConfig } = await admin.rpc("stripe_runtime_config");
  const stripeSecretKey = stripeConfig?.secret_key || Deno.env.get("STRIPE_SECRET_KEY");
  const siteUrl = String(stripeConfig?.site_url || Deno.env.get("SITE_URL") || "").replace(/\/+$/, "");
  if (!stripeSecretKey || !siteUrl) {
    return errorJson("Stripe no está configurado para tickets.", "technical", "stripe_configuration_missing", 500);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  let authUser: any = null;

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return errorJson("La solicitud no tiene un formato válido.", "validation", "invalid_json", 400);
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
    return errorJson("Revisa el evento, el ticket y la cantidad seleccionada.", "validation", "invalid_ticket_selection", 400);
  }
  if (promoEnabled && (!Number.isFinite(requestedPromoPrice) || requestedPromoPrice <= 0)) {
    return errorJson("La promoción seleccionada ya no es válida.", "operational", "promo_unavailable", 409);
  }
  if (ticketType === "COVER") return errorJson("Los boletos de cover no se venden en línea.", "operational", "cover_not_online", 409);
  if (!name || !email || !phone || !validEmail(email)) {
    return errorJson("Completa nombre, correo y teléfono con datos válidos.", "validation", "customer_data_invalid", 400);
  }

  let profile: any = null;
  if (bearerToken) {
    const { data: authData, error: authError } = await admin.auth.getUser(bearerToken);
    authUser = authData?.user;
    if (authError || !authUser) return errorJson("Tu sesión no es válida. Inicia sesión nuevamente.", "operational", "session_invalid", 401);
    const { data: loadedProfile, error: profileError } = await admin
      .from("users")
      .select("user_id,roles")
      .eq("id", authUser.id)
      .maybeSingle();
    if (profileError) return errorJson("No se pudo preparar tu perfil de compra.", "technical", "profile_lookup_failed", 500);
    profile = loadedProfile;
  }
  const isAdmin = hasAdminRole(profile?.roles);
  if (ticketType === "TEST" && !isAdmin) {
    return errorJson("Este tipo de boleto solo está disponible para administradores.", "operational", "test_ticket_restricted", 403);
  }
  const { data: event, error: eventError } = await admin
    .from("events")
    .select("event_key,name,event_date,event_time,venue,city,visibility,status")
    .eq("event_key", eventKey)
    .eq("visibility", "public")
    .neq("status", "cancelled")
    .maybeSingle();
  if (eventError) return errorJson("No se pudo verificar el evento.", "technical", "event_lookup_failed", 500);
  if (!event) return errorJson("Este evento no está disponible para compra.", "operational", "event_unavailable", 404);

  const { data: available, error: inventoryError } = await admin
    .from("event_tickets")
    .select("price,ticket_name,promo_code,promo_codes,promo_artist,promo_enabled,promo_units,promo_price,reserved_until,store_order_id,sold_at")
    .eq("event_key", eventKey)
    .eq("ticket_type", ticketType)
    .neq("ticket_type", "COVER")
    .eq("status", "valid");
  if (inventoryError) return errorJson("No se pudo validar el inventario.", "technical", "inventory_lookup_failed", 500);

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
  if (priced.length < quantity) return errorJson("Ya no hay suficientes tickets disponibles. Actualiza la página e inténtalo de nuevo.", "operational", "inventory_unavailable", 409);

  const unitPrice = Number(promoEnabled ? (priced[0].promo_price ?? priced[0].price) : priced[0].price);
  if (unitPrice <= 0) return errorJson("Este lote no está habilitado para venta en línea.", "operational", "ticket_not_for_sale", 409);
  if (priced.some((row: any) => Number(promoEnabled ? (row.promo_price ?? row.price) : row.price) !== unitPrice)) {
    return errorJson("Este lote necesita revisión de Admin antes de venderse.", "operational", "ticket_configuration_mismatch", 409);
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
  if (orderError || !storeOrder) return errorJson("No se pudo preparar la orden de compra.", "technical", "order_create_failed", 500);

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
    const reservationMessage = String(reserveError.message || "");
    const expectedAvailabilityIssue = /no hay suficientes|insufficient|not enough|no disponible|unavailable|agotad/i.test(reservationMessage);
    return errorJson(
      expectedAvailabilityIssue
        ? "Los tickets seleccionados ya no están disponibles. Actualiza la página e inténtalo de nuevo."
        : "No se pudo confirmar la disponibilidad de los tickets.",
      expectedAvailabilityIssue ? "operational" : "technical",
      expectedAvailabilityIssue ? "inventory_reservation_failed" : "inventory_reservation_system_error",
      expectedAvailabilityIssue ? 409 : 500,
    );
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
    return errorJson("No se pudo registrar la orden.", "technical", "order_record_failed", 500);
  }

  const params = new URLSearchParams({
    mode: "payment",
    locale: "es",
    customer_email: email,
    client_reference_id: reference,
    success_url: `${siteUrl}/tickets/success.html?event=${encodeURIComponent(eventKey)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/tickets/buy.html?event=${encodeURIComponent(eventKey)}&checkout=cancelled`,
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
    "payment_intent_data[metadata][order_id]": storeOrder.id,
    "payment_intent_data[metadata][kind]": "event_ticket",
    "payment_intent_data[metadata][event_key]": eventKey,
    "payment_intent_data[metadata][ticket_type]": ticketType,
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
      return errorJson("No se pudo preparar el pago seguro con Stripe. Inténtalo de nuevo.", "technical", "stripe_session_create_failed", 502);
    }

    const { error: sessionUpdateError } = await admin
      .from("store_orders")
      .update({ stripe_session_id: session.id, provider_order_id: session.id })
      .eq("id", storeOrder.id);
    if (sessionUpdateError) {
      console.error("Could not save Stripe ticket session", sessionUpdateError.message);
      return errorJson("El pago se preparó, pero no se pudo vincular la orden. No intentes pagar de nuevo todavía.", "technical", "stripe_session_link_failed", 500);
    }

    return json({ order_id: storeOrder.id, reference, provider: "stripe", url: session.url, total });
  } catch (error) {
    await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id);
    console.error("Stripe ticket network error", error instanceof Error ? error.message : "unknown");
    return errorJson("No se pudo conectar con Stripe. Inténtalo de nuevo en unos momentos.", "technical", "stripe_connection_failed", 502);
  }
});

