import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildPurchaseTicketEmail, sendTicketEmail } from "../_shared/ticket-email.ts";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

async function verifyStripeSignature(payload: string, signatureHeader: string, secret: string) {
  const parts = signatureHeader.split(",").map((part) => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  );
  const expected = hex(digest);
  return signatures.some((signature) => constantTimeEqual(signature, expected));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Webhook no configurado." }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: stripeConfig } = await admin.rpc("stripe_runtime_config");
  const stripeSecretKey = stripeConfig?.secret_key || Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = stripeConfig?.webhook_secret || Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!stripeSecretKey || !webhookSecret) {
    return json({ error: "Webhook no configurado." }, 500);
  }

  const payload = await req.text();
  const signature = req.headers.get("Stripe-Signature") ?? "";
  if (!await verifyStripeSignature(payload, signature, webhookSecret)) {
    return json({ error: "Firma de Stripe inválida." }, 400);
  }

  let event: Record<string, any>;
  try {
    event = JSON.parse(payload);
  } catch {
    return json({ error: "Payload inválido." }, 400);
  }

  const supportedEvents = new Set([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
  ]);
  if (!supportedEvents.has(event.type)) {
    return json({ received: true });
  }

  const session = event.data?.object;
  const orderId = String(session?.metadata?.order_id ?? "");
  if (!orderId) return json({ error: "La sesión no contiene order_id." }, 400);

  const paymentIntent = typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent?.id ?? null;
  const { data: ticketOrder, error: ticketOrderError } = await admin
    .from("store_orders")
    .select("id,total,currency,status,user_id,customer_name,customer_email,ticket_event_key")
    .eq("id", orderId)
    .maybeSingle();
  if (ticketOrderError) {
    console.error("Could not load Stripe order", ticketOrderError.message);
    return json({ error: "No se pudo validar la orden." }, 500);
  }

  if (ticketOrder?.ticket_event_key) {
    const eventType = event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed"
      ? "cancelled"
      : session?.payment_status === "paid" || event.type === "checkout.session.async_payment_succeeded"
        ? "paid"
        : "pending";
    const amount = Number(session?.amount_total);
    const { data, error } = await admin.rpc("process_store_payment_event", {
      p_order_id: orderId,
      p_provider: "stripe",
      p_provider_event_id: `stripe:${String(event.id ?? session.id)}`,
      p_idempotency_key: String(event.id ?? session.id),
      p_provider_order_id: String(session.id ?? ""),
      p_provider_payment_id: paymentIntent,
      p_event_type: eventType,
      p_provider_event_at: null,
      p_amount: Number.isFinite(amount) ? amount / 100 : null,
      p_currency: String(session?.currency ?? ticketOrder.currency ?? "MXN").toUpperCase(),
      p_payload: {
        source: "stripe-webhook",
        event_id: String(event.id ?? ""),
        event_type: event.type,
        kind: "event_ticket",
        event_key: ticketOrder.ticket_event_key,
        payment_status: String(session?.payment_status ?? ""),
        amount_total: Number.isFinite(amount) ? amount / 100 : null,
        currency: String(session?.currency ?? ticketOrder.currency ?? "MXN").toUpperCase(),
      },
    });
    if (error) {
      console.error("Stripe ticket fulfillment failed", error.message);
      return json({ error: "No se pudo confirmar la orden de tickets." }, 500);
    }

    let emailSent = false;
    let emailSkipped = false;
    if (data?.fulfilled === true && ticketOrder.customer_email) {
      const [{ data: ticketEvent }, { data: tickets, error: ticketsError }] = await Promise.all([
        admin
          .from("events")
          .select("public_name,name,event_date,event_time,venue,city")
          .eq("event_key", ticketOrder.ticket_event_key)
          .maybeSingle(),
        admin
          .from("event_tickets")
          .select("folio,ticket_name,price")
          .eq("store_order_id", orderId)
          .order("folio"),
      ]);
      if (ticketsError) {
        console.error("Could not load ticket email details", ticketsError.message);
      } else {
        const { data: resendRuntime } = await admin.rpc("resend_runtime_config");
        const email = buildPurchaseTicketEmail({
          recipientName: ticketOrder.customer_name,
          event: ticketEvent || { public_name: ticketOrder.ticket_event_key },
          tickets: tickets || [],
          total: ticketOrder.total,
          isGuest: !ticketOrder.user_id,
          runtimeConfig: resendRuntime,
        });
        const emailResult = await sendTicketEmail(email, String(ticketOrder.customer_email), resendRuntime);
        emailSent = emailResult.sent;
        emailSkipped = Boolean(emailResult.skipped);
        if (!emailResult.sent && !emailResult.skipped) {
          console.error("Ticket purchase email failed", emailResult.error || "unknown error");
        }
      }
    }
    return json({ received: true, fulfilled: data, email_sent: emailSent, email_skipped: emailSkipped });
  }

  const { data, error } = await admin.rpc("fulfill_store_order", {
    p_order_id: orderId,
    p_stripe_session_id: String(session.id ?? ""),
    p_stripe_payment_intent: paymentIntent,
  });

  if (error) {
    console.error("Store fulfillment failed", error.message);
    return json({ error: "No se pudo confirmar la orden." }, 500);
  }

  return json({ received: true, fulfilled: data });
});
