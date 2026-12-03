const APP_ENVIRONMENT = window.EZTITAN_CONFIG.environment;
if (APP_ENVIRONMENT !== 'PROBA' && APP_ENVIRONMENT !== 'LAN') {
  throw new Error('La configuración de EZTitan contiene un entorno no válido.');
}
const IS_PROBA_ENVIRONMENT = APP_ENVIRONMENT === 'PROBA';

const sectionIds = [
  'mainMenu',
  'formPresupuesto',
  'submenuFactura',
  'formFaktura',
  'formContrato'
];

const menuButton = document.getElementById('btnMenu');
const budgetForm = document.getElementById('aurrekontuaForm');
const budgetSubmitButton = document.getElementById('aurrekontua-btnSubmit');
const budgetStatus = document.getElementById('aurrekontua-api-status');
const invoiceForm = document.getElementById('fakturaForm');
const invoiceSubmitButton = document.getElementById('faktura-btnSubmit');
const invoiceStatus = document.getElementById('faktura-api-status');
const contractForm = document.getElementById('kontratuaForm');
const contractSubmitButton = document.getElementById('kontratua-btnSubmit');
const contractStatus = document.getElementById('kontratua-api-status');
const budgetSelectorButton = document.getElementById('btnDesdePresupuesto');
const budgetSelectorModal = document.getElementById('modalSeleccionPresupuesto');
const budgetSelectorSpinner = document.getElementById('spinnerSeleccionPresupuesto');
const budgetSelectorList = document.getElementById('listaPresupuestos');
const authScreen = document.getElementById('authScreen');
const authApp = document.getElementById('authApp');
const authStatus = document.getElementById('authStatus');
const environmentBadge = document.getElementById('environmentBadge');
const authUserEmail = document.getElementById('authUserEmail');
const googleSignInButton = document.getElementById('googleSignInButton');
const googleSignOutButton = document.getElementById('googleSignOutButton');
environmentBadge.textContent = IS_PROBA_ENVIRONMENT ? 'PROBA · PRUEBAS' : 'LAN · PRODUCCIÓN';
environmentBadge.classList.toggle('environment-badge--production', !IS_PROBA_ENVIRONMENT);
let budgetCache = null;
let currentFirebaseUser = null;
let firebaseAuth = null;
let googleProvider = null;
let firebaseSignIn = null;
let firebaseSignOut = null;
let authNotice = '';
const budgetTitleOptions = {
  duration: false,
  equipment: false,
  windSection: false
};
let documentApiReady = false;

function showSection(sectionId) {
  for (const id of sectionIds) {
    document.getElementById(id).classList.toggle('hidden', id !== sectionId);
  }

  menuButton.classList.toggle('hidden', sectionId === 'mainMenu');
}

document.getElementById('btnPresupuesto').addEventListener('click', () => {
  showSection('formPresupuesto');
});
document.getElementById('btnFactura').addEventListener('click', () => {
  showSection('submenuFactura');
});
document.getElementById('btnContrato').addEventListener('click', () => {
  showSection('formContrato');
});
document.getElementById('btnDesdeCero').addEventListener('click', () => {
  resetInvoiceForm();
  showSection('formFaktura');
});
budgetSelectorButton.addEventListener('click', () => {
  resetInvoiceForm();
  openBudgetSelector();
});
document.getElementById('cancelarSeleccionPresupuesto').addEventListener('click', () => {
  budgetSelectorModal.classList.add('hidden');
});
menuButton.addEventListener('click', () => {
  showSection('mainMenu');
});

googleSignInButton.addEventListener('click', async () => {
  authNotice = '';
  googleSignInButton.disabled = true;
  authStatus.textContent = 'Conectando con Google…';
  try {
    await firebaseSignIn(firebaseAuth, googleProvider);
  } catch (error) {
    authStatus.textContent = `No se pudo iniciar sesión: ${error.message}`;
    googleSignInButton.disabled = false;
  }
});

googleSignOutButton.addEventListener('click', async () => {
  if (!firebaseAuth || !firebaseSignOut) return;
  try {
    await firebaseSignOut(firebaseAuth);
  } catch (error) {
    authStatus.textContent = `No se pudo cerrar la sesión: ${error.message}`;
  }
});

budgetForm.addEventListener('submit', event => {
  event.preventDefault();
  submitBudget();
});

invoiceForm.addEventListener('submit', event => {
  event.preventDefault();
  submitInvoice();
});

contractForm.addEventListener('submit', event => {
  event.preventDefault();
  submitContract();
});

