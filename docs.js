/**
 * Generación del presupuesto en Google Docs.
 * Crea una copia de la plantilla, reemplaza los marcadores
 * y exporta el resultado final en PDF.
 */

const Docs = {
  /**
   * Rellena la plantilla del tipo indicado, crea el PDF y devuelve sus enlaces.
   * @param {Object} env_data Carpetas y plantillas del entorno activo.
   * @param {Object} data Datos normalizados del documento.
   * @param {Object} pricing Desglose de precios calculado.
   * @param {Object} rawData Datos originales usados en metadatos y campos extra.
   * @param {string} doctype aurrekontua, faktura o kontratua.
   * @returns {{id: string, name: string, viewUrl: string, downloadUrl: string}} Datos del PDF creado.
   */
  createDokumentua(env_data, data, pricing, rawData, doctype){
    const type = String(doctype || '').toLowerCase();
    let folderId;
    let templateId;

    switch (type) {
      case 'aurrekontua':
        folderId = env_data.FOLDER_ID.AURREKONTUA;
        templateId = env_data.TEMPLATE_ID.AURREKONTUA[data.ekipo.type];
        break;

      case 'faktura':
        folderId = env_data.FOLDER_ID.FAKTURA;
        templateId = env_data.TEMPLATE_ID.FAKTURA;
        break;

      case 'kontratua':
        folderId = env_data.FOLDER_ID.KONTRATUA;
        templateId = env_data.TEMPLATE_ID.KONTRATUA;
        break;

      default:
        throw new Error(`Tipo de documento desconocido: ${doctype}`);
    }

    if (!templateId) throw new Error(`No hay plantilla configurada para ${type}.`);
  
    let folder = DriveApp.getFolderById(folderId);

    const map = {
      '{{HERRIA}}': data.herria,
      '{{PROBINTZIA}}': data.probintzia,
      '{{EGUNA}}': data.date.eguna,
      '{{HILABETEA}}': data.date.hilabetea,
      '{{MES}}': data.date.mes,
      '{{URTEA}}': data.date.urtea,
      '{{ORDUAK}}': data.iraupena,
      '{{EKIPOA}}': CONFIG.TEXTS.EKIPOA.TABLE[data.ekipo.type],
      '{{EKIPO_PREZIOA}}': Utils.formatEuro(data.ekipo.price),
      '{{IRAUPEN_PREZIOA}}': Utils.formatEuro(pricing.iraupenPrezioa),
      '{{SUBTOTALA}}': Utils.formatEuro(pricing.subtotala),
      '{{IVA}}': Utils.formatEuro(pricing.iva),
      '{{TOTALA}}': Utils.formatEuro(pricing.totala),
    };

    const MAX_GEHIGARRIAK = 3;
    for (let i = 0; i < MAX_GEHIGARRIAK; i++) {
      const g = data.data_gehigarriak[i] || {};
      map[`{{GEHIGARRI_${i + 1}}}`] = g.text || "";
      map[`{{G_PREZIO_${i + 1}}}`] = g.price != null ? Utils.formatEuro(g.price) : "";
    }

    let nombreFinal;
    let descriptionData = {};
    if (type === 'aurrekontua') {
      ({ descriptionData, nombreFinal, folder } =
        this.createAurrekontua(data, rawData, folderId));
    } else if (type === 'faktura') {
      ({ nombreFinal, folder } = this.createFaktura(rawData, map, folderId));
    } else {
      nombreFinal = this.createKontratua(map, rawData, data);
    }

    const copy = DriveApp.getFileById(templateId).makeCopy(nombreFinal, folder);
    const doc = DocumentApp.openById(copy.getId());
    const body = doc.getBody();
    Object.entries(map).forEach(([k, v]) => body.replaceText(k, v || ''));
    doc.saveAndClose();

    const pdfFile = folder.createFile(copy.getAs(MimeType.PDF)).setName(`${nombreFinal}.pdf`);
    pdfFile.setDescription(JSON.stringify(descriptionData));

    if (!data.word) copy.setTrashed(true);

    return {
      id: pdfFile.getId(),
      name: nombreFinal,
      viewUrl: `https://drive.google.com/file/d/${pdfFile.getId()}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${pdfFile.getId()}`
    };
  },

  /**
   * Construye el nombre, la carpeta y los metadatos de un presupuesto.
   * @param {Object} data Datos normalizados del presupuesto.
   * @param {Object} rawData Datos originales que se guardarán como descripción.
   * @param {string} folderId Carpeta raíz de presupuestos.
   * @returns {{descriptionData: Object, nombreFinal: string, folder: Object}} Datos para generar el archivo.
   */
  createAurrekontua(data, rawData, folderId) {
    let nombreFinal = data.dokumentuIzena;
    if (data.incluirIraupena) nombreFinal += ` - ${data.iraupena}h`;
    if (data.incluirEkipoa) nombreFinal += ` - ${CONFIG.TEXTS.EKIPOA.TITLE[data.ekipo.type]}`;
    if (data.incluirHaizeak) nombreFinal += ` - Haizeak`;
    
    const emitidoFolder = getOrCreateEmitidoFolder(folderId, data.date.urtea, "")

    const descriptionData = { ...rawData };

    delete descriptionData.word;
    delete descriptionData.incluirEkipoa;
    delete descriptionData.incluirHaizeak;
    delete descriptionData.incluirIraupena;

    return { descriptionData, nombreFinal, folder: emitidoFolder };
  },
  
  /**
   * Añade número y datos de facturación a los marcadores de la plantilla.
   * @param {Object} rawData Datos del cliente y del evento.
   * @param {Object} map Marcadores del documento que se completarán.
   * @param {string} folderId Carpeta raíz de facturas.
   * @returns {{nombreFinal: string, folder: Object}} Nombre y carpeta de destino.
   */
  createFaktura(rawData, map, folderId) {
    const hoy = new Date();
    const dd = String(hoy.getDate()).padStart(2, '0');
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const yyyy = hoy.getFullYear();

    const numFakt = getNextFacturaNumber(folderId);
    const { year, quarter } = getCurrentYearAndQuarter(hoy);
    const emitidoFolder = getOrCreateEmitidoFolder(folderId, year, quarter);

    map['{{FAKTURA_ZBK}}'] = numFakt;
    map['{{DATA_ESP}}'] = `${dd}-${mm}-${yyyy}`;
    map['{{DATA_EUS}}'] = `${yyyy}-${mm}-${dd}`;
    map['{{BEZEROA}}'] = rawData.bezeroa;
    map['{{IFK}}'] = rawData.ifk;
    map['{{HELBIDEA}}'] = rawData.helbidea;

    const nombreFinal = `${numFakt} ${rawData.herria}`;
    return { nombreFinal, folder: emitidoFolder };
  },

  /**
   * Completa los datos del cliente, fecha y horarios de un contrato.
   * @param {Object} map Marcadores de la plantilla que se completarán.
   * @param {Object} rawData Datos del cliente y de los pases.
   * @param {Object} data Datos normalizados del evento.
   * @returns {string} Nombre final del contrato.
   */
  createKontratua(map, rawData, data) {
    let nombreFinal = data.dokumentuIzena;

    const hoy = new Date();
    const dd = String(hoy.getDate())
    const mm = CONFIG.TEXTS.MESES.ES[hoy.getMonth()];
    const yyyy = hoy.getFullYear();

    map['{{BEZEROA}}'] = rawData.bezeroa;
    map['{{IFK}}'] = rawData.ifk;
    map['{{HELBIDEA}}'] = rawData.helbidea;
    map['{{REPRESENTANTE}}'] = rawData.ordezkaria;
    map['{{ACTUAL_EGUNA}}'] = dd;
    map['{{ACTUAL_MES}}'] = mm;
    map['{{ACTUAL_URTEA}}'] = yyyy;
    map['{{DATA}}'] = `${data.date.eguna}/${data.date.hila}/${data.date.urtea}`;
    map['{{IRAUPENA}}'] = Number(data.iraupena)*60

    const [pase1, pase2] = rawData.ordutegia;

    const [inicio1, fin1] = pase1;
    const [inicio2, fin2] = pase2;

    const text = !inicio2 || !fin2
      ? `desde las ${inicio1}h hasta las ${fin1}h (con un descanso de 30 minutos incluído).`
      : `desde las ${inicio1}h hasta las ${fin1}h y desde las ${inicio2}h hasta las ${fin2}h.`;

    map['{{ORDUTEGIA_TEXT}}'] = text;

    return nombreFinal
  }
};

