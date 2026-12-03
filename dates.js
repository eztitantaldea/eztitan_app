/**
 * Inprimakiko datak dokumentuetarako formateatu eta denboraldia zehazten du.
 */
const Datak = {
  /**
   * DD/MM/AAAA datak zatitu eta hilabete-izenak eransten ditu.
   * @param {string} hasieraData Hasierako data.
   * @param {string} [amaieraData] Aukerako amaiera-data.
   * @returns {Object} Egunak, hilabeteen izenak, hilabete-zenbakia eta urtea.
   */
  datakBanatu(hasieraData, amaieraData) {
    const [eguna, hilabeteZenbakia, urtea] = hasieraData.split('/');
    const [amaieraEguna] = amaieraData ? amaieraData.split('/') : [];
    const egunaIzenburua = amaieraEguna ? `${eguna}-${amaieraEguna}` : eguna;

    return {
      eguna: egunaIzenburua,
      egunaIzenburua,
      hilabeteaGaztelaniaz: KONFIGURAZIOA.TESTUAK.HILABETEAK.GAZTELANIA[hilabeteZenbakia - 1],
      hilabetea: KONFIGURAZIOA.TESTUAK.HILABETEAK.EUSKARA[hilabeteZenbakia - 1],
      hila: hilabeteZenbakia,
      urtea
    };
  },

  /**
   * Data baten tarifa-denboraldia zehazten du.
   * @param {string} data Sarrera-data, DD/MM/AAAA formatuan.
   * @returns {'baxua'|'ertaina'|'goikoLaneguna'|'goikoAsteburua'} Denboraldiaren gakoa.
   */
  denboraldiaLortu(data) {
    const [eguna, hilabetea, urtea] = data.split('/');
    const dataObjektua = new Date(`${hilabetea}/${eguna}/${urtea}`);
    const hilabeteZenbakia = dataObjektua.getMonth() + 1;
    const astekoEguna = dataObjektua.getDay();

    if ([4, 5, 10].includes(hilabeteZenbakia)) return 'ertaina';
    if (hilabeteZenbakia >= 6 && hilabeteZenbakia <= 9) {
      return astekoEguna <= 4 ? 'goikoLaneguna' : 'goikoAsteburua';
    }

    return 'baxua';
  }
};