document.getElementById('kontratua-btnAddPase').addEventListener('click', event => {
  event.currentTarget.disabled = true;
  document.getElementById('kontratua-pase2').classList.remove('hidden');
});

document.getElementById('kontratua-btnRemovePase').addEventListener('click', () => {
  document.getElementById('kontratua-btnAddPase').disabled = false;
  document.getElementById('kontratua-pase2').classList.add('hidden');
  document.getElementById('kontratua-inicioPase2').value = '';
  document.getElementById('kontratua-finPase2').value = '';
});

function bindTitleToggle(buttonId, optionName) {
  const button = document.getElementById(buttonId);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    budgetTitleOptions[optionName] = !budgetTitleOptions[optionName];
    button.classList.toggle('active', budgetTitleOptions[optionName]);
    button.setAttribute('aria-pressed', String(budgetTitleOptions[optionName]));
  });
}

bindTitleToggle('aurrekontua-btnIncluirIraupena', 'duration');
bindTitleToggle('aurrekontua-btnIncluirEkipoa', 'equipment');
bindTitleToggle('aurrekontua-btnIncluirHaizeak', 'windSection');

const windSectionCheckbox = document.getElementById('aurrekontua-haizeak');
const windTitleButton = document.getElementById('aurrekontua-btnIncluirHaizeak');
function updateWindTitleButton() {
  windTitleButton.disabled = !windSectionCheckbox.checked;
  if (!windSectionCheckbox.checked) {
    budgetTitleOptions.windSection = false;
    windTitleButton.classList.remove('active');
    windTitleButton.setAttribute('aria-pressed', 'false');
  }
}
updateWindTitleButton();
windSectionCheckbox.addEventListener('change', updateWindTitleButton);

const pdfModal = document.getElementById('pdfModal');
const pdfFrame = document.getElementById('pdfIframe');
document.getElementById('pdfClose').addEventListener('click', () => {
  pdfModal.classList.add('hidden');
  pdfFrame.src = '';
});

function showPdf(url) {
  pdfFrame.src = url;
  pdfModal.classList.remove('hidden');
}

function radioValue(groupName) {
  const selected = document.querySelector(`input[name="${groupName}"]:checked`);
  return selected ? selected.value : '';
}

function renderRadioOptions(container, values, groupName, suffix = '', labels = {}) {
  container.replaceChildren();

  values.forEach((value, index) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'radio-option secondary-text';

    const id = `${groupName}_${index}`;
    const input = document.createElement('input');
    input.type = 'radio';
    input.id = id;
    input.name = groupName;
    input.value = value;
    input.required = index === 0;

    const label = document.createElement('label');
    label.className = 'radio-option-inner';
    label.htmlFor = id;
    label.textContent = `${labels[value] || value}${suffix}`;

    wrapper.append(input, label);
    container.appendChild(wrapper);
  });
}

function formatDateForAppsScript(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function prepareDocumentData(form, documentType, titleOptions = {}) {
  const prefix = `${documentType}-`;
  const fields = Object.fromEntries(new FormData(form));
  const data = {};

  Object.entries(fields).forEach(([key, value]) => {
    const normalizedKey = key.startsWith(prefix) ? key.slice(prefix.length) : key;
    data[normalizedKey] = value;
  });

  return {
    ...data,
    dataInicio: formatDateForAppsScript(data.dataInicio),
    dataFin: formatDateForAppsScript(data.dataFin),
    iraupena: radioValue(`${documentType}-iraupena`),
    ekipoa: radioValue(`${documentType}-ekipoa`),
    incluirIraupena: titleOptions.duration === true,
    incluirEkipoa: titleOptions.equipment === true,
    incluirHaizeak: titleOptions.windSection === true,
    word: data.mantenerWord === 'on'
  };
}

async function postToAppsScript(payload) {
  if (!currentFirebaseUser) {
    throw new Error('Inicia sesión con una cuenta Google autorizada.');
  }
  const idToken = await currentFirebaseUser.getIdToken();
  const response = await fetch(window.EZTITAN_CONFIG.appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ ...payload, environment: APP_ENVIRONMENT, idToken })
  });
  if (!response.ok) {
    throw new Error(`Apps Script devolvió HTTP ${response.status}`);
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error('Apps Script no devolvió JSON; revisa que la implementación esté actualizada.');
  }
  if (!result || result.ok !== true) {
    throw new Error(result && result.error ? result.error : 'La operación no se completó.');
  }
  return result;
}

