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
| Importar | Carga unha viaxe completa desde un JSON (ficheiro ou texto pegado) |

Para ver a app con datos, toca **Ver un exemplo** (ou Axustes > Cargar exemplo). Todo o exemplo é inventado.

## Importar unha viaxe (JSON)

**Axustes > Importar viaxe (JSON)**, ou **Importar (JSON)** na pantalla inicial baleira. Podes escoller un ficheiro ou pegar o texto.

- Un ficheiro de viaxe (formato de abaixo) **substitúe** a viaxe actual. A app pregunta antes.
- Unha copia feita con **Exportar copia** **fusiónase** coa viaxe actual.
- As datas van sempre como `AAAA-MM-DD` e as horas como `HH:MM`. Todo é opcional agás `title` (e `date` nos eventos).

```json
{
  "trip": { "dest": "Azores", "start": "2027-03-18", "end": "2027-03-27",
            "agency": "Nome", "agencyPhone": "+34 600 000 000", "guide": "", "guidePhone": "",
            "emergency": "", "agencyNotes": "Que inclúe...", "fuelL100": 6.5, "fuelPrice": 1.6 },
  "events": [
    { "kind": "fly", "by": "eu", "date": "2027-03-21", "time": "10:00", "endTime": "12:30",
      "title": "Voo Lisboa → Ponta Delgada", "from": "Lisboa (LIS)", "to": "Ponta Delgada (PDL)",
      "ref": "ABC123", "checkinH": 24 },
    { "kind": "stay", "by": "axencia", "date": "2027-03-21", "endDate": "2027-03-27", "title": "Hotel" },
    { "kind": "drive", "date": "2027-03-18", "time": "08:00", "title": "Ir a Lisboa",
      "from": "Santiago", "to": "Lisboa", "km": 600, "mins": 330, "tolls": 30 }
  ],
  "payments": [ { "title": "Resto da viaxe", "amount": 500, "due": "2027-02-15", "paid": false },
                { "kind": "cancel", "title": "Cancelación gratuíta", "due": "2027-01-31" } ],
  "carry": [ { "cat": "Roupa", "title": "Chubasqueiro" }, "Batería externa" ],
  "buy": [ { "title": "Adaptador", "price": 12, "by": "2027-03-01", "atDest": false } ],
  "docs": [ { "kind": "id", "title": "DNI", "expires": "2030-05-01" } ],
  "tasks": [ { "title": "Encher o formulario da axencia", "due": "2026-12-20" } ]
}
```

| Campo | Valores |
|---|---|
| `kind` (eventos) | `fly`, `transfer`, `car`, `drive`, `stay`, `meet`, `tour`, `meal`, `free`, `other` |
| `by` | `axencia` ou `eu` |
| `kind` (docs) | `passport`, `id`, `visa`, `licence`, `insurance`, `health`, `other` |
| `cat` (levar) | `Documentos`, `Roupa`, `Hixiene`, `Saúde`, `Electrónica`, `Outros` |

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
