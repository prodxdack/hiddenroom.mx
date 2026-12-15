const supabase = await window.HiddenRoomSupabase.getClient();
const message = document.getElementById("ticket-admin-message");
const actions = document.getElementById("ticket-admin-actions");
const emailSettings = document.getElementById("ticket-email-settings");
const emailForm = document.getElementById("ticket-email-config-form");
const emailStatus = document.getElementById("ticket-email-config-status");
const emailError = document.getElementById("ticket-email-config-error");

function renderEmailConfigStatus(config) {
  if (!emailStatus) return;
  const configured = Boolean(config?.api_key_configured);
  emailStatus.textContent = configured ? "Resend listo · configuración predeterminada activa." : "Falta la API key de Resend.";
  emailStatus.dataset.state = configured ? "ready" : "pending";
}

async function loadEmailConfig() {
  if (!emailStatus) return;
  const { data, error } = await supabase.rpc("resend_config_status");
  if (error) {
    emailStatus.textContent = "Migración pendiente o configuración no disponible.";
    emailStatus.dataset.state = "error";
    if (emailError) {
      emailError.textContent = error.message || "No se pudo leer la configuración.";
      emailError.hidden = false;
    }
    return;
  }
  renderEmailConfigStatus(data || {});
}

emailForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!emailForm || !emailStatus || !emailError) return;
  emailError.hidden = true;
  emailError.textContent = "";
  const apiKey = document.getElementById("ticket-resend-api-key")?.value.trim() || null;
  if (!apiKey) {
    emailError.textContent = "Pega tu API key de Resend para continuar.";
    emailError.hidden = false;
    return;
  }
  const submitButton = emailForm.querySelector("button[type=submit]");
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Guardando…";
  }
  emailStatus.textContent = "Guardando de forma segura…";
  try {
    const { data, error } = await supabase.rpc("set_resend_config", {
      p_api_key: apiKey,
      p_from: null,
      p_site_url: null,
    });
    if (error) throw error;
    emailForm.reset();
    renderEmailConfigStatus(data || {});
    if (window.showNotice) window.showNotice("Configuración de Resend guardada.");
  } catch (error) {
    emailError.textContent = error?.message || "No se pudo guardar la configuración.";
    emailError.hidden = false;
    await loadEmailConfig();
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Guardar configuración";
    }
  }
});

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
      if (emailSettings) emailSettings.hidden = false;
      await loadEmailConfig();
    }
  }
} catch (error) {
  message.textContent = error?.message || "No se pudieron verificar tus permisos.";
  message.classList.add("ticket-alert--error");
}

