/**
 * Cálculo de precios y vista previa de desglose.
 */

import { state } from './state.js';
import { formatCurrency } from './ui.js';

/**
 * Inicializa la vista previa de precios para un tipo de documento.
 */
export function initializePricePreview(config, documentType) {
  const data = config.prezioDatuak;
  const fieldId = (fieldName) => `${documentType}-${fieldName}`;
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

    if (
      !Number.isFinite(durationRate) ||
      !Number.isFinite(equipmentRate) ||
      !Number.isFinite(outsideNavarra)
    ) {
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
        price: Number(data.gehigarriak.HAIZEAK),
      });
    }
    if (options.dinner) {
      extras.push({
        name: data.gehigarrienTestuak.AFARIA,
        price: Number(data.gehigarriak.AFARIA),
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
      total: subtotal + vat,
    };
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
      outsideNavarra: document.getElementById(fieldId('fueraNavarra')).checked,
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
      prices.extras.forEach((extra) => {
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

/**
 * Inicializa las vistas previas de precios para todos los tipos de documento.
 */
export function initAllPricePreviews(config) {
  initializePricePreview(config, 'aurrekontua');
  initializePricePreview(config, 'faktura');
  initializePricePreview(config, 'kontratua');
}

function radioValue(groupName) {
  const selected = document.querySelector(`input[name="${groupName}"]:checked`);
  return selected ? selected.value : '';
}