/**
 * Obtiene o crea la carpeta de emitidos del año y trimestre indicados.
 * @param {string} folderID Identificador de la carpeta raíz.
 * @param {string|number} year Año de la carpeta.
 * @param {number|string} quarter Trimestre; vacío para devolver solo la carpeta anual.
 * @returns {Object} Carpeta de Drive de destino.
 */
function getOrCreateEmitidoFolder(folderID, year, quarter) {
  const root = DriveApp.getFolderById(folderID);

  const quartersText = {
    1: '1er trimestre',
    2: '2o trimestre',
    3: '3er trimestre',
    4: '4o trimestre'
  };

  let emitidoFolder = getOrCreateSubfolder(root, String(year));
  if (quarter) {
    emitidoFolder = getOrCreateSubfolder(emitidoFolder, quartersText[quarter]);
    emitidoFolder = getOrCreateSubfolder(emitidoFolder, 'Emitidos');
  }

  return emitidoFolder;
}

/**
 * Busca una subcarpeta por nombre o la crea si aún no existe.
 * @param {Object} parentFolder Carpeta de Drive donde buscar.
 * @param {string} name Nombre de la subcarpeta.
 * @returns {Object} Subcarpeta encontrada o recién creada.
 */
function getOrCreateSubfolder(parentFolder, name) {
  const folders = parentFolder.getFoldersByName(name);
  return folders.hasNext()
    ? folders.next()
    : parentFolder.createFolder(name);
}


