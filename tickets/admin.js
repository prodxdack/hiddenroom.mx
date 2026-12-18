const supabase = await window.HiddenRoomSupabase.getClient();
const message = document.getElementById("ticket-admin-message");
const actions = document.getElementById("ticket-admin-actions");
const settingsGrid = document.getElementById("ticket-admin-settings-grid");
const advancedToggle = document.getElementById("ticket-admin-advanced-toggle");
const emailSettings = document.getElementById("ticket-email-settings");
const emailForm = document.getElementById("ticket-email-config-form");
const emailStatus = document.getElementById("ticket-email-config-status");
const emailError = document.getElementById("ticket-email-config-error");
const validatorSettings = document.getElementById("ticket-validator-permissions");
const validatorForm = document.getElementById("ticket-validator-permissions-form");
const validatorUser = document.getElementById("ticket-validator-user");
const validatorUserSearch = document.getElementById("ticket-validator-user-search");
const validatorUserMenu = document.getElementById("ticket-validator-user-menu");
const validatorEvent = document.getElementById("ticket-validator-event");
const validatorStatus = document.getElementById("ticket-validator-permissions-status");
const validatorError = document.getElementById("ticket-validator-permissions-error");
const validatorCount = document.getElementById("ticket-validator-permissions-count");
const validatorList = document.getElementById("ticket-validator-permissions-list");

const validatorState = {
  users: [],
  events: [],
  assignments: [],
};
let validatorLookupTimer = 0;

advancedToggle?.addEventListener("click", () => {
  if (!settingsGrid) return;
  const opening = settingsGrid.hidden;
  settingsGrid.hidden = !opening;
  advancedToggle.setAttribute("aria-expanded", String(opening));
  advancedToggle.classList.toggle("is-active", opening);
  if (opening) {
    settingsGrid.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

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

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function userLabel(user) {
  return [user.display_name, user.username ? `@${user.username}` : "", user.email]
    .filter(Boolean)
    .join(" · ") || user.user_id;
}

function userSearchText(user) {
  return [user.display_name, user.email, user.username, user.user_id, user.id]
    .filter((value) => value !== null && value !== undefined)
    .join(" ")
    .toLocaleLowerCase("es");
}

function mergeValidatorUsers(users = []) {
  const byKey = new Map();
  users.forEach((user) => {
    const key = String(user?.id || user?.user_id || "").trim();
    if (key) byKey.set(key, user);
  });
  return [...byKey.values()];
}

function renderValidatorUserOptions(query = "") {
  if (!validatorUserMenu) return;
  const normalizedQuery = String(query || "").trim().toLocaleLowerCase("es");
  const users = validatorState.users
    .filter((user) => user.user_id)
    .filter((user) => !normalizedQuery || userSearchText(user).includes(normalizedQuery))
    .sort((a, b) => userLabel(a).localeCompare(userLabel(b), "es"))
    .slice(0, 20);

  validatorUserMenu.innerHTML = users.length
    ? users.map((user) => `
        <button class="db-user-option" type="button" role="option"
          data-user-id="${escapeHTML(user.user_id)}"
          data-user-value="${escapeHTML(user.user_id)}"
          data-user-display="${escapeHTML(userLabel(user))}">
          <span>${escapeHTML(user.display_name || user.email || "Usuario")}</span>
          <small>${escapeHTML([user.username ? `@${user.username}` : "", user.email, `User ID: ${user.user_id}`, user.id ? `Auth ID: ${user.id}` : ""].filter(Boolean).join(" · "))}</small>
        </button>
      `).join("")
    : '<div class="db-user-picker__empty">No se encontraron usuarios.</div>';
}

function scheduleValidatorUserLookup(query) {
  window.clearTimeout(validatorLookupTimer);
  const normalizedQuery = String(query || "").trim();
  if (normalizedQuery.length < 3) return;

  validatorLookupTimer = window.setTimeout(async () => {
    if (String(validatorUserSearch?.value || "").trim() !== normalizedQuery) return;
    try {
      const requests = [
        supabase
          .from("users")
          .select("id,user_id,display_name,username,email,roles")
          .ilike("user_id", `%${normalizedQuery}%`)
          .limit(20),
      ];
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalizedQuery)) {
        requests.push(
          supabase
            .from("users")
            .select("id,user_id,display_name,username,email,roles")
            .eq("id", normalizedQuery)
            .limit(1)
        );
      }
      const results = await Promise.all(requests);
      const found = results.flatMap((result) => result.data || []);
      if (results.some((result) => result.error)) return;
      if (found.length) {
        validatorState.users = mergeValidatorUsers([...validatorState.users, ...found]);
        if (String(validatorUserSearch?.value || "").trim() === normalizedQuery) {
          renderValidatorUserOptions(normalizedQuery);
        }
      }
    } catch (error) {
      console.warn("[Tickets] No se pudo completar la búsqueda por User ID:", error);
    }
  }, 180);
}

function eventLabel(event) {
  return [event.public_name || event.name || event.event_key, event.event_key, event.event_date]
    .filter(Boolean)
    .join(" · ");
}

function setValidatorStatus(text, state = "") {
  if (!validatorStatus) return;
  validatorStatus.textContent = text;
  validatorStatus.dataset.state = state;
}

function showValidatorError(text = "") {
  if (!validatorError) return;
  validatorError.textContent = text;
  validatorError.hidden = !text;
}

function renderValidatorOptions() {
  renderValidatorUserOptions(validatorUserSearch?.value || "");
  if (validatorEvent) {
    validatorEvent.innerHTML = [
      '<option value="">Selecciona un evento</option>',
      ...validatorState.events.map((event) => `<option value="${escapeHTML(event.id)}">${escapeHTML(eventLabel(event))}</option>`),
    ].join("");
  }
}

validatorUserSearch?.addEventListener("input", () => {
  if (validatorUser) validatorUser.value = "";
  renderValidatorUserOptions(validatorUserSearch.value);
  if (validatorUserMenu) validatorUserMenu.hidden = false;
  scheduleValidatorUserLookup(validatorUserSearch.value);
});

validatorUserSearch?.addEventListener("focus", () => {
  renderValidatorUserOptions(validatorUserSearch.value);
  if (validatorUserMenu) validatorUserMenu.hidden = false;
});

validatorUserMenu?.addEventListener("click", (event) => {
  const option = event.target.closest(".db-user-option[data-user-value]");
  if (!option) return;
  if (validatorUser) validatorUser.value = option.dataset.userValue || "";
  if (validatorUserSearch) validatorUserSearch.value = option.dataset.userDisplay || "";
  validatorUserMenu.hidden = true;
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".ticket-user-picker")) validatorUserMenu?.setAttribute("hidden", "");
});

