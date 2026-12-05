/**
 * Lógica de formularios: preparación de datos, envío y callbacks
 * de presupuesto, factura y contrato.
 */

import { state } from './state.js';
import { postToAppsScript } from './api.js';
import {
  radioValue,
  selectRadioValue,
  formatDateForAppsScript,
  dateForInput,
  addDocument,
  showPdf,
  renderRadioOptions
} from './ui.js';
import { loadBudgetConfig } from './api.js';

/**
 * Prepara los datos de un formulario para enviarlos a Apps Script.
 */
export function prepareDocumentData(form, documentType, titleOptions = {}) {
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
    word: data.mantenerWord === 'on',
  };
}

/**
 * Envío genérico de documento a Apps Script.
 */
export async function submitDocument({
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
  onSuccess,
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
        : prepareDocumentData(form, documentType, titleOptions),
    });
    addDocument(documentType, result.data);
    if (onSuccess) onSuccess();
    status.textContent = successMessage;
    showPdf(result.data.viewUrl);
  } catch (error) {
    status.textContent = `${errorPrefix}: ${error.message}`;
  } finally {
    submitButton.disabled = !state.documentApiReady;
  }
}

export function submitBudget() {
  return submitDocument({
    action: 'submitBudget',
    documentType: 'aurrekontua',
    form: state.dom.budgetForm,
    submitButton: state.dom.budgetSubmitButton,
    status: state.dom.budgetStatus,
    pendingMessage: state.isProba
      ? 'Generando presupuesto de prueba…'
      : 'Generando presupuesto…',
    successMessage: '¡Presupuesto creado!',
    errorPrefix: 'No se pudo crear el presupuesto',
    titleOptions: state.budgetTitleOptions,
    onSuccess: () => {
      state.budgetCache = null;
    },
  });
}

export function submitInvoice() {
  return submitDocument({
    action: 'submitInvoice',
    documentType: 'faktura',
    form: state.dom.invoiceForm,
    submitButton: state.dom.invoiceSubmitButton,
    status: state.dom.invoiceStatus,
    pendingMessage: state.isProba
      ? 'Generando factura de prueba…'
      : 'Generando factura…',
    successMessage: state.isProba
      ? '¡Factura de prueba creada!'
      : '¡Factura creada!',
    errorPrefix: 'No se pudo crear la factura',
    onSuccess: resetInvoiceForm,
  });
}

export function submitContract() {
  return submitDocument({
    action: 'submitContract',
    documentType: 'kontratua',
    form: state.dom.contractForm,
    submitButton: state.dom.contractSubmitButton,
    status: state.dom.contractStatus,
    pendingMessage: state.isProba
      ? 'Generando contrato de prueba…'
      : 'Generando contrato…',
    successMessage: state.isProba
      ? '¡Contrato de prueba creado!'
      : '¡Contrato creado!',
    errorPrefix: 'No se pudo crear el contrato',
    validate: validateContractForm,
    prepareData: prepareContractData,
  });
}

export function prepareContractData(form) {
  const data = prepareDocumentData(form, 'kontratua');
  return {
    ...data,
    ordutegia: [
      [data.inicioPase1, data.finPase1],
      [data.inicioPase2, data.finPase2],
    ],
  };
}

export function validateContractForm() {
  const validSchedule = validateContractSchedule();
  const validFields = state.dom.contractForm.checkValidity();
  return validSchedule && validFields;
}

export function validateContractSchedule() {
  const firstStart = document.getElementById('kontratua-inicioPase1');
  const firstEnd = document.getElementById('kontratua-finPase1');
  const secondStart = document.getElementById('kontratua-inicioPase2');
  const secondEnd = document.getElementById('kontratua-finPase2');
  [firstStart, firstEnd, secondStart, secondEnd].forEach((input) => {
    input.setCustomValidity('');
  });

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

  const secondVisible = !document
    .getElementById('kontratua-pase2')
    .classList.contains('hidden');
  if (secondVisible && Boolean(secondStart.value) !== Boolean(secondEnd.value)) {
    const missingInput = secondStart.value ? secondEnd : secondStart;
    missingInput.setCustomValidity(
      'Completa las horas de inicio y fin del segundo pase.'
    );
    return false;
  }

  const passes = [[firstStart.value, firstEnd.value]];
  if (secondVisible && secondStart.value && secondEnd.value) {
    passes.push([secondStart.value, secondEnd.value]);
  }

  const minutes = (value) => {
    const [hours, remainder] = value.split(':').map(Number);
    return hours * 60 + remainder;
  };
  const intervals = passes.map(([start, end]) => ({
    start: minutes(start),
    end: minutes(end),
  }));
  const firstPassEnd = intervals[0].end;
  if (intervals.length === 2 && intervals[1].start < firstPassEnd) {
    secondStart.setCustomValidity(
      'El segundo pase no puede empezar antes de que termine el primero.'
    );
    return false;
  }

  const totalMinutes = intervals.reduce((total, interval) => {
    const passDuration =
      interval.end >= interval.start
        ? interval.end - interval.start
        : interval.end + 24 * 60 - interval.start;
    return total + passDuration;
  }, 0);
  if (Number(duration) * 60 !== totalMinutes) {
    firstStart.setCustomValidity(
      `La duración total debe ser exactamente de ${duration} horas.`
    );
    return false;
  }
  return true;
}