function addDocument(documentType, file) {
  if (!file ||
      typeof file.id !== 'string' ||
      typeof file.name !== 'string' ||
      typeof file.viewUrl !== 'string' ||
      typeof file.downloadUrl !== 'string') {
    throw new Error('Apps Script devolvió datos de documento incompletos.');
  }

  const list = document.getElementById(`${documentType}List`);
  const items = document.getElementById(`${documentType}Items`);
  const classPrefix = {
    aurrekontua: 'presupuesto',
    faktura: 'faktura',
    kontratua: 'kontratua'
  }[documentType];
  const row = document.createElement('div');
  row.className = `${classPrefix}-item`;

  const name = document.createElement('span');
  name.className = `${classPrefix}-name`;
  name.textContent = file.name;

  const actions = document.createElement('div');
  actions.className = `${classPrefix}-actions`;

  const viewButton = document.createElement('button');
  viewButton.type = 'button';
  viewButton.className = 'pdf-action-button';
  viewButton.dataset.action = 'view';
  viewButton.textContent = 'Ikusi';
  viewButton.addEventListener('click', () => showPdf(file.viewUrl));

  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'pdf-action-button';
  downloadButton.dataset.action = 'download';
  downloadButton.textContent = 'Deskargatu';
  downloadButton.addEventListener('click', () => {
    window.open(file.downloadUrl, '_blank', 'noopener');
  });

  actions.append(viewButton, downloadButton);
  row.append(name, actions);
  items.prepend(row);
  list.classList.remove('hidden');
}

async function submitDocument({
  action,
  documentType,
  form,
  submitButton,
  status,
  pendingMessage,
  successMessage,
  errorPrefix,
  validate,
  prepareData,
  titleOptions = {},
  onSuccess
}) {
  if (submitButton.disabled) return;
  if (validate && !validate()) {
    form.reportValidity();
    return;
  }
  if (!form.reportValidity()) return;

  submitButton.disabled = true;
  status.textContent = pendingMessage;
  try {
    const result = await postToAppsScript({
      action,
      data: prepareData
        ? prepareData(form)
        : prepareDocumentData(form, documentType, titleOptions)
    });
    addDocument(documentType, result.data);
    if (onSuccess) onSuccess();
    status.textContent = successMessage;
    showPdf(result.data.viewUrl);
  } catch (error) {
    status.textContent = `${errorPrefix}: ${error.message}`;
  } finally {
    submitButton.disabled = !documentApiReady;
  }
}

function submitBudget() {
  return submitDocument({
    action: 'submitBudget',
    documentType: 'aurrekontua',
    form: budgetForm,
    submitButton: budgetSubmitButton,
    status: budgetStatus,
    pendingMessage: IS_PROBA_ENVIRONMENT
      ? 'Generando presupuesto de prueba…'
      : 'Generando presupuesto…',
    successMessage: '¡Presupuesto creado!',
    errorPrefix: 'No se pudo crear el presupuesto',
    titleOptions: budgetTitleOptions,
    onSuccess: () => {
      budgetCache = null;
    }
  });
}

function submitInvoice() {
  return submitDocument({
    action: 'submitInvoice',
    documentType: 'faktura',
    form: invoiceForm,
    submitButton: invoiceSubmitButton,
    status: invoiceStatus,
    pendingMessage: IS_PROBA_ENVIRONMENT
      ? 'Generando factura de prueba…'
      : 'Generando factura…',
    successMessage: IS_PROBA_ENVIRONMENT
      ? '¡Factura de prueba creada!'
      : '¡Factura creada!',
    errorPrefix: 'No se pudo crear la factura',
    onSuccess: resetInvoiceForm
  });
}

function submitContract() {
  return submitDocument({
    action: 'submitContract',
    documentType: 'kontratua',
    form: contractForm,
    submitButton: contractSubmitButton,
    status: contractStatus,
    pendingMessage: IS_PROBA_ENVIRONMENT
      ? 'Generando contrato de prueba…'
      : 'Generando contrato…',
    successMessage: IS_PROBA_ENVIRONMENT
      ? '¡Contrato de prueba creado!'
      : '¡Contrato creado!',
    errorPrefix: 'No se pudo crear el contrato',
    validate: validateContractForm,
    prepareData: prepareContractData
  });
}

function prepareContractData(form) {
  const data = prepareDocumentData(form, 'kontratua');
  return {
    ...data,
    ordutegia: [
      [data.inicioPase1, data.finPase1],
      [data.inicioPase2, data.finPase2]
    ]
  };
}

function validateContractForm() {
  const validSchedule = validateContractSchedule();
  const validFields = contractForm.checkValidity();
  return validSchedule && validFields;
}

