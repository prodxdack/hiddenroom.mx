import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function error(message: string, status = 400) {
  return json({ success: false, error: message }, status);
}

function normalizeRoles(rawRoles: unknown) {
  return String(rawRoles ?? '')
    .split(',')
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
}

function hasAdminRole(rawRoles: unknown) {
  return normalizeRoles(rawRoles).includes('admin');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'GET') return error('Method not allowed', 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return error('Missing Supabase function environment variables', 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return error('Unauthorized', 401);

  const { data: callerProfile, error: callerProfileError } = await adminClient
    .from('users')
    .select('roles')
    .eq('id', callerData.user.id)
    .maybeSingle();

  if (callerProfileError) return error(callerProfileError.message ?? 'Failed to verify user', 500);
  if (!hasAdminRole(callerProfile?.roles)) return error('Forbidden', 403);

  const cloudBaseUrl = Deno.env.get('CLOUD_HIDDENROOM_URL') || 'https://cloud.hiddenroom.mx';
  let statusUrl: URL;
  try {
    statusUrl = new URL('/api/server-status', cloudBaseUrl);
  } catch {
    return error('La URL de estado de Cloud no es válida.', 500);
  }
  if (statusUrl.protocol !== 'https:') return error('La URL de estado de Cloud debe usar HTTPS.', 500);

  try {
    const response = await fetch(statusUrl, {
      method: 'GET',
      headers: { Authorization: authHeader, Accept: 'application/json' },
    });
    const status = await response.json().catch(() => null);
    if (!response.ok) {
      return error('No se pudo obtener el estado real del servidor.', response.status);
    }
    if (!status || typeof status !== 'object' || Array.isArray(status)) {
      return error('El servidor devolvió un estado no válido.', 502);
    }
    return new Response(JSON.stringify(status), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return error('No se pudo conectar con MysAuth Cloud para obtener el estado.', 502);
  }
});
