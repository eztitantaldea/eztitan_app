/**
 * Servicios de infraestructura compartidos por la API.
 * main.js solo conserva los puntos de entrada doGet / doPost;
 * todo lo demás vive aquí.
 */

/**
 * Devuelve el entorno (PROBA o LAN) detectado desde la URL del despliegue.
 * @returns {'PROBA'|'LAN'} Entorno activo.
 */
function inguruneaLortu_() {
  return ScriptApp.getService().getUrl().includes('/dev') ? 'PROBA' : 'LAN';
}

/**
 * Devuelve la configuración pública para el frontend (tarifas, equipos, precios, IVA).
 * @param {string} [ingurunea] Entorno; si se omite, se detecta automáticamente.
 * @returns {Object} Datos de configuración pública.
 */
function datuOrokorrakLortu_(ingurunea) {
  const inguruneGakoa = ingurunea === 'PROBA' || ingurunea === 'LAN'
    ? ingurunea
    : inguruneaLortu_();
  const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[inguruneGakoa];
  const prezioKalkulagailua = new PrezioKalkulagailua(inguruneKonfigurazioa.PREZIO_ORRI_ID);

  return {
    iraupenak: Object.keys(prezioKalkulagailua.tarifak.iraupenak),
    ekipoak: Object.keys(prezioKalkulagailua.tarifak.ekipoak),
    ekipoIzenak: KONFIGURAZIOA.TESTUAK.EKIPOA.IZENBURUA,
    prezioDatuak: {
      tarifak: prezioKalkulagailua.tarifak,
      gehigarriak: KONFIGURAZIOA.GEHIGARRIAK,
      gehigarrienTestuak: KONFIGURAZIOA.TESTUAK.GEHIGARRIAK,
      bez: KONFIGURAZIOA.BEZ
    }
  };
}

/**
 * Helper que construye una respuesta JSON de ContentService.
 * @param {Object} data Cuerpo de la respuesta.
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function apiJsonOutput_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Valida un Firebase ID token y devuelve el email del usuario autenticado.
 * @param {string} idToken Firebase ID token.
 * @returns {string} Email verificado y autorizado.
 * @throws {Error} Si el token es inválido, no verificado, no es Google o no está autorizado.
 */
function firebaseUserEmailLortu_(idToken) {
  if (typeof idToken !== 'string' || !idToken.trim() || idToken.length > 10000) {
    throw new Error('Hasi saioa Google-en jarraitzeko.');
  }

  const properties = PropertiesService.getScriptProperties();
  const apiKey = properties.getProperty('FIREBASE_WEB_API_KEY');
  if (!apiKey) {
    throw new Error('Baimentzea ez dago oraindik konfiguratuta Apps Script-en.');
  }
  const allowedEmails = firebaseAllowedEmailsLortu_();

  const response = UrlFetchApp.fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken }),
      muteHttpExceptions: true
    }
  );
  if (response.getResponseCode() !== 200) {
    throw new Error('Google-ren saioa ez da baliozkoa edo iraungi egin da. Hasi saioa berriro.');
  }

  let identity;
  try {
    identity = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error('Firebase-k baliozkotu gabeko identitate-erantzuna itzuli du.');
  }

  const user = identity && Array.isArray(identity.users) ? identity.users[0] : null;
  const email = user && typeof user.email === 'string'
    ? user.email.trim().toLowerCase()
    : '';
  const isGoogleUser = user &&
    Array.isArray(user.providerUserInfo) &&
    user.providerUserInfo.some(provider => provider.providerId === 'google.com');
  if (!email || user.emailVerified !== true || !isGoogleUser) {
    throw new Error('Hasi saioa Google-eko kontu baieztatu batekin.');
  }
  if (!allowedEmails.includes(email)) {
    throw new Error('Kontu hau ez dago baimendua.');
  }

  return email;
}

/**
 * Devuelve la lista de emails autorizados desde las propiedades del script.
 * @returns {Array<string>} Emails normalizados y permitidos.
 * @throws {Error} Si no hay emails configurados.
 */
function firebaseAllowedEmailsLortu_() {
  const allowedEmailsValue =
    PropertiesService.getScriptProperties().getProperty('AUTHORIZED_EMAILS');
  if (!allowedEmailsValue) {
    throw new Error('Apps Script-en ez dago baimendutako konturik konfiguratuta.');
  }

  const allowedEmails = [...new Set(
    allowedEmailsValue
      .split(/[,\s;]+/)
      .map(email => email.trim().toLowerCase())
      .filter(email => email.includes('@'))
  )];
  if (!allowedEmails.length) {
    throw new Error('AUTHORIZED_EMAILS-ek ez du baliozko konturik.');
  }
  return allowedEmails;
}

/**
 * Comparte las carpetas del entorno PROBA con usuarios autorizados.
 * @returns {string} Mensaje de confirmación.
 */
function probaKarpetakPartekatu() {
  return probaKarpetakErabiltzaileBaimendueiPartekatu_();
}

/**
 * Comparte las carpetas del entorno LAN con usuarios autorizados.
 * @returns {string} Mensaje de confirmación.
 */
function lanKarpetakPartekatu() {
  return inguruneKarpetakErabiltzaileBaimendueiPartekatu_('LAN');
}

/**
 * Crea un documento (presupuesto/factura/contrato) a partir de datos de formulario.
 * @param {Object} jatorrizkoDatuak Datos originales del formulario.
 * @param {string} dokumentuMota 'aurrekontua', 'faktura' o 'kontratua'.
 * @returns {Object} Identificador, nombre y URLs del PDF generado.
 */
function submitDokumentua(jatorrizkoDatuak, dokumentuMota) {
  return submitDokumentuaIngurunean_(
    jatorrizkoDatuak,
    dokumentuMota,
    inguruneaLortu_()
  );
}

/**
 * Crea un documento en un entorno específico.
 * @param {Object} jatorrizkoDatuak Datos originales del formulario.
 * @param {string} dokumentuMota Tipo de documento.
 * @param {string} ingurinea Entorno ('PROBA' o 'LAN').
 * @returns {Object} Resultado de la creación del documento.
 */
function submitDokumentuaIngurunean_(jatorrizkoDatuak, dokumentuMota, ingurunea) {
  try {
    const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[ingurunea];
    const prezioKalkulagailua = new PrezioKalkulagailua(inguruneKonfigurazioa.PREZIO_ORRI_ID);
    const datuNormalizatuak = InprimakiIrakurlea.inprimakikoDatuakNormalizatu(
      jatorrizkoDatuak,
      prezioKalkulagailua
    );
    const prezioEmaitzak = prezioKalkulagailua.prezioakKalkulatu(datuNormalizatuak);

    return DokumentuSortzailea.dokumentuaSortu(
      inguruneKonfigurazioa,
      datuNormalizatuak,
      prezioEmaitzak,
      jatorrizkoDatuak,
      dokumentuMota
    );
  } catch (errorea) {
    Logger.log(errorea);
    throw errorea;
  }
}