function validateContractSchedule() {
  const firstStart = document.getElementById('kontratua-inicioPase1');
  const firstEnd = document.getElementById('kontratua-finPase1');
  const secondStart = document.getElementById('kontratua-inicioPase2');
  const secondEnd = document.getElementById('kontratua-finPase2');
  [firstStart, firstEnd, secondStart, secondEnd]
    .forEach(input => input.setCustomValidity(''));

  const duration = radioValue('kontratua-iraupena');
  if (!duration) return false;
  if (!firstStart.value) {
    firstStart.setCustomValidity('Introduce la hora de inicio del primer pase.');
    return false;
  }
  if (!firstEnd.value) {
    firstEnd.setCustomValidity('Introduce la hora de fin del primer pase.');
    return false;
  }

  const secondVisible = !document.getElementById('kontratua-pase2').classList.contains('hidden');
  if (secondVisible && Boolean(secondStart.value) !== Boolean(secondEnd.value)) {
    const missingInput = secondStart.value ? secondEnd : secondStart;
    missingInput.setCustomValidity('Completa las horas de inicio y fin del segundo pase.');
    return false;
  }

  const passes = [[firstStart.value, firstEnd.value]];
  if (secondVisible && secondStart.value && secondEnd.value) {
    passes.push([secondStart.value, secondEnd.value]);
  }

  const minutes = value => {
    const [hours, remainder] = value.split(':').map(Number);
    return hours * 60 + remainder;
  };
  const intervals = passes.map(([start, end]) => ({
    start: minutes(start),
    end: minutes(end)
  }));
  const firstPassEnd = intervals[0].end;
  if (intervals.length === 2 && intervals[1].start < firstPassEnd) {
    secondStart.setCustomValidity('El segundo pase no puede empezar antes de que termine el primero.');
    return false;
  }

  const totalMinutes = intervals.reduce((total, interval) => {
    const passDuration = interval.end >= interval.start
      ? interval.end - interval.start
      : interval.end + 24 * 60 - interval.start;
    return total + passDuration;
  }, 0);
  if (Number(duration) * 60 !== totalMinutes) {
    firstStart.setCustomValidity(`La duración total debe ser exactamente de ${duration} horas.`);
    return false;
  }
  return true;
}

function resetInvoiceForm() {
  invoiceForm.reset();
  document.getElementById('container-faktura-dataFin').classList.add('hidden');
  document.getElementById('faktura-dataFin').disabled = true;
  const readyMessage = IS_PROBA_ENVIRONMENT
    ? 'Tarifas y API PROBA listas para generar facturas de prueba.'
    : 'Tarifas y API de producción listas para generar facturas.';
  invoiceStatus.textContent = documentApiReady
    ? readyMessage
    : 'Cargando tarifas y conexión con Apps Script…';
  invoiceForm.dispatchEvent(new Event('input', { bubbles: true }));
}

async function openBudgetSelector() {
  budgetSelectorModal.classList.remove('hidden');
  budgetSelectorSpinner.classList.remove('hidden');
  budgetSelectorList.classList.add('hidden');
  budgetSelectorList.replaceChildren();

  if (budgetCache !== null) {
    renderBudgetOptions(budgetCache);
    return;
  }

  try {
    const result = await postToAppsScript({ action: 'listBudgets' });
    if (!Array.isArray(result.data)) {
      throw new Error('Apps Script devolvió una lista de presupuestos no válida.');
    }
    budgetCache = result.data;
    renderBudgetOptions(budgetCache);
  } catch (error) {
    showBudgetSelectorError(`No se pudieron cargar los presupuestos: ${error.message}`);
  }
}

