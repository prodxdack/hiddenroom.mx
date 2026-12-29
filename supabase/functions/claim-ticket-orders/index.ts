const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "").trim().slice(0, maxLength);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Reclamación de tickets no configurada." }, 500);

  const bearer = req.headers.get("Authorization") ?? "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7).trim() : "";
  if (!token) return json({ error: "Inicia sesión para reclamar tus tickets." }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const authUser = authData?.user;
  if (authError || !authUser) return json({ error: "Tu sesión no es válida." }, 401);
  if (!authUser.email || !(authUser.email_confirmed_at || authUser.confirmed_at)) {
    return json({ error: "Confirma tu correo antes de reclamar tickets." }, 403);
  }

  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("user_id,email")
    .eq("id", authUser.id)
    .maybeSingle();
  if (profileError || !profile?.user_id) return json({ error: "Tu perfil aún no está listo." }, 409);

  const { data: result, error: claimError } = await admin.rpc("claim_guest_ticket_orders", {
    p_auth_user_id: authUser.id,
    p_operational_user_id: profile.user_id,
    p_email: authUser.email,
  });
  if (claimError) {
    console.error("Guest ticket claim error", claimError.message);
    return json({ error: "No se pudieron reclamar tus tickets." }, 500);
  }

  return json({ ok: true, ...(result || {}) });
});
