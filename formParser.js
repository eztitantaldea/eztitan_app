/**
 * Lectura y normalización de los datos del formulario.
 * Convierte las respuestas crudas de Google Forms en un objeto
 * estructurado y listo para usar en el resto del sistema.
 */

const FormParser = {
  /**
   * Normaliza los campos del formulario y añade equipo, temporada y extras.
   * @param {Object} v Valores originales enviados por el formulario.
   * @param {Pricing} pricing Tarifas usadas para obtener el precio del equipo.
   * @returns {Object} Datos normalizados para cálculos y generación del documento.
   */
  parseFromObject(v, pricing) {

    const dateInfo = Dates.parse(v.dataInicio, v.dataFin);
    const temporada = Dates.obtenerTipoTemporada(v.dataInicio);
    const ekipoInfo = {
      type: v.ekipoa,
      price: pricing.prices.equipos[v.ekipoa][temporada]
    };
    const iraupena = String(v.iraupena);

    const data_gehigarriak = [];
    if (v.haizeak) {
      data_gehigarriak.push({
        text: CONFIG.TEXTS.GEHIGARRIAK.HAIZEAK,
        price: CONFIG.GEHIGARRIAK.HAIZEAK
      });
    }

    if (v.afaria) {
      data_gehigarriak.push({
        text: CONFIG.TEXTS.GEHIGARRIAK.AFARIA,
        price: CONFIG.GEHIGARRIAK.AFARIA
      });
    }

    return {
      herria: Utils.capitalize(v.herria),
      probintzia: Utils.capitalize(v.probintzia),
      iraupena,
      prezioGehigarria: 0,
      data_gehigarriak,
      incluirIraupena: v.incluirIraupena,
      incluirEkipoa: v.incluirEkipoa,
      incluirHaizeak: v.incluirHaizeak,
      dokumentuIzena: `${dateInfo.hila}_${dateInfo.egunaTitle} ${Utils.capitalize(v.herria)}`,
      ekipo: ekipoInfo,
      date: dateInfo,
      word: v.word === true
    };
  }
};
