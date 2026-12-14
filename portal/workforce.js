import { renderAgentModal } from '../workforce/agent-modal.js?v=20261213-portal-workforce-deps-v1';

import { APPROVAL_PERMISSION_OPTIONS, PRODUCT_CATALOG_OPTIONS, TOOL_OPTIONS, checkedValues, preserveUnlisted } from '../workforce/capabilities.js?v=20261213-portal-workforce-deps-v1';

const FUNCTION_NAME = 'ai-workforce-admin';
const GEMINI_CHAT_MODELS = [
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite' },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite' },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
  { id: 'gemini-3-flash', name: 'Gemini 3 Flash' },
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash' },
  { id: 'gemma-4-26b', name: 'Gemma 4 26B' },
  { id: 'gemma-4-31b', name: 'Gemma 4 31B' },
];
const DESTINATIONS = [
  { id: 'team', label: 'Oficina', defaultTab: 'office', tabs: [['office', 'Oficina'], ['chat', 'Chat con agente'], ['agents', 'Agentes y configuración']] },
  { id: 'work', label: 'Trabajo', defaultTab: 'work', tabs: [['home', 'Resumen'], ['backlog', 'Encargos y tareas'], ['approvals', 'Aprobaciones'], ['activity', 'Ejecuciones e historial'], ['finance', 'Costos y resultados'], ['sales', 'Ventas supervisadas']] },
  { id: 'strategy', label: 'Estrategia', defaultTab: 'strategy', tabs: [['strategy', 'Objetivos y ciclos'], ['workflows', 'Flujos']] },
  { id: 'tools', label: 'Herramientas', defaultTab: 'tools', tabs: [['connections', 'Conexiones'], ['organization', 'Organización'], ['global-config', 'Configuración global']] },
];

function destinationFor(tab) {
  return DESTINATIONS.find((destination) => destination.id === tab || destination.tabs.some(([key]) => key === tab)) || DESTINATIONS[0];
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function jsonText(value, fallback = []) {
  try { return JSON.stringify(value ?? fallback, null, 2); } catch { return JSON.stringify(fallback, null, 2); }
}

function parseJson(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; } catch { throw new Error('Hay un JSON inválido en el formulario.'); }
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function money(value) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 }).format(Number(value || 0));
}

function friendlyDate(value) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function statusLabel(status) {
  return ({ active: 'Activo', inactive: 'Desactivado', draft: 'Borrador', staged: 'En preparación', pending: 'Por aprobar', pending_approval: 'Requiere aprobación', queued: 'Pendiente', approved: 'Aprobado', running: 'En curso', completed: 'Terminado', failed: 'Error', blocked: 'Bloqueado', cancelled: 'Cancelado', rejected: 'Rechazado', connected: 'Conectado', prepared: 'Listo para iniciar', archived: 'Archivado' })[status] || status || 'Sin estado';
}

function statusBadge(status) {
  return `<span class="hr-workforce__status hr-workforce__status--${esc(status)}">${esc(statusLabel(status))}</span>`;
}

function options(rows, selected, labelKey = 'name', valueKey = 'id') {
  return rows.map((row) => `<option value="${esc(row[valueKey])}" ${String(row[valueKey]) === String(selected) ? 'selected' : ''}>${esc(row[labelKey] || row.code || row.agent_key)}</option>`).join('');
}

function textList(value) {
  return Array.isArray(value) ? value.join('\n') : '';
}

function listFromText(value) {
  return String(value || '').split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean).slice(0, 50);
}

function field(label, name, value = '', type = 'text', attrs = '') {
  return `<label class="hr-workforce__field"><span>${esc(label)}</span><input type="${type}" name="${esc(name)}" value="${esc(value)}" ${attrs}></label>`;
}

function textarea(label, name, value = '', attrs = '') {
  return `<label class="hr-workforce__field hr-workforce__field--wide"><span>${esc(label)}</span><textarea name="${esc(name)}" ${attrs}>${esc(value)}</textarea></label>`;
}

function selectField(label, name, rows, selected, labelKey = 'name', valueKey = 'id', extra = '') {
  return `<label class="hr-workforce__field"><span>${esc(label)}</span><select name="${esc(name)}" ${extra}>${options(rows, selected, labelKey, valueKey)}</select></label>`;
}

function selectionField(label, name, rows, selected = [], hint = '') {
  const current = new Set(Array.isArray(selected) ? selected.map(String) : []);
  const editable = new Set(rows.filter((row) => row.assignable !== false).map((row) => row.id));
  const legacyCount = [...current].filter((value) => !editable.has(value)).length;
  return `<fieldset class="wf-choice-set"><legend>${esc(label)}</legend>${hint ? `<p class="wf-choice-set__hint">${esc(hint)}</p>` : ''}<div class="wf-choice-set__grid">${rows.map((row) => `<label class="wf-choice"><input type="checkbox" name="${esc(name)}" value="${esc(row.id)}" ${current.has(row.id) ? 'checked' : ''} ${row.assignable === false && !current.has(row.id) ? 'disabled' : ''}><span><strong>${esc(row.name)}</strong><small>${esc(row.description || '')}</small></span></label>`).join('')}</div>${legacyCount ? `<p class="wf-choice-set__hint">Se conservarán ${legacyCount} permiso(s) adicional(es) que ya estaban configurados, incluidos los bloqueados.</p>` : ''}</fieldset>`;
}

function divReadSettings(supabaseRead) {
  return `<div class="wf-read-settings"><h4>Alcance de datos</h4><div class="hr-workforce__grid">${selectField('Qué puede consultar', 'supabase_read_mode', [{ id: 'none', name: 'Sin acceso' }, { id: 'selected', name: 'Sólo las tablas que seleccione' }, { id: 'all_business', name: 'Todas las tablas empresariales permitidas' }], supabaseRead.mode || 'none')}${field('Máximo de filas por consulta', 'supabase_read_max_rows', supabaseRead.max_rows || 50, 'number', 'min="1" max="50"')}</div>${textarea('Tablas seleccionadas', 'supabase_read_resources', textList(supabaseRead.resources), 'placeholder="Elige recursos si activas acceso selectivo"')}<p class="hr-workforce__hint">La lista de tablas aplica sólo al acceso selectivo. El servidor excluye credenciales, tablas internas y columnas sensibles.</p></div>`;
}

