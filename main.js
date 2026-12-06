/**
 * Puntos de entrada de la aplicación web (Apps Script).
 * Todo el routing vive en actions.js; la infraestructura compartida, en services.js.
 */

function doGet(e) {
  return handleGet(e);
}

function doPost(e) {
  return handlePost(e);
}