/**
 * Calcula el año y el trimestre correspondientes a una fecha.
 * @param {Date} [date=new Date()] Fecha que se va a clasificar.
 * @returns {{year: number, quarter: number}} Año y trimestre del 1 al 4.
 */
function getCurrentYearAndQuarter(date = new Date()) {
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return { year, quarter };
}

/**
 * Extrae el número inicial de factura del nombre de un archivo.
 * @param {string} name Nombre del archivo.
 * @returns {number|null} Número encontrado o null si el nombre no coincide.
 */
function extractFacturaNumber(name) {
  const match = name.match(/^(\d{1,6})\s+/) || name.match(/^(\d{1,6})\./);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * Busca el número de factura más alto entre las carpetas de emitidos.
 * @param {Object} rootFolder Carpeta raíz de facturas en Drive.
 * @returns {number} Número máximo encontrado, o cero si no hay facturas.
 */
function getLastFacturaNumberFast(rootFolder) {
  let max = 0;
  const years = rootFolder.getFolders();

  while (years.hasNext()) {
    const quarters = years.next().getFolders();
    while (quarters.hasNext()) {
      const categories = quarters.next().getFolders();
      while (categories.hasNext()) {
        const category = categories.next();
        if (category.getName() !== 'Emitidos') continue;

        const files = category.getFiles();
        while (files.hasNext()) {
          const number = extractFacturaNumber(files.next().getName());
          if (number && number > max) max = number;
        }
      }
    }
  }

  return max;
}

/**
 * Devuelve el siguiente número de factura con seis dígitos.
 * @param {string} folderId Carpeta raíz donde se archivan las facturas.
 * @returns {string} Número correlativo, rellenado con ceros a la izquierda.
 */
function getNextFacturaNumber(folderId) {
  const rootFolder = DriveApp.getFolderById(folderId);

  const lastNumber = getLastFacturaNumberFast(rootFolder);
  return String(lastNumber + 1).padStart(6, '0');
}


/**
 * Envía a la papelera un documento de Drive.
 * @param {string} fileId Identificador del archivo que se eliminará.
 * @returns {void}
 */
function deleteDokumentua(fileId) {
  DriveApp.getFileById(fileId).setTrashed(true);
}

/**
 * Lista los PDF de presupuestos disponibles para importar a una factura.
 * @returns {Array<{id: string, name: string, url: string}>} Presupuestos encontrados.
 */
function obtenerPresupuestos() {
  const folderId = "1Rx0DGKlmVo1DvKwxrqprNsj4U_hno0Yf";
  const folder = DriveApp.getFolderById(folderId);
  const files = folder.getFilesByType(MimeType.PDF);
  const result = [];

  while (files.hasNext()) {
    const file = files.next();
    result.push({
      id: file.getId(),
      name: file.getName(),
      url: file.getUrl()
    });
  }

  return result;
}

/**
 * Recupera y deserializa los datos guardados en la descripción de un presupuesto.
 * @param {string} id Identificador del archivo en Drive.
 * @returns {Object} Datos originales del presupuesto.
 */
function obtenerDatosPresupuesto(id){
  const file = DriveApp.getFileById(id);
  return JSON.parse(file.getDescription());
}