function renderBudgetOptions(budgets) {
  budgetSelectorSpinner.classList.add('hidden');
  budgetSelectorList.classList.remove('hidden');
  budgetSelectorList.replaceChildren();

  if (!budgets.length) {
    budgetSelectorList.textContent = IS_PROBA_ENVIRONMENT
      ? 'Ez da PROBA aurrekonturik aurkitu.'
      : 'Ez da aurrekonturik aurkitu.';
    return;
  }

  budgets.forEach(budget => {
    const item = budget && typeof budget === 'object' ? budget : {};
    const details = item.datuak && typeof item.datuak === 'object' && !Array.isArray(item.datuak)
      ? item.datuak
      : null;
    const importable = Boolean(
      item.inportagarria &&
      details &&
      typeof item.id === 'string' &&
      item.id
    );
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-button opcion-presupuesto-selector';

    const title = document.createElement('span');
    title.className = 'opcion-presupuesto-izenburua';
    title.textContent = typeof item.name === 'string' ? item.name : 'Aurrekontua';
    button.appendChild(title);

    const summary = document.createElement('span');
    summary.className = 'opcion-presupuesto-xehetasunak';
    if (importable) {
      const location = [details.herria, details.probintzia]
        .filter(Boolean)
        .join(', ') || 'Kokapena zehaztu gabe';
      const date = details.hasieraData && details.amaieraData
        ? `${details.hasieraData} – ${details.amaieraData}`
        : details.hasieraData || details.amaieraData || 'Data zehaztu gabe';
      const durationAndEquipment = [
        details.iraupena ? `Iraupena: ${details.iraupena} ordu` : '',
        details.ekipoa ? `Ekipoa: ${details.ekipoa}` : ''
      ].filter(Boolean).join(' · ');
      const extras = Array.isArray(details.gehigarriak) && details.gehigarriak.length
        ? `Gehigarriak: ${details.gehigarriak.join(', ')}`
        : 'Gehigarririk gabe';
      summary.textContent = [
        `${location} · ${date}`,
        durationAndEquipment,
        extras
      ].filter(Boolean).join('\n');
      button.addEventListener('click', () => loadBudgetForInvoice(item.id));
    } else {
      button.disabled = true;
      button.classList.add('opcion-presupuesto-ez-erabilgarria');
      summary.textContent = 'Ezin dira aurrekontu honetako datuak fakturara inportatu.';
    }
    button.appendChild(summary);
    budgetSelectorList.appendChild(button);
  });
}

function showBudgetSelectorError(message) {
  budgetSelectorSpinner.classList.add('hidden');
  budgetSelectorList.classList.remove('hidden');
  budgetSelectorList.replaceChildren();
  const error = document.createElement('p');
  error.className = 'error';
  error.textContent = message;
  budgetSelectorList.appendChild(error);
}

async function loadBudgetForInvoice(budgetId) {
  budgetSelectorModal.classList.add('hidden');
  try {
    const result = await postToAppsScript({
      action: 'getBudget',
      data: { id: budgetId }
    });
    populateInvoiceFromBudget(result.data);
    showSection('formFaktura');
    invoiceStatus.textContent = IS_PROBA_ENVIRONMENT
      ? 'Presupuesto importado. Completa los datos del cliente para generar la factura de prueba.'
      : 'Presupuesto importado. Completa los datos del cliente para generar la factura.';
  } catch (error) {
    budgetSelectorModal.classList.remove('hidden');
    showBudgetSelectorError(`No se pudo importar el presupuesto: ${error.message}`);
  }
}

function selectRadioValue(groupName, value) {
  document.querySelectorAll(`input[name="${groupName}"]`).forEach(input => {
    input.checked = input.value === String(value);
  });
}

function dateForInput(value) {
  if (typeof value !== 'string') return '';
  const date = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;

  const parts = date.split('/');
  if (parts.length !== 3 || parts.some(part => !/^\d+$/.test(part))) return '';

  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);
  const parsedDate = new Date(year, month - 1, day);
  if (parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day) {
    return '';
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function populateInvoiceFromBudget(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Apps Script devolvió datos de presupuesto no válidos.');
  }

  invoiceForm.reset();
  ['herria', 'probintzia'].forEach(field => {
    document.getElementById(`faktura-${field}`).value = data[field] || '';
  });
  selectRadioValue('faktura-iraupena', data.iraupena || '');
  selectRadioValue('faktura-ekipoa', data.ekipoa || '');
  ['haizeak', 'afaria', 'sonExtra', 'fueraNavarra'].forEach(field => {
    document.getElementById(`faktura-${field}`).checked = Boolean(data[field]);
  });
  document.getElementById('faktura-precioSon').value =
    data.precioSon == null ? '' : String(data.precioSon);
  document.getElementById('faktura-dataInicio').value = dateForInput(data.dataInicio);

  const endDate = dateForInput(data.dataFin);
  const endDateInput = document.getElementById('faktura-dataFin');
  const endDateContainer = document.getElementById('container-faktura-dataFin');
  endDateInput.value = endDate;
  endDateInput.disabled = !endDate;
  endDateContainer.classList.toggle('hidden', !endDate);

  invoiceForm.dispatchEvent(new Event('input', { bubbles: true }));
  invoiceForm.dispatchEvent(new Event('change', { bubbles: true }));
}

