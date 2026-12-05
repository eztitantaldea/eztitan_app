/**
 * Capa de comunicación con el backend de Apps Script.
 */

export async function postToAppsScript({ action, data, idToken }) {
  const { state } = await import('./state.js');
  const { environment } = state;
  const appsScriptUrl = window.EZTITAN_CONFIG.appsScriptUrl;

  if (!state.currentFirebaseUser) {
    throw new Error('Inicia sesión con una cuenta Google autorizada.');
  }

  // idToken se pasa por parámetro pero también se puede refrescar si hace falta
  const token = idToken || (await state.currentFirebaseUser.getIdToken());


  console.log({
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ ...data, action, environment, idToken: token }),
  })
  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ action, data, environment, idToken: token }),
  });

  if (!response.ok) {
    throw new Error(`Apps Script devolvió HTTP ${response.status}`);
  }

  let result;
  try {
    result = await response.json();
    console.log(result)
  } catch (error) {
    throw new Error('Apps Script no devolvió JSON; revisa que la implementación esté actualizada.');
  }

  if (!result || result.ok !== true) {
    throw new Error(result && result.error ? result.error : 'La operación no se completó.');
  }


  return result;
}

export async function loadBudgetConfig() {
  const { state } = await import('./state.js');
  const { environment } = state;
  const appsScriptUrl = window.EZTITAN_CONFIG.appsScriptUrl;

  const configUrl = new URL(appsScriptUrl);
  configUrl.searchParams.set('api', 'config');
  configUrl.searchParams.set('environment', environment);

  const response = await fetch(configUrl);
  if (!response.ok) {
    throw new Error(`Apps Script devolvió HTTP ${response.status}`);
  }

  const config = await response.json();
  const priceData = config && config.prezioDatuak;

  if (
    !config ||
    !Array.isArray(config.iraupenak) ||
    !config.iraupenak.length ||
    !Array.isArray(config.ekipoak) ||
    !config.ekipoak.length ||
    !config.ekipoIzenak ||
    !priceData ||
    !priceData.tarifak ||
    !priceData.gehigarriak ||
    !priceData.gehigarrienTestuak ||
    !Number.isFinite(Number(priceData.bez))
  ) {
    throw new Error('Apps Script devolvió una configuración de tarifas incompleta.');
  }

  return config;
}
