const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function normalizeEmail(value: unknown) {
  return String(value ?? "").trim().slice(0, 254).toLowerCase();
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Recuperación no configurada." }, 500);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido." }, 400); }
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return json({ error: "Captura un correo válido." }, 400);

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: orders, error: orderError } = await admin
    .from("store_orders")
    .select("id")
    .is("user_id", null)
    .eq("status", "paid")
    .eq("customer_email", email)
    .limit(1);
  if (orderError) return json({ error: "No se pudo revisar la compra." }, 500);

  // Do not reveal whether an email exists. The frontend also uses the normal
  // Supabase recovery path for accounts that already have Auth credentials.
  if (orders?.length) {
    const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") || "https://hiddenroom.mx").replace(/\/$/, "");
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteUrl}/portal/recovery.html`,
      data: { email, roles: "client", source: "guest-ticket-access" },
    });
    if (inviteError) console.info("Ticket access request completed with generic response", inviteError.message);
  }

  return json({ ok: true, message: "Si el correo está asociado a una compra, recibirás instrucciones para entrar." });
});
