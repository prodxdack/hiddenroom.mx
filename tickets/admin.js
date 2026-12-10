const supabase = await window.HiddenRoomSupabase.getClient();
const message = document.getElementById("ticket-admin-message");
const actions = document.getElementById("ticket-admin-actions");

function hasAdminRole(rawRoles = "") {
  return String(rawRoles)
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .includes("admin");
}

try {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    window.location.replace("/portal/");
  } else {
    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("roles")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!hasAdminRole(profile?.roles)) {
      message.textContent = "No tienes permiso para administrar Tickets.";
      message.classList.add("ticket-alert--error");
    } else {
      message.hidden = true;
      actions.hidden = false;
    }
  }
} catch (error) {
  message.textContent = error?.message || "No se pudieron verificar tus permisos.";
  message.classList.add("ticket-alert--error");
}

