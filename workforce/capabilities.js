export const TOOL_OPTIONS = [
  { id: 'gemini.generate', name: 'Responder con Gemini', description: 'Generar respuestas con el modelo asignado.', status: 'integrated' },
  { id: 'crm.read', name: 'Consultar clientes y oportunidades', description: 'Leer información comercial del CRM.', status: 'integrated' },
  { id: 'supabase.read', name: 'Consultar datos empresariales', description: 'Leer tablas y vistas empresariales permitidas.', status: 'integrated' },
  { id: 'analytics.read', name: 'Consultar métricas', description: 'Leer indicadores disponibles para análisis.', status: 'integrated' },
  { id: 'agent_browser.search', name: 'Agent Browser: búsqueda y lectura pública', description: 'Busca y lee páginas públicas. No inicia sesión, envía formularios ni contacta personas.', status: 'integrated' },
  { id: 'public.search', name: 'Prospección B2B con Brave Search', description: 'Búsqueda pública del flujo B2B existente; es independiente de Agent Browser.', status: 'integrated' },
  { id: 'product.catalog.read', name: 'Catálogo de productos, eventos y boletos', description: 'Lectura acotada de servicios, productos publicados, eventos públicos y disponibilidad de boletos sin PII, QR ni folios; requiere alcance específico del agente.', status: 'prepared' },
  { id: 'docs.read', name: 'Documentación interna', description: 'Lee documentos y PDF dentro de docs/ con límites de ruta y tamaño.', status: 'prepared' },
  { id: 'repository.read', name: 'Repositorio de Hidden Room · lectura', description: 'Lista y lee archivos de texto versionados, sin secretos ni dependencias.', status: 'prepared' },
  { id: 'repository.branch.write', name: 'Repositorio · propuesta en rama aislada', description: 'Prepara cambios revisables en una rama y worktree; no hace commit, push ni despliegue.', status: 'prepared' },
  { id: 'repository.local.test', name: 'Pruebas y compilación local aislada', description: 'Ejecuta test, check o build dentro del worktree del desarrollador; no instala dependencias ni usa red.', status: 'prepared' },
  { id: 'browser.qa', name: 'Playwright · QA web (bloqueado)', description: 'No asignable: Chrome aún no inicia con el sandbox seguro de Chromium.', status: 'blocked', assignable: false },
  { id: 'crm.write', name: 'Proponer cambios en el CRM', description: 'Permiso de escritura, sujeto a los controles de aprobación vigentes.', status: 'integrated' },
  { id: 'approval.request', name: 'Solicitar aprobación humana', description: 'Enviar una acción interna a revisión de Dirección.', status: 'integrated' },
];

export const PRODUCT_CATALOG_OPTIONS = [
  { id: 'services', name: 'Servicios activos', description: 'Catálogo de servicios con columnas públicas permitidas.' },
  { id: 'store_products', name: 'Productos publicados', description: 'Productos activos publicados; excluye datos de revisión.' },
  { id: 'events', name: 'Eventos públicos', description: 'Eventos visibles públicamente; excluye notas internas y datos administrativos.' },
  { id: 'event_tickets', name: 'Disponibilidad de boletos', description: 'Tipo, precio y estado de boletos; excluye PII, folios, QR y órdenes.' },
];

export const APPROVAL_PERMISSION_OPTIONS = [
  { id: 'send_external_message', name: 'Enviar mensajes externos', description: 'Requiere autorización humana antes del envío.' },
  { id: 'publish_content', name: 'Publicar contenido', description: 'Requiere autorización humana antes de publicar.' },
  { id: 'purchase_or_contract', name: 'Compras o contratos', description: 'Compromisos económicos o contractuales.' },
  { id: 'change_price', name: 'Cambiar precios', description: 'Cambios comerciales sensibles.' },
  { id: 'delete_data', name: 'Eliminar datos', description: 'Operación destructiva con aprobación.' },
  { id: 'change_permissions', name: 'Cambiar permisos', description: 'Cambios de acceso sujetos a Dirección.' },
];

export function preserveUnlisted(selected, existing, knownOptions) {
  const known = new Set(knownOptions.map((option) => option.id));
  const locked = new Set(knownOptions.filter((option) => option.assignable === false).map((option) => option.id));
  const selectedSet = new Set(selected.map(String));
  const legacy = (Array.isArray(existing) ? existing : []).filter((value) => !known.has(String(value)) || (locked.has(String(value)) && selectedSet.has(String(value))));
  return [...new Set([...selected, ...legacy])];
}

export function checkedValues(form, name) {
  return [...(form?.querySelectorAll(`input[name="${name}"]:checked`) || [])].map((input) => input.value);
}