function initializePricePreview(config, documentType) {
  const data = config.prezioDatuak;
  const fieldId = fieldName => `${documentType}-${fieldName}`;
  const form = document.getElementById(`${documentType}Form`);
  const preview = document.getElementById(fieldId('prezio-aurrebista'));
  const status = preview.querySelector('[data-prezio-egoera]');
  const breakdown = preview.querySelector('[data-prezio-xehetasunak]');
  const sonExtraOption = document.getElementById(fieldId('sonExtra'));
  const sonExtraPrice = document.getElementById(fieldId('precioSon'));

  function seasonFor(isoDate) {
    const [year, month, day] = isoDate.split('-');
    const date = new Date(`${month}/${day}/${year}`);
    const monthNumber = date.getMonth() + 1;
    const weekday = date.getDay();

    if ([4, 5, 10].includes(monthNumber)) return 'ertaina';
    if (monthNumber >= 6 && monthNumber <= 9) {
      return weekday <= 4 ? 'goikoLaneguna' : 'goikoAsteburua';
    }

    return 'baxua';
  }

  function calculate(options) {
    if (!options.date || !options.duration || !options.equipment) return null;

    const durationRate = Number(data.tarifak.iraupenak[options.duration]);
    const season = seasonFor(options.date);
    const equipmentRates = data.tarifak.ekipoak[options.equipment];
    const equipmentRate = equipmentRates && Number(equipmentRates[season]);
    const outsideNavarra = options.outsideNavarra
      ? Number(data.gehigarriak.KANPO)
      : 0;

    if (!Number.isFinite(durationRate) ||
        !Number.isFinite(equipmentRate) ||
        !Number.isFinite(outsideNavarra)) {
      throw new Error('Ez dago tarifarik hautatutako iraupen edo ekipoarentzat.');
    }

    let soundExtraPrice = 0;
    if (options.soundExtra) {
      if (String(options.soundExtraPrice).trim() === '') {
        throw new Error('Sartu sonorizazio gehigarriaren prezioa.');
      }

      soundExtraPrice = Number(options.soundExtraPrice);
      if (!Number.isFinite(soundExtraPrice) || soundExtraPrice < 0) {
        throw new Error('Sartu sonorizazio gehigarriaren prezio baliozko bat.');
      }
    }

    const extras = [];
    if (options.windSection) {
      extras.push({
        name: data.gehigarrienTestuak.HAIZEAK,
        price: Number(data.gehigarriak.HAIZEAK)
      });
    }
    if (options.dinner) {
      extras.push({
        name: data.gehigarrienTestuak.AFARIA,
        price: Number(data.gehigarriak.AFARIA)
      });
    }

    const durationTotal = durationRate + outsideNavarra;
    const subtotal = extras.reduce(
      (total, extra) => total + extra.price,
      durationTotal + soundExtraPrice + equipmentRate
    );
    const vat = Math.ceil(subtotal * data.bez * 100) / 100;

    return {
      durationTotal,
      equipmentRate,
      soundExtraPrice,
      soundExtra: options.soundExtra,
      extras,
      subtotal,
      vat,
      total: subtotal + vat
    };
  }

  function formatCurrency(amount) {
    return `${Number(amount).toFixed(2)} €`;
  }

  function update() {
    sonExtraPrice.disabled = !sonExtraOption.checked;
    sonExtraPrice.required = sonExtraOption.checked;

    const options = {
      date: document.getElementById(fieldId('dataInicio')).value,
      duration: radioValue(fieldId('iraupena')),
      equipment: radioValue(fieldId('ekipoa')),
      windSection: document.getElementById(fieldId('haizeak')).checked,
      dinner: document.getElementById(fieldId('afaria')).checked,
      soundExtra: sonExtraOption.checked,
      soundExtraPrice: sonExtraPrice.value,
      outsideNavarra: document.getElementById(fieldId('fueraNavarra')).checked
    };

    try {
      const prices = calculate(options);
      if (!prices) {
        status.textContent = 'Hautatu data, iraupena eta ekipoa prezioa kalkulatzeko.';
        breakdown.hidden = true;
        return;
      }

      preview.querySelector('[data-prezioa="iraupena"]').textContent =
        formatCurrency(prices.durationTotal);
      preview.querySelector('[data-prezioa="ekipoa"]').textContent =
        formatCurrency(prices.equipmentRate);

      const soundExtraRow = preview.querySelector('[data-son-extra-lerroa]');
      soundExtraRow.hidden = !prices.soundExtra;
      preview.querySelector('[data-prezioa="son-extra"]').textContent =
        formatCurrency(prices.soundExtraPrice);

      const extrasList = preview.querySelector('[data-prezio-gehigarriak]');
      extrasList.replaceChildren();
      prices.extras.forEach(extra => {
        const row = document.createElement('div');
        const name = document.createElement('dt');
        const price = document.createElement('dd');
        name.textContent = extra.name.split('\n')[0];
        price.textContent = formatCurrency(extra.price);
        row.append(name, price);
        extrasList.appendChild(row);
      });

      preview.querySelector('[data-prezioa="azpitotala"]').textContent =
        formatCurrency(prices.subtotal);
      preview.querySelector('[data-prezioa="bez"]').textContent =
        formatCurrency(prices.vat);
      preview.querySelector('[data-prezioa="guztira"]').textContent =
        formatCurrency(prices.total);

      status.textContent = '';
      breakdown.hidden = false;
    } catch (error) {
      status.textContent = error.message;
      breakdown.hidden = true;
    }
  }

  sonExtraOption.addEventListener('change', () => {
    if (!sonExtraOption.checked) sonExtraPrice.value = '';
    update();
  });
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
}

