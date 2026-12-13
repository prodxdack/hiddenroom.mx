import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { MercadoPagoConfig, Order } from "npm:mercadopago";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MERCADO_PAGO_API_BASE = "https://api.mercadopago.com";
const SERVICE_FEE_RATE = 0.10;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function cleanText(value: unknown, maxLength: number) { return String(value ?? "").trim().slice(0, maxLength); }
function normalizePromoCode(value: unknown) { return cleanText(value, 48).toUpperCase().replace(/\s+/g, ""); }
function hasAdminRole(rawRoles: unknown) { return String(rawRoles ?? "").split(",").some((role) => role.trim().toLowerCase() === "admin"); }
function validEmail(value: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function buyerNameParts(name: string) { const parts = name.split(/\s+/).filter(Boolean); return { first_name: parts.shift() || name, last_name: parts.join(" ") || undefined }; }
function paymentStatus(value: unknown) {
  const status = cleanText(value, 40).toLowerCase();
  return ({ processed: "paid", processing: "pending", created: "pending", action_required: "pending", canceled: "cancelled", cancelled: "cancelled" } as Record<string, string>)[status] ?? (status || "pending");
}
function paymentIdFrom(result: Record<string, any>) { return String(result.transactions?.payments?.[0]?.id ?? result.transactions?.payments?.[0]?.payment_id ?? ""); }
function providerErrorDetails(error: unknown) {
  const source = (error && typeof error === "object") ? error as Record<string, any> : {};
  const cause = Array.isArray(source.cause) ? source.cause[0] : source.cause;
  return { status: Number(source.status ?? cause?.status) || 502, code: cleanText(source.code ?? cause?.code ?? cause?.error, 80), message: cleanText(source.message ?? cause?.message ?? cause?.description, 220) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Mercado Pago no esta configurado." }, 500);
  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: runtimeConfig } = await admin.rpc("mp_runtime_config");
  const accessToken = runtimeConfig?.access_token || Deno.env.get("MP_ACCESS_TOKEN");
  if (!accessToken) return json({ error: "Mercado Pago no esta configurado." }, 500);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: "JSON invalido." }, 400); }
  const eventKey = cleanText(body.event_key, 80).toUpperCase();
  const ticketType = cleanText(body.ticket_type, 40).toUpperCase();
  const promoCode = normalizePromoCode(body.promo_code);
  const quantity = Number(body.quantity);
  const customer = (body.customer ?? {}) as Record<string, unknown>;
  const card = (body.card ?? {}) as Record<string, any>;
  const name = cleanText(customer.name, 120);
  const email = cleanText(customer.email || card.payer?.email, 254).toLowerCase();
  const phone = cleanText(customer.phone, 30);
  if (!eventKey || !ticketType || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) return json({ error: "Evento, tipo y cantidad invalidos." }, 400);
  if (ticketType === "COVER") return json({ error: "Los boletos de cover no se venden en linea." }, 409);
  if (!name || !email || !phone || !validEmail(email)) return json({ error: "Nombre, correo, telefono y un correo valido son obligatorios." }, 400);

  const token = cleanText(card.token, 200);
  const paymentMethodId = cleanText(card.payment_method_id, 80);
  const paymentType = cleanText(card.payment_type_id || "credit_card", 40);
  const installments = Number(card.installments);
  const identification = (card.payer?.identification ?? {}) as Record<string, any>;
  if (!token || !paymentMethodId || !Number.isInteger(installments) || installments < 1) return json({ error: "Los datos de tarjeta estan incompletos." }, 400);

  const authorization = req.headers.get("Authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!bearerToken) return json({ error: "Debes iniciar sesion para comprar tickets." }, 401);
  const { data: authData, error: authError } = await admin.auth.getUser(bearerToken);
  const authUser = authData?.user;
  if (authError || !authUser) return json({ error: "Tu sesion no es valida. Inicia sesion nuevamente." }, 401);
  const { data: profile, error: profileError } = await admin.from("users").select("user_id,roles").eq("id", authUser.id).maybeSingle();
  if (profileError) return json({ error: "No se pudo preparar tu perfil de compra." }, 500);
  const isAdmin = hasAdminRole(profile?.roles);
  if (ticketType === "TEST" && !isAdmin) return json({ error: "Este tipo de boleto solo esta disponible para administradores." }, 403);
  const operationalUserId = cleanText(profile?.user_id, 120);
  if (!operationalUserId) return json({ error: "Tu perfil aun no esta listo para comprar. Intenta nuevamente en unos segundos." }, 409);

  const { data: event, error: eventError } = await admin.from("events").select("event_key,name,event_date,visibility,status").eq("event_key", eventKey).eq("visibility", "public").neq("status", "cancelled").maybeSingle();
  if (eventError || !event) return json({ error: "El evento no esta disponible." }, 404);
  const { data: available, error: inventoryError } = await admin.from("event_tickets").select("price,promo_code,promo_artist,reserved_until,store_order_id,sold_at").eq("event_key", eventKey).eq("ticket_type", ticketType).neq("ticket_type", "COVER").eq("status", "valid");
  if (inventoryError) return json({ error: "No se pudo validar el inventario." }, 500);
  const now = Date.now();
  const priced = (available ?? []).filter((row: any) => normalizePromoCode(row.promo_code) === promoCode && Number.isFinite(Number(row.price)) && !row.sold_at && (!row.store_order_id || (row.reserved_until && new Date(row.reserved_until).getTime() <= now)));
  if (priced.length < quantity) return json({ error: "Ya no hay suficientes tickets disponibles." }, 409);
  const unitPrice = Number(priced[0].price);
  if (unitPrice <= 0) return json({ error: "Este lote no esta habilitado para venta en linea." }, 409);
  if (priced.some((row: any) => Number(row.price) !== unitPrice)) return json({ error: "El precio de este lote necesita revisión de Admin." }, 409);
  const promoArtist = cleanText(priced[0]?.promo_artist, 120) || null;
  const subtotal = Math.round(unitPrice * quantity * 100) / 100;
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE * 100) / 100;
  const total = Math.round((subtotal + serviceFee) * 100) / 100;
  const reference = `hr_ticket_${crypto.randomUUID()}`;
  const { data: storeOrder, error: orderError } = await admin.from("store_orders").insert({ user_id: authUser.id, customer_name: name, customer_email: email, customer_phone: phone, status: "pending", subtotal, service_fee: serviceFee, total, currency: "MXN", provider: "mercadopago", external_reference: reference, ticket_event_key: eventKey, ticket_type: ticketType, ticket_promo_code: promoCode || null, ticket_promo_artist: promoArtist }).select("id").single();
  if (orderError || !storeOrder) return json({ error: "No se pudo crear la orden." }, 500);

  const { error: reserveError } = await admin.rpc("reserve_event_tickets", { p_event_key: eventKey, p_ticket_type: ticketType, p_quantity: quantity, p_unit_price: unitPrice, p_store_order_id: storeOrder.id, p_promo_code: promoCode || null });
  if (reserveError) { await admin.from("store_orders").delete().eq("id", storeOrder.id); return json({ error: reserveError.message || "No hay suficientes tickets disponibles." }, 409); }
  const { error: genericError } = await admin.from("orders").insert({ user_id: authUser.id, store_order_id: storeOrder.id, status: "pending", reference, provider: "mercadopago", amount: total, currency: "MXN", metadata: { kind: "event_ticket", event_key: eventKey, ticket_type: ticketType, promo_code: promoCode || null, promo_artist: promoArtist, quantity, subtotal, service_fee: serviceFee, service_fee_rate: SERVICE_FEE_RATE } });
  if (genericError) { await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id); return json({ error: "No se pudo registrar la orden." }, 500); }

  const client = new MercadoPagoConfig({ accessToken, options: { timeout: 7000 } });
  const order = new Order(client);
  const mpBody = { type: "online", processing_mode: "automatic", total_amount: total.toFixed(2), external_reference: reference, payer: { email, ...buyerNameParts(name), ...(identification.type && identification.number ? { identification: { type: cleanText(identification.type, 30), number: cleanText(identification.number, 40) } } : {}) }, transactions: { payments: [{ amount: total.toFixed(2), payment_method: { id: paymentMethodId, type: paymentType, token, installments, statement_descriptor: "Hidden Room" } }] } };
  try {
    const mpResult = await order.create({ body: mpBody, requestOptions: { idempotencyKey: reference } }) as Record<string, any>;
    const providerOrderId = String(mpResult.id ?? "");
    const providerPaymentId = paymentIdFrom(mpResult);
    const status = paymentStatus(mpResult.status ?? mpResult.transactions?.payments?.[0]?.status);
    await admin.from("store_orders").update({ provider_order_id: providerOrderId || null, provider_payment_id: providerPaymentId || null }).eq("id", storeOrder.id);
    const { error: ledgerError } = await admin.rpc("process_store_payment_event", { p_order_id: storeOrder.id, p_provider: "mercadopago", p_provider_event_id: `order:${providerOrderId || reference}:${status}`, p_idempotency_key: reference, p_provider_order_id: providerOrderId || null, p_provider_payment_id: providerPaymentId || providerOrderId || reference, p_event_type: status, p_provider_event_at: null, p_amount: total, p_currency: "MXN", p_payload: { source: "create-ticket-order", reference, status, subtotal, service_fee: serviceFee, service_fee_rate: SERVICE_FEE_RATE, promo_code: promoCode || null, promo_artist: promoArtist, amount: total, currency: "MXN" } });
    if (ledgerError) return json({ error: "El pago fue procesado, pero la orden no pudo actualizarse." }, 500);
    const { data: issued } = status === "paid" ? await admin.from("event_tickets").select("event_key,folio,qr_payload,ticket_type,price").eq("store_order_id", storeOrder.id).order("folio") : { data: [] };
    return json({ order_id: storeOrder.id, reference, status, provider_order_id: providerOrderId, subtotal, service_fee: serviceFee, service_fee_rate: SERVICE_FEE_RATE, total, tickets: issued ?? [] });
  } catch (error) {
    await admin.from("store_orders").update({ status: "cancelled" }).eq("id", storeOrder.id);
    const details = providerErrorDetails(error);
    console.error("Mercado Pago ticket order error", details.code, details.message);
    return json({ error: details.code ? `Mercado Pago rechazo la solicitud: ${details.code}` : "Mercado Pago rechazo la solicitud de pago." }, details.status);
  }
});


