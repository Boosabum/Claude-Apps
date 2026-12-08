# Ludoteca

PWA para elegir a qué jugar entre tus juegos de mesa. Lee tu colección de BoardGameGeek, filtra y tira un dado por ti. Estilo «Cartón y meeples».

URL prevista (GitHub Pages): `https://boosabum.github.io/Claude-Apps/juegos/`

## Funciones

| ID | Función |
|---|---|
| L1 | Lista con portada, nombre, año, descripción breve, jugadores, best, duración, edad, ranking y weight en meeples |
| L2 | Filtros: jugadores (con «solo best»), duración máxima, weight (ligero, medio, duro, muy duro), edad de la persona más joven, top N del ranking de BGG y búsqueda por nombre |
| L3 | Orden: nombre, ranking, weight, duración, jugadores o «menos jugados» |
| L4 | **Elige por mí**: sortea entre los juegos filtrados; los que llevas más tiempo sin jugar tienen más papeletas |
| L5 | Última partida: botón «Jugado hoy», fecha editable y última partida registrada en BGG (se usa la más reciente) |
| L6 | Comentarios propios y descripción propia en español, que sustituye a la de BGG y no se pierde al actualizar |
| L7 | Datos de BGG bajo demanda con una GitHub Action: toda la colección o solo ciertos IDs |
| S1 | Sincronización de tus notas con `ludoteca.json` en Google Drive (mismo sistema que FIN·OS) |
| S2 | Exportar e importar notas en JSON, modo demo y funcionamiento sin conexión |
| S3 | Varios usuarios: cada colección de BGG tiene su archivo y su enlace para compartir (`?u=usuario`) |

## Cómo llegan los datos

```
Tú pulsas «Actualizar desde BGG»
  -> GitHub Action (con tu token de BGG guardado como secreto)
  -> descarga colección + fichas + partidas registradas
  -> guarda juegos/data/users/<usuario>.json y las miniaturas en juegos/data/img/
  -> GitHub Pages publica el cambio y la app lo lee
```

El token nunca está en el código ni en el navegador. La app no llama a BGG directamente: BGG exige token desde otoño de 2025.

Tus comentarios, descripciones y partidas **no** están en el repositorio. Se guardan en el móvil y, si lo activas, en tu Google Drive.

## 1. Poner la app en marcha (una sola vez)

1. **Fusiona esta rama en `main`.** La Action solo aparece en GitHub cuando el archivo del workflow está en la rama principal.
2. GitHub Pages ya está activo para FIN·OS, así que la app se publica sola en `.../Claude-Apps/juegos/`.

## 2. Token de BGG (una sola vez)

1. Entra en <https://boardgamegeek.com/applications> con tu cuenta de BGG.
2. Registra una aplicación de uso **no comercial** (por ejemplo, nombre `Ludoteca`, uso personal).
3. Cuando BGG la apruebe, crea un **token** y cópialo. No sé cuánto tarda la aprobación.
4. En GitHub: **Settings > Secrets and variables > Actions > New repository secret**.
   - Name: `BGG_TOKEN`
   - Secret: el token
5. Los términos de BGG prohíben usar sus datos para entrenar IA y piden un uso no comercial. Esta app cumple ambas cosas.

## 3. Actualizar los datos

Desde la app: **Ajustes > Actualizar desde BGG**. Se abre GitHub:

1. Pulsa **Run workflow**.
2. Deja **IDs** vacío para traer toda tu colección (solo juegos en propiedad, sin expansiones).
3. O escribe IDs separados por comas para actualizar o añadir solo esos. El ID es el número de la URL del juego en BGG: `boardgamegeek.com/boardgame/266192/wingspan`.
4. Vuelve a pulsar **Run workflow**.
5. Espera a que acabe (con 100 juegos, unos 2-3 minutos, porque BGG pide ir despacio) y a que Pages publique (1-2 minutos más).
6. En la app: **Ajustes > Recargar datos**.

Desde el móvil funciona igual con la app de GitHub o el navegador, con tu sesión de GitHub iniciada.

Los juegos que añades por ID y que no están en tu colección de BGG se conservan en las actualizaciones completas. Los que quitas de tu colección en BGG desaparecen de la lista, pero tus notas se guardan por si vuelven.

## 4. Compartir la app con otra persona

1. Lanza la Action con su usuario de BGG en el campo **Usuario de BGG** (IDs vacío). Se guarda en `data/users/<su_usuario>.json` y no toca tu colección.
2. Pásale su enlace: `https://boosabum.github.io/Claude-Apps/juegos/?u=<su_usuario>`. También lo copia **Ajustes > Copiar enlace para compartir**.
3. La persona lo abre en Chrome e instala la app. El usuario queda recordado, así que la app instalada abre siempre su colección.
4. Para actualizar su colección, vuelve a lanzar la Action con su usuario. Solo puede hacerlo quien tenga acceso al repositorio.

Notas:
- Cada uno ve su colección en su móvil, con sus comentarios y partidas. Si abres el enlace de otra persona en tu móvil, tu app cambia a su colección: vuelve a la tuya en **Ajustes > Ludoteca de**.
- Las peticiones a BGG usan tu token.
- Para usar Drive, su Gmail tiene que estar en **Usuarios de prueba** de tu proyecto de Google Cloud (Google Auth Platform > Público), y necesita tu Client ID.

## 5. Google Drive (opcional)

**Ajustes > Google Drive**: pega el mismo Client ID de FIN·OS. El origen `https://boosabum.github.io` ya está autorizado, así que no hay que tocar Google Cloud. Crea `ludoteca.json` en tu Drive.

## Qué significa cada dato

| Dato | Origen en BGG | Nota |
|---|---|---|
| Best | Encuesta «Suggested number of players» | Cuenta como best el número de jugadores donde «Best» tiene más votos que «Recommended» y que «Not recommended». Si la encuesta no está, se usa el resumen «Best with...» de BGG |
| Weight | Media de votos de complejidad (1-5) | Sin votos, aparece como «sin weight» |
| Ranking | Board Game Rank general | Los juegos sin ranking quedan fuera del filtro «Top N» |
| Duración | Tiempo de juego de la ficha | El filtro usa el tiempo máximo |
| Edad | Edad mínima del editor | |
| Última partida | La más reciente entre la app y tus partidas registradas en BGG | |

## Easter eggs

Pistas: el dado del logo se puede tirar, tres seises seguidos tienen premio, el buscador entiende alguna palabra mágica y la indecisión tiene consecuencias.

## Desarrollo

Sin build. HTML, CSS y módulos ES.

```bash
cd juegos && python3 -m http.server 8000
```

Script de datos en local (necesita Node 20+ y tu token):

```bash
cd juegos/tools && npm ci && BGG_TOKEN=xxxx node bgg-sync.mjs
```