async function loadBudgetConfig() {
  const url = window.EZTITAN_CONFIG.appsScriptUrl;

  try {
    const configUrl = new URL(url);
    configUrl.searchParams.set('api', 'config');
    configUrl.searchParams.set('environment', APP_ENVIRONMENT);
    const response = await fetch(configUrl);
    if (!response.ok) {
      throw new Error(`Apps Script devolvió HTTP ${response.status}`);
    }

    const config = await response.json();
    const priceData = config && config.prezioDatuak;
    if (!config ||
        !Array.isArray(config.iraupenak) ||
        !config.iraupenak.length ||
        !Array.isArray(config.ekipoak) ||
        !config.ekipoak.length ||
        !config.ekipoIzenak ||
        !priceData ||
        !priceData.tarifak ||
        !priceData.gehigarriak ||
        !priceData.gehigarrienTestuak ||
        !Number.isFinite(Number(priceData.bez))) {
      throw new Error('Apps Script devolvió una configuración de tarifas incompleta.');
    }

    renderRadioOptions(
      document.getElementById('aurrekontua-listaIraupenas'),
      config.iraupenak,
      'aurrekontua-iraupena',
      ' ordu'
    );
    renderRadioOptions(
      document.getElementById('aurrekontua-listaEkipoak'),
      config.ekipoak,
      'aurrekontua-ekipoa',
      '',
      config.ekipoIzenak
    );
    renderRadioOptions(
      document.getElementById('faktura-listaIraupenas'),
      config.iraupenak,
      'faktura-iraupena',
      ' ordu'
    );
    renderRadioOptions(
      document.getElementById('faktura-listaEkipoak'),
      config.ekipoak,
      'faktura-ekipoa',
      '',
      config.ekipoIzenak
    );
    renderRadioOptions(
      document.getElementById('kontratua-listaIraupenas'),
      config.iraupenak,
      'kontratua-iraupena',
      ' ordu'
    );
    renderRadioOptions(
      document.getElementById('kontratua-listaEkipoak'),
      config.ekipoak,
      'kontratua-ekipoa',
      '',
      config.ekipoIzenak
    );

    initializePricePreview(config, 'aurrekontua');
    initializePricePreview(config, 'faktura');
    initializePricePreview(config, 'kontratua');
    documentApiReady = true;
    budgetSubmitButton.disabled = false;
    invoiceSubmitButton.disabled = false;
    contractSubmitButton.disabled = false;
    budgetSelectorButton.disabled = false;
    budgetStatus.textContent = IS_PROBA_ENVIRONMENT
      ? 'Tarifas y API PROBA listas. Los documentos se guardarán en las carpetas de prueba.'
      : 'Tarifas y API de producción listas. Los documentos se guardarán en las carpetas de producción.';
    invoiceStatus.textContent = IS_PROBA_ENVIRONMENT
      ? 'Tarifas y API PROBA listas para generar facturas de prueba.'
      : 'Tarifas y API de producción listas para generar facturas.';
    contractStatus.textContent = IS_PROBA_ENVIRONMENT
      ? 'Tarifas y API PROBA listas para generar contratos de prueba.'
      : 'Tarifas y API de producción listas para generar contratos.';
  } catch (error) {
    documentApiReady = false;
    budgetStatus.textContent = `No se pudieron cargar las tarifas: ${error.message}`;
    invoiceStatus.textContent = `No se pudieron cargar las tarifas: ${error.message}`;
    contractStatus.textContent = `No se pudieron cargar las tarifas: ${error.message}`;
  }
}

