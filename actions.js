/**
 * Gestión del routing de la API: despacho de acciones GET y POST.
 * Utiliza un mapa de rutas para evitar bloques if/else encadenados.
 * main.js solo expende los puntos de entrada doGet / doPost.
 */

function jsonOk(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonError(message, extra) {
  if (extra === void 0) { extra = {}; }
  return jsonOk({ ok: false, error: message, ...extra });
}

function apiEnvironmentLortu_(request) {
  var legacyProbaActions = [
    'listBudgetsTest',
    'getBudgetTest',
    'submitBudgetTest',
    'submitInvoiceTest',
    'submitContractTest'
  ];
  if (legacyProbaActions.includes(request.action) ||
      (request.action === 'health' && request.environment === undefined)) {
    return 'PROBA';
  }
  if (request.environment === 'PROBA' || request.environment === 'LAN') {
    return request.environment;
  }
  throw new Error('Unsupported or missing environment.');
}

function parseRequestBody(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') {
    return jsonError('Request body is required.');
  }
  try {
    return JSON.parse(e.postData.contents);
  } catch {
    return jsonError('Request body must be valid JSON.');
  }
}

function authenticate(request) {
  try {
    return firebaseUserEmailLortu_(request.idToken);
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'Authentication failed.');
  }
}

function resolveEnvironment(request) {
  try {
    return apiEnvironmentLortu_(request);
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'A valid environment is required.');
  }
}

function isErrorResponse(value) {
  return value && typeof value.getContent === 'function';
}

function handleGet(e) {
  if (e.parameter.api === 'health') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, service: 'igor' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  if (e.parameter.api === 'config') {
    return ContentService
      .createTextOutput(JSON.stringify(datuOrokorrakLortu_(e.parameter.environment)))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ekintza = e.parameter.action;
  if (!ekintza) {
    return ContentService
      .createTextOutput('La interfaz de Apps Script está desactivada; utiliza la PWA de EZTitan.')
      .setMimeType(ContentService.MimeType.TEXT);
  }

  return ContentService.createTextOutput('Acción desconocida')
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleHealth(request, environment, email) {
  return jsonOk({
    ok: true,
    service: 'apps-script',
    method: 'POST',
    environment,
    authenticated: true,
    email
  });
}

function handleListBudgets(request, environment) {
  var targetEnvironment = request.action === 'listBudgetsTest' ? 'PROBA' : environment;
  try {
    return jsonOk({
      ok: true,
      data: aurrekontuakInguruneanLortu_(targetEnvironment)
    });
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'Could not list budgets.');
  }
}

function handleGetBudget(request, environment) {
  if (!request.data || typeof request.data !== 'object' ||
      Array.isArray(request.data) ||
      typeof request.data.id !== 'string' ||
      !request.data.id.trim()) {
    return jsonError('A budget id is required.');
  }

  var targetEnvironment = request.action === 'getBudgetTest' ? 'PROBA' : environment;
  try {
    return jsonOk({
      ok: true,
      data: aurrekontuDatuakInguruneanLortu_(request.data.id, targetEnvironment)
    });
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'Could not load the budget.');
  }
}

function handleDeleteDocument(request) {
  if (!request.data || typeof request.data.id !== 'string' || !request.data.id.trim()) {
    return jsonError('A document id is required.');
  }
  try {
    deleteDokumentua(request.data.id);
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'Could not delete document.');
  }
}

function handleSubmitDocument(request, environment) {
  var documentType;
  switch (request.action) {
    case 'submitBudget':
    case 'submitBudgetTest':
      documentType = 'aurrekontua';
      break;
    case 'submitInvoice':
    case 'submitInvoiceTest':
      documentType = 'faktura';
      break;
    case 'submitContract':
    case 'submitContractTest':
      documentType = 'kontratua';
      break;
    default:
      return jsonError('Unknown API action.');
  }

  var targetEnvironment = request.action.endsWith('Test') ? 'PROBA' : environment;
  if (!request.data || typeof request.data !== 'object' || Array.isArray(request.data)) {
    return jsonError('Document data must be a JSON object.');
  }

  try {
    return jsonOk({
      ok: true,
      data: submitDokumentuaIngurunean_(request.data, documentType, targetEnvironment)
    });
  } catch (error) {
    return jsonError(error && error.message ? error.message : 'Document creation failed.');
  }
}

var POST_ROUTES = {
  health: handleHealth,
  listBudgets: handleListBudgets,
  listBudgetsTest: handleListBudgets,
  getBudget: handleGetBudget,
  getBudgetTest: handleGetBudget,
  deleteDocument: handleDeleteDocument,
  submitBudget: handleSubmitDocument,
  submitBudgetTest: handleSubmitDocument,
  submitInvoice: handleSubmitDocument,
  submitInvoiceTest: handleSubmitDocument,
  submitContract: handleSubmitDocument,
  submitContractTest: handleSubmitDocument
};

function handlePost(e) {
  var request = parseRequestBody(e);
  if (isErrorResponse(request)) return request;

  var email = authenticate(request);
  if (isErrorResponse(email)) return email;

  var environment = resolveEnvironment(request);
  if (isErrorResponse(environment)) return environment;

  var handler = POST_ROUTES[request.action];
  if (!handler) return jsonError('Unknown API action.');

  return handler(request, environment, email);
}