export function resetInvoiceForm() {
  state.dom.invoiceForm.reset();
  document
    .getElementById('container-faktura-dataFin')
    .classList.add('hidden');
  document.getElementById('faktura-dataFin').disabled = true;
  state.dom.invoiceStatus.textContent = '';
  state.dom.invoiceForm.dispatchEvent(new Event('input', { bubbles: true }));
}

export async function openBudgetSelector() {
  state.dom.budgetSelectorModal.classList.remove('hidden');
  state.dom.budgetSelectorSpinner.classList.remove('hidden');
  state.dom.budgetSelectorList.classList.add('hidden');
  state.dom.budgetSelectorList.replaceChildren();

  if (state.budgetCache !== null) {
    const ui = await import('./ui.js');
    ui.renderBudgetOptions(state.budgetCache);
    return;
  }

  try {
    const result = await postToAppsScript({ action: 'listBudgets', data: {} });
    if (!Array.isArray(result.data)) {
      throw new Error('Apps Script devolvió una lista de presupuestos no válida.');
    }
    state.budgetCache = result.data;
    const ui = await import('./ui.js');
    ui.renderBudgetOptions(state.budgetCache);
  } catch (error) {
    const ui = await import('./ui.js');
    ui.showBudgetSelectorError(
      `No se pudieron cargar los presupuestos: ${error.message}`
    );
  }
}

export async function loadBudgetForInvoice(budgetId) {
  state.dom.budgetSelectorModal.classList.add('hidden');
  try {
    const result = await postToAppsScript({
      action: 'getBudget',
      data: { id: budgetId },
    });
    populateInvoiceFromBudget(result.data);
    const ui = await import('./ui.js');
    ui.showSection('formFaktura');
    state.dom.invoiceStatus.textContent = state.isProba
      ? 'Presupuesto importado. Completa los datos del cliente para generar la factura de prueba.'
      : 'Presupuesto importado. Completa los datos del cliente para generar la factura.';
  } catch (error) {
    state.dom.budgetSelectorModal.classList.remove('hidden');
    const ui = await import('./ui.js');
    ui.showBudgetSelectorError(
      `No se pudo importar el presupuesto: ${error.message}`
    );
  }
}

export function populateInvoiceFromBudget(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Apps Script devolvió datos de presupuesto no válidos.');
  }

  state.dom.invoiceForm.reset();
  ['herria', 'probintzia'].forEach((field) => {
    document.getElementById(`faktura-${field}`).value = data[field] || '';
  });
  selectRadioValue('faktura-iraupena', data.iraupena || '');
  selectRadioValue('faktura-ekipoa', data.ekipoa || '');
  ['haizeak', 'afaria', 'sonExtra', 'fueraNavarra'].forEach((field) => {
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

  state.dom.invoiceForm.dispatchEvent(new Event('input', { bubbles: true }));
  state.dom.invoiceForm.dispatchEvent(new Event('change', { bubbles: true }));
}

export function initRadioOptions(config) {
  const { ekipoIzenak, iraupenak, ekipoak } = config;

  renderRadioOptions(
    document.getElementById('aurrekontua-listaIraupenas'),
    iraupenak,
    'aurrekontua-iraupena',
    ' ordu'
  );
  renderRadioOptions(
    document.getElementById('aurrekontua-listaEkipoak'),
    ekipoak,
    'aurrekontua-ekipoa',
    '',
    ekipoIzenak
  );
  renderRadioOptions(
    document.getElementById('faktura-listaIraupenas'),
    iraupenak,
    'faktura-iraupena',
    ' ordu'
  );
  renderRadioOptions(
    document.getElementById('faktura-listaEkipoak'),
    ekipoak,
    'faktura-ekipoa',
    '',
    ekipoIzenak
  );
  renderRadioOptions(
    document.getElementById('kontratua-listaIraupenas'),
    iraupenak,
    'kontratua-iraupena',
    ' ordu'
  );
  renderRadioOptions(
    document.getElementById('kontratua-listaEkipoak'),
    ekipoak,
    'kontratua-ekipoa',
    '',
    ekipoIzenak
  );
}