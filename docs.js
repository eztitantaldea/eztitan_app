/**
 * Generación del presupuesto en Google Docs.
 * Crea una copia de la plantilla, reemplaza los marcadores
 * y exporta el resultado final en PDF.
 */

const Docs = {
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

function getOrCreateSubfolder(parentFolder, name) {
  const folders = parentFolder.getFoldersByName(name);
  return folders.hasNext()
    ? folders.next()
    : parentFolder.createFolder(name);
}


function getCurrentYearAndQuarter(date = new Date()) {
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return { year, quarter };
}

function extractFacturaNumber(name) {
  const match = name.match(/^(\d{1,6})\s+/) || name.match(/^(\d{1,6})\./);
  return match ? parseInt(match[1], 10) : null;
}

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

function getNextFacturaNumber(folderId) {
  const rootFolder = DriveApp.getFolderById(folderId);

  const lastNumber = getLastFacturaNumberFast(rootFolder);
  return String(lastNumber + 1).padStart(6, '0');
}


function deleteDokumentua(fileId) {
  DriveApp.getFileById(fileId).setTrashed(true);
}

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

function obtenerDatosPresupuesto(id){
  const file = DriveApp.getFileById(id);
  return JSON.parse(file.getDescription());
}