export function createWorkforceController({ supabase, showToast, navigate }) {
  const state = { loaded: false, loading: false, error: '', tab: 'office', sidebarCollapsed: false, subnavOpen: false, editing: null, data: {}, connectionStatus: null, connectionError: '', runningAgent: '', globalSection: 'constitution', globalDirty: false, globalPreview: null, globalPreviewLoading: false, chat: { agentKey: 'commercial-intelligence', messages: [], sending: false }, agentModal: null, agentModalPoll: null };

  async function invoke(action, payload = {}) {
    const result = await supabase.functions.invoke(FUNCTION_NAME, { body: { action, ...payload } });
    if (result.error) throw result.error;
    if (result.data?.error) throw new Error(result.data.error);
    return result.data || {};
  }

  async function runtimeRequest(path, { method = 'GET', apiKey = '', body, timeoutMs = 0 } = {}) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('La sesión administrativa expiró. Inicia sesión nuevamente.');
    const abortController = timeoutMs ? new AbortController() : null;
    const timeoutId = timeoutMs ? window.setTimeout(() => abortController.abort(), timeoutMs) : 0;
    let response;
    try {
      response = await fetch(path, {
        method,
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
          ...(method !== 'GET' ? { 'X-Requested-With': 'XMLHttpRequest' } : {}),
        },
        ...(method !== 'GET' ? { body: JSON.stringify(body ?? (method === 'PUT' ? { api_key: apiKey } : {})) } : {}),
        ...(abortController ? { signal: abortController.signal } : {}),
        cache: 'no-store',
        credentials: 'same-origin',
      });
    } catch (error) {
      if (abortController?.signal.aborted) throw new Error('El runtime de Workforce no respondió a tiempo.');
      throw error;
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || 'No se pudo contactar el runtime.');
      error.status = response.status;
      error.responseData = result;
      throw error;
    }
    return result;
  }

  async function loadConnectionStatus() {
    state.connectionError = '';
    try {
      const result = await runtimeRequest('/api/admin/status', { timeoutMs: 8000 });
      state.connectionStatus = result.connections || {};
    } catch (error) {
      state.connectionStatus = null;
      state.connectionError = error.message || 'No se pudo consultar el runtime.';
    }
  }

  async function loadSalesHistory() {
    state.salesLoading = true;
    state.salesError = '';
    try { state.salesRuns = (await runtimeRequest('/api/sales/history')).runs || []; }
    catch (error) { state.salesError = error.message || 'No se pudo cargar el historial.'; }
    finally { state.salesLoading = false; }
  }

  async function reload() {
    state.loading = true;
    state.error = '';
    let timeoutId;
    try {
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('El panel tardó más de 45 segundos en responder. Revisa la conexión e inténtalo de nuevo.')), 45000);
      });
      state.data = await Promise.race([invoke('bootstrap'), timeout]);
      state.loaded = true;
      await loadConnectionStatus();
    } catch (error) {
      state.error = error?.message || 'No se pudo consultar AI Workforce.';
      state.loaded = false;
    } finally {
      clearTimeout(timeoutId);
      state.loading = false;
    }
    return render();
  }
  function table(columns, rows, renderRow, empty = 'Sin registros.') {
    return `<div class="hr-workforce__table-wrap"><table class="hr-workforce__table"><thead><tr>${columns.map((column) => `<th>${esc(column)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(renderRow).join('') : `<tr><td colspan="${columns.length}" class="hr-workforce__empty">${esc(empty)}</td></tr>`}</tbody></table></div>`;
  }

  function editorHeader(title, kind) {
    return `<div class="hr-workforce__editor-head"><h3>${esc(title)}</h3><button type="button" class="db-btn-secondary" data-wf-action="cancel-edit" data-wf-kind="${esc(kind)}">Cancelar</button></div>`;
  }

  function departmentForm(row = {}) {
    const departments = state.data.departments || [];
    const parentOptions = `<option value="">Sin departamento superior</option>${options(departments.filter((item) => String(item.id) !== String(row.id)), row.parent_department_id)}`;
    return `<form class="hr-workforce__form" data-workforce-form="department">
      ${editorHeader(row.id ? 'Editar departamento' : 'Nuevo departamento', 'department')}
      <input type="hidden" name="id" value="${esc(row.id)}">
      <div class="hr-workforce__grid">${field('Código', 'code', row.code, 'text', 'required')}${field('Nombre', 'name', row.name, 'text', 'required')}${field('Presupuesto real MXN / mes', 'budget_real_mxn', row.budget_real_mxn, 'number', 'min="0" step="0.01"')}${field('Presupuesto laboral / horas mes', 'budget_work_hours', row.budget_work_hours, 'number', 'min="0" step="0.01"')}<label class="hr-workforce__field"><span>Departamento superior</span><select name="parent_department_id">${parentOptions}</select></label>${selectField('Estado', 'status', [{ id: 'active', name: 'Activo' }, { id: 'inactive', name: 'Inactivo' }, { id: 'archived', name: 'Archivado' }], row.status || 'active')}</div>
      ${field('Descripción', 'description', row.description)}${textarea('Misión', 'mission', row.mission, 'required')}${textarea('Objetivos, uno por línea', 'objectives', textList(row.objectives))}${textarea('KPIs, uno por línea', 'kpis', textList(row.kpis))}
      <button class="btn-primary" type="submit">Guardar departamento</button>
    </form>`;
  }

  function positionForm(row = {}) {
    const d = state.data.departments || [];
    return `<form class="hr-workforce__form" data-workforce-form="position">
      ${editorHeader(row.id ? 'Editar puesto' : 'Nuevo puesto', 'position')}
      <input type="hidden" name="id" value="${esc(row.id)}">
      <div class="hr-workforce__grid">${field('Código', 'code', row.code, 'text', 'required')}${field('Nombre', 'name', row.name, 'text', 'required')}${field('Especialidad', 'specialty', row.specialty)}${selectField('Departamento principal', 'primary_department_id', d, row.primary_department_id, 'name', 'id', 'required')}${field('Sueldo virtual mensual MXN', 'virtual_monthly_salary_mxn', row.virtual_monthly_salary_mxn, 'number', 'min="0" step="0.01"')}${field('Costo por hora MXN', 'hourly_equivalent_mxn', row.hourly_equivalent_mxn, 'number', 'min="0" step="0.01"')}${field('Nivel de responsabilidad 1-5', 'responsibility_level', row.responsibility_level || 1, 'number', 'min="1" max="5" step="1"')}${selectField('Estado', 'status', [{ id: 'active', name: 'Activo' }, { id: 'inactive', name: 'Inactivo' }, { id: 'archived', name: 'Archivado' }], row.status || 'active')}</div>
      ${selectionField('Capacidades autorizadas para este puesto', 'position_permission_choice', [...TOOL_OPTIONS, ...APPROVAL_PERMISSION_OPTIONS], row.authorized_permissions, 'Sólo habilita las capacidades marcadas. El agente también debe tenerlas asignadas en su plantilla.')}${selectionField('Herramientas sugeridas para sus agentes', 'position_default_tool_choice', TOOL_OPTIONS, row.default_tools, 'Se aplican como valores iniciales; la plantilla del agente decide las herramientas efectivas.')}${selectionField('Modelos disponibles para este puesto', 'position_default_model_choice', GEMINI_CHAT_MODELS.map((model) => ({ ...model, description: 'Modelo compatible disponible en el runtime.' })), row.default_models, 'Selecciona los modelos que podrán proponerse al configurar agentes de este puesto.')}
      <button class="btn-primary" type="submit">Guardar puesto</button>
    </form>`;
  }

  function agentForm(row = {}) {
    const positions = state.data.positions || [];
    const title = row.display_name || row.agent_key || 'Nuevo agente';
    const supabaseRead = row.specialization?.workforce_v3?.supabase_read || { mode: 'none', resources: [], max_rows: 50 };
    const productCatalogRead = row.specialization?.workforce_v3?.product_catalog_read || { enabled: false, catalogs: [] };
    return `<div class="wf-agent-modal wf-agent-editor-modal" role="dialog" aria-modal="true" aria-labelledby="wf-agent-editor-title">
      <button type="button" class="wf-agent-modal__backdrop" aria-label="Cerrar configuración" data-wf-action="cancel-edit"></button>
      <section class="wf-agent-modal__panel">
        <header class="wf-agent-modal__header">
          <div><p class="hr-workforce__eyebrow">CONFIGURACIÓN PROFESIONAL</p><h3 id="wf-agent-editor-title">${esc(title)}</h3><p>Los cambios se guardan con versión y auditoría.</p></div>
          <button type="button" class="wf-agent-modal__close" aria-label="Cerrar" data-wf-action="cancel-edit"><i class="ph ph-x" aria-hidden="true"></i></button>
        </header>
        <div class="wf-agent-modal__body">
    <form class="hr-workforce__form" data-workforce-form="agent">
      <input type="hidden" name="id" value="${esc(row.id)}">
      <div class="hr-workforce__grid">${field('Identificador técnico (estable; independiente del nombre)', 'agent_key', row.agent_key, 'text', `required maxlength="100" pattern="[a-z0-9]+(-[a-z0-9]+)*" autocapitalize="none" spellcheck="false" ${row.id ? 'readonly' : ''}`)}${field('Nombre visible', 'display_name', row.display_name, 'text', 'required')}${selectField('Puesto', 'position_id', positions, row.position_id, 'name', 'id', 'required')}${selectField('Proveedor disponible en este runtime', 'provider', [{ id: 'gemini', name: 'Gemini' }], row.provider || 'gemini')}${selectField('Modelo autorizado', 'model', GEMINI_CHAT_MODELS, GEMINI_CHAT_MODELS.some((model) => model.id === row.model) ? row.model : 'gemini-3.1-flash-lite', 'name', 'id', 'required')}${selectField('Estado', 'status', [{ id: 'draft', name: 'Borrador' }, { id: 'staged', name: 'Staging' }, { id: 'active', name: 'Activo' }, { id: 'inactive', name: 'Desactivado' }, { id: 'archived', name: 'Archivado' }], row.status || 'inactive')}</div>
      <p class="hr-workforce__hint">Usa minúsculas, números y guiones, por ejemplo <code>analista-datos</code>. El identificador no se puede cambiar después de crear el agente para conservar sus referencias e historial.</p>
      ${textarea('Instrucciones editables', 'instructions', row.instructions, 'required')}${selectionField('Herramientas de este agente', 'agent_tool_choice', TOOL_OPTIONS, row.tools, 'Activa sólo las capacidades que realmente necesita. También deben estar permitidas en el puesto.')}${divReadSettings(supabaseRead)}${selectionField('Catálogos de producto consultables', 'product_catalog_choice', PRODUCT_CATALOG_OPTIONS, productCatalogRead.catalogs, 'Marca catálogos concretos; la lectura depende también del permiso de herramienta.')}${textarea('Objetivos, uno por línea', 'objectives', textList(row.objectives))}${textarea('Criterios de éxito, uno por línea', 'success_criteria', textList(row.success_criteria))}<div class="hr-workforce__grid">${field('Máximo de gasto real por ejecución (MXN; 0 bloquea cargos)', 'execution_max_real_cost_mxn', row.execution_limits?.max_real_cost_mxn ?? 0, 'number', 'min="0" step="0.01"')}${field('Llamadas al modelo por ejecución', 'execution_max_model_calls', row.execution_limits?.max_model_calls ?? 8, 'number', 'min="1" max="16" step="1"')}${field('Horas virtuales por ejecución', 'execution_max_work_hours', row.execution_limits?.max_work_hours ?? 1, 'number', 'min="0" step="0.01"')}</div>${textarea('Escalamientos autorizados, uno por línea', 'escalation_conditions', textList(row.escalation_conditions))}<details class="wf-advanced"><summary>Configuración técnica avanzada</summary><p>Conserva esta configuración para campos especializados que todavía no tienen un control visual.</p>${textarea('Especialización avanzada', 'specialization', jsonText(row.specialization || {}))}</details>${textarea('Nota del cambio', 'change_note', '')}
      <p class="hr-workforce__hint">Un agente activo debe usar un proveedor y modelo permitidos. El runtime no ejecuta comandos ni SQL provenientes de esta configuración.</p><button class="btn-primary" type="submit">Guardar plantilla</button>
    </form>
        </div>
      </section>
    </div>`;
  }

  function workflowForm(row = {}) {
    return `<form class="hr-workforce__form" data-workforce-form="workflow">
      ${editorHeader(row.id ? 'Editar flujo' : 'Nuevo flujo', 'workflow')}
      <input type="hidden" name="id" value="${esc(row.id)}">
      <div class="hr-workforce__grid">${field('Código', 'code', row.code, 'text', 'required')}${field('Nombre', 'name', row.name, 'text', 'required')}${selectField('Activador', 'trigger_type', [{ id: 'manual', name: 'Manual' }, { id: 'scheduled', name: 'Programado' }, { id: 'backlog', name: 'Backlog' }], row.trigger_type || 'manual')}${field('Presupuesto real MXN', 'budget_real_mxn', row.budget_real_mxn, 'number', 'min="0" step="0.01"')}${field('Presupuesto laboral / horas', 'budget_work_hours', row.budget_work_hours, 'number', 'min="0" step="0.01"')}${selectField('Estado', 'status', [{ id: 'draft', name: 'Borrador' }, { id: 'staged', name: 'Staging' }, { id: 'active', name: 'Activo' }, { id: 'inactive', name: 'Inactivo' }], row.status || 'draft')}</div>
      ${textarea('Objetivo', 'objective', row.objective, 'required')}${textarea('Agentes participantes, uno por línea', 'participating_agents', textList(row.participating_agents))}${textarea('Pasos estructurados JSON', 'steps', jsonText(row.steps || [{ step: 1, type: 'agent_task', agent_key: 'sales', depends_on: [] }, { step: 2, type: 'record_result', depends_on: [1] }]), 'required')}${textarea('Dependencias, una por línea', 'dependencies', textList(row.dependencies))}${textarea('Aprobaciones JSON', 'approval_policy', jsonText(row.approval_policy || { start: 'human_approval' }))}${textarea('Resultados esperados, uno por línea', 'expected_results', textList(row.expected_results))}${textarea('Nota del cambio', 'change_note', '')}
      <p class="hr-workforce__hint">Los pasos se validan contra una lista cerrada; no son código ejecutable.</p><button class="btn-primary" type="submit">Guardar flujo</button>
    </form>`;
  }

  function backlogForm(row = {}) {
    const agents = state.data.agents || [];
    return `<form class="hr-workforce__form" data-workforce-form="backlog">
      ${editorHeader(row.id ? 'Editar encargo' : 'Encargar trabajo', 'backlog')}
      <input type="hidden" name="id" value="${esc(row.id)}">
      <p>Describe el resultado que esperas. Guardar crea un encargo pendiente; no inicia al agente. Para aprobarlo, el departamento y el agente deben estar activos y dentro de sus límites configurados.</p>
      ${textarea('¿Qué necesitas que haga?','objective',row.objective,'required maxlength="1000" rows="4"')}
      <div class="hr-workforce__grid">${selectField('Departamento responsable','department_id',state.data.departments || [],row.department_id,'name','id','required')}${selectField('Agente responsable','agent_key',agents,row.agent_key,'display_name','agent_key','required')}</div>
      ${textarea('¿Cómo sabremos que terminó bien? (uno por línea)','acceptance_criteria',textList(row.acceptance_criteria),'required rows="3"')}
      <details class="wf-advanced"><summary>Recursos y detalles opcionales</summary><div class="hr-workforce__grid">${field('Impacto estimado (MXN)','impact_estimate_mxn',row.impact_estimate_mxn || 0,'number','min="0" step="0.01"')}${field('Confianza en evidencia (0–100)','evidence_confidence',row.evidence_confidence || 0,'number','min="0" max="100" step="1"')}${field('Esfuerzo estimado (horas)','effort_hours',row.effort_hours || 0,'number','min="0" step="0.01"')}${field('Costo previsto (MXN)','predicted_real_cost_mxn',row.predicted_real_cost_mxn || 0,'number','min="0" step="0.01"')}${field('Prioridad (0–100)','priority',row.priority ?? 50,'number','min="0" max="100" step="1"')}</div>${textarea('Dependencias (una por línea)','dependencies',textList(row.dependencies))}</details>
      <div class="hr-workforce__actions"><button class="btn-primary" type="submit">Guardar encargo pendiente</button><button class="db-btn-secondary" type="button" data-wf-action="cancel-edit">Cancelar</button></div>
    </form>`;
  }

  function editingFormModal() {
    if (!state.editing) return '';
    const { kind, row = {} } = state.editing;
    if (kind === 'agent') return agentForm(row);
    const forms = { department: departmentForm, position: positionForm, workflow: workflowForm, backlog: backlogForm };
    const titles = { department: 'Departamento', position: 'Puesto', workflow: 'Flujo', backlog: 'Encargo' };
    const renderForm = forms[kind];
    if (!renderForm) return '';
    const title = `${row.id ? 'Editar' : 'Crear'} ${titles[kind]}`;
    return `<div class="wf-agent-modal wf-form-editor-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <button type="button" class="wf-agent-modal__backdrop" aria-label="Cerrar formulario" data-wf-action="cancel-edit"></button>
      <section class="wf-agent-modal__panel">
        <header class="wf-agent-modal__header">
          <div><p class="hr-workforce__eyebrow">${esc(titles[kind].toUpperCase())}</p><p>Completa el formulario y guarda para conservar el versionado y la auditoría.</p></div>
          <button type="button" class="wf-agent-modal__close" aria-label="Cerrar" data-wf-action="cancel-edit"><i class="ph ph-x" aria-hidden="true"></i></button>
        </header>
        <div class="wf-agent-modal__body">${renderForm(row)}</div>
      </section>
    </div>`;
  }

  function organization() {
    const d = state.data.departments || [];
    const p = state.data.positions || [];
    return `<div class="hr-workforce__split"><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Departamentos</h3><p>Misión, presupuesto y jerarquía organizacional.</p></div><button class="btn-primary" type="button" data-wf-action="new" data-wf-kind="department">Crear</button></div>${table(['Nombre', 'Presupuesto real', 'Horas', 'Estado', ''], d, (row) => `<tr><td><strong>${esc(row.name)}</strong><small>${esc(row.code)}</small></td><td>${money(row.budget_real_mxn)}</td><td>${esc(row.budget_work_hours)}</td><td>${statusBadge(row.status)}</td><td><button class="db-btn-secondary" type="button" data-wf-action="edit" data-wf-kind="department" data-wf-id="${esc(row.id)}">Editar</button></td></tr>`)}</section><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Puestos</h3><p>Costos laborales virtuales y permisos autorizados.</p></div><button class="btn-primary" type="button" data-wf-action="new" data-wf-kind="position">Crear</button></div>${table(['Puesto', 'Departamento', 'Hora', 'Estado', ''], p, (row) => `<tr><td><strong>${esc(row.name)}</strong><small>${esc(row.code)}</small></td><td>${esc(d.find((item) => item.id === row.primary_department_id)?.name || '—')}</td><td>${money(row.hourly_equivalent_mxn)}</td><td>${statusBadge(row.status)}</td><td><button class="db-btn-secondary" type="button" data-wf-action="edit" data-wf-kind="position" data-wf-id="${esc(row.id)}">Editar</button></td></tr>`)}</section></div>`;
  }

  function agents() {
    const rows = state.data.agents || [];
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Plantillas de agentes</h3><p>Las plantillas inactivas no consumen tokens. Ejecuta un especialista manualmente sólo cuando tenga presupuesto y objetivo definido.</p></div><button class="btn-primary" type="button" data-wf-action="new" data-wf-kind="agent">Crear</button></div>${table(['Agente', 'Puesto', 'Proveedor / modelo', 'Versión', 'Estado', 'Acciones'], rows, (row) => {
      const runnable = ['sales', 'b2b', 'marketing'].includes(row.agent_key);
      return `<tr><td><strong>${esc(row.display_name)}</strong><small>${esc(row.agent_key)}</small></td><td>${esc((state.data.positions || []).find((item) => item.id === row.position_id)?.name || '—')}</td><td>${esc(row.provider)} / ${esc(row.model)}</td><td>${esc(row.config_version)}</td><td>${statusBadge(row.status)}</td><td><button class="db-btn-secondary" type="button" data-wf-action="edit" data-wf-kind="agent" data-wf-id="${esc(row.id)}">Editar</button> ${row.status === 'active' ? `${runnable ? `<button class="btn-primary" type="button" data-wf-action="run-agent" data-agent="${esc(row.agent_key)}" ${state.runningAgent ? 'disabled' : ''}>${state.runningAgent === row.agent_key ? 'Ejecutando…' : 'Ejecutar'}</button> ` : ''}<button class="db-btn-secondary" type="button" data-wf-action="agent-status" data-wf-id="${esc(row.id)}" data-wf-status="inactive">Desactivar</button>` : `<button class="db-btn-secondary" type="button" data-wf-action="agent-status" data-wf-id="${esc(row.id)}" data-wf-status="active">Activar</button>`}</td></tr>`;
    })}</section>`;
  }

  function workflows() {
    const rows = state.data.workflows || [];
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Flujos configurables</h3><p>Configuración versionada y validada, sin código arbitrario. Iniciar sólo aparece para un flujo manual activado.</p></div><button class="btn-primary" type="button" data-wf-action="new" data-wf-kind="workflow">Crear</button></div>${table(['Flujo', 'Activador', 'Agentes', 'Versión', 'Estado', ''], rows, (row) => `<tr><td><strong>${esc(row.name)}</strong><small>${esc(row.code)}</small></td><td>${esc(row.trigger_type)}</td><td>${esc((row.participating_agents || []).join(', ') || '—')}</td><td>${esc(row.version)}</td><td>${statusBadge(row.status)}</td><td><button class="db-btn-secondary" type="button" data-wf-action="edit" data-wf-kind="workflow" data-wf-id="${esc(row.id)}">Editar</button> ${row.status === 'active' && row.trigger_type === 'manual' ? `<button class="btn-primary" type="button" data-wf-action="run-workflow" data-wf-code="${esc(row.code)}">Iniciar</button>` : ''}</td></tr>`)}</section>`;
  }

  function backlog() {
    const rows = state.data.backlog || [];
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Backlog organizacional</h3><p>Máximo inicial: tres tareas activas por departamento. Aprobar sólo cuando el impacto justifique el costo.</p></div><button class="btn-primary" type="button" data-wf-action="new" data-wf-kind="backlog">Crear tarea</button></div>${table(['Objetivo', 'Agente', 'Prioridad', 'Impacto / costo', 'Estado', 'Acciones'], rows, (row) => `<tr><td><strong>${esc(row.objective)}</strong><small>${esc((state.data.departments || []).find((item) => item.id === row.department_id)?.name || '—')}</small></td><td>${esc(row.agent_key)}</td><td>${esc(row.priority)}</td><td>${money(row.impact_estimate_mxn)} / ${money(row.predicted_real_cost_mxn)}</td><td>${statusBadge(row.status)}</td><td>${row.status === 'queued' ? `<button class="db-btn-secondary" type="button" data-wf-action="queue" data-wf-id="${esc(row.id)}">Aprobar</button>` : ''} <button class="db-btn-secondary" type="button" data-wf-action="edit" data-wf-kind="backlog" data-wf-id="${esc(row.id)}">Editar</button></td></tr>`)}</section>`;
  }

  function runs() {
    const approvals = state.data.approvals || [];
    const ledger = state.data.ledger || [];
    const estimated = ledger.reduce((sum, row) => sum + Number(row.amount_mxn || 0), 0);
    return `<div class="hr-workforce__split"><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Ejecuciones y resultados</h3><p>La atribución económica sólo aparece cuando existe evidencia registrada.</p></div></div>${table(['Agente', 'Activador', 'Estado', 'Tareas', 'Inicio', 'Resultado'], state.data.runs || [], (row) => `<tr><td>${esc((state.data.agents || []).find((agent) => agent.agent_key === row.agent_key)?.display_name || row.agent_key)}</td><td>${esc(row.trigger === 'manual' ? 'Manual' : row.trigger === 'backlog' ? 'Encargo' : row.trigger)}</td><td>${statusBadge(row.status)}</td><td>${esc(row.task_count || 0)}</td><td>${esc(friendlyDate(row.started_at))}</td><td>${esc(row.result?.summary || row.result?.reason || row.result?.message || 'Consulta el informe asociado al trabajo.')}</td></tr>`)}</section><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Costos y aprobaciones</h3><p>Costo laboral estimado acumulado disponible para esta vista: <strong>${money(estimated)}</strong>.</p></div></div>${table(['Acción', 'Estado', 'Solicitada', 'Decisión'], approvals, (row) => `<tr><td><strong>${esc(row.title)}</strong><small>${esc(row.description || '')}</small></td><td>${statusBadge(row.status)}</td><td>${esc(friendlyDate(row.requested_at))}</td><td>${row.status === 'pending' ? `<button class="db-btn-secondary" type="button" data-wf-action="decide" data-wf-id="${esc(row.id)}" data-wf-status="approved">Aprobar</button> <button class="db-btn-secondary" type="button" data-wf-action="decide" data-wf-id="${esc(row.id)}" data-wf-status="rejected">Rechazar</button>` : esc(friendlyDate(row.decided_at))}</td></tr>`)}</section></div>`;
  }

  function firstRunChecklist() {
    const connections = state.connectionStatus || {};
    const supabaseReady = Boolean(connections.SUPABASE_SERVICE_ROLE_KEY?.configured);
    const geminiReady = Boolean(connections.GEMINI_API_KEY?.configured);
    const commercial = (state.data.departments || []).find((row) => row.code === 'commercial-development');
    const budgetReady = Number(commercial?.budget_real_mxn) > 0 && Number(commercial?.budget_work_hours) > 0 && commercial?.status === 'active';
    const sales = (state.data.agents || []).find((row) => row.agent_key === 'sales');
    const salesReady = sales?.status === 'active';
    const ready = supabaseReady && geminiReady && budgetReady && salesReady;
    if (ready) return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Ventas está lista para una ejecución supervisada</h3><p>Consultarás CRM y guardarás hallazgos en Supabase. No se enviarán mensajes.</p></div><button class="btn-primary" type="button" data-wf-action="run-agent" data-agent="sales" ${state.runningAgent ? 'disabled' : ''}>${state.runningAgent === 'sales' ? 'Ejecutando…' : 'Ejecutar Ventas'}</button></div></section>`;
    const step = (done, label, tab, button) => `<li><span>${statusBadge(done ? 'connected' : 'pending')}</span><span>${label}</span>${done ? '' : `<button class="db-btn-secondary" type="button" data-wf-action="tab" data-wf-tab="${tab}">${button}</button>`}</li>`;
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Preparar la primera ejecución</h3><p>Completa estos pasos para ejecutar Ventas con datos reales. Los mensajes externos siempre requieren aprobación.</p></div></div><ol class="hr-workforce__setup-list">${step(supabaseReady && geminiReady, 'Validar y guardar Supabase y Gemini', 'connections', 'Abrir Conexiones')}${step(budgetReady, 'Definir presupuesto real y horas del departamento comercial', 'organization', 'Abrir Organización')}${step(salesReady, 'Activar la plantilla de Ventas', 'agents', 'Abrir Agentes')}</ol></section>`;
  }

  function office() {
    const templates = state.data.agents || [];
    const runs = state.data.runs || [];
    const grouped = new Map();
    for (const agent of templates) {
      const position = (state.data.positions || []).find((row) => row.id === agent.position_id);
      const department = (state.data.departments || []).find((row) => row.id === position?.primary_department_id);
      const group = department?.name || 'Sin departamento asignado';
      const rows = grouped.get(group) || [];
      rows.push({ agent, position });
      grouped.set(group, rows);
    }
    const cards = [...grouped].map(([group, rows]) => `<section class="wf-team-group"><h4>${esc(group)}</h4><div class="wf-office__agent-list">${rows.map(({ agent, position }) => {
      const runningRun = runs.find((row) => row.agent_key === agent.agent_key && row.status === 'running');
      const profile = agent.specialization?.workforce_v3?.profile || {};
      const purpose = profile.mission || position?.specialty || 'Consulta su perfil, estado y actividad.';
      const stateLabel = runningRun ? `Trabajando · ${runningRun.objective || 'tarea en curso'}` : agent.status === 'active' ? 'Plantilla activa · no hay ejecución visible' : agent.status === 'inactive' ? 'Desactivado' : 'En configuración';
      const initials = String(agent.display_name || agent.agent_key).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
      return `<button type="button" class="wf-office-agent" data-wf-action="open-agent-chat" data-agent="${esc(agent.agent_key)}"><span class="wf-office-agent__avatar" aria-hidden="true">${esc(initials)}</span><span class="wf-office-agent__copy"><strong>${esc(agent.display_name || agent.agent_key)}</strong><small>${esc(position?.name || 'Puesto sin asignar')} · ${esc(purpose)}</small><em>${statusBadge(agent.status)} <span>${esc(stateLabel)}</span></em></span></button>`;
    }).join('')}</div></section>`).join('');
    const latest = runs[0];
    const scene = `<div class="wf-office__scene" data-wf-office-scene aria-label="Oficina isométrica de Hidden Room"><div class="wf-office__fallback">Cargando oficina interactiva…</div></div>`;
    const emptyState = templates.length ? ''
      : `<div class="wf-office__empty-state"><div><h4>La oficina está lista para tu primer especialista</h4><p>Crea primero un departamento y un puesto; después podrás darle nombre, identidad y responsabilidades al agente.</p></div><button class="btn-primary" type="button" data-wf-action="tab" data-wf-tab="organization">Crear estructura</button></div>`;
    const actions = templates.length
      ? `<button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="chat">Abrir chat</button><button type="button" class="btn-primary" data-wf-action="assign-work">Dar trabajo</button>`
      : '';
    return `<section class="wf-office${templates.length ? '' : ' wf-office--empty'}"><div class="wf-office__stage">${scene}<div class="wf-office__toolbar">${actions}</div>${emptyState}</div><div class="wf-team-groups" aria-label="Especialistas por departamento">${cards}</div><div class="wf-office__footer"><span>${templates.filter((row) => row.status === 'active').length} agentes habilitados</span><span>${latest ? `Último trabajo: ${esc(friendlyDate(latest.started_at))}` : 'Aún no hay trabajos registrados'}</span><span>Las acciones externas requieren aprobación</span></div><details class="wf-advanced"><summary>Administración avanzada</summary><div class="hr-workforce__actions"><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="agents">Administrar agentes</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="organization">Departamentos y puestos</button></div></details></section>`;
  }

  function openAgent(agentKey) {
    document.body.dataset.wfModalPreviousOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
    state.chat.agentKey = agentKey;
    state.agentModal = { agentKey, pane: 'communication', section: 'identity', conversationId: '', newConversation: false, conversations: [], conversation: null, messages: [], status: 'available', pending: [], loading: true, refreshing: false, error: '', sending: false, testing: false };
    void refreshAgentModal('', true);
    if (!state.agentModalPoll) state.agentModalPoll = window.setInterval(() => {
      const composerFocused = document.activeElement?.closest?.('.wf-agent-modal__composer');
      if (state.agentModal?.pane === 'communication' && !state.agentModal.sending && !composerFocused) void refreshAgentModal();
    }, 8000);
  }

  function agentTemplate(agentKey) {
    return (state.data.agents || []).find((row) => row.agent_key === agentKey) || { agent_key: agentKey, display_name: agentKey, status: 'inactive', provider: 'gemini', model: 'gemini-3.1-flash-lite', specialization: {} };
  }

  function closeAgent() {
    state.agentModal = null;
    document.body.style.overflow = document.body.dataset.wfModalPreviousOverflow || '';
    delete document.body.dataset.wfModalPreviousOverflow;
    if (state.agentModalPoll) window.clearInterval(state.agentModalPoll);
    state.agentModalPoll = null;
  }

  async function refreshAgentModal(conversationId = state.agentModal?.conversationId, shouldScrollToLatest = false) {
    const current = state.agentModal;
    if (!current || current.pane !== 'communication' || current.refreshing) return;
    current.refreshing = true;
    const snapshot = () => JSON.stringify({ conversations: current.conversations, conversation: current.conversation, conversationId: current.conversationId, messages: current.messages, status: current.status, currentTask: current.currentTask, lastActivity: current.lastActivity, pending: current.pending, error: current.error, loading: current.loading });
    const before = snapshot();
    const previousLastMessage = current.messages?.at(-1)?.id || '';
    const messageContainer = document.querySelector('.wf-agent-modal__messages');
    const wasAtBottom = !current.messages?.length || !messageContainer || messageContainer.scrollHeight - messageContainer.scrollTop - messageContainer.clientHeight < 80;
    const previousAgentReply = current.messages?.filter((item) => item.sender === 'agent').at(-1)?.id || '';
    let messagesChanged = false;
    try {
      const query = conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}` : '';
      const result = await runtimeRequest(`/api/agents/${encodeURIComponent(current.agentKey)}/conversations${query}`);
      if (state.agentModal !== current || current.pane !== 'communication') return;
      const nextMessages = result.conversation?.messages || [];
      const nextLastMessage = nextMessages.at(-1)?.id || '';
      messagesChanged = previousLastMessage !== nextLastMessage;
      const nextAgentReply = nextMessages.filter((item) => item.sender === 'agent').at(-1);
      Object.assign(state.agentModal, { conversations: result.conversations || [], conversation: result.conversation || null, conversationId: result.conversation?.id || '', messages: nextMessages, status: result.status || 'available', currentTask: result.current_run || null, lastActivity: result.last_activity || null, pending: result.pending || [], loading: false, error: result.status_error || '' });
      if (Number(result.unread_replies) > 0) showToast(`${agentTemplate(current.agentKey).display_name}: ${result.unread_replies} respuesta(s) nueva(s).`, 'success');
      else if (previousAgentReply && nextAgentReply && previousAgentReply !== nextAgentReply.id) showToast(`${agentTemplate(current.agentKey).display_name} respondió.`, 'success');
    } catch (error) {
      if (state.agentModal !== current || current.pane !== 'communication') return;
      Object.assign(state.agentModal, { loading: false, error: error.message || 'No se pudo consultar la conversación.' });
    } finally {
      current.refreshing = false;
    }
    const composerFocused = document.activeElement?.closest?.('.wf-agent-modal__composer');
    if (state.agentModal === current && current.pane === 'communication' && snapshot() !== before && !composerFocused) {
      if (shouldScrollToLatest || (messagesChanged && wasAtBottom)) rerenderAtLatest();
      else rerender();
    }
  }

  function modalMarkup() {
    if (!state.agentModal) return '';
    const agent = (state.data.agents || []).find((row) => row.agent_key === state.agentModal.agentKey) || { agent_key: state.agentModal.agentKey, display_name: state.agentModal.agentKey, status: 'inactive', provider: 'gemini', model: 'gemini-3.1-flash-lite', specialization: {} };
    const position = (state.data.positions || []).find((row) => row.id === agent.position_id) || {};
    const department = (state.data.departments || []).find((row) => row.id === position.primary_department_id) || {};
    const run = (state.data.runs || []).find((row) => row.agent_key === agent.agent_key && ['running', 'pending_approval'].includes(row.status)) || null;
    const activity = (state.data.runs || []).find((row) => row.agent_key === agent.agent_key) || null;
    return renderAgentModal({ modal: state.agentModal, agent, position, department, run: state.agentModal.currentTask || run, activity: activity || { started_at: state.agentModal.lastActivity }, positions: state.data.positions || [], departments: state.data.departments || [], agents: state.data.agents || [] });
  }

  function chatView() {
    const agents = state.data.agents || [];
    if (!agents.length) return `<section class="wf-chat wf-chat--empty"><p class="hr-workforce__eyebrow">EQUIPO</p><div class="wf-chat__empty-state"><span class="wf-chat__empty-mark" aria-hidden="true"><i class="ph ph-plus"></i></span><div><h3>Aún no hay especialistas</h3><p>Primero crea un departamento y un puesto en Herramientas → Organización. Después podrás crear aquí la plantilla del agente.</p></div><button class="btn-primary" type="button" data-wf-action="tab" data-wf-tab="organization">Crear estructura</button></div></section>`;
    const choices = agents;
    const selectedAgent = choices.find((row) => row.agent_key === state.chat.agentKey) || choices[0];
    const messages = state.chat.messages.map((message) => `<article class="wf-chat-message wf-chat-message--${message.role === 'user' ? 'user' : 'agent'}"><small>${message.role === 'user' ? 'Tú' : esc(message.agentName || selectedAgent?.display_name || 'Agente')}</small><p>${esc(message.text)}</p></article>`).join('');
    return `<section class="wf-chat"><div class="wf-chat__head"><div><p class="hr-workforce__eyebrow">CONVERSACIÓN SUPERVISADA</p><h3>Habla con un agente</h3><p>El historial se conserva en el backend. El chat no consulta ni cambia el CRM.</p></div><label class="wf-chat__select"><span>Especialista</span><select name="agent_key" data-wf-chat-agent>${choices.map((agent) => `<option value="${esc(agent.agent_key)}" ${agent.agent_key === selectedAgent?.agent_key ? 'selected' : ''}>${esc(agent.display_name || agent.agent_key)}${agent.status === 'inactive' ? ' · inactivo' : ''}</option>`).join('')}</select></label></div><div class="wf-chat__messages" aria-live="polite" aria-label="Conversación">${messages || '<p class="wf-chat__empty">Elige un especialista y escribe una instrucción para empezar.</p>'}${state.chat.sending ? '<p class="wf-chat__pending" role="status">El agente está respondiendo…</p>' : ''}</div><form class="wf-chat__form" data-workforce-form="chat"><input type="hidden" name="agent_key" value="${esc(selectedAgent?.agent_key || 'commercial-intelligence')}"><label class="wf-chat__composer"><span class="sr-only">Tu instrucción</span><textarea name="message" maxlength="1200" rows="2" placeholder="Escribe qué necesitas analizar…" required ${state.chat.sending ? 'disabled' : ''}></textarea></label><div class="wf-chat__actions"><small>Máximo 1 llamada y 256 tokens de salida · mensajes ocupados van al buzón · 8 mensajes por minuto</small><button class="btn-primary" type="submit" ${state.chat.sending ? 'disabled' : ''}>${state.chat.sending ? 'Pensando…' : 'Enviar'}</button></div></form><p class="wf-chat__notice">Sin herramientas externas ni cambios de datos. Revisa la evidencia antes de actuar.</p></section>`;
  }

  function home() {
    const agents = state.data.agents || [];
    const runs = state.data.runs || [];
    const backlog = state.data.backlog || [];
    const approvals = state.data.approvals || [];
    const active = agents.filter((row) => row.status === 'active').length;
    const waiting = approvals.filter((row) => row.status === 'pending').length;
    const queued = backlog.filter((row) => ['queued', 'approved', 'running'].includes(row.status)).length;
    const lastRun = runs[0];
    const runtimeStatus = state.connectionStatus === null ? 'failed' : state.connectionStatus ? 'connected' : 'unknown';
    const geminiConfigured = Boolean(state.connectionStatus?.GEMINI_API_KEY?.configured);
    return `${firstRunChecklist()}<div class="hr-workforce__split">
      <section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Estado operativo</h3><p>Estado consultado en el runtime y Supabase.</p></div></div><div class="hr-workforce__connection-grid"><div><span>Panel administrativo</span>${statusBadge('connected')}<small>Supabase y permisos admin respondieron.</small></div><div><span>Runtime Debian</span>${statusBadge(runtimeStatus)}<small>${state.connectionStatus ? 'API protegida conectada; configura presupuestos y activa una plantilla para ejecutar.' : esc(state.connectionError || 'Comprobando conexión…')}</small></div><div><span>Gemini</span>${statusBadge(geminiConfigured ? 'connected' : 'unknown')}<small>${geminiConfigured ? 'Clave validada y guardada en el runtime.' : 'Conéctalo en Conexiones para habilitar análisis con IA.'}</small></div></div></section>
      <section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Prioridades actuales</h3><p>Acciones pendientes y trazables.</p></div></div>${table(['Tipo', 'Elemento', 'Estado'], [...approvals.filter((row) => row.status === 'pending').slice(0, 4).map((row) => ({ type: 'Aprobación', name: row.title, status: row.status })), ...backlog.filter((row) => ['queued', 'approved', 'running'].includes(row.status)).slice(0, 4).map((row) => ({ type: 'Tarea', name: row.objective, status: row.status }))], (row) => `<tr><td>${esc(row.type)}</td><td>${esc(row.name)}</td><td>${statusBadge(row.status)}</td></tr>`, 'No hay pendientes registrados.')}</section>
      </div><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Actividad reciente</h3><p>${lastRun ? `Última ejecución: ${esc(lastRun.agent_key)} · ${esc(lastRun.status)} · ${esc(friendlyDate(lastRun.started_at))}` : 'Todavía no hay ejecuciones registradas.'}</p></div></div><div class="hr-workforce__metrics"><div class="db-card"><span>Plantillas activas</span><strong>${active}</strong></div><div class="db-card"><span>Tareas abiertas</span><strong>${queued}</strong></div><div class="db-card"><span>Aprobaciones pendientes</span><strong>${waiting}</strong></div><div class="db-card"><span>Ejecuciones registradas</span><strong>${runs.length}</strong></div></div></section>`;
  }

  function approvals() {
    const rows = (state.data.approvals || []).filter((row) => row.status === 'pending');
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Bandeja de aprobación</h3><p>La decisión queda auditada. Aprobar una solicitud no ejecuta automáticamente una acción externa.</p></div></div>${table(['Acción', 'Tipo', 'Solicitante', 'Fecha', 'Decisión'], rows, (row) => `<tr><td><strong>${esc(row.title)}</strong><small>${esc(row.description || '')}</small></td><td>${esc(row.action_type)}</td><td>${esc(row.agent_key || '—')}</td><td>${esc(friendlyDate(row.requested_at))}</td><td><button class="db-btn-secondary" type="button" data-wf-action="decide" data-wf-id="${esc(row.id)}" data-wf-status="approved">Aprobar</button> <button class="db-btn-secondary" type="button" data-wf-action="decide" data-wf-id="${esc(row.id)}" data-wf-status="rejected">Rechazar</button></td></tr>`, 'No hay solicitudes pendientes.')}</section>`;
  }

  function strategy() {
    const settings = state.data.strategy || { mode: 'assisted' };
    const cycles = state.data.cycles || [];
    const strategyAgent = (state.data.agents || []).find((row) => row.agent_key === 'strategy-commercial');
    const cycleRows = cycles.map((cycle) => {
      const plan = cycle.result?.strategy_plan;
      const participants = (cycle.participating_agents || []).map((key) => (state.data.agents || []).find((agent) => agent.agent_key === key)?.display_name).filter(Boolean);
      const steps = Array.isArray(plan?.steps) ? `<ol class="wf-strategy-plan">${plan.steps.map((step) => `<li><strong>${esc(step.owner || 'Equipo')}</strong><span>${esc(step.action || '')}</span>${step.expected_evidence ? `<small>Evidencia esperada: ${esc(step.expected_evidence)}</small>` : ''}</li>`).join('')}</ol>` : '';
      const risks = Array.isArray(plan?.risks) && plan.risks.length ? `<details><summary>Riesgos a considerar</summary><ul>${plan.risks.map((risk) => `<li>${esc(risk)}</li>`).join('')}</ul></details>` : '';
      return `<article class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>${esc(cycle.objective)}</h3><p>${esc(friendlyDate(cycle.created_at))} · máximo ${esc(cycle.max_iterations)} iteraciones / ${esc(cycle.max_model_calls)} llamadas de IA</p></div>${statusBadge(cycle.status)}</div><p>${esc(cycle.approved_strategy?.plan || 'Dirección inicial pendiente de revisión.')}</p>${plan ? `<section class="wf-cycle-plan"><h4>Propuesta de Estrategia</h4><p>${esc(plan.summary || 'Sin resumen.')}</p>${steps}${risks}</section>` : ''}<details><summary>Equipo y recursos</summary><p>Especialistas: ${esc(participants.join(' · ') || 'Sin asignaciones visibles')} · presupuesto máximo ${money(cycle.budget_real_mxn)} y ${esc(cycle.budget_work_hours)} horas virtuales.</p></details><div class="hr-workforce__actions">${cycle.status === 'pending_approval' ? `<button class="btn-primary" type="button" data-wf-action="cycle-decision" data-wf-id="${esc(cycle.id)}" data-decision="approve">${plan ? 'Aprobar propuesta' : 'Aprobar ciclo'}</button><button class="db-btn-secondary" type="button" data-wf-action="cycle-decision" data-wf-id="${esc(cycle.id)}" data-decision="cancel">Cancelar</button>` : ''}${cycle.status === 'prepared' ? `<button class="btn-primary" type="button" data-wf-action="run-cycle" data-wf-id="${esc(cycle.id)}">${plan ? 'Iniciar siguiente etapa' : 'Iniciar ciclo aprobado'}</button><button class="db-btn-secondary" type="button" data-wf-action="cycle-decision" data-wf-id="${esc(cycle.id)}" data-decision="cancel">Cancelar</button>` : ''}${cycle.report_markdown ? `<button class="db-btn-secondary" type="button" data-wf-action="download-cycle-report" data-wf-id="${esc(cycle.id)}">Descargar reporte Markdown</button>` : ''}</div>${cycle.evaluation?.summary ? `<p><strong>Evaluación:</strong> ${esc(cycle.evaluation.summary)}</p>` : ''}</article>`;
    }).join('');
    const guided = `<section class="wf-strategy-guide"><p class="hr-workforce__eyebrow">DE DIRECCIÓN A RESULTADOS</p><h3>Define el objetivo. Revisa el plan. Tú decides cuándo empezar.</h3><div class="wf-strategy-steps"><span><b>1</b> Objetivo</span><span><b>2</b> Plan y responsables</span><span><b>3</b> Aprobación</span><span><b>4</b> Resultados</span></div><p>La propuesta de Estrategia se genera únicamente al ejecutar el ciclo aprobado; preparar un ciclo todavía no llama a Gemini ni inicia trabajo.</p></section>`;
    return `${guided}<div class="hr-workforce__split"><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Estrategia Comercial</h3><p>Coordinación transversal bajo Dirección humana; no crea un departamento nuevo.</p></div>${statusBadge(strategyAgent?.status || 'sin plantilla')}</div><p>Coordina Desarrollo Comercial, Datos, Producto y Experiencia Digital, y Legal. El piloto se mantiene en modo asistido.</p><div class="hr-workforce__actions"><button class="db-btn-secondary" type="button" data-wf-action="open-agent-chat" data-agent="strategy-commercial">Conversar con Estrategia</button></div><form class="hr-workforce__form" data-workforce-form="strategy-mode"><label class="hr-workforce__field"><span>Modo operativo</span><select name="mode"><option value="manual" ${settings.mode === 'manual' ? 'selected' : ''}>Manual</option><option value="assisted" ${settings.mode === 'assisted' ? 'selected' : ''}>Asistido · recomendado</option><option value="autonomous_limited" ${settings.mode === 'autonomous_limited' ? 'selected' : ''}>Autónomo limitado · configuración; ciclos automáticos deshabilitados</option></select></label><button class="db-btn-secondary" type="submit">Guardar modo con auditoría</button></form><p>El modo sólo cambia la coordinación. No concede permisos, eleva presupuestos ni ejecuta acciones externas. El piloto actual requiere modo asistido.</p></section>
      <section class="db-card hr-workforce__card"><h3>Preparar ciclo supervisado</h3><p>Recuperación de oportunidades comerciales. Sólo lectura de cartera, sin actualizar clientes ni enviar mensajes. Activa las tres plantillas, configura sus presupuestos y tarifas antes de ejecutar.</p><form class="hr-workforce__form" data-workforce-form="cycle-create">${textarea('Objetivo original','objective','Identificar información incompleta y oportunidades verificables de recuperación en la cartera de Hidden Room.','maxlength="1000" required rows="3"')}${textarea('Dirección inicial','plan','Analizar calidad y faltantes; separar oportunidades confirmadas de hipótesis y preparar propuestas internas respaldadas por evidencia. Estrategia convertirá esta dirección en un plan concreto para revisión.','maxlength="5000" required rows="4"')}${textarea('Criterios de aceptación (uno por línea)','acceptance_criteria','Hallazgos respaldados por registros existentes\nSeparar faltantes de oportunidades confirmadas\nSin cambios a clientes ni comunicaciones externas','required rows="3"')}<div class="hr-workforce__form-grid">${field('Presupuesto real máximo (MXN)','budget_real_mxn','1','number','min="0.01" max="100000" step="0.01" required')}${field('Horas virtuales máximas','budget_work_hours','0.15','number','min="0.01" max="1000" step="0.01" required')}</div><p>Máximo: 1 llamada para Estrategia y 1 para cada especialista. Tras el plan de Estrategia, Dirección debe aprobar otra vez antes de convocar a los especialistas. El runtime requiere tarifas configuradas y respeta el tope antes de cada llamada.</p><button class="btn-primary" type="submit">Preparar para aprobación</button></form></section></div><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Ciclos y reportes</h3><p>La aprobación prepara el ciclo; la ejecución es un paso separado y explícito.</p></div></div>${cycleRows || '<p class="hr-workforce__empty">Todavía no hay ciclos.</p>'}</section>`;
  }

  function activity() {
    return `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Auditoría y ejecuciones</h3><p>Eventos recientes obtenidos directamente de Supabase.</p></div></div><h4>Ejecuciones</h4>${table(['Agente', 'Activador', 'Estado', 'Inicio', 'Fin', 'Error'], state.data.runs || [], (row) => `<tr><td>${esc(row.agent_key)}</td><td>${esc(row.trigger)}</td><td>${statusBadge(row.status)}</td><td>${esc(friendlyDate(row.started_at))}</td><td>${esc(friendlyDate(row.completed_at))}</td><td>${esc(row.error_message || '—')}</td></tr>`, 'No hay ejecuciones registradas.')}<h4>Cambios administrativos</h4>${table(['Acción', 'Entidad', 'Fecha'], state.data.audit || [], (row) => `<tr><td>${esc(row.action)}</td><td>${esc(`${row.entity_type || ''} ${row.entity_id || ''}`)}</td><td>${esc(friendlyDate(row.created_at))}</td></tr>`, 'No hay cambios auditados.')}</section>`;
  }

  function finance() {
    const rows = state.data.ledger || [];
    const actual = rows.filter((row) => row.cost_kind !== 'labor_equivalent' && !row.estimated).reduce((sum, row) => sum + Number(row.amount_mxn || 0), 0);
    const estimated = rows.filter((row) => row.cost_kind === 'labor_equivalent' || row.estimated).reduce((sum, row) => sum + Number(row.amount_mxn || 0), 0);
    return `<div class="hr-workforce__metrics"><div class="db-card"><span>Gasto real registrado</span><strong>${money(actual)}</strong></div><div class="db-card"><span>Costo laboral virtual estimado</span><strong>${money(estimated)}</strong></div><div class="db-card"><span>Movimientos consultados</span><strong>${rows.length}</strong></div><div class="db-card"><span>Datos</span><strong>${rows.length ? 'Registrados' : 'Sin datos'}</strong></div></div><section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>Libro de costos</h3><p>Los costos virtuales no se suman al gasto real. El runtime aún no aplica reservas atómicas de presupuesto.</p></div></div>${table(['Fecha', 'Tipo', 'Importe', 'Horas', 'Tokens', 'Estimación', 'Agente / tarea'], rows, (row) => `<tr><td>${esc(friendlyDate(row.created_at))}</td><td>${esc(row.cost_kind || '—')}</td><td>${money(row.amount_mxn)}</td><td>${esc(row.work_hours ?? '—')}</td><td>${esc(row.tokens ?? '—')}</td><td>${row.estimated ? 'Sí' : 'No'}</td><td>${esc(row.agent_template_id || row.backlog_id || '—')}</td></tr>`, 'Todavía no hay costos registrados.')}</section>`;
  }

  function connections() {
    const status = state.connectionStatus || {};
    const keyStatus = (name) => status[name]?.configured ? 'connected' : 'unknown';
    const savedDate = (name) => status[name]?.last_changed_at ? `Guardada: ${esc(new Date(status[name].last_changed_at).toLocaleString('es-MX'))}` : 'Sin clave guardada.';
    const connectionCard = (provider, title, name, description, label) => `<section class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h3>${title}</h3><p>${description}</p></div>${statusBadge(keyStatus(name))}</div><p>${savedDate(name)}</p><form class="hr-workforce__form" data-workforce-form="connection" data-provider="${provider}"><label class="hr-workforce__field hr-workforce__field--wide"><span>${label}</span><input name="api_key" type="password" autocomplete="new-password" maxlength="4096" required></label><div class="hr-workforce__actions"><button class="btn-primary" type="submit">Validar y guardar</button>${status[name]?.configured ? `<button class="db-btn-secondary" type="button" data-wf-action="remove-connection" data-provider="${provider}">Quitar clave</button>` : ''}</div></form></section>`;
    return `<div class="hr-workforce__split">${connectionCard('gemini', 'Gemini', 'GEMINI_API_KEY', 'Se valida con Google y se cifra en el runtime Debian. Solo se guarda si la prueba responde correctamente.', 'Clave de Gemini')}${connectionCard('supabase', 'Supabase para el runtime', 'SUPABASE_SERVICE_ROLE_KEY', 'Usa la Secret key recomendada (sb_secret_…) del proyecto. También acepta la antigua service_role. No uses publishable/anon. Se valida con una consulta de solo lectura y se cifra en Debian.', 'Clave secreta de servidor de Supabase')}</div>${connectionCard('brave', 'Búsqueda pública B2B', 'BRAVE_SEARCH_API_KEY', 'Se valida con una búsqueda real y se cifra en Debian. B2B no inventa empresas ni contactos si esta conexión falta.', 'Clave de Brave Search')}${state.connectionError ? `<p class="hr-workforce__error" role="alert">${esc(state.connectionError)}</p>` : ''}<section class="db-card hr-workforce__card"><h3>Límites actuales</h3><p>Las claves nunca vuelven a mostrarse. Las ejecuciones V2 consultan y registran resultados en producción; los mensajes externos siguen sujetos a aprobación humana.</p><button class="db-btn-secondary" type="button" data-wf-action="refresh-connections">Comprobar conexiones</button></section>`;
  }

  function salesView() {
    const runs = state.salesRuns || [];
    const latest = runs[0];
    const metricCards = (latest?.metrics || []).map((metric) => `<div class="db-card"><span>${esc(metric.name)}</span><strong>${esc(metric.state === 'no_data' ? 'Sin datos' : metric.value ?? 0)}</strong></div>`).join('');
    const findingRows = (latest?.findings || []).map((finding) => `<article class="db-card hr-workforce__card"><p>${statusBadge(finding.category)}</p><h4>${esc(finding.title)}</h4><p>${esc(finding.summary)}</p><small>Evidencia: ${esc(finding.evidence?.last_activity_at || 'Sin fecha')} · Canal registrado: ${esc(finding.evidence?.contact_channel || 'ninguno')}</small></article>`).join('');
    const taskRows = (latest?.tasks || []).map((task) => `<article class="db-card hr-workforce__card"><div class="hr-workforce__section-head"><div><h4>${esc(task.title)}</h4><p>${esc(task.task_type)} · ${statusBadge(task.status)}</p></div>${task.requires_approval ? statusBadge('pending') : ''}</div>${task.result?.message ? `<blockquote>${esc(task.result.message)}</blockquote>` : ''}${task.result?.reason ? `<p>${esc(task.result.reason)}</p>` : ''}${task.result?.rationale ? `<small>Motivo: ${esc(task.result.rationale)}</small>` : ''}</article>`).join('');
    return `<div class="hr-workforce__split"><section class="db-card hr-workforce__card"><h3>Inteligencia Comercial · Ventas</h3><p>Analiza seguimientos vencidos y clientes inactivos en el CRM. Consulta datos de solo lectura, prepara borradores con Gemini y guarda un historial privado en Debian.</p><ul><li>Máximo cinco oportunidades por ejecución.</li><li>No crea ni modifica filas en Supabase.</li><li>No envía mensajes ni incluye destinos de contacto en el resultado.</li></ul><form class="hr-workforce__form" data-workforce-form="sales-run"><button class="btn-primary" type="submit" ${state.salesLoading ? 'disabled' : ''}>${state.salesLoading ? 'Analizando…' : 'Analizar cartera comercial ahora'}</button></form>${state.salesError ? `<p class="hr-workforce__error" role="alert">${esc(state.salesError)}</p>` : ''}</section><section class="db-card hr-workforce__card"><h3>Historial local del runtime</h3><p>Retiene hasta 100 análisis en el servidor. El gasto real de Gemini aún no se reporta si el proveedor no devuelve un costo verificable.</p>${state.salesLoading ? '<p>Consultando…</p>' : `<p>${runs.length} ejecuciones guardadas</p>`}${latest ? `<small>Última: ${esc(latest.started_at)} · ${esc(latest.status)} · llamadas y costo real: sin datos</small>` : '<p>Aún no hay ejecuciones.</p>'}</section></div>${latest ? `<section class="hr-workforce__card"><h3>Resultado más reciente</h3><p>${esc(latest.notes?.join(' '))}</p><div class="hr-workforce__metrics">${metricCards}</div>${findingRows || '<p>No se detectaron hallazgos.</p>'}${taskRows || '<p>No hay tareas preparadas.</p>'}</section><details class="db-card hr-workforce__card"><summary>Ejecuciones anteriores</summary>${runs.slice(1).map((run) => `<article><h4>${esc(run.started_at)} · ${esc(run.status)}</h4><p>${esc((run.notes || []).join(' '))}</p></article>`).join('') || '<p>No hay ejecuciones anteriores.</p>'}</details>` : ''}`;
  }

  function workSummary() {
    const backlog = state.data.backlog || [];
    const approvals = (state.data.approvals || []).filter((row) => row.status === 'pending');
    const runs = state.data.runs || [];
    const attention = [
      ...approvals.map((row) => ({ kind: 'approval', title: row.title || 'Solicitud de aprobación', detail: row.description || 'Revisa la solicitud antes de continuar.', status: 'pending', action: 'approvals' })),
      ...backlog.filter((row) => ['blocked', 'failed'].includes(row.status)).map((row) => ({ kind: 'blocked', title: row.objective, detail: 'Este encargo está bloqueado y requiere revisión.', status: row.status, action: 'backlog' })),
      ...runs.filter((row) => ['blocked', 'failed'].includes(row.status)).slice(0, 5).map((row) => ({ kind: 'run-error', title: row.objective || `Trabajo de ${(state.data.agents || []).find((agent) => agent.agent_key === row.agent_key)?.display_name || 'un especialista'}`, detail: row.error_message || 'Esta ejecución terminó con un error y requiere revisión.', status: row.status, action: 'activity' })),
    ];
    const agentName = (key) => (state.data.agents || []).find((agent) => agent.agent_key === key)?.display_name || key;
    const active = [...backlog.filter((row) => row.status === 'running').map((row) => ({ title: row.objective, agent: agentName(row.agent_key), status: row.status })), ...runs.filter((row) => row.status === 'running').map((row) => ({ title: row.objective || `Trabajo de ${agentName(row.agent_key)}`, agent: agentName(row.agent_key), status: row.status }))];
    const approved = backlog.filter((row) => row.status === 'approved').map((row) => ({ title: row.objective, agent: agentName(row.agent_key), status: row.status }));
    const completed = [...backlog.filter((row) => row.status === 'completed').map((row) => ({ title: row.objective, agent: agentName(row.agent_key), status: row.status })), ...runs.filter((row) => row.status === 'completed').slice(0, 8).map((row) => ({ title: row.objective || `Trabajo de ${agentName(row.agent_key)}`, agent: agentName(row.agent_key), status: row.status }))].slice(0, 8);
    const section = (title, rows, empty, renderRow) => `<section class="wf-work-section"><div class="wf-work-section__head"><h3>${title}</h3><span>${rows.length}</span></div>${rows.length ? `<div class="wf-work-list">${rows.map(renderRow).join('')}</div>` : `<p class="hr-workforce__empty">${empty}</p>`}</section>`;
    const attentionHtml = section('Necesita tu atención', attention, 'No hay decisiones ni bloqueos pendientes.', (item) => `<article class="wf-work-item"><div><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p></div><span>${statusBadge(item.status)}</span><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="${item.action}">Revisar</button></article>`);
    const activeHtml = section('En proceso o aprobado', active, 'No hay trabajos en ejecución. Los encargos nuevos esperan aprobación.', (item) => `<article class="wf-work-item"><div><strong>${esc(item.title)}</strong><p>${esc(item.agent)}</p></div>${statusBadge(item.status)}</article>`);
    const pending = backlog.filter((row) => row.status === 'queued');
    const pendingHtml = section('Pendiente de aprobación', pending, 'No hay encargos esperando aprobación.', (item) => `<article class="wf-work-item"><div><strong>${esc(item.objective)}</strong><p>${esc(agentName(item.agent_key))} · impacto estimado ${money(item.impact_estimate_mxn)}</p></div>${statusBadge(item.status)}<button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="backlog">Revisar</button></article>`);
    const approvedHtml = section('Aprobado · esperando inicio', approved, 'No hay encargos aprobados esperando inicio.', (item) => `<article class="wf-work-item"><div><strong>${esc(item.title)}</strong><p>${esc(item.agent)}</p></div>${statusBadge(item.status)}</article>`);
    const completedHtml = section('Terminado recientemente', completed, 'Los resultados aparecerán aquí cuando existan ejecuciones verificadas.', (item) => `<article class="wf-work-item"><div><strong>${esc(item.title)}</strong><p>${esc(item.agent)}</p></div>${statusBadge(item.status)}</article>`);
    return `<section class="wf-workspace"><div class="wf-workspace__intro"><div><p class="hr-workforce__eyebrow">SEGUIMIENTO</p><h3>Trabajo</h3><p>Primero verás lo que requiere tu decisión; los detalles técnicos quedan en el historial.</p></div><button type="button" class="btn-primary" data-wf-action="assign-work">Crear encargo</button></div>${attentionHtml}${activeHtml}${approvedHtml}${pendingHtml}${completedHtml}<details class="wf-advanced"><summary>Vistas detalladas</summary><div class="hr-workforce__actions"><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="home">Resumen</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="backlog">Todos los encargos</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="activity">Auditoría</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="finance">Costos</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="sales">Ventas supervisadas</button></div></details></section>`;
  }

  function toolsCatalog() {
    const agents = state.data.agents || [];
    const inventory = new Map(TOOL_OPTIONS.map((option) => [option.id, { ...option, agents: [] }]));
    for (const agent of agents) for (const id of Array.isArray(agent.tools) ? agent.tools : []) {
      const entry = inventory.get(id) || { id, name: id, description: 'Capacidad heredada; revisa el permiso del puesto y la plantilla.', agents: [], status: 'legacy' };
      entry.agents.push(agent.display_name || agent.agent_key);
      inventory.set(id, entry);
    }
    const cards = [...inventory.values()].map((tool) => {
      const isAssigned = tool.agents.length > 0;
      const category = tool.id.startsWith('repository.') ? 'Repositorio' : ['docs.read','supabase.read','product.catalog.read'].includes(tool.id) ? 'Lectura' : ['agent_browser.search','browser.qa','public.search'].includes(tool.id) ? 'Investigación y QA' : 'Herramientas';
      const icon = category === 'Lectura' ? 'ph-database' : category === 'Investigación y QA' ? 'ph-magnifying-glass' : category === 'Repositorio' ? 'ph-git-branch' : 'ph-sparkle';
      const stateLabel = ({ integrated: 'Integrada', prepared: 'Preparada; requiere desplegar runtime', blocked: 'Bloqueada', legacy: 'Revisar permiso heredado' })[tool.status] || 'Registrada';
      return `<article class="wf-tool-card"><span class="wf-tool-card__icon ph ${icon}" aria-hidden="true"></span><div><small>${esc(category)}</small><h4>${esc(tool.name)}</h4><p>${esc(tool.description)}</p><p>Asignada a: ${esc(isAssigned ? tool.agents.join(', ') : 'Nadie; se puede asignar desde Agentes y puestos')}</p><p class="wf-tool-card__hint">Estado: ${esc(stateLabel)}. Requiere autorización del puesto y del agente.</p></div><span class="hr-workforce__status ${tool.status === 'blocked' ? 'hr-workforce__status--failed' : isAssigned ? 'hr-workforce__status--active' : ''}">${isAssigned ? 'Asignada' : 'Sin asignar'}</span></article>`;
    }).join('');
    return `<section class="wf-workspace"><div class="wf-workspace__intro"><div><p class="hr-workforce__eyebrow">CAPACIDADES Y CONEXIONES</p><h3>Herramientas</h3><p>Registro de capacidades aprobadas. Las asignaciones se controlan por separado en cada puesto y plantilla; las claves permanecen en el servidor.</p></div></div>${cards ? `<div class="wf-tool-list">${cards}</div>` : '<p class="hr-workforce__empty">No hay herramientas asignadas a las plantillas consultadas.</p>'}<details class="wf-advanced"><summary>Administración de la plataforma</summary><div class="hr-workforce__actions"><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="connections">Conexiones y proveedores</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="organization">Departamentos, puestos y permisos</button><button type="button" class="db-btn-secondary" data-wf-action="tab" data-wf-tab="finance">Consumo y presupuestos</button></div></details></section>`;
  }

  function globalConfigView() {
    const record = state.data.global_config || {};
    const config = record.config || {};
    const communication = config.communication || {};
    const memory = config.memory || {};
    const versions = state.data.global_config_versions || [];
    const agents = state.data.agents || [];
    const sectionButtons = [['constitution','Constitución'],['organization','Contexto'],['policies','Políticas'],['communication','Comunicación'],['memory','Memoria']].map(([id,label]) => `<button type="button" role="tab" aria-selected="${state.globalSection === id}" class="${state.globalSection === id ? 'is-active' : ''}" data-wf-action="global-section" data-section="${id}">${label}</button>`).join('');
    const section = (id, title, body) => `<section class="wf-global-config__section" data-global-section="${id}" ${state.globalSection === id ? '' : 'hidden'}><h4>${title}</h4>${body}</section>`;
    const history = versions.map((item) => `<article class="wf-global-version"><div><strong>Versión ${esc(item.version)}</strong><small>${esc(item.change_note || 'Configuración guardada')} · ${esc(friendlyDate(item.created_at))}</small></div><button type="button" class="db-btn-secondary" data-wf-action="restore-global-config" data-version="${esc(item.version)}" ${Number(item.version) === Number(record.config_version) ? 'disabled' : ''}>Restaurar</button></article>`).join('');
    const preview = state.globalPreview?.effective ? `<div class="wf-global-preview"><p>El runtime resuelve estos mismos niveles en cada ejecución. Las autorizaciones y los topes se validan aparte en backend.</p><div class="wf-global-provenance">${Object.entries(state.globalPreview.effective.provenance || {}).map(([key,value]) => `<span><strong>${esc(key)}</strong><small>${esc(value)}</small></span>`).join('')}</div><div class="wf-global-layers">${Object.entries(state.globalPreview.effective.layers || {}).map(([key,value]) => `<details><summary>${esc(key)} · ${esc(state.globalPreview.effective.provenance?.[key] || 'heredado')}</summary><pre>${esc(jsonText(value, {}))}</pre></details>`).join('')}</div><details open><summary>Instrucciones efectivas que recibe</summary><pre>${esc(state.globalPreview.effective.agent_configuration?.instructions || '')}</pre></details><details><summary>Versiones aplicadas</summary><pre>${esc(jsonText(state.globalPreview.effective.agent_configuration?.configuration_versions, {}))}</pre></details></div>` : state.globalPreviewLoading ? '<p role="status">Resolviendo la configuración del runtime…</p>' : '<p class="hr-workforce__empty">Elige un agente y carga su vista previa efectiva.</p>';
    return `<section class="wf-workspace wf-global-config"><div class="wf-workspace__intro"><div><p class="hr-workforce__eyebrow">ORGANIZACIÓN · HERENCIA GLOBAL → TAREA</p><h3>Configuración global de agentes</h3><p>Una base común editable, con especialización y personalidad conservadas por agente.</p></div></div><div class="wf-global-config__meta"><span>Versión ${esc(record.config_version || 0)}</span><span>Actualizada ${esc(friendlyDate(record.updated_at))}</span><span>Permisos y límites críticos se aplican en backend</span><span data-global-dirty>${state.globalDirty ? 'Cambios sin guardar' : 'Todo guardado'}</span></div><div class="wf-global-config__layout"><form class="db-card hr-workforce__card wf-global-config__form" data-workforce-form="global-config"><nav class="wf-global-config__tabs" role="tablist" aria-label="Categorías de configuración global">${sectionButtons}</nav>${section('constitution','Constitución global',textarea('Misión, prioridades, veracidad, evidencia, coordinación, eficiencia y autonomía','constitution',config.constitution || ''))}${section('organization','Contexto organizacional',`${textarea('Identidad, operaciones, productos, mercados, objetivos y prioridades (sólo información verificada)','organizational_summary',config.organizational_context?.summary || '')}${textarea('Fuentes estructuradas autorizadas, una por línea','organizational_source_refs',textList(config.organizational_context?.source_refs))}<p class="hr-workforce__hint">Usa referencias a fuentes existentes; no pegues credenciales ni grandes volcados de datos.</p>`)}${section('policies','Políticas operativas',`${textarea('Guía operativa compartida: verificación, uso responsable, errores, auditoría y aprobaciones','operational_guidance',config.operational_policies?.guidance || '')}${field('Límite diario global de llamadas Gemini (1–500)', 'gemini_daily_request_limit', config.operational_policies?.gemini_daily_request_limit ?? 20, 'number', 'min="1" max="500" step="1" required')}<p class="hr-workforce__hint">Tope interno compartido por día para los chats de todos los agentes. No cambia la cuota de Gemini ni el límite de costo. Los intentos fallidos también cuentan.</p><p class="wf-global-config__security-note"><i class="ph ph-shield-check" aria-hidden="true"></i> Este texto orienta respuestas. No concede herramientas ni puede ampliar permisos, presupuesto o autonomía; esos controles se resuelven en el backend.</p>`)}${section('communication','Comportamiento y comunicación',`${textarea('Idioma predeterminado','communication_language',communication.language || '')}${textarea('Formalidad','communication_formality',communication.formality || '')}${textarea('Concisión','communication_concision',communication.concision || '')}${textarea('Formato de informes','communication_report_format',communication.report_format || '')}${textarea('Tratamiento de evidencia','communication_evidence_style',communication.evidence_style || '')}${textarea('Incertidumbre','communication_uncertainty',communication.uncertainty || '')}${textarea('Interacción con Dirección','communication_direction_interaction',communication.direction_interaction || '')}<p class="hr-workforce__hint">El Lore individual conserva su estilo, subordinado al trabajo profesional.</p>`)}${section('memory','Memoria y conocimiento',`${textarea('Conocimiento global','memory_global_scope',memory.global_scope || '')}${textarea('Conocimiento de departamento','memory_department_scope',memory.department_scope || '')}${textarea('Conocimiento del agente','memory_agent_scope',memory.agent_scope || '')}${textarea('Política de recuperación selectiva','memory_retrieval_policy',memory.retrieval_policy || '')}${textarea('Prevención de contexto duplicado','memory_avoid_duplication',memory.avoid_duplication || '')}${textarea('Registro de aprendizajes verificables','memory_learning_policy',memory.learning_policy || '')}`)}${field('Nota de versión','change_note','', 'text', 'maxlength="500" placeholder="Qué cambió y por qué"')}<div class="hr-workforce__actions"><button class="btn-primary" type="submit">Guardar nueva versión</button><span data-global-dirty-label>${state.globalDirty ? 'Hay cambios pendientes' : 'Sin cambios pendientes'}</span></div></form><aside class="wf-global-config__side"><section class="db-card hr-workforce__card"><h4>Versiones</h4><p>Restaurar crea una versión nueva y conserva el historial.</p><div class="wf-global-config__history">${history || '<p>Sin historial.</p>'}</div></section><section class="db-card hr-workforce__card"><h4>Vista efectiva por agente</h4><p>Confirma qué hereda y qué personaliza antes de ejecutar.</p><div class="hr-workforce__grid">${selectField('Especialista','global_preview_agent',agents,agents[0]?.agent_key || '', 'display_name','agent_key')}</div><button type="button" class="db-btn-secondary" data-wf-action="preview-global-agent" ${agents.length ? '' : 'disabled'}>Ver configuración efectiva</button>${preview}</section></aside></div></section>`;
  }

  function subNavigation(destination) {
    const icons = { office: 'house', chat: 'chat-circle-text', agents: 'users-three', work: 'briefcase', home: 'squares-four', backlog: 'list-checks', approvals: 'check-circle', activity: 'clock-counter-clockwise', finance: 'chart-line-up', sales: 'currency-circle-dollar', strategy: 'target', workflows: 'flow-arrow', tools: 'wrench', connections: 'plugs-connected', organization: 'buildings', 'global-config': 'globe-hemisphere-west' };
    return `<nav class="wf-subnav" aria-label="${esc(destination.label)}: vistas relacionadas">${destination.tabs.map(([key, label]) => `<button type="button" class="${state.tab === key ? 'is-active' : ''}" aria-current="${state.tab === key ? 'page' : 'false'}" data-wf-action="subtab" data-wf-tab="${key}"><i class="ph ph-${icons[key] || 'squares-four'}" aria-hidden="true"></i><span>${esc(label)}</span></button>`).join('')}</nav>`;
  }

  async function render() {
    if (state.loading) return '<section class="hr-workforce db-card" aria-busy="true"></section>';
    if (state.error && !['connections', 'sales'].includes(state.tab)) return `<section class="hr-workforce db-card"><div class="hr-workforce__error"><h2>AI Workforce V2 no está disponible</h2><p>${esc(state.error)}</p><p>El análisis supervisado de Ventas y la configuración segura del runtime están disponibles por separado.</p><button class="btn-primary" type="button" data-wf-action="reload">Reintentar</button> <button class="db-btn-secondary" type="button" data-wf-action="tab" data-wf-tab="connections">Configurar conexiones</button> <button class="db-btn-secondary" type="button" data-wf-action="tab" data-wf-tab="sales">Ventas supervisadas</button></div></section>`;
    if (!state.loaded && !['connections', 'sales'].includes(state.tab)) {
      return reload();
    }
    const activeAgents = (state.data.agents || []).filter((row) => row.status === 'active').length;
    const approved = (state.data.backlog || []).filter((row) => ['approved', 'running'].includes(row.status)).length;
    const pendingApprovals = (state.data.approvals || []).filter((row) => row.status === 'pending').length;
    const body = state.tab === 'office' ? office() : state.tab === 'chat' ? chatView() : state.tab === 'work' ? workSummary() : state.tab === 'tools' ? toolsCatalog() : state.tab === 'global-config' ? globalConfigView() : state.tab === 'home' ? home() : state.tab === 'strategy' ? strategy() : state.tab === 'organization' ? organization() : state.tab === 'agents' ? agents() : state.tab === 'workflows' ? workflows() : state.tab === 'backlog' ? backlog() : state.tab === 'approvals' ? approvals() : state.tab === 'activity' ? activity() : state.tab === 'finance' ? finance() : state.tab === 'connections' ? connections() : state.tab === 'sales' ? salesView() : runs();
    const destination = destinationFor(state.tab);
    const navIcons = { team: 'house', work: 'briefcase', strategy: 'target', tools: 'wrench' };
    const mainLinks = DESTINATIONS.map((item) => {
      const selected = destination.id === item.id;
      const expanded = selected && state.subnavOpen;
      return `<div class="wf-primary-nav__group ${expanded ? 'is-expanded' : ''}"><button type="button" class="wf-primary-nav__link ${selected ? 'is-active' : ''}" aria-current="${selected ? 'page' : 'false'}" aria-expanded="${expanded}" title="${esc(item.label)}" data-wf-action="section" data-wf-section="${item.id}"><i class="ph ph-${navIcons[item.id]}" aria-hidden="true"></i><span>${esc(item.label)}</span><i class="ph ph-caret-down wf-primary-nav__chevron" aria-hidden="true"></i></button>${expanded ? subNavigation(item) : ''}</div>`;
    }).join('');
    const quickAgents = (state.data.agents || []).slice(0, 6).map((agent) => `<button type="button" data-wf-action="open-agent-chat" data-agent="${esc(agent.agent_key)}" title="Abrir ${esc(agent.display_name || agent.agent_key)}"><i class="wf-sidebar__agent-dot ${agent.status === 'active' ? 'is-active' : ''}" aria-hidden="true"></i><span>${esc(agent.display_name || agent.agent_key)}</span></button>`).join('') || `<button type="button" class="wf-sidebar__empty" data-wf-action="tab" data-wf-tab="agents"><i class="ph ph-user-plus" aria-hidden="true"></i><span>Configura tu primer especialista</span></button>`;
    const primaryNav = `<div class="wf-sidebar__head"><span>ESPACIO DE TRABAJO</span><div><button type="button" class="wf-sidebar__refresh" aria-label="Actualizar información" title="Actualizar información" data-wf-action="reload"><i class="ph ph-arrows-clockwise" aria-hidden="true"></i></button><button type="button" class="wf-sidebar__toggle" aria-label="${state.sidebarCollapsed ? 'Expandir navegación' : 'Contraer navegación'}" title="${state.sidebarCollapsed ? 'Expandir navegación' : 'Contraer navegación'}" data-wf-action="toggle-sidebar"><i class="ph ph-sidebar-simple" aria-hidden="true"></i></button></div></div>${mainLinks}<div class="wf-sidebar__agents"><span class="wf-sidebar__caption">ESPECIALISTAS</span>${quickAgents}</div>`;
    document.body.dataset.wfSidebarCollapsed = state.sidebarCollapsed ? 'true' : 'false';
    const renderedBody = state.tab === 'office' ? `<div class="wf-office-fullbleed">${body}</div>` : body;
    const html = `<section class="hr-workforce" data-active-destination="${esc(destination.id)}" data-active-tab="${esc(state.tab)}" data-sidebar-collapsed="${state.sidebarCollapsed}"><nav class="wf-primary-nav" aria-label="Navegación principal">${primaryNav}</nav>${renderedBody}${editingFormModal()}${modalMarkup()}</section>`;
    if (state.tab === 'office') requestAnimationFrame(() => {
      if (state.tab !== 'office') return;
      const host = document.querySelector('[data-wf-office-scene]');
      if (!host || !document.body.contains(host)) return;
      import('../workforce/office-scene.js?v=20261129-workforce-hq-v3-zoom-labels').then(({ mountOfficeScene }) => {
        if (!document.body.contains(host) || state.tab !== 'office') return;
        mountOfficeScene(host, state.data.agents || [], (agentKey) => {
          openAgent(agentKey);
          rerenderAtLatest();
        }, {
          positions: state.data.positions || [],
          departments: state.data.departments || [],
          runs: state.data.runs || [],
        });
        document.dispatchEvent(new Event('wf:office-scene-ready'));
      }).catch(() => {
        host.dataset.sceneError = 'No se pudo cargar la escena 3D. Usa la lista de especialistas.';
        document.dispatchEvent(new Event('wf:office-scene-ready'));
      });
    });
    return html;
  }

  function rerender() { return Promise.resolve(navigate('ai-workforce')); }

  function rerenderAtLatest() {
    return Promise.resolve(navigate('ai-workforce')).then(() => {
      requestAnimationFrame(() => {
        const messages = document.querySelector('.wf-agent-modal__messages') || document.querySelector('.wf-chat__messages');
        if (messages && messages.isConnected) messages.scrollTop = messages.scrollHeight;
      });
    });
  }

  function revealEditor(kind) {
    const form = document.querySelector(`.hr-workforce form[data-workforce-form="${kind}"]`);
    if (!form) {
      showToast('No se pudo abrir el formulario de edición.', 'error');
      return;
    }
    const modal = form.closest('.wf-agent-modal');
    modal?.querySelector('.wf-agent-modal__close')?.focus({ preventScroll: true });
  }

  function handleClick(event) {
    const button = event.target.closest('[data-wf-action]');
    if (!button) return false;
    event.preventDefault();
    const action = button.dataset.wfAction;
    if (action === 'toggle-sidebar') { state.sidebarCollapsed = !state.sidebarCollapsed; rerender(); return true; }
    if (action === 'reload') { reload().then(() => rerender()); return true; }
    if (action === 'section') {
      const next = DESTINATIONS.find((item) => item.id === button.dataset.wfSection);
      if (!next) return true;
      if (destinationFor(state.tab).id === next.id) state.subnavOpen = !state.subnavOpen;
      else {
        state.tab = next.defaultTab;
        state.subnavOpen = false;
        closeAgent();
        state.editing = null;
        if (['connections', 'tools'].includes(state.tab)) loadConnectionStatus().then(rerender);
        if (state.tab === 'sales') loadSalesHistory().then(rerender);
      }
      rerender();
      return true;
    }
    if (action === 'open-agent-chat') { openAgent(button.dataset.agent || 'commercial-intelligence'); state.editing = null; rerenderAtLatest(); return true; }
    if (action === 'assign-work') {
      const agentKey = button.dataset.agent || state.agentModal?.agentKey || '';
      const agent = agentKey ? agentTemplate(agentKey) : null;
      const position = agent ? (state.data.positions || []).find((row) => row.id === agent.position_id) : null;
      closeAgent();
      state.tab = 'backlog';
      state.editing = { kind: 'backlog', row: { ...(agentKey ? { agent_key: agentKey } : {}), ...(position?.primary_department_id ? { department_id: position.primary_department_id } : {}) } };
      void rerender().then(() => revealEditor('backlog')).catch((error) => showToast(error.message || 'No se pudo abrir el encargo.', 'error'));
      return true;
    }
    if (action === 'close-agent') { closeAgent(); rerender(); return true; }
    if (action === 'global-section') {
      const section = button.dataset.section || 'constitution';
      state.globalSection = section;
      const root = button.closest('.wf-global-config');
      root?.querySelectorAll('[data-wf-action="global-section"]').forEach((item) => {
        const active = item.dataset.section === section;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      root?.querySelectorAll('[data-global-section]').forEach((item) => { item.hidden = item.dataset.globalSection !== section; });
      return true;
    }
    if (action === 'preview-global-agent') {
      const form = button.closest('.wf-global-config');
      const agentKey = form?.querySelector('[name="global_preview_agent"]')?.value;
      if (!agentKey) { showToast('Selecciona un agente para la vista previa.', 'error'); return true; }
      state.globalPreviewLoading = true; state.globalPreview = null;
      rerender();
      runtimeRequest(`/api/admin/agents/${encodeURIComponent(agentKey)}/effective-config`, { timeoutMs: 12000 })
        .then((result) => { state.globalPreview = result; })
        .catch((error) => showToast(error.message || 'No se pudo resolver la configuración efectiva.', 'error'))
        .finally(() => { state.globalPreviewLoading = false; rerender(); });
      return true;
    }
    if (action === 'restore-global-config') {
      const version = Number(button.dataset.version);
      if (!Number.isInteger(version) || version < 1) { showToast('La versión seleccionada no es válida.', 'error'); return true; }
      button.disabled = true;
      invoke('restore_global_config', { version })
        .then(() => { state.globalDirty = false; state.globalPreview = null; showToast(`Configuración restaurada como versión nueva desde la ${version}.`, 'success'); return reload(); })
        .then(rerender)
        .catch((error) => { button.disabled = false; showToast(error.message || 'No se pudo restaurar la versión.', 'error'); });
      return true;
    }
    if (action === 'agent-pane' && state.agentModal) {
      state.agentModal.pane = ['communication', 'profile', 'assign', 'configuration'].includes(button.dataset.pane) ? button.dataset.pane : 'communication';
      if (state.agentModal.pane === 'communication') rerenderAtLatest();
      else rerender();
      if (state.agentModal.pane === 'communication') void refreshAgentModal();
      return true;
    }
    if (action === 'agent-section' && state.agentModal) {
      const modal = button.closest('.wf-agent-modal');
      const section = button.dataset.section || 'identity';
      state.agentModal.section = section;
      modal?.querySelectorAll('[data-wf-action="agent-section"]').forEach((item) => {
        const active = item.dataset.section === section;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      modal?.querySelectorAll('[data-config-section]').forEach((item) => {
        item.hidden = item.dataset.configSection !== section;
      });
      return true;
    }
    if (action === 'save-position-permissions' && state.agentModal) {
      const modal = state.agentModal;
      const agent = agentTemplate(modal.agentKey);
      const position = (state.data.positions || []).find((row) => row.id === agent.position_id);
      const form = document.querySelector('.wf-agent-config');
      if (!position || !form) { showToast('No se encontró el puesto o su selector de capacidades.', 'error'); return true; }
      const permissions = preserveUnlisted(checkedValues(form, 'position_permission_choice'), position.authorized_permissions, [...TOOL_OPTIONS, ...APPROVAL_PERMISSION_OPTIONS]);
      const readMode = agent.specialization?.workforce_v3?.supabase_read?.mode || 'none';
      if (!permissions.includes('supabase.read') && readMode !== 'none') { showToast('Primero cambia el alcance de lectura del agente a “Sin acceso” y guarda la plantilla.', 'error'); return true; }
      const payload = {
        id: position.id, code: position.code, name: position.name, specialty: position.specialty,
        primary_department_id: position.primary_department_id,
        virtual_monthly_salary_mxn: position.virtual_monthly_salary_mxn,
        hourly_equivalent_mxn: position.hourly_equivalent_mxn,
        responsibility_level: position.responsibility_level,
        authorized_permissions: permissions, default_tools: position.default_tools || [],
        default_models: position.default_models || [], status: position.status,
      };
      button.disabled = true;
      invoke('save_position', payload)
        .then(() => reload())
        .then(() => showToast('Capacidades del puesto guardadas con auditoría.', 'success'))
        .catch((error) => showToast(error.message || 'No se pudieron guardar las capacidades del puesto.', 'error'))
        .finally(() => { button.disabled = false; });
      return true;
    }
    if (action === 'new-conversation' && state.agentModal) { state.agentModal.conversationId = ''; state.agentModal.newConversation = true; state.agentModal.conversation = null; state.agentModal.messages = []; state.agentModal.pending = []; state.agentModal.error = ''; rerender(); return true; }
    if (action === 'cancel-agent-settings' && state.agentModal) { state.agentModal.pane = 'communication'; rerender(); return true; }
    if (action === 'cancel-message' && state.agentModal) { runtimeRequest(`/api/agents/messages/${encodeURIComponent(button.dataset.messageId)}`, { method: 'DELETE' }).then(() => refreshAgentModal()).then(() => showToast('Mensaje cancelado antes de procesarse.', 'success')).catch((error) => showToast(error.message || 'No se pudo cancelar el mensaje.', 'error')); return true; }
    if (action === 'test-model' && state.agentModal) {
      const modal = state.agentModal;
      modal.testing = true;
      const testButton = button;
      testButton.disabled = true;
      testButton.textContent = 'Probando…';
      runtimeRequest('/api/agents/chat', { method: 'POST', body: { agent_key: modal.agentKey, test: true, message: 'Prueba segura: responde únicamente “conexión verificada”.' } })
        .then((result) => showToast(`Prueba real: ${result.provider} / ${result.model} · ${result.usage?.total_tokens ?? 'tokens sin datos'} · costo ${result.cost_mxn == null ? 'sin datos' : `${result.cost_mxn} MXN`}.`, 'success'))
        .catch((error) => showToast(error.message || 'Falló la prueba del modelo.', 'error'))
        .finally(() => {
          if (state.agentModal === modal) modal.testing = false;
          if (testButton.isConnected) { testButton.disabled = false; testButton.textContent = 'Probar configuración guardada'; }
        });
      return true;
    }
    if (action === 'tab' || action === 'subtab') { state.tab = button.dataset.wfTab || 'office'; state.subnavOpen = action === 'subtab'; closeAgent(); state.editing = null; if (['connections', 'tools'].includes(state.tab)) loadConnectionStatus().then(rerender); if (state.tab === 'sales') loadSalesHistory().then(rerender); rerender(); return true; }
    if (action === 'refresh-connections') { loadConnectionStatus().then(rerender); return true; }
    if (action === 'new') {
      const kind = button.dataset.wfKind;
      state.editing = { kind, row: {} };
      void rerender().then(() => revealEditor(kind)).catch((error) => showToast(error.message || 'No se pudo abrir el formulario.', 'error'));
      return true;
    }
    if (action === 'cancel-edit') { state.editing = null; rerender(); return true; }
    if (action === 'edit') {
      const kind = button.dataset.wfKind;
      const rows = state.data[{ department: 'departments', position: 'positions', agent: 'agents', workflow: 'workflows', backlog: 'backlog' }[kind]] || [];
      state.editing = { kind, row: rows.find((row) => String(row.id) === String(button.dataset.wfId)) || {} };
      void rerender().then(() => revealEditor(kind)).catch((error) => showToast(error.message || 'No se pudo abrir el formulario.', 'error'));
      return true;
    }
    if (action === 'remove-connection') {
      const provider = button.dataset.provider;
      runtimeRequest(`/api/connections/${provider}`, { method: 'DELETE' }).then(() => loadConnectionStatus()).then(() => { showToast(`${provider === 'gemini' ? 'Gemini' : provider === 'brave' ? 'Brave Search' : 'Supabase'} desconectado.`, 'success'); rerender(); }).catch((error) => showToast(error.message, 'error'));
      return true;
    }
    if (action === 'run-agent') {
      const agent = button.dataset.agent;
      state.runningAgent = agent;
      rerender();
      runtimeRequest(`/api/agents/${encodeURIComponent(agent)}/run`, { method: 'POST', body: {} })
        .then(({ run }) => { showToast(run?.status === 'completed' ? `${agent} terminó y guardó resultados en Supabase.` : `${agent}: ${run?.reason || run?.status || 'sin acción ejecutable'}`, run?.status === 'failed' ? 'error' : 'success'); return reload(); })
        .then(rerender)
        .catch((error) => showToast(error.message || 'No se pudo ejecutar el agente.', 'error'))
        .finally(() => { state.runningAgent = ''; rerender(); });
      return true;
    }
    if (action === 'cycle-decision') {
      invoke('decide_cycle', { id: button.dataset.wfId, decision: button.dataset.decision })
        .then(() => showToast(button.dataset.decision === 'approve' ? 'Plan aprobado; el ciclo sigue sin ejecutarse.' : 'Ciclo cancelado.', 'success'))
        .then(() => reload()).then(rerender).catch((error) => showToast(error.message || 'No se pudo actualizar el ciclo.', 'error'));
      return true;
    }
    if (action === 'run-cycle') {
      const id = button.dataset.wfId;
      state.runningAgent = `cycle:${id}`; rerender();
      runtimeRequest(`/api/cycles/${encodeURIComponent(id)}/run`, { method: 'POST', body: {} })
        .then(({ cycle }) => showToast(cycle?.status === 'pending_approval' ? 'Estrategia propuso un plan. Revísalo y apruébalo antes de continuar.' : cycle?.status === 'completed' ? 'Ciclo completado. Revisa el reporte y la evidencia; ingresos no se atribuyen automáticamente.' : `Ciclo ${cycle?.status || 'detenido'}: ${cycle?.error || 'revisa el registro.'}`, ['completed', 'pending_approval'].includes(cycle?.status) ? 'success' : 'error'))
        .then(() => reload()).then(rerender)
        .catch((error) => showToast(error.message || 'El ciclo no pudo ejecutarse.', 'error'))
        .finally(() => { state.runningAgent = ''; rerender(); });
      return true;
    }

    if (action === 'run-workflow') {
      const code = button.dataset.wfCode;
      state.runningAgent = `workflow:${code}`; rerender();
      runtimeRequest(`/api/workflows/${encodeURIComponent(code)}/run`, { method: 'POST', body: { input: {} } })
        .then(({ workflow }) => showToast(workflow?.status === 'pending_approval' ? 'Workflow preparado; requiere aprobación humana.' : workflow?.status === 'completed' ? 'Workflow completado y entregables persistidos.' : `Workflow ${workflow?.status || 'detenido'}: ${workflow?.error || 'revisa Actividad.'}`, ['completed', 'pending_approval', 'waiting_approval'].includes(workflow?.status) ? 'success' : 'error'))
        .then(() => reload())
        .catch((error) => showToast(error.message || 'No se pudo iniciar el workflow.', 'error'))
        .finally(() => { state.runningAgent = ''; rerender(); });
      return true;
    }
    if (action === 'download-cycle-report') {
      const cycle = (state.data.cycles || []).find((row) => row.id === button.dataset.wfId);
      if (!cycle?.report_markdown) { showToast('Este ciclo aún no tiene reporte.', 'error'); return true; }
      const blob = new Blob([cycle.report_markdown], { type: 'text/markdown;charset=utf-8' });
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = href; link.download = `ai-workforce-cycle-${cycle.id}.md`; link.click();
      URL.revokeObjectURL(href); return true;
    }
    if (action === 'strategy-mode') {
      invoke('set_strategy_mode', { mode: button.dataset.mode }).then(() => reload()).then(rerender).catch((error) => showToast(error.message || 'No se pudo guardar el modo.', 'error'));
      return true;
    }
    const job = action === 'queue' ? invoke('queue_backlog', { id: button.dataset.wfId }) : action === 'agent-status' ? invoke('set_agent_status', { id: button.dataset.wfId, status: button.dataset.wfStatus }) : action === 'decide' ? invoke('decide_approval', { id: button.dataset.wfId, status: button.dataset.wfStatus }) : null;
    if (job) job.then(() => { showToast('AI Workforce actualizado.', 'success'); return reload(); }).then(rerender).catch((error) => showToast(error.message || 'No se pudo completar la acción.', 'error'));
    return Boolean(job);
  }

  async function handleSubmit(form) {
    const type = form.dataset.workforceForm;
    const values = formValues(form);
    try {
      if (type === 'strategy-mode') {
        await invoke('set_strategy_mode', { mode: values.mode });
        showToast('Modo de Estrategia guardado y auditado.', 'success');
        await reload(); rerender(); return;
      }
      if (type === 'global-config') {
        const config = {
          constitution: values.constitution,
          organizational_context: { summary: values.organizational_summary, source_refs: listFromText(values.organizational_source_refs) },
          operational_policies: {
            guidance: values.operational_guidance,
            gemini_daily_request_limit: Number(values.gemini_daily_request_limit),
          },
          communication: {
            language: values.communication_language, formality: values.communication_formality,
            concision: values.communication_concision, report_format: values.communication_report_format,
            evidence_style: values.communication_evidence_style, uncertainty: values.communication_uncertainty,
            direction_interaction: values.communication_direction_interaction,
          },
          memory: {
            global_scope: values.memory_global_scope, department_scope: values.memory_department_scope,
            agent_scope: values.memory_agent_scope, retrieval_policy: values.memory_retrieval_policy,
            avoid_duplication: values.memory_avoid_duplication, learning_policy: values.memory_learning_policy,
          },
        };
        if (!String(config.constitution || '').trim()) throw new Error('La constitución global no puede quedar vacía.');
        if (!Number.isInteger(config.operational_policies.gemini_daily_request_limit) || config.operational_policies.gemini_daily_request_limit < 1 || config.operational_policies.gemini_daily_request_limit > 500) throw new Error('El límite diario global debe ser un número entero entre 1 y 500.');
        await invoke('save_global_config', { config, change_note: values.change_note || 'Edición desde Configuración global' });
        state.globalDirty = false; state.globalPreview = null;
        showToast('Configuración global guardada y versionada. Las nuevas ejecuciones heredarán esta versión.', 'success');
        await reload(); rerender(); return;
      }
      if (type === 'cycle-create') {
        const criteria = listFromText(values.acceptance_criteria).slice(0, 10);
        if (!criteria.length) throw new Error('Agrega al menos un criterio de aceptación.');
        await invoke('create_cycle', {
          objective: values.objective, plan: values.plan, acceptance_criteria: criteria,
          participating_departments: ['commercial-development', 'data'],
          participating_agents: ['strategy-commercial', 'commercial-intelligence', 'sales'],
          dependencies: [], budget_real_mxn: Number(values.budget_real_mxn), budget_work_hours: Number(values.budget_work_hours),
          max_iterations: 1, max_model_calls: 3, max_duration_seconds: 900,
        });
        showToast('Ciclo preparado para aprobación. Aún no se ejecuta.', 'success');
        await reload(); rerender(); return;
      }
      if (type === 'chat') {
        const message = String(values.message || '').trim();
        if (!message || state.chat.sending) return;
        const history = state.chat.messages.slice(-8).map(({ role, text }) => ({ role, text }));
        state.chat.messages.push({ role: 'user', text: message });
        state.chat.sending = true;
        rerenderAtLatest();
        try {
          const result = await runtimeRequest('/api/agents/chat', { method: 'POST', body: { agent_key: state.chat.agentKey, message, conversation_id: state.chat.conversationId || undefined, history } });
          state.chat.conversationId = result.conversation_id || state.chat.conversationId;
          if (result.queued) { state.chat.messages.push({ role: 'assistant', text: 'Guardé tu mensaje en el buzón. El runtime lo atenderá cuando el agente quede disponible.', agentName: 'Sistema' }); return; }
          state.chat.messages.push({ role: 'assistant', text: result.reply, agentName: state.chat.agentKey });
        } catch (error) {
          state.chat.messages.push({ role: 'assistant', text: error.message || 'No se pudo obtener respuesta del agente.', agentName: 'Sistema' });
          throw error;
        } finally { state.chat.sending = false; rerenderAtLatest(); }
        return;
      }
      if (type === 'agent-message') {
        const modal = state.agentModal;
        const message = String(values.message || '').trim();
        if (!modal || !message || modal.sending) return;
        const optimisticId = `local-${Date.now()}`;
        const sentAt = Date.now();
        modal.messages = [...(modal.messages || []), { id: optimisticId, sender: 'admin', text: message, status: 'processing', created_at: new Date().toISOString() }];
        modal.sending = true; modal.error = ''; rerenderAtLatest();
        try {
          const result = await runtimeRequest('/api/agents/chat', { method: 'POST', body: { agent_key: modal.agentKey, conversation_id: modal.conversationId || undefined, new_conversation: modal.newConversation, message } });
          modal.conversationId = result.conversation_id || modal.conversationId;
          modal.newConversation = false;
          if (result.queued) showToast('Mensaje guardado en el buzón; no se hizo una llamada al modelo.', 'success');
          else showToast(`Respondió ${result.provider || 'Gemini'} · ${result.model || 'modelo'} · ${result.usage?.total_tokens ?? 'tokens sin datos'} · costo ${result.cost_mxn == null ? 'sin datos' : `${result.cost_mxn} MXN`}.`, 'success');
          await refreshAgentModal(modal.conversationId);
        } catch (error) {
          const messageError = error.message || 'No se pudo enviar el mensaje.';
          let persistedConversationId = error.responseData?.conversation_id || '';
          if (!persistedConversationId) {
            try {
              const listing = await runtimeRequest(`/api/agents/${encodeURIComponent(modal.agentKey)}/conversations`);
              const persisted = (listing.conversations || []).find((item) => item.last_message?.sender === 'admin' && item.last_message?.text === message && Date.parse(item.last_message?.created_at || '') >= sentAt - 30_000);
              persistedConversationId = persisted?.id || '';
            } catch {}
          }
          if (persistedConversationId) {
            modal.conversationId = persistedConversationId;
            modal.newConversation = false;
            await refreshAgentModal(persistedConversationId);
          } else {
            modal.messages = (modal.messages || []).map((item) => item.id === optimisticId ? { ...item, status: 'failed', error: messageError } : item);
          }
          if (state.agentModal === modal) modal.error = messageError;
          showToast(messageError, 'error');
        }
        finally { if (state.agentModal === modal) { modal.sending = false; rerenderAtLatest(); } }
        return;
      }
      if (type === 'agent-config') {
        const modal = state.agentModal;
        if (!modal) return;
        const agent = agentTemplate(modal.agentKey);
        const prior = agent.specialization?.workforce_v3 || {};
        const lines = (value) => listFromText(value);
        const costs = {};
        for (const { id, name } of GEMINI_CHAT_MODELS) {
          const rawRate = String(form.elements.namedItem(`routing_rate_${id}`)?.value ?? '').trim();
          if (!rawRate) continue;
          const rate = Number(rawRate);
          if (!Number.isFinite(rate) || rate < 0) throw new Error(`La tarifa de ${name} debe ser un número igual o mayor que cero.`);
          costs[id] = rate;
        }
        const tools = preserveUnlisted(checkedValues(form, 'agent_tool_choice'), agent.tools, TOOL_OPTIONS);
        const productCatalogs = checkedValues(form, 'product_catalog_choice');
        if (productCatalogs.length && !tools.includes('product.catalog.read')) throw new Error('Activa “Catálogo de productos y servicios” en las herramientas del agente para guardar este alcance.');
        const readMode = values.supabase_read_mode || 'none';
        if (readMode !== 'none' && !tools.includes('supabase.read')) throw new Error('Activa “Consultar datos empresariales” en las herramientas del agente para guardar este alcance.');
        const executionCost = Number(values.execution_max_real_cost_mxn);
        const executionCalls = Number(values.execution_max_model_calls);
        const executionHours = Number(values.execution_max_work_hours);
        if (!Number.isFinite(executionCost) || executionCost < 0) throw new Error('El costo máximo por ejecución debe ser cero o mayor.');
        if (!Number.isInteger(executionCalls) || executionCalls < 1 || executionCalls > 16) throw new Error('Las llamadas máximas por ejecución deben estar entre 1 y 16.');
        if (!Number.isFinite(executionHours) || executionHours < 0 || executionHours > 1000) throw new Error('Las horas virtuales deben estar entre 0 y 1000.');
        const maxCost = values.routing_max_cost_mxn === '' ? null : Number(values.routing_max_cost_mxn);
        const specialization = {
          ...(agent.specialization || {}),
          workforce_v3: {
            profile: {
              area: values.profile_area, specialty: values.profile_specialty, job_description: values.profile_job_description,
              mission: values.profile_mission, supervisor: values.profile_supervisor, context: values.profile_context,
              knowledge_policy: values.profile_knowledge_policy, responsibilities: lines(values.profile_responsibilities),
              allowed_tasks: lines(values.profile_allowed_tasks), restrictions: lines(values.profile_restrictions), collaborators: lines(values.profile_collaborators),
              shared_knowledge: lines(values.profile_shared_knowledge), exclusive_knowledge: lines(values.profile_exclusive_knowledge),
            },
            routing: {
              strategy: values.routing_strategy, primary_model: values.routing_primary_model, complexity_model: values.routing_complexity_model,
              fallback_models: preserveUnlisted(checkedValues(form, 'routing_fallback_model_choice'), prior.routing?.fallback_models, GEMINI_CHAT_MODELS.map(({ id, name }) => ({ id, name }))), max_calls: Number(values.routing_max_calls),
              max_output_tokens: Number(values.routing_max_output_tokens), timeout_ms: Number(values.routing_timeout_ms),
              max_cost_mxn: maxCost, estimated_cost_mxn_per_million: costs,
            },
            lore: {
              enabled: form.elements.namedItem('lore_enabled')?.checked === true, story: values.lore_story,
              personality: values.lore_personality, likes: values.lore_likes, hobbies: values.lore_hobbies,
              communication_style: values.lore_communication_style, humor: values.lore_humor,
              relationships: values.lore_relationships, avatar_preferences: values.lore_avatar_preferences,
            },
            supabase_read: {
              mode: readMode, resources: lines(values.supabase_read_resources), max_rows: Number(values.supabase_read_max_rows || 12),
            },
            product_catalog_read: { enabled: productCatalogs.length > 0, catalogs: productCatalogs },
          },
        };
        const payload = {
          id: agent.id, agent_key: agent.agent_key, display_name: values.display_name, position_id: values.position_id,
          provider: values.provider, model: values.routing_primary_model, instructions: values.instructions,
          tools, objectives: lines(values.objectives), success_criteria: lines(values.success_criteria),
          execution_limits: { ...(agent.execution_limits || {}), max_real_cost_mxn: executionCost, max_model_calls: executionCalls, max_work_hours: executionHours }, escalation_conditions: agent.escalation_conditions || [],
          specialization, status: agent.status || 'inactive', change_note: 'Edición profesional desde el modal de agente',
        };
        await invoke('save_agent', payload);
        modal.pane = 'communication';
        showToast('Configuración guardada con versión y auditoría.', 'success');
        await reload();
        await refreshAgentModal(modal.conversationId);
        return;
      }
      if (type === 'sales-run') {
        state.salesLoading = true;
        state.salesError = '';
        rerender();
        try {
          await runtimeRequest('/api/sales/analyze', { method: 'POST', body: {} });
          await loadSalesHistory();
          showToast('Análisis comercial completado y guardado.', 'success');
          rerender();
        } catch (error) {
          state.salesError = error.message || 'No se pudo ejecutar el análisis.';
          rerender();
          throw error;
        } finally { state.salesLoading = false; }
        return;
      }
      if (type === 'connection') {
        const provider = form.dataset.provider;
        const secretInput = form.elements.namedItem('api_key');
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'Validando…';
        try {
          await runtimeRequest(`/api/connections/${provider}`, { method: 'PUT', apiKey: values.api_key });
          secretInput.value = '';
          await loadConnectionStatus();
          showToast('Conexión verificada y guardada en el runtime.', 'success');
          rerender();
        } finally { secretInput.value = ''; button.disabled = false; button.textContent = 'Validar y guardar'; }
        return;
      }
      const base = { id: values.id || undefined };
      let action = `save_${type}`;
      let payload = { ...base };
      if (type === 'department') payload = { ...payload, ...values, objectives: listFromText(values.objectives), kpis: listFromText(values.kpis) };
      if (type === 'position') {
        const prior = state.editing?.row || {};
        const permissions = preserveUnlisted(checkedValues(form, 'position_permission_choice'), prior.authorized_permissions, [...TOOL_OPTIONS, ...APPROVAL_PERMISSION_OPTIONS]);
        const defaultTools = preserveUnlisted(checkedValues(form, 'position_default_tool_choice'), prior.default_tools, TOOL_OPTIONS);
        const defaultModels = preserveUnlisted(checkedValues(form, 'position_default_model_choice'), prior.default_models, GEMINI_CHAT_MODELS);
        payload = { ...payload, ...values, authorized_permissions: permissions, default_tools: defaultTools, default_models: defaultModels };
      }
      if (type === 'agent') {
        const agentKey = String(values.agent_key || '').trim();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(agentKey) || agentKey.length > 100) {
          throw new Error('Escribe un identificador técnico único en minúsculas, con letras, números y guiones; por ejemplo: analista-datos.');
        }
        if (state.editing?.row?.agent_key && state.editing.row.agent_key !== agentKey) {
          throw new Error('El identificador técnico no se puede cambiar después de crear la plantilla.');
        }
        const specialization = parseJson(values.specialization, {});
        if (!specialization || typeof specialization !== 'object' || Array.isArray(specialization)) throw new Error('Especialización debe ser un objeto JSON.');
        const priorV3 = specialization.workforce_v3 && typeof specialization.workforce_v3 === 'object' ? specialization.workforce_v3 : {};
        specialization.workforce_v3 = { ...priorV3, supabase_read: { mode: values.supabase_read_mode || 'none', resources: listFromText(values.supabase_read_resources), max_rows: Number(values.supabase_read_max_rows || 50) } };
        const tools = preserveUnlisted(checkedValues(form, 'agent_tool_choice'), state.editing?.row?.tools, TOOL_OPTIONS);
        const productCatalogs = checkedValues(form, 'product_catalog_choice');
        if (productCatalogs.length && !tools.includes('product.catalog.read')) throw new Error('Activa “Catálogo de productos y servicios” en Herramientas de este agente para guardar este alcance.');
        specialization.workforce_v3.product_catalog_read = { enabled: productCatalogs.length > 0, catalogs: productCatalogs };
        const readMode = values.supabase_read_mode || 'none';
        if (readMode !== 'none' && !tools.includes('supabase.read')) throw new Error('Activa “Consultar datos empresariales” en Herramientas de este agente para guardar un alcance de lectura.');
        const priorLimits = state.editing?.row?.execution_limits || {};
        const executionLimits = { ...priorLimits, max_real_cost_mxn: Number(values.execution_max_real_cost_mxn), max_model_calls: Number(values.execution_max_model_calls), max_work_hours: Number(values.execution_max_work_hours) };
        payload = { ...payload, ...values, agent_key: agentKey, tools, objectives: listFromText(values.objectives), success_criteria: listFromText(values.success_criteria), execution_limits: executionLimits, escalation_conditions: listFromText(values.escalation_conditions), specialization };
      }
      if (type === 'workflow') payload = { ...payload, ...values, trigger_config: {}, steps: parseJson(values.steps, []), dependencies: listFromText(values.dependencies), participating_agents: listFromText(values.participating_agents), approval_policy: parseJson(values.approval_policy, {}), expected_results: listFromText(values.expected_results) };
      if (type === 'backlog') payload = { ...payload, ...values, dependencies: listFromText(values.dependencies), acceptance_criteria: listFromText(values.acceptance_criteria) };
      await invoke(action, payload);
      state.editing = null;
      showToast('Configuración guardada y versionada.', 'success');
      await reload();
      rerender();
    } catch (error) { showToast(error.message || 'No se pudo guardar la configuración.', 'error'); }
  }

  function handleChange(event) {
    const target = event.target;
    if (target.closest?.('[data-workforce-form="global-config"]')) {
      state.globalDirty = true;
      const form = target.closest('[data-workforce-form="global-config"]');
      const marker = form?.querySelector('[data-global-dirty]');
      const label = form?.querySelector('[data-global-dirty-label]');
      if (marker) marker.textContent = 'Cambios sin guardar';
      if (label) label.textContent = 'Hay cambios pendientes';
      return true;
    }
    if (target.matches('[data-wf-action="tab-select"]')) {
      state.tab = target.value || 'office';
      closeAgent();
      state.editing = null;
      if (['connections', 'tools'].includes(state.tab)) loadConnectionStatus().then(rerender);
      if (state.tab === 'sales') loadSalesHistory().then(rerender);
      rerender();
      return true;
    }
    if (target.matches('[data-wf-chat-agent]')) {
      state.chat.agentKey = target.value;
      state.chat.messages = [];
      rerender();
      return true;
    }
    if (target.matches('[data-wf-conversation]') && state.agentModal) {
      state.agentModal.conversationId = target.value || '';
      state.agentModal.messages = [];
      void refreshAgentModal(target.value || '', true);
      return true;
    }
    return false;
  }
  function handleKeydown(event) {
    if (event.key !== 'Escape' || !state.editing) return false;
    event.preventDefault();
    state.editing = null;
    rerender();
    return true;
  }
  return { render, handleClick, handleSubmit, handleChange, handleKeydown };
}