function renderValidatorAssignments() {
  if (!validatorList) return;
  const userById = new Map(validatorState.users.map((user) => [String(user.user_id), user]));
  const eventById = new Map(validatorState.events.map((event) => [String(event.id), event]));
  const rows = validatorState.assignments
    .slice()
    .sort((a, b) => eventLabel(eventById.get(String(a.event_id)) || {}).localeCompare(eventLabel(eventById.get(String(b.event_id)) || {}), "es"))
    .map((assignment) => {
      const user = userById.get(String(assignment.user_id));
      const event = eventById.get(String(assignment.event_id));
      return `
        <article class="ticket-validator-row">
          <div>
            <strong>${escapeHTML(user ? userLabel(user) : assignment.user_id)}</strong>
            <span>${escapeHTML(event ? eventLabel(event) : assignment.event_id)}</span>
          </div>
          <button class="ticket-btn ticket-btn--ghost" type="button" data-validator-action="revoke" data-validator-id="${escapeHTML(assignment.id)}">Revocar</button>
        </article>
      `;
    }).join("");
  validatorList.innerHTML = rows || '<p class="ticket-admin-settings__hint">No hay permisos de validador asignados.</p>';
  if (validatorCount) validatorCount.textContent = `${validatorState.assignments.length} asignaciones`;
}

async function loadValidatorPermissions() {
  if (!validatorSettings) return;
  setValidatorStatus("Cargando…");
  showValidatorError();
  const [usersResult, eventsResult, assignmentsResult] = await Promise.all([
    supabase.from("users").select("id,user_id,display_name,username,email,roles").not("user_id", "is", null),
    supabase.from("events").select("id,event_key,name,public_name,event_date,status").order("event_date", { ascending: false }),
    supabase.from("event_user_permissions").select("id,event_id,user_id,can_validate_tickets").eq("can_validate_tickets", true),
  ]);
  const error = usersResult.error || eventsResult.error || assignmentsResult.error;
  if (error) {
    console.error("[Tickets] No se pudieron cargar los permisos de validador:", error);
    setValidatorStatus("No disponible", "error");
    showValidatorError(error.message || "No se pudieron cargar los permisos de validador.");
    return;
  }
  validatorState.users = usersResult.data || [];
  validatorState.events = (eventsResult.data || []).filter((event) => event.id && event.event_key);
  validatorState.assignments = assignmentsResult.data || [];
  renderValidatorOptions();
  renderValidatorAssignments();
  setValidatorStatus("Configuración activa", "ready");
}

validatorForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showValidatorError();
  const userId = validatorUser?.value || "";
  const eventId = validatorEvent?.value || "";
  if (!userId || !eventId) {
    showValidatorError("Selecciona un colaborador y un evento.");
    return;
  }
  const submitButton = validatorForm.querySelector("button[type=submit]");
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Guardando…";
  }
  try {
    const existing = validatorState.assignments.find((assignment) => (
      String(assignment.event_id) === String(eventId) && String(assignment.user_id) === String(userId)
    ));
    const result = existing
      ? await supabase.from("event_user_permissions").update({ can_validate_tickets: true }).eq("id", existing.id)
      : await supabase.from("event_user_permissions").insert({ event_id: eventId, user_id: userId, can_validate_tickets: true });
    if (result.error) throw result.error;
    validatorForm.reset();
    await loadValidatorPermissions();
    if (window.showNotice) window.showNotice("Permiso de validador habilitado para ese evento.");
  } catch (error) {
    console.error("[Tickets] No se pudo habilitar el validador:", error);
    showValidatorError(error.message || "No se pudo habilitar el permiso.");
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Habilitar validación";
    }
  }
});

validatorList?.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-validator-action='revoke']");
  if (!button) return;
  const assignmentId = button.dataset.validatorId;
  if (!assignmentId || !window.confirm("¿Revocar este permiso de validador?")) return;
  button.disabled = true;
  const { error } = await supabase
    .from("event_user_permissions")
    .update({ can_validate_tickets: false })
    .eq("id", assignmentId);
  if (error) {
    button.disabled = false;
    showValidatorError(error.message || "No se pudo revocar el permiso.");
    return;
  }
  await loadValidatorPermissions();
  if (window.showNotice) window.showNotice("Permiso de validador revocado.");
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
      if (validatorSettings) validatorSettings.hidden = false;
      await Promise.all([loadEmailConfig(), loadValidatorPermissions()]);
    }
  }
} catch (error) {
  message.textContent = error?.message || "No se pudieron verificar tus permisos.";
  message.classList.add("ticket-alert--error");
}