function clearAuthenticatedUiState() {
  budgetCache = null;
  budgetSelectorModal.classList.add('hidden');
  budgetSelectorList.replaceChildren();
  pdfModal.classList.add('hidden');
  pdfFrame.src = '';

  [budgetForm, contractForm].forEach(form => {
    form.reset();
    form.dispatchEvent(new Event('change', { bubbles: true }));
  });
  resetInvoiceForm();
  document.getElementById('kontratua-pase2').classList.add('hidden');
  document.getElementById('kontratua-btnAddPase').disabled = false;
  Object.entries({
    'aurrekontua-btnIncluirIraupena': 'duration',
    'aurrekontua-btnIncluirEkipoa': 'equipment',
    'aurrekontua-btnIncluirHaizeak': 'windSection'
  }).forEach(([buttonId, option]) => {
    budgetTitleOptions[option] = false;
    const button = document.getElementById(buttonId);
    button.classList.remove('active');
    button.setAttribute('aria-pressed', 'false');
  });
  document.querySelectorAll('.dokumentuakItems').forEach(items => items.replaceChildren());
  document.querySelectorAll('.dokumentuakList').forEach(list => list.classList.add('hidden'));
}

async function handleFirebaseUserChanged(user) {
  if (!user) {
    currentFirebaseUser = null;
    documentApiReady = false;
    budgetSubmitButton.disabled = true;
    invoiceSubmitButton.disabled = true;
    contractSubmitButton.disabled = true;
    budgetSelectorButton.disabled = true;
    authUserEmail.textContent = '';
    authApp.classList.add('hidden');
    authScreen.classList.remove('hidden');
    googleSignInButton.disabled = !firebaseAuth;
    clearAuthenticatedUiState();
    authStatus.textContent = authNotice || 'Inicia sesión con una cuenta Google autorizada.';
    authNotice = '';
    return;
  }

  if (currentFirebaseUser && currentFirebaseUser.uid !== user.uid) {
    clearAuthenticatedUiState();
  }
  currentFirebaseUser = user;
  authStatus.textContent = 'Verificando tu cuenta y permisos…';
  googleSignInButton.disabled = true;

  try {
    const health = await postToAppsScript({ action: 'health' });
    if (health.service !== 'apps-script' ||
        health.method !== 'POST' ||
        health.environment !== APP_ENVIRONMENT ||
        health.authenticated !== true ||
        typeof health.email !== 'string' ||
        health.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new Error('Apps Script aún no confirma la autenticación. Publica primero la nueva versión del backend.');
    }

    authUserEmail.textContent = user.email;
    authScreen.classList.add('hidden');
    authApp.classList.remove('hidden');
    authStatus.textContent = 'Cargando tarifas…';
    await loadBudgetConfig();
  } catch (error) {
    authApp.classList.add('hidden');
    authScreen.classList.remove('hidden');
    authStatus.textContent = error.message;
    if (error.message.includes('no está autorizada')) {
      authNotice = error.message;
      try {
        await firebaseSignOut(firebaseAuth);
      } catch (signOutError) {
        authStatus.textContent = `${error.message} No se pudo cerrar la sesión: ${signOutError.message}`;
      }
    } else {
      googleSignInButton.disabled = false;
    }
  }
}

async function initializeFirebaseAuthentication() {
  try {
    if (!window.EZTITAN_CONFIG.firebase ||
        window.EZTITAN_CONFIG.firebase.projectId !== 'eztitan-5c664') {
      throw new Error('La configuración de Firebase no está completa.');
    }

    const sdkBase = 'https://www.gstatic.com/firebasejs/13.4.0/';
    const [appSdk, authSdk] = await Promise.all([
      import(`${sdkBase}firebase-app.js`),
      import(`${sdkBase}firebase-auth.js`)
    ]);
    const app = appSdk.initializeApp(window.EZTITAN_CONFIG.firebase);
    firebaseAuth = authSdk.getAuth(app);
    googleProvider = new authSdk.GoogleAuthProvider();
    firebaseSignIn = authSdk.signInWithPopup;
    firebaseSignOut = authSdk.signOut;
    googleSignInButton.disabled = false;
    authStatus.textContent = 'Inicia sesión con una cuenta Google autorizada.';
    authSdk.onAuthStateChanged(firebaseAuth, handleFirebaseUserChanged);
  } catch (error) {
    authStatus.textContent = `No se pudo preparar el inicio de sesión: ${error.message}`;
    googleSignInButton.disabled = true;
  }
}

initializeFirebaseAuthentication();
