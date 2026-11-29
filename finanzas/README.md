# FIN·OS · Finanzas Friki

PWA de finanzas personales con estética HUD orbital. Funciona offline, guarda los datos en el teléfono y se sincroniza con un archivo de tu Google Drive.

URL prevista (GitHub Pages): `https://boosabum.github.io/Claude-Apps/finanzas/`

## Funciones

| ID | Función |
|---|---|
| N1 | Registro en 3 toques: importe, categoría, guardar |
| N2 | Órbitas: suscripciones y pagos periódicos (semanal, mensual, anual, cada N días) que se registran solos |
| N3 | Categorías editables (icono, color, tipo) |
| N4 | Presupuesto global y por categoría |
| N5 | Pestañas Mes y Año |
| N6 | Exportar e importar JSON y CSV |
| S1 | Sincronización con `finanzas-friki.json` en Google Drive |
| S5 | Modo privado (ojo en la cabecera) |
| W1-W9 | Próximos cobros, proyección de cierre, mapa térmico diario, comparativa mensual, órbitas en horas de trabajo, metas de ahorro, top 5, flujo anual (Sankey), auditoría de suscripciones |
| F1-F5 | Consola (`>_`), Easter eggs, logros y racha, informe de misión anual, 3 temas |

El panel del mes se reordena y oculta con **Editar panel**.

## 1. Publicar en GitHub Pages

El plan gratuito de GitHub solo publica Pages desde repos **públicos**. Se publica el código, nunca tus datos.

1. Fusiona esta rama en `main`.
2. En GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. Espera 1-2 minutos y abre `https://boosabum.github.io/Claude-Apps/finanzas/`.

## 2. Instalar en Android

1. Abre la URL en **Chrome**.
2. Menú (⋮) > **Instalar aplicación** (o "Añadir a pantalla de inicio").
3. Se abre a pantalla completa, con icono propio, y funciona sin conexión.

## 3. Conectar Google Drive (unos 10 minutos, una sola vez)

1. Entra en <https://console.cloud.google.com/> y crea un proyecto (por ejemplo `fin-os`).
2. **APIs y servicios > Biblioteca**: busca **Google Drive API** y pulsa **Habilitar**.
3. **Google Auth Platform** (o "Pantalla de consentimiento de OAuth"):
   - Tipo de usuario: **Externo**.
   - Nombre de la app: `FIN·OS`. Correo de asistencia: el tuyo.
   - En **Público / Usuarios de prueba**, añade tu propia cuenta de Gmail.
   - Déjala en modo **Prueba**. No hace falta publicarla ni verificarla para uso personal.
4. **Clientes > Crear cliente**:
   - Tipo: **Aplicación web**.
   - **Orígenes de JavaScript autorizados**: `https://boosabum.github.io`
   - No hace falta URI de redirección.
5. Copia el **ID de cliente** (`xxxx.apps.googleusercontent.com`).
6. En la app: **Ajustes > Google Drive**, pega el Client ID y pulsa **Sincronizar ahora**.
7. Google te avisará de que la app no está verificada. Es tu propia app: pulsa **Continuar**.

### Cómo funciona la sincronización

- Permiso `drive.file`: la app **solo** ve los archivos que crea ella. No puede leer el resto de tu Drive.
- Crea `finanzas-friki.json`, visible en la raíz de tu Drive.
- Al sincronizar descarga el archivo, **fusiona** cambio a cambio (gana la versión más reciente de cada movimiento, y los borrados se respetan) y lo vuelve a subir.
- Google da un permiso de 1 hora en el navegador y renovarlo exige un toque tuyo. Mientras dura, cada cambio se sube solo a los 4 segundos. Después, pulsa el icono de la nube.
- Los cobros recurrentes llevan IDs deterministas: sincronizar desde dos dispositivos no los duplica.
- No edites el JSON a mano mientras la app está abierta en otro dispositivo.

## Easter eggs

No los voy a listar todos. Pistas:

- El logo tiene un motor oculto (7 toques rápidos).
- Los gestos clásicos de 1986 funcionan con el dedo: arriba, arriba, abajo, abajo, izquierda, derecha, izquierda, derecha.
- La consola entiende más de lo que dice `ayuda`.
- Ciertos importes y saldos tienen respuesta.

## Desarrollo

Sin build ni dependencias: HTML, CSS y módulos ES. Para probar en local:

```bash
cd finanzas && python3 -m http.server 8000
```

Si cambias archivos, sube `VERSION` en `sw.js` para que los móviles descarguen la versión nueva.
