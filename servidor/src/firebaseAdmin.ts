import * as admin from 'firebase-admin';

// En la nube, Firebase da las credenciales solo. En un PC (scripts de mantenimiento), la clave se toma
// de la variable GOOGLE_APPLICATION_CREDENTIALS, que apunta fuera del repositorio:
//   C:\--CREDENCIALES APPS--\WMS\serviceAccount.json
// Nunca se busca dentro de la carpeta del proyecto.
if (!admin.apps.length) {
  admin.initializeApp();
}

export { admin };
