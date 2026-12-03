/**
 * Punto de entrada del script.
 * Se ejecuta al enviar el formulario y coordina el flujo completo:
 * parseo de datos, validaciones, cálculo de precios y generación del presupuesto.
 */
function getEnvironment() {
  return ScriptApp.getService().getUrl().includes('/dev') ? 'PLAY' : 'WORK';
}

function doGet(e) {
  Session.getActiveUser()
  const action = e.parameter.action;

  if (!action) {
    const environment = CONFIG.ENVIRONMENTS[getEnvironment()];
    const pricing = new Pricing(environment.PRICING_SHEET_ID);
    const template = HtmlService.createTemplateFromFile('index')
    template.global = {
      "duraciones": Object.keys(pricing.prices.duraciones),
      "equipos": Object.keys(pricing.prices.equipos)
    }
    return template
      .evaluate()
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (action === "download") {
    const fileId = e.parameter.id;
    if (!fileId) {
      return ContentService.createTextOutput("No se proporcionó id")
        .setMimeType(ContentService.MimeType.TEXT)
        .setHeader("Access-Control-Allow-Origin", "*");
    }

    try {
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();

      return ContentService
        .createTextOutput(blob.getBytes())
        .setMimeType(blob.getContentType())
        .setHeader("Access-Control-Allow-Origin", "*");

    } catch (err) {
      return ContentService.createTextOutput("Error: " + err.message)
        .setMimeType(ContentService.MimeType.TEXT)
        .setHeader("Access-Control-Allow-Origin", "*");
    }
  }

  return ContentService.createTextOutput("Acción desconocida")
    .setMimeType(ContentService.MimeType.TEXT)
    .setHeader("Access-Control-Allow-Origin", "*");
}


function submitDokumentua(rawData, doctype) {
  try {
    const env_data = CONFIG.ENVIRONMENTS[getEnvironment()];
    const pricing = new Pricing(env_data.PRICING_SHEET_ID);
    const parsed = FormParser.parseFromObject(rawData, pricing);
    const prices = pricing.calculate(parsed);

    const file = Docs.createDokumentua(env_data, parsed, prices, rawData, doctype);

    return file;
  } catch (err) {
    Logger.log(err);
    throw err;
  }
}

function include(filename, params = {}) {
  const tpl = HtmlService.createTemplateFromFile(filename);

  // inyectamos variables
  Object.keys(params).forEach(key => {
    tpl[key] = params[key];
  });

  return tpl.evaluate().getContent();
}
