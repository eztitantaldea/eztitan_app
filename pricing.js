/**
 * Lógica de precios y cálculos económicos.
 * Determina el precio según duración, equipo y extras,
 * y calcula subtotal, IVA y total.
 */

class Pricing {
  /**
   * Carga la tabla de tarifas y deja los precios listos para consulta.
   * @param {string} spreadsheetId Identificador de la hoja de cálculo.
   */
  constructor(spreadsheetId) {
    try {
      const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
      const sheet = spreadsheet.getSheetByName('2027');
      if (!sheet) throw new Error('No existe la hoja de precios "2027".');

      const rowCount = Math.max(0, sheet.getLastRow() - 2);
      const rows = rowCount
        ? sheet.getRange(3, 2, rowCount, 8).getValues()
        : [];
      this.prices = this.parsePrices(rows);
    } catch (error) {
      console.error(`Error al cargar los precios: ${error.message}`);
      throw new Error(`No se pudieron cargar los precios: ${error.message}`);
    }
  }

  /**
   * Convierte las filas leídas de Sheets en mapas de duraciones y equipos.
   * @param {Array<Array<*>>} rows Filas desde las columnas B hasta I.
   * @returns {{duraciones: Object, equipos: Object}} Tarifas indexadas por clave.
   */
  parsePrices(rows) {
    const duraciones = {};
    const equipos = {};

    rows.forEach(row => {
      if (row[0] !== '' && row[0] != null) {
        duraciones[row[0]] = row[1];
      }

      if (row[3] !== '' && row[3] != null) {
        equipos[row[3]] = {
          baja: row[4],
          media: row[5],
          alta_laborable: row[6],
          alta_finde: row[7]
        };
      }
    });

    return { duraciones, equipos };
  }

  /**
   * Calcula el precio de duración, equipo, extras, IVA y total.
   * @param {Object} data Datos normalizados por FormParser.
   * @returns {{iraupenPrezioa: number, subtotala: number, iva: number, totala: number}} Desglose calculado.
   */
  calculate(data) {
    const iraupenPrezioa =
      this.prices.duraciones[data.iraupena] + data.prezioGehigarria;
    const subtotala = data.data_gehigarriak.reduce(
      (total, extra) => total + extra.price,
      iraupenPrezioa + data.ekipo.price
    );
    const iva = Math.ceil(subtotala * CONFIG.IVA * 100) / 100;

    return {
      iraupenPrezioa,
      subtotala,
      iva,
      totala: subtotala + iva
    };
  }
}
