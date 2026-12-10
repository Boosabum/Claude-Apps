# Roteiro · A túa viaxe

PWA para ter toda a viaxe nun só sitio: programa da axencia, pagos, equipaxe, documentos e tarefas. Funciona sen conexión, garda os datos no teléfono e sincroniza cun ficheiro do teu Google Drive.

URL prevista (GitHub Pages): `https://boosabum.github.io/Claude-Apps/viaxes/`

## Funcións

| Sección | Que fai |
|---|---|
| Inicio | Billete coa conta atrás ata a saída, avisos, próximos pagos, próximas tarefas, o primeiro día do programa e o estado da equipaxe |
| Modo día da viaxe | Durante a viaxe, Inicio mostra o día (p. ex. "Día 2 de 8"), o seguinte evento cunha conta atrás e os teléfonos da axencia e do guía á vista |
| Programa | Día a día: voos, traslados, coche de aluguer, traxectos en coche, aloxamentos, encontros, visitas e tempo libre. Cada evento marca se o organiza a axencia ou ti |
| Detector de ocos | Avisa de noites sen aloxamento, días baleiros, dous hoteis a mesma noite e eventos que se pisan (p. ex. recoller o coche antes de aterrar) |
| Pagos | Liña de tempo dos pagos (reserva, segundo pago, resto...), prazos de cancelación gratuíta, previsión total e fianzas retidas |
| Estrada | Por traxecto: paradas cada 2 horas, chegada estimada, combustible, peaxes e ligazón a Google Maps |
| Equipaxe | Dúas listas: **Levar** (por categorías, con lista básica) e **Mercar** (prezo, data límite ou "no destino") |
| Documentos | Caducidades. Avisa se un documento caduca antes da volta, ou se o pasaporte ten menos de 6 meses de validez despois da volta |
| Tarefas T-menos | Xéranse soas a partir das túas reservas: facturación en liña, levar o carné, descargar mapas, pagar, mercar, renovar o pasaporte... e podes engadir as túas |
| Google Drive | Sincronización con `roteiro.json` |

Para ver a app con datos, toca **Ver un exemplo** (ou Axustes > Cargar exemplo). Todo o exemplo é inventado.

## 1. Publicar en GitHub Pages

Se FIN·OS ou Ludoteca xa están publicadas, Roteiro publícase só ao fusionar esta rama en `main`. Se non:

1. Fusiona esta rama en `main`.
2. En GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, rama `main`, cartafol `/ (root)`.
3. Agarda 1-2 minutos e abre `https://boosabum.github.io/Claude-Apps/viaxes/`.

## 2. Instalar en Android

1. Abre a URL en **Chrome**.
2. Menú (⋮) > **Instalar aplicación**.
3. Ábrese a pantalla completa, coa súa icona, e funciona sen conexión.

## 3. Conectar Google Drive

Se xa tes un Client ID para FIN·OS ou Ludoteca, serve o mesmo (a orixe `https://boosabum.github.io` é a mesma). Pégao en **Axustes > Google Drive**.

Se non o tes:

1. Entra en <https://console.cloud.google.com/> e crea un proxecto.
2. **APIs e servizos > Biblioteca**: busca **Google Drive API** e preme **Habilitar**.
3. **Google Auth Platform** (pantalla de consentimento de OAuth): tipo **Externo**, modo **Proba**, e engade a túa conta de Gmail como usuaria de proba.
4. **Clientes > Crear cliente**: tipo **Aplicación web**, orixe de JavaScript autorizada `https://boosabum.github.io`.
5. Copia o **ID de cliente** e pégao en **Axustes > Google Drive**.

Como funciona:

- Permiso `drive.file`: a app só ve os ficheiros que crea ela.
- Ao sincronizar descarga `roteiro.json`, fusiona elemento a elemento (gaña a edición máis recente e os borrados respéctanse) e volve subilo.
- Mentres dura o permiso de Google (1 hora), cada cambio súbese só aos 4 segundos. Despois, toca a icona da nube.

## Privacidade

Non fai falta gardar números de documentos: abonda co tipo e a data de caducidade. Os datos quedan no teléfono e, se o conectas, no teu Drive.

## Desenvolvemento

Sen build nin dependencias: HTML, CSS e módulos ES.

```bash
cd viaxes && python3 -m http.server 8000
```

Se cambias ficheiros, sube `VERSION` en `sw.js` para que os móbiles descarguen a versión nova.
