# Daily-Dashboard

Ein Board für das Daily: Pipeline-Ampel, Sprint-Stories, Merge Requests, Anwesenheit, Timebox —
dunkel, ohne Scrollen, mit einem Jahreszeiten-Theme, das sich alle drei Monate ändert.

Entwurf und Farbbegründung: [`design/ENTWURF.md`](design/ENTWURF.md).
Statisches Mockup ohne Build: [`design/mockup.html`](design/mockup.html).

## Burndown

`/api/burndown` liest `/rest/greenhopper/1.0/rapid/charts/scopechangeburndownchart` — denselben
Endpunkt, den Jiras eigenes Burndown benutzt. Er ist **undokumentiert** und gibt es nur auf Jira
Server/DC; die Rapid-View-ID ist dort die Board-ID aus `jira.boardId`. Ohne `boardId` (also bei
freiem JQL) gibt es keine Historie und der Endpunkt antwortet mit einem Fehler.

Der Proxy rechnet die Änderungsliste in eine Restkurve um (`src/server/burndown.ts`): jeder Eintrag
schiebt ein Issue in den Sprint oder heraus, ändert seine Schätzung oder kippt seine Spalte — die
Summe über alles, was noch im Sprint und nicht fertig ist, ist ein Punkt der Linie. Die Linie ist
eine **Treppe**, keine Schräge: zwischen zwei Änderungen brennt nichts ab, und eine Interpolation
würde Fortschritt an Tagen erfinden, an denen keiner war.

Die Ideallinie ist eine Gerade vom Umfang bei Sprintbeginn auf null bei Sprintende. Jiras eigene
Guideline knickt zusätzlich bei Scope-Änderungen und freien Tagen — für das Board ist die Gerade
die ehrlichere Vereinfachung, die Scope-Änderung steht als Zahl daneben.

## Aufbau

```
Browser (SPA, kein Token)
   │  /api/board /api/pipelines /api/mrs /api/sprint /api/epics
   │  /api/commits /api/calendar /api/avatar /api/burndown /api/me
   │  POST /api/issues/<key>/lane  POST /api/theme
   │  /api/questlog /api/questlog/pages/<id> (+ POST quests, accept, complete)
   ▼
Fastify-Proxy (persönliche Tokens der angemeldeten Person, versiegelt in Postgres)
   ├─► GitLab GraphQL  /api/graphql
   └─► Jira            /rest/api/{2|3} + /rest/agile/1.0
```

Die Tokens liegen ausschließlich im Proxy. Der Proxy cached je Endpunkt und liefert bei einem
Fehler den letzten erfolgreichen Stand weiter, damit das Board um 9:00 nicht leer ist.

`/api/avatar` holt Jira-Profilbilder, weil der Browser dafür keinen Token hat. Er nimmt nur
Adressen an, die auf der konfigurierten Jira-Instanz liegen — sonst wäre er ein offener Proxy, der
mit deinem Token fremde Ziele abfragt.

Die Bilder der Teilnehmer sucht der Proxy über `/user/search`, der Reihe nach mit `team[].email`,
dessen lokalem Teil vor dem `@` und zuletzt mit `name`. Die zweite Runde ist der wichtige Fall:
**Jira gibt die Mailadresse je nach Datenschutzeinstellung gar nicht heraus**, dann findet die
Suche danach niemanden, wohl aber nach dem Benutzernamen — und der ist meist genau dieser lokale
Teil. Genommen wird nur ein Treffer, der im Benutzernamen, Anzeigenamen oder in der Adresse
**genau** passt, oder der einzige Treffer überhaupt. Ein mehrdeutiger Vorname liefert bewusst
**kein** Bild, sondern die Anfangsbuchstaben: ein fremdes Gesicht im Daily fällt niemandem auf,
ein Kreis mit Kürzeln schon.

Bleibt jemand ohne Bild, steht im Proxy-Log, was versucht wurde und wie viele Treffer kamen:

```
Jira: kein Profilbild für Daniel (D.Dietrich@ceyoniq.com → 0, D.Dietrich → 0, Daniel → 3)
```

Durchweg `0` heißt: dem Token fehlt das globale Recht `Browse users`, oder der Benutzername sieht
anders aus — dann die Adresse durch den Jira-Benutzernamen ersetzen, `email` nimmt beides.

**Die Adresse verlässt den Proxy nicht.** `/api/board` liefert Name, Kürzel, Abwesenheit und
Bildadresse — `email` wird dort abgeschnitten (`forBoard` in `src/server/index.ts`).

| Pfad | Inhalt |
|---|---|
| `src/shared/` | Saison- und Ampellogik, ohne IO, von beiden Seiten genutzt |
| `src/server/` | Fastify-Proxy, GitLab- und Jira-Anbindung, Cache |
| `src/web/` | React-Oberfläche, Icons, Komponenten |
| `design/` | Entwurf, Mockup, Farbvalidator |

Ausgerollt wird nicht aus diesem Repository: das macht `daily-dashboard-kube` auf
`source.ceyoniq.com`. Dort liegen die echte Konfiguration, die Tokens und die Manifeste —
dieses Repository ist öffentlich und darf nichts davon enthalten.

## Kalender

**Stand 2026-10-23: nicht angebunden.** Das Panel bleibt leer, Abwesenheiten kommen aus der
Handliste `absences` (siehe „Urlaube eintragen").

### Warum der ICS-Weg ausfällt

Gebaut ist er für einen **veröffentlichten ICS-Link** (Outlook Web → Kalender → Veröffentlichen).
Den Knopf gibt es in unserem Tenant nicht, und laut IT soll es ihn auch nicht geben. Das ist
nachvollziehbar: ein veröffentlichter Link ist **unauthentifiziert** — wer ihn hat, liest den
Kalender, ohne sich anzumelden, ohne Protokoll und ohne Entzugsmöglichkeit außer dem Wechsel der
Adresse. Nicht weiter darauf drängen; der Weg unten ist der bessere Antrag.

Der Code bleibt, er ist nicht das Problem: `src/server/ics.ts` löst Serientermine auf (`FREQ`
täglich/wöchentlich/monatlich/jährlich, `INTERVAL`, `BYDAY`, `COUNT`, `UNTIL`, abgesagte
Einzeltermine über `EXDATE`). Steht irgendwann eine ICS-Adresse zur Verfügung — ein fremder
Kalender, ein Raumkalender, ein Export —, genügt weiterhin `CALENDAR_ICS_URL`.

Zwei bewusste Grenzen dieses Parsers:

- **Zeitzonen**: nur ein abschließendes `Z` wird als UTC gelesen. Eine `TZID`, die wir nicht
  auflösen können, gilt als Ortszeit — das Board läuft in derselben Zeitzone wie der Kalender.
- **Die ICS-Adresse ist das Geheimnis.** Wer sie hat, liest den Kalender. Sie gehört in die `.env`
  und nirgendwo sonst hin.

### Der eingeschlagene Weg: Microsoft Graph

Entschieden am 2026-10-23, **noch nicht gebaut**. Der Proxy holt sich selbst ein Token und liest
je Teammitglied `/v1.0/users/<mail>/calendarView`. Serientermine löst Graph selbst auf, der
ICS-Parser wird dafür nicht gebraucht.

Was die IT anlegen muss — genau das und nicht mehr:

| Schritt | Inhalt |
|---|---|
| App-Registrierung | nur für die eigene Organisation, kein Redirect nötig |
| Anwendungsberechtigung | `Calendars.Read` (**nicht** delegiert) samt Admin-Consent |
| Eingrenzung | `New-ApplicationAccessPolicy` auf genau die Postfächer aus `team[].email` |

Die Eingrenzung ist das Argument für den Antrag: ohne sie dürfte die App **jedes** Postfach im
Tenant lesen, mit ihr genau vier. Das ist nachweislich enger als ein veröffentlichter Link und
jederzeit entziehbar.

Zurück kommen drei Werte — Tenant-ID, Client-ID, Client-Secret. Die ersten beiden sind keine
Geheimnisse, das Secret schon und es verfällt; es gehört zu den Tokens, nicht in `config/`.

Offen, bis die Freigabe da ist: `src/server/graph.ts` gibt es noch nicht, `calendar.sources`
kennt noch keinen Graph-Typ, und `daily-dashboard-kube` reicht bislang nur `CALENDAR_ICS_URL`
durch.

## Einrichten

```bash
cp .env.example .env                                      # SETTINGS_KEY, DATABASE_URL eintragen
cp dashboard.config.json dashboard.config.local.json      # Gruppe, Ausschlussliste, Jira-Adresse, Team
$EDITOR dashboard.config.local.json
npm install
npm run dev                   # http://localhost:5180
```

`npm run dev` startet Vite und den Proxy gemeinsam. Vite leitet `/api` an `localhost:3399` weiter,
`/avatar` an `localhost:8089` (siehe Spielfigur).

Die `.env` wird über Nodes eingebautes `--env-file-if-exists` geladen — kein `dotenv`-Paket. Das
hängt an den Skripten `dev:api` und `start`; wer den Proxy von Hand startet, muss das Flag selbst
mitgeben. Im Container ist es nicht nötig: dort kommen die Variablen aus Compose.

## Im Container

```bash
docker compose up --build     # http://localhost:8088
```

Zwei Images aus diesem Repository: `Dockerfile.server` (Proxy) und `Dockerfile.web` (nginx mit dem
gebauten Bundle). Das dritte, `avatar`, kommt aus dem Nachbar-Repository `daily-dashboard-avatar`.
`dashboard.config.json` ist gemountet, nicht eingebacken — Datei ändern, `docker compose restart api`,
fertig. Die Tokens kommen aus `.env` neben der Compose-Datei.

| Variable | Wofür |
|---|---|
| `TZ` | entscheidet, welcher Tag „heute" ist — Vorgabe `Europe/Berlin`. Node bringt seine eigene Zeitzonendatenbank mit, im Alpine-Image muss dafür kein `tzdata` nachinstalliert werden |
| `CALENDAR_ICS_URL` | wird durchgereicht, weil `calendar.sources[].env` sie nennt. Fehlt sie, bleibt nur dieses Panel leer |
| `DASHBOARD_CONFIG_FILE` | welche Datei gemountet wird. **Ohne sie ist es die Beispieldatei** mit `Alice`, `Bob` und `example-group` — das Board bleibt dann leer. Für echte Daten auf `./dashboard.config.local.json` zeigen |
| `DOCKER_SUBNET` | Notausgang, Vorgabe `172.28.0.0/24` — siehe unten |
| `POSTGRES_PASSWORD` | Pflicht. Passwort der mitgelieferten Datenbank `db`; Compose baut daraus `DATABASE_URL` für den Proxy. Die Daten liegen im Volume `dashboard-db` — **wer es löscht, setzt alle Geldbeutel auf null** |

**Kein freier Adresspool.** Scheitert `docker compose up` an
`all predefined address pools have been fully subnetted`, liegen Catch-all-Routen auf dem Host
(`0.0.0.0/1` und `128.0.0.0/1`, typisch für einen VPN-Client). Docker überspringt jeden Pool, der
sich mit einer Host-Route überschneidet, und findet dann keinen. Das Compose-Netz hat deshalb ein
**festes Subnetz** statt automatischer Vergabe; kollidiert `172.28.0.0/24` auf deiner Maschine,
setze `DOCKER_SUBNET` in der `.env`. Gegenprobe, ob es wirklich daran liegt:
`docker network create probe` scheitert dann auch ohne jedes Projekt.

**Daemon in WSL, CLI unter Windows.** Läuft der Daemon in einer WSL-Distribution, gehören
Compose-Aufrufe **nach WSL hinein** — der Windows-CLI schickt sonst Windows-Pfade als
Bind-Mount-Quelle, die der Linux-Daemon nicht auflösen kann:

```bash
wsl -d Ubuntu -- bash -lc 'cd /mnt/c/.../daily-dashboard && docker compose up -d'
```

`docker compose config` druckt die Tokens im Klartext; zum reinen Prüfen `-q` anhängen.

### Anmeldung

Das Board steht hinter **Keycloak und oauth2-proxy**. Port 8088 gehört dem oauth2-proxy, `web`
hat keinen eigenen Port mehr. Wer nicht angemeldet ist, landet auf der Keycloak-Anmeldung.

```
Browser ─► oauth2-proxy :8088 ─┬─ /auth/…  ─► keycloak   (Anmeldeseiten ohne Login, Admin-Konsole nur mit)
                               └─ alles andere ─► web ─► api   (+ X-Forwarded-Email)
```

| Was | Wert lokal |
|---|---|
| Anmeldung | Ein Konto je Eintrag in `team` der gemounteten Config, angelegt vom Einweg-Dienst `dev-users` (`auth/dev-users.mjs`). Benutzername und Kennwort sind der Name in Kleinbuchstaben, also `alice`/`alice` |
| Admin-Konsole | <http://localhost:8088/auth/admin>, `admin`/`admin`, erst nach einer Board-Anmeldung erreichbar |
| Realm | `auth/daily-dashboard-realm.json`, dieselbe Datei rollt `daily-dashboard-kube` aus. Kein Host und kein Geheimnis darin, beides füllt Keycloak beim Import aus `DASHBOARD_URL` und `KC_CLIENT_SECRET` |
| Sitzung | 30 Tage im Realm, oauth2-proxy-Cookie 7 Tage mit stündlicher Auffrischung, damit der Wandbildschirm angemeldet bleibt |

Keycloak hängt unter `/auth` am **selben Origin** wie das Board. Browser und Container sehen damit
dieselbe Issuer-Adresse. Den Code löst oauth2-proxy direkt bei `keycloak:8080` ein
(`OAUTH2_PROXY_REDEEM_URL`), ohne den Umweg über `localhost`, das im Container der Container selbst
wäre.

**Wer bin ich?** `GET /api/me` liefert `{ viewer: { email, name, member } }`. `member` ist der
`team`-Eintrag mit derselben E-Mail (Groß- und Kleinschreibung egal) oder `null`. Ohne
oauth2-proxy davor, etwa bei `npm run dev`, ist `viewer` `null`. Das Profilfenster zeigt
„Angemeldet als …“ und „Abmelden“. Abmelden beendet auch die Keycloak-Sitzung
(`OAUTH2_PROXY_BACKEND_LOGOUT_URL`).

Den Header `X-Forwarded-Email` setzt **nur** oauth2-proxy. Schickt der Browser selbst einen,
überschreibt oauth2-proxy ihn mit dem angemeldeten Konto. Deshalb darf `web` keinen eigenen
Port und keine eigene Ingress haben.

Mit GitLab und Jira spricht das Board **nur mit den persönlichen Tokens der angemeldeten
Person** ([ADR 0007](docs/decisions/0007-nur-persoenliche-tokens-kein-gemeinsamer-token.md)).
Einen gemeinsamen Token gibt es nicht mehr. Ohne Anmeldung oder ohne hinterlegten Token bleiben
die Kacheln leer und nennen den Grund.

Für einen späteren Cluster-Einsatz: `API_UPSTREAM` auf `<service>.<namespace>:3399` und
`AVATAR_UPSTREAM` auf `<service>.<namespace>:8080` setzen,
`BASE_PATH` als Build-Argument, falls die Anwendung unter einem Unterpfad hängen soll.

## Konfiguration

Gelesen wird, in dieser Reihenfolge: `DASHBOARD_CONFIG_JSON` (die ganze Konfiguration als
Umgebungsvariable — so kommt sie im Cluster an), `DASHBOARD_CONFIG` (Pfad),
`dashboard.config.local.json`, `dashboard.config.json`.

Die eingecheckte `dashboard.config.json` ist ein **Beispiel mit neutralen Werten**. Namen,
Mailadressen und interne Adressen gehören in die nicht versionierte
`dashboard.config.local.json` — dieses Repository ist öffentlich.

| Schlüssel | Wirkung |
|---|---|
| `gitlab.groups` | Gruppen, deren Projekte die Ampel einsammelt — **vollständiger Pfad** samt Obergruppe, also `ceyoniq/fe/ki`, nicht `fe/ki` |
| `gitlab.exclude` | Ausschlussliste, Glob auf demselben vollen Pfad (`ceyoniq/fe/ki/oobabooga*`) |
| `gitlab.staleAfterDays` | ab wann eine alte Pipeline als „ruhend" gilt statt grün |
| `gitlab.hideWithoutPipeline` | Vorgabe `true`: Projekte ohne Pipeline auf dem Default-Branch kommen gar nicht auf die Ampel. Eine *alte* Pipeline bleibt sichtbar — nur „nie gebaut" fliegt raus |

**Ein offenes manuelles Gatter ist kein Fehler.** `manual` und `scheduled` heißen: alle
automatischen Jobs sind durch, jemand muss noch einen Knopf drücken. Die Farbe bleibt deshalb
grün, der Chip trägt stattdessen ein Pausezeichen. Gelb bleibt `canceled` und `skipped` — da hat
jemand eingegriffen oder etwas ist ausgefallen.

Bleibt ein Projekt gelb, obwohl du es für grün hältst: **über den Chip fahren.** Im Tooltip steht
GitLabs eigener Klartext und daneben der technische Status. `gitlab.forceGood` nimmt eine Liste
dieser Werte und zeigt sie trotzdem grün — ein bewusster Notausgang, kein Standard.

Welcher Lauf die Ampelfarbe bestimmt, entscheidet `newestOnRef` in `src/server/gitlab.ts`: unter
allen Pipelines des Default-Branch gewinnt die mit dem **jüngsten `updatedAt`**. Das ist wichtig,
weil ein wiederholter Job die Pipeline aktualisiert, ohne sie neu anzulegen. Kind-Pipelines,
Merge-Request-Läufe und externe Läufe bleiben außen vor — die gehören nicht zum Branch-Build.
| `jira.weekComponents` | Jira-Komponenten, nach denen das Storyboard waagerecht geteilt wird (`["Woche 1", "Woche 2"]`). Vorgänge ohne eine davon landen in einem eigenen Band am Ende |
| `jira.flavor` | `auto`, `server` oder `cloud` — bestimmt API-Pfad und Anmeldeverfahren |
| `jira.boardId` / `jira.jql` | entweder aktiver Sprint eines Boards oder freie Abfrage |
| `jira.storyPointsField` | leer lassen: erst fragt das Board, womit es schätzt (`/board/<id>/configuration`), erst danach wird nach dem Feldnamen gesucht |
| `theme.name` | Vorgabe für die Überschrift über den Epics, das laufende Quartals-Theme — gilt nur für das Board aus der Datei. Ein Klick auf die Überschrift ändert sie **für das gerade gezeigte Board**: der Name liegt dann in Postgres (Tabelle `setting`, Schlüssel `theme.name:<Board>`) und hat dort Vorrang vor diesem Wert. Leeren setzt zurück, ohne Namen steht dort „Theme dieses Quartals“. Den „Später“-Klick der Erinnerung merkt sich der Browser ebenfalls je Board. Ohne `DATABASE_URL` lässt sich nichts speichern |
| `theme.reminderLeadMonths` | Vorlauf der Theme-Erinnerung, Vorgabe 1 Monat |
| `team` | Namen und Abwesenheiten. `gitlabUser: true` heißt **„das bin ich"** → der Proxy liest `/events` des Token-Besitzers. Ein **String** ist ein Benutzername → `/users/<name>/events`. `false` oder weggelassen → für diese Person werden keine Commits geholt |

> **`gitlabUser: true` steht und fällt mit dem Token, nicht mit der Umgebung.** Es bindet
> die Commits an den Besitzer des Tokens. Ist das ein Gruppen- oder Projekt-Token, ist der
> Besitzer dessen Bot-Benutzer, und der hat keine Pushes — das Board bleibt stumm leer,
> obwohl Token und Konfiguration gültig sind. Ist es dagegen der **eigene PAT**, ist `true`
> auch im Deployment die richtige und oft die **einzige** Wahl: der Umweg über den
> Benutzernamen zeigt nur, was der fragende Token sehen darf, und das schließt fremde
> Beiträge in privaten Projekten aus. Wem der Token gehört, sagt der Proxy selbst — siehe
> „Wenn unter einem Namen nichts steht".

| `jira.epicsBoardId` | Board-Nummer aus `…/RapidBoard.jspa?rapidView=<Zahl>`. Der Proxy liest den **Filter des Boards** und baut daraus die Abfrage — so gilt derselbe Bereich wie im Board |
| `jira.epicsStatusCategories` | welche Epics gezeigt werden; Vorgabe `["indeterminate"]` = **In Progress**, also das laufende Theme |
| `jira.epicsJql` | gesetzt überschreibt es Board und Status komplett. **Die tatsächlich gesendete Abfrage steht im Board** hinter dem Abzeichen `JQL` neben der Überschrift — darüberfahren genügt |
| `jira.epicsLimit` | wie viele Epics oben Platz haben (3–4) |
| `jira.laneStatus` | je Spalte eine Liste von **Zielstatus-Namen** für das Verschieben per Drag-and-drop. Leer gelassen nimmt der Proxy den ersten passenden Übergang — siehe „Stories verschieben" |
| `team[].email` | Dienstliche Adresse, mit der die Person in den angebundenen Systemen gefunden wird — heute das Jira-Profilbild. Weggelassen sucht der Proxy nach `name` und nimmt den Treffer nur, wenn er eindeutig ist. Ein Jira-Benutzername tut es auch, die Suche nimmt beides |
| `activity.hours` / `activity.perMember` | Rückblick in **Stunden** (Vorgabe 36) und wie viele **Repositories** je Person unter dem Namen stehen — siehe „Was habe ich gestern gemacht" |
| `activity.sinceLastWorkday` | Vorgabe **true**: der Rückblick reicht immer bis 0:00 des letzten Werktags, am Montag also bis Freitag |
| `calendar.sources` | je Person ein Eintrag `{ member, env, own }`. `env` nennt die **Umgebungsvariable**, in der die ICS-Adresse steht — die Adresse selbst bleibt in der `.env`, weil sie das Geheimnis ist |
| `calendar.absenceKeywords` | ganztägige Termine mit einem dieser Wörter im Titel gelten als Abwesenheit und überschreiben `team[].away` |
| `absences` | handgepflegte Urlaubsliste mit Zeitraum — siehe „Urlaube eintragen" |
| `theme.absenceLookaheadDays` | wie weit das Board auf kommende Urlaube vorausschaut, Vorgabe 14 Tage |

## Boards und Reiter

Wer in mehreren Teams arbeitet, legt sich mehrere Boards als **Reiter** an. Ab zwei Reitern steht
oben eine Leiste zum Wechseln; sie stellt das ganze Dashboard um — Team, Sprint, Burndown, Epics,
Ampel, Merge Requests und Commits. Die Wahl merkt sich der Browser unter `dashboard-board` und
schickt sie als Header `x-dashboard-board` an den Proxy; ein unbekanntes oder gelöschtes Board
fällt still auf den ersten Reiter zurück. Entscheidung und Abwägung:
[ADR 0003](docs/decisions/0003-boards-gemeinsam-mit-reitern-je-person.md).

Boards sind **gemeinsam**: einmal angelegt, kann jede angemeldete Person sie als Reiter nehmen, und
eine Änderung sehen alle, die es als Reiter haben. Je Person gespeichert ist nur, welche Reiter in
welcher Reihenfolge — der erste ist der, mit dem das Board startet. Die Vorgabe aus der Datei
heißt nach `boardName` (Vorgabe `Team`), ist ein Board wie jedes andere, aber nur lesbar; „Als
neues Board übernehmen“ macht eine bearbeitbare Kopie. Löschen geht nur, solange niemand sonst das
Board als Reiter hat.

**Teams aus Jira.** Ein Board kann sein Team aus Jira Insight beziehen: Feld „Team aus Jira“, der
Schlüssel des Objekts vom Typ „Service Team“, etwa `ITSM-26486`. Der Proxy liest dessen `Member`
und deren `E-Mail`, hält das eine Stunde und behält bei einem Fehler den letzten Stand. Wer im
Team steht, hat den Reiter **automatisch**; entfernen blendet ihn nur für diese Person aus, und
von Hand hinzugefügte Reiter bleiben auch nach dem Austritt. Die Team-Liste des Boards ergänzt den
GitLab-Benutzer (über Adresse oder Namen zugeordnet) und Gäste; „Mitglieder aus Jira übernehmen“
legt die fehlenden Zeilen dafür an. Auch ohne Insight-Team gibt jede Adresse in der Team-Liste
ihrer Person den Reiter. Abwägung: [ADR 0004](docs/decisions/0004-teams-aus-jira-insight-reiter-folgen-der-mitgliedschaft.md).

**Die eigenen Teams als Reiter.** Beim Besuch sucht der Proxy die Person über ihre Adresse in
Insight und nimmt jedes Team, das sie unter `Member` führt. Fehlt zu einem Team ein Board, legt er
eines an: Name des Teams, GitLab-Gruppen und Wochen-Komponenten aus der Datei, **ohne Jira-Board**
— Sprint und Epics bleiben leer, bis jemand die Board-Nummer einträgt. Hat die Person mindestens ein
Insight-Team, entfällt der automatische Reiter der Vorgabe aus der Datei. GitLab-Benutzer und
Abwesenheit holt sich ein Mitglied aus der Team-Liste der Datei, wenn Adresse oder Name passen.
„Team hinzufügen“ in den Einstellungen bietet alle Insight-Teams an, auch fremde; fehlt einem Team
das Board, legt `POST /api/settings/teams/:key/board` es auf dieselbe Weise an. Boards ohne
Insight-Team (etwa die alten persönlichen) stehen dort nicht zur Wahl.
Abwägung: [ADR 0005](docs/decisions/0005-reiter-sind-die-insight-teams-der-person.md).

| Schlüssel | Vorgabe | Wirkung |
|---|---|---|
| `jira.team` | — | Insight-Team der Vorgabe aus der Datei |
| `jira.insight.teamType` | `47` | Objekttyp der Teams |
| `jira.insight.memberAttribute` | `Member` | Attribut mit den Verweisen auf die Personen |
| `jira.insight.emailAttribute` | `E-Mail` | Attribut der Person mit der Adresse |

Das Zahnrad neben der Sprachwahl öffnet die Einstellungen; wer angemeldet ist und noch keinen
Reiter hat, bekommt sie beim ersten Besuch einmal von selbst; schließen merkt sich das für die
Person auf jedem Gerät (`user_settings.quiet`). Das Häkchen „Beim Laden fragen, ob der Timer starten
soll“ schaltet die Timer-Frage beim Start ab (`user_settings.prefs.timerAsk`).
„Meine Commits nicht zeigen“ (`user_settings.prefs.hideCommits`) gilt für alle, die das Board
ansehen, und auf jedem Board: Für die Person fragt das Board GitLab nicht mehr, ihre Spalte bleibt
leer, auch wenn ein GitLab-Benutzer eingetragen ist oder ihr der Token gehört. Zuordnung über die
Adresse der Team-Zeile; eine Zeile ohne Adresse lässt sich so nicht verbergen.
Gezeigt wird immer einer der eigenen Reiter: Fragt der Browser nach einem Board, das nicht darunter
ist, gilt der erste Reiter. Gespeichert wird in Postgres (`board`, `user_board`, Tokens in `user_settings`).

**Persönlich oder Board.** Was ein Board zeigt — Jira, GitLab, Team, Theme-Name — gilt für alle, die
es als Reiter haben. Was eine Person wählt — Sprache, Ton, Jahreszeit im Profil, Timer-Frage,
Reiter, Tokens, `quiet` — gehört ihr und folgt ihr auf jedes Gerät: Sprache, Ton, Jahreszeit und
Timer-Frage liegen in
`user_settings.prefs` (`GET`/`POST /api/settings/prefs`). Der Browser hält eine Kopie, damit die
Seite ohne Flackern startet; nach der Anmeldung gilt der Stand des Servers, und was nur der Browser
kennt, wird einmal hochgeladen. Ohne Anmeldung bleibt alles im Browser. Nur Bedienzustand bleibt
immer im Browser: gewählter Reiter, eingeklappte Bereiche, „Später“ bei der Theme-Erinnerung.
Abwägung: [ADR 0006](docs/decisions/0006-persoenliche-vorlieben-folgen-der-person.md).

| Feld | entspricht | Wirkung |
|---|---|---|
| Name des Boards | `boardName` | Beschriftung des Reiters |
| Gruppen, Ausschluss | `gitlab.groups`, `gitlab.exclude` | Ampel und Merge Requests |
| Sprint- oder Kanban-Board | `jira.boardId` | Scrum: aktiver Sprint mit Burndown. Kanban: Filter und Sub-Filter des Boards, Erledigtes nur 14 Tage, ohne Burndown |
| freie Abfrage | `jira.jql` | nur ohne Board |
| Epic-Board, Epic-Abfrage | `jira.epicsBoardId`, `jira.epicsJql` | Epic-Leiste oben |
| Wochen-Komponenten | `jira.weekComponents` | Bänder im Storyboard. Eine Woche ohne Vorgang ist ausgeblendet und erscheint nur als Ablageziel, solange eine Karte gezogen wird. Plant das Team ohne Wochen, bleibt das Feld leer — dann gibt es gar keine Bänder |
| Team | `team` | linke Spalte, Commits und Profilbilder; die Abwesenheit `away` erbt die Person aus der Datei, wenn der Name dort steht |

Heißt eine Komponente `Woche N`, zeigt die englische Oberfläche `Week N` — nur die Anzeige, in Jira
bleibt die Komponente, wie sie ist. Andere Komponentennamen erscheinen unverändert.

Adressen von GitLab und Jira, Spalten-Status, Questlog, Karte, Kalender und Urlaube bleiben in der
Datei und gelten für alle Boards.

**Persönliche Tokens** sind Pflicht. Das Board liest und schreibt nur mit ihnen, jede Person sieht
also genau das, was sie in GitLab und Jira selbst sehen darf. Tokens gelten für alle Reiter einer
Person. Auch die Insight-Teams, die automatischen Reiter und die Profilbilder hängen am
Jira-Token der Person, ohne ihn gibt es nur die Vorgabe aus der Datei. Wer mit eigenem GitLab-Token liest, dessen Commits kommen über den eigenen Benutzer — welche
Teamzeile das ist, erkennt der Proxy an der Adresse (oder deren Teil vor dem `@`), ein Häkchen
gibt es dafür nicht mehr, weil ein gemeinsames Board kein „ich“ kennt.
Ein gespeicherter Token geht nie zurück an den Browser — das Feld zeigt nur „hinterlegt“.
Versiegelt werden sie mit `SETTINGS_KEY` (mindestens 32 Zeichen). Fehlt der Schlüssel, lassen sich
Boards speichern, Tokens nicht, und das Board bleibt leer. **Wer den Schlüssel wechselt, macht alle
Tokens unlesbar.** Das Board liest dann nichts mehr, bis jede Person ihre Tokens neu hinterlegt; das
Log sagt `SETTINGS_KEY geändert?`.

Bei Jira Cloud nimmt der persönliche Token die Anmeldeadresse aus Keycloak als Benutzer.

## Töne

Das Rascheln von Questlog und Karte ist **aus**, bis jemand den Lautsprecher neben der Sprachwahl
einschaltet. Die Wahl folgt der angemeldeten Person (`user_settings.prefs.sound`); der Browser
hält eine Kopie unter `dashboard-sound` = `on`, ausschalten löscht sie. Neue Klänge gehören hinter dieselbe Abfrage (`soundOn()` in `src/web/sound.ts`).

## Ampel neu laden

Rechts in der Ampelzeile sitzt ein Knopf, der nur die Pipelines neu holt — ohne Neuladen der
Seite und ohne die übrigen Kacheln anzufassen. Er hängt am selben `/api/pipelines`, nur mit
`?fresh=1`.

Der Schalter ist nötig, weil der Proxy die GitLab-Antwort `cacheSeconds.gitlab` lang festhält
(Vorgabe 60 s, genau der Takt des Pollings): ein reines Neuladen im Browser bekäme meist
dieselbe zwischengespeicherte Antwort zurück, und der Knopf sähe kaputt aus. `fresh=1` setzt
die TTL für diesen einen Aufruf auf 0.

| Verhalten | Warum so |
|---|---|
| TTL 0 statt Cache leeren | Scheitert GitLab, greift weiterhin der Rückfall auf den letzten guten Stand (`stale`); ein geleerter Cache ließe die Ampel stattdessen in einen 502 laufen |
| Läuft bereits ein Abruf, wird dessen Ergebnis mitgenommen | Zwei gleichzeitige Sweeps über alle Gruppen kosten GitLab unnötig Arbeit |
| Der Knopf ist gesperrt, solange er dreht | Verhindert das Hämmern auf die teuerste Abfrage des Boards |
| Der Polling-Takt bleibt unberührt | Nach dem Knopfdruck läuft das Intervall weiter wie zuvor |

Die anderen Panels haben bewusst keinen: teuer und zeitkritisch ist allein die Ampel.

## Urlaube eintragen

Solange kein Teamkalender angebunden ist, stehen die Abwesenheiten mit Datum in `absences` —
eine flache Liste, chronologisch oder nicht, der Proxy sucht sich den passenden Eintrag selbst:

```json
{
  "absences": [
    { "member": "Timo", "from": "2026-10-20", "to": "2026-10-24" },
    { "member": "Julien", "from": "2026-12-22", "to": "2027-01-02" },
    { "member": "Daniel", "from": "2026-11-03", "label": "Fortbildung" }
  ]
}
```

| Feld | Regel |
|---|---|
| `member` | muss **wörtlich** einem `team[].name` entsprechen — ein Eintrag ohne Treffer bleibt wirkungslos |
| `from` / `to` | `YYYY-MM-DD`, **`to` zählt mit**: bis einschließlich diesem Tag ist die Person weg. `to` weglassen heißt „ein einzelner Tag" |
| `label` | optional, Vorgabe `Urlaub`. Steht so im Board, also auch `Fortbildung` oder `Elternzeit` |

Ein Eintrag mit kaputtem Datum (`20.10.2026`, `2026-10-20T00:00:00Z`) oder ohne `member` wird
**stillschweigend übergangen** — die übrigen bleiben gültig. Wer einen Urlaub einträgt und ihn
im Board nicht sieht, prüft zuerst Schreibweise des Namens und Datumsformat.

Wer heute dran ist, steht ausgegraut mit dem Label neben dem Namen und zählt nicht zum
`n / m` in der Kopfzeile. Wessen Urlaub bevorsteht, bekommt einen stillen Hinweis rechts —
`Urlaub ab morgen`, innerhalb einer Woche `Urlaub ab Di`, darüber hinaus `Urlaub ab 03.11.`.
Der Hinweis verschwindet, sobald die Person ohnehin als abwesend geführt wird.

Die Quellen überlagern sich in dieser Reihenfolge: **ICS-Kalender** schlägt **`absences`**
schlägt **`team[].away`**. Damit bleibt `team[].away` der datumslose Dauervermerk, während die
Urlaubsliste von selbst wieder abläuft. Welcher Tag „heute" ist, entscheidet die **Zeitzone des
Proxy-Prozesses**; die `docker-compose.yml` setzt dafür `TZ` auf `Europe/Berlin`. Ohne das liefe
der Container in UTC und der Urlaub wechselte im Sommer um 02:00 statt um Mitternacht.

Die Liste wird bei **jedem** `/api/board` neu ausgewertet, nicht zwischengespeichert; eine
geänderte `dashboard.config.json` braucht allerdings einen Neustart des Proxy, weil sie beim
Start gelesen wird.

## Was habe ich gestern gemacht

Unter jedem Namen stehen die Repositories, in denen diese Person zuletzt gearbeitet hat —
**eine Zeile je Repository**, nicht je Push. Darin der Titel des jüngsten Commits, und rechts
`×n`, wenn mehr als einer dazugehört. Für das Daily reicht das: der Name des Repositories genügt,
um sich zu erinnern, worum es ging.

Der Baum steht **offen**, ein Klick auf den Namen klappt ihn zu und wieder auf. Die Entscheidung
merkt sich `localStorage` unter `people-open`, und zwar nur als Abweichung: ein Name, der dort
nicht steht, ist offen. Zugeklappt als Vorgabe war ein Fehlgriff — der einzige Hinweis darauf,
dass etwas da ist, war ein Zähler in 10 px, und damit sah ein voller Tag aus wie ein leerer.

Läuft die Liste über die Kachelhöhe hinaus, scrollt sie — siehe „Was scrollt und wie die Leiste
aussieht".

Das Fenster hat zwei Untergrenzen, es gilt die **frühere** von beiden:

| Grenze | Schlüssel | Was sie leistet |
|---|---|---|
| Stundenschnitt | `activity.hours`, Vorgabe **36** | Nicht 24: wer um 9:00 vor dem Board steht, will den gestrigen Nachmittag sehen, und der liegt dann schon 18 Stunden zurück |
| Letzter Arbeitstag | `activity.sinceLastWorkday`, Vorgabe **an** | zieht den Schnitt auf **0:00 des letzten Werktags** vor, wenn er sonst später läge |

Die zweite Grenze gibt es wegen des Montags: 36 Stunden reichen von Montag 9:00 nur bis Samstag
21:00, und damit fällt der ganze Freitag heraus — ausgerechnet der Tag, den man bis zum Daily am
sichersten vergessen hat.

| Tag, 9:00 | nur Stunden | mit `sinceLastWorkday` |
|---|---|---|
| Dienstag–Freitag | vorvorgestern 21:00 | **unverändert** — die Stunden reichen ohnehin weiter zurück als 0:00 des Vortags |
| Montag | Samstag 21:00 | **Freitag 0:00** |
| Sonntag | Freitag 21:00 | **Freitag 0:00** |

Die Regel greift also nur dort, wo das Stundenfenster zu kurz wird, und ändert den Rest der Woche
nichts. Wer sie nicht will, setzt den Schlüssel auf `false`.

### Wenn unter einem Namen nichts steht

Ein leerer Eintrag hatte drei völlig verschiedene Ursachen und sah dreimal gleich aus. Deshalb
fragt der Proxy nach, **sobald ein Ereignis-Abruf leer zurückkommt** — im Normalfall kostet das
keine einzige zusätzliche Anfrage:

| Fall | Woran der Proxy ihn erkennt | Was im Board steht |
|---|---|---|
| Name falsch geschrieben | `/users?username=<name>` findet niemanden | `GitLab kennt keinen Benutzer „…" — der Token gehört „…"` |
| Name richtig, Token gehört derselben Person | `/user` nennt genau diesen Benutzer | `… der Token gehört genau diesem Benutzer — mit gitlabUser: true …` |
| Name richtig, fremder Token | `/user` nennt jemand anderen | `… aber der Token von „…" sieht keine Pushes davon — fremde Beiträge in privaten Projekten bleiben verborgen` |
| `gitlabUser: true` im Deployment | `/user` nennt den Token-Besitzer | `der Token gehört „…" … bei einem Gruppen-Token ist das dessen Bot-Benutzer` |

**Der Name des Token-Besitzers ist dabei die Antwort auf die häufigste Frage überhaupt**: wie der
eigene GitLab-Handle geschrieben wird. Er steht im Proxy-Log und, wenn er den Fall erklärt, als
Zeile unter dem Namen im Board.

Wer `gitlabUser` versehentlich auf eine **Mailadresse** setzt, bekommt genau diese Zeile: GitLabs
`/users/:id` nimmt ID oder Benutzername, und ein `@` kommt in keinem Benutzernamen vor.

**Der häufigste Fall ist der dritte**, und er hat nichts mit der Schreibweise zu tun:
`/users/<name>/events` zeigt nur, was der **fragende** Token sehen darf. Beiträge in privaten
Projekten sind das für einen fremden Token nicht — der Benutzer existiert, die Liste bleibt
trotzdem leer. `/events` des Token-Besitzers kennt diese Einschränkung nicht. Gehört der Token
also der Person selbst, ist `gitlabUser: true` nicht nur erlaubt, sondern der einzige Weg, der
ohne Zutun der GitLab-Administration funktioniert.

Eine Person ohne `gitlabUser` bleibt ausdrücklich still — leer ist dort die Absicht, keine Störung.

Antwortet `/api/commits` oder `/api/calendar` gar nicht, steht der Grund als Zeile in der Kachel.
Ohne das sieht eine kaputte Quelle genauso aus wie ein ruhiger Tag, und man sucht den Fehler an
der falschen Stelle. Welche Quelle für wen leer bleibt, steht zusätzlich im Proxy-Log.

Feiertage kennt sie nicht. Nach einem Montagsfeiertag zeigt der Dienstag den leeren Montag statt
des Freitags; das ist bewusst nicht gelöst, weil es einen Feiertagskalender bräuchte.

**Die Falle dabei:** GitLabs `after=` in `/events` ist **tagesgenau und ausschließend**.
`after=2026-10-22` liefert erst Ereignisse ab dem 23. Wer dort das Datum von „heute minus ein Tag"
einsetzt, bekommt damit **nur den heutigen Tag** — und merkt es nicht, weil es am Tag des Schreibens
richtig aussieht. Deshalb zwei Stufen:

| Stufe | Wo | Was |
|---|---|---|
| Vorfilter | `sinceOf` | fragt GitLab einen Tag **vor** dem Stundenschnitt, um die ausschließende Grenze zu überspringen |
| Schnitt | `eventsInWindow` | wirft danach alles weg, was älter als `cutoffOf` ist — auf die Minute |

Die API-Seite darf also großzügig sein; genau ist erst der zweite Schritt.

## Stories verschieben

Eine Karte lässt sich im Daily mit der Maus in eine andere Spalte ziehen; der Proxy führt dazu
einen Jira-Übergang aus. Die Karte springt sofort — die Antwort aus Jira wird nicht abgewartet.
Lehnt Jira ab, rutscht sie zurück und oben rechts im Board steht der Grund (Tooltip).

Die Woche bleibt beim Ziehen unberührt: Bänder sind Komponenten, Spalten sind Status.

Weil eine Spalte eine ganze **Statuskategorie** umfasst, passen oft mehrere Übergänge. Die
Reihenfolge ist:

1. der erste Status aus `jira.laneStatus.<spalte>`, der im Vorgang überhaupt erreichbar ist,
2. sonst der erste angebotene Übergang in die Kategorie der Spalte.

Ohne `laneStatus` landet „In Arbeit" bei einem Workflow mit *In Progress* **und** *In Review*
deshalb auf dem, was Jira zuerst nennt. Tauchen die falschen Status auf: Namen eintragen.

```json
{
  "jira": {
    "laneStatus": {
      "todo": ["To Do", "Offen"],
      "doing": ["In Progress"],
      "done": ["Done", "Erledigt"]
    }
  }
}
```

Gibt es gar keinen passenden Übergang — fehlende Rechte oder ein Workflow, der den Sprung nicht
erlaubt — nennt die Fehlermeldung die Status, die der Vorgang stattdessen anbietet. Der Token
braucht dafür Schreibrechte; ein reiner Lesezugriff ergibt `403`.

## Questlog

Ein Klick auf eine Story-Karte öffnet das **Questlog** als Overlay über dem Board, die
angeklickte Story ist darin ausgewählt. Mit Strg, Cmd oder Shift geklickt öffnet die Karte wie
früher Jira. Ziehen bleibt Ziehen und verschiebt die Karte (siehe „Stories verschieben").
Schließen: das eckige × auf der Fensterecke, `Esc` oder ein Klick neben das Fenster.

Das Questlog war vorher eine eigene Anwendung und liegt jetzt vollständig hier:

| Teil | Pfad |
|---|---|
| Oberfläche | `src/web/questlog/` — lädt erst beim ersten Öffnen, das Board selbst bleibt so schlank wie vorher |
| Proxy | `src/server/questlog/`, Routen unter `/api/questlog` in `src/server/index.ts` |
| Logik ohne IO | `src/shared/questlog/` — Stufe, Schwierigkeit, Belohnung |
| Grafiken und Schriften | `src/web/assets/questlog/` — **Kopien** aus dem Questlog-Repository (`design/`). Neu erzeugt werden sie dort mit `textures.py` bzw. `assets.py` und dann hierher kopiert |

Das Stylesheet `src/web/questlog/questlog.css` ist auf `.ql` begrenzt, damit nichts davon auf das
Board durchschlägt. Tailwind scannt das Verzeichnis bewusst nicht (`@source not` in
`src/web/index.css`): Klassennamen wie `collapse` sind dort Utilities und würden die Knöpfe des
Buchs unsichtbar machen.

**Ohne eigene Buchseiten zeigt das Buch den Sprint des Boards** — eine Seite „Sprint“ aus
`jira.boardId` bzw. `jira.jql`, also genau die Stories, die auch auf dem Board stehen. Eigene
Seiten unter `questlog.pages` ersetzen sie; soll der Sprint dann dabei bleiben, gehört er als
eigene Seite mit in die Liste.

**Jeder sieht nur seine Seiten.** Wer angemeldet ist, kommt über `x-forwarded-email` von
oauth2-proxy; `/api/questlog` listet nur die Seiten, deren `members` ihn nennen, und jede Route
unter `/api/questlog/pages/<id>` weist eine fremde Seite ab, als gäbe es sie nicht. Ohne Anmeldung
gibt es nichts, denn gelesen und geschrieben wird mit dem Jira-Token der angemeldeten Person. Die
Zuordnung entscheidet, welche Seiten das Buch zeigt, Jira entscheidet, was darauf steht.

Gesucht wird die Story der Reihe nach auf den Buchseiten. Steht sie auf keiner, öffnet das Buch
auf der letzten Seite mit deren erster Quest.

Was im Buch geändert wird — annehmen, abgeben, neu anlegen —, sieht das Board beim Schließen
sofort; umgekehrt vergisst der Proxy die Buchseiten, sobald eine Karte verschoben wurde.

### Konfiguration

Ein eigener Abschnitt `questlog` in derselben Datei. Jira-Adresse, `flavor`,
`storyPointsField` und die Statuskategorien **erbt** er aus `jira`, jedes davon lässt sich unter
`questlog.jira` einzeln überschreiben.

```json
{
  "questlog": {
    "pages": [
      { "id": "ki", "title": "KI", "boardId": 253,
        "members": ["Julien", "t.krause@ceyoniq.com"],
        "create": { "project": "PRO", "issueType": "Task", "labels": ["questlog"] } },
      { "id": "sidequests", "title": "Sidequests",
        "jql": "labels = sidequest AND resolution = Unresolved ORDER BY rank",
        "members": "*" }
    ],
    "refreshSeconds": 120
  }
}
```

| Schlüssel | Wirkung |
|---|---|
| `questlog.pages[]` | je Buchseite ein Eintrag mit `id`, `title` (weggelassen: Name des Boards aus Jira), `boardId` **oder** `jql` (gesetzt schlägt `jql`) und optional `create`. Ein **Scrum**-Board zeigt seinen laufenden Sprint, ein **Kanban**-Board seinen Filter samt Sub-Filter, Erledigtes davon nur 14 Tage. Ohne `create` ist die Seite nur lesend. **Weggelassen oder leer: eine Seite aus `jira.boardId`/`jira.jql`, benannt nach dem Board** |
| `questlog.pages[].members` | wer die Seite sieht: Mailadresse aus Keycloak oder `team[].name`, Groß- und Kleinschreibung egal. Wer nicht in `team` steht, kann auch über den Keycloak-Benutzernamen eingetragen werden. `"*"` oder weggelassen: alle. **Mindestens eine Seite muss für alle offen sein**, sonst startet der Proxy nicht — so bleibt niemandem ein leeres Buch |
| `questlog.pages[].create` | `project`, `issueType` und `labels` für selbst vergebene Quests; `epicIssueType` (Vorgabe `Epic`) für Questreihen, `epicProject` (Vorgabe `project`), wenn das Projekt des Boards keinen Epic-Typ kennt. Eine neue Story auf einer **Scrum**-Seite wandert in den laufenden Sprint, sonst wäre sie auf der Seite unsichtbar; läuft keiner, bleibt sie im Backlog |
| `questlog.jira.maxQuests` | wie viele Vorgänge je Seite geholt werden, Vorgabe 100 |
| `questlog.jira.epicLinkField` / `epicNameField` | nur nötig, wenn die Felder in der Instanz umbenannt wurden |
| `questlog.refreshSeconds` | wie oft das offene Buch nachlädt, Vorgabe 120 |
| `questlog.cacheSeconds.jira` | wie lange der Proxy eine Buchseite festhält, Vorgabe wie `cacheSeconds.jira` |

**Das Buch schreibt nach Jira.** Annehmen weist zu und ändert den Status, „Quest erstellen“
legt Vorgänge an, beides als die angemeldete Person mit ihrem eigenen Token. Wer Quests anlegen
will, braucht dafür selbst **Create Issues** in den Projekten aus `questlog.pages[].create`.

### Quests anlegen und ausformulieren

Der Dialog „Quest erstellen“ legt wahlweise eine **Quest** (Story, `issueType`) oder eine
**Questreihe** (Epic, `epicIssueType`) an. Ein Epic bekommt kein eigenes Estimate, sein
Titel geht in Data Center zusätzlich ins Pflichtfeld „Epic Name“. Die Prioritäten kommen aus
der Create-Meta des Projekts (`/api/questlog/pages/:id/priorities`), also nur die, die das
Prioritätsschema des Projekts annimmt; gesendet wird die ID, nicht der übersetzte Name.
Vorausgewählt ist die Vorgabe des Projekts, sonst `Mittel` bzw. `Medium`. Liefert Jira keine
Create-Meta (vor Data Center 8.4), bietet der Dialog alle Prioritäten der Instanz an.
Die Vorschau zeigt die Belohnung mit denselben Münzen wie die Pergamentseite.

„Ausformulieren“ schickt Art, Titel, Notiz und Estimate an ein LLM und ersetzt Titel und
Auftrag durch den Entwurf. Der Text bleibt im Dialog editierbar, erst „Aushändigen“ legt den
Vorgang an; „Entwurf verwerfen“ holt die eigenen Worte zurück. Prompt und Vorlage stehen in
`src/server/questlog/scribe.ts`: technische Begriffe wörtlich, nichts dazuerfinden, Fehlendes
unter „Offene Fragen“, Abschnitte als Jira-Wiki-Markup (`h4. Ziel`, `h4. Aufgaben`,
`h4. Erfüllt, wenn` bzw. `h4. Etappen` bei einer Reihe).

| Variable | Wirkung |
|---|---|
| `LLM_API_KEY` | schaltet „Ausformulieren“ ein; leer blendet den Knopf aus |
| `LLM_BASE_URL` | OpenAI-kompatibler Endpunkt, Vorgabe `https://api.mistral.ai/v1` |
| `LLM_MODEL` | Vorgabe `mistral-medium-latest` |

Titel und Notiz der neuen Quest verlassen dabei das Haus — an den Anbieter hinter
`LLM_BASE_URL`.

### Belohnung

| Größe | Formel |
|---|---|
| Münzen | 30 Silber je Story Point × Faktor der Priorität: Blocker/Priorität 1 ×3, Kritisch/Priorität 2 ×2, Hoch/Schwerwiegend/Zugesagt ×1,5, Mittel ×1, Niedrig/Priorität 4 ×0,75, Unwesentlich ×0,5. Deutsche und englische Namen gelten gleich, unbekannte wie Mittel |
| ohne Estimate | keine Münzen |
| Questreihe | Summe ihrer Quests |

Bereits abgegebene Quests behalten den Betrag, mit dem sie in die Datenbank geschrieben wurden.

### Seekarte

„Karte zeigen“ im Questlog legt die Karte als **Overlay** über Board und Questlog, wie das
Questlog selbst. Geschlossen wird sie mit demselben roten Knopf oben rechts oder mit Escape; das
Questlog darunter bleibt dabei offen.

Gezeichnet wird eine Pergamentkarte: **Inseln** sind Komponenten, **Häfen** ihre Schnittstellen,
**Schiffsrouten** verbinden die Häfen zweier Inseln, die miteinander sprechen. Schiff und
Hafenform zeigen die Schnittstelle, beschriftet ist der Hafen nicht — die Legende unten rechts
erklärt beides:

| Schnittstelle | Schiff | Hafen |
|---|---|---|
| `REST` | Schaluppe | Steg |
| `GraphQL` | Galeone | Kranhafen |
| `Advanced Connector` | Raddampfer | Kaimauer |
| `MCP` | Automatenschiff | Funkfeuer |
| `JDBC`, `Storage`, `WAL` | Kogge | Speicherhafen |
| alles andere, etwa `HTTP` | Kogge | Ankerplatz |

Ein Hafen entsteht für jede Schnittstelle, die eine Insel unter `ports` anbietet oder auf einer
Route benutzt. Liegen Inseln zu dicht, schiebt die Karte sie auseinander, bis zwischen zwei
verbundenen Inseln Platz für ein Schiff ist. Wer Bewegung abgeschaltet hat (`prefers-reduced-motion`), sieht die Schiffe vor Anker
in der Mitte ihrer Route.

**Was auf der Karte steht, gehört in die Konfiguration, nicht hierher** — dieses Repository ist
öffentlich.

```json
{
  "map": {
    "title": { "de": "Karte der bekannten Inseln", "en": "Chart of the known isles" },
    "islands": [
      { "id": "core", "label": "Kernsystem", "x": 0.5, "y": 0.5, "size": 1.5, "ports": ["REST", "GraphQL"] },
      { "id": "ui", "label": "Front End" },
      { "id": "cloud", "label": "Cloud", "y": 0.3, "beyond": true }
    ],
    "routes": [{ "from": "ui", "to": "core", "via": "GraphQL", "label": "Suche" }, { "from": "core", "to": "cloud", "via": "REST" }]
  }
}
```

| Schlüssel | Wirkung |
|---|---|
| `map.title` | Text oder `{ "de": …, "en": … }`; gezeigt wird die Sprache des Boards, fehlt sie, die andere |
| `map.islands[].label` | Eigenname der Insel, in jeder Sprache gleich; ohne `label` steht die `id` darauf |
| `map.islands[].beyond` | `true`: Land jenseits der Karte. Keine Insel, ihre Routen fahren rechts aus dem Bild und verblassen; `y` sagt, wo |
| `map.islands[].x` / `y` | Lage zwischen 0 und 1 innerhalb des Kartenrands. Fehlt sie, kommt die Insel mit den meisten Routen in die Mitte, der Rest auf einen Ring darum |
| `map.islands[].size` | Größe, Vorgabe 1, höchstens 3 |
| `map.islands[].ports` | angebotene Schnittstellen — auch ohne Route bekommen sie einen Hafen |
| `map.routes[]` | `from` spricht `to` über `via` an; `label` steht optional über der Route |

Was sich nicht zeichnen lässt — unbekannte Insel, Route ohne `via`, doppelte `id` — fällt weg und
steht rot unten rechts auf der Karte, statt das Board anzuhalten.

## Profil, Belohnungen und Posteingang

Oben rechts sitzen zwei Knöpfe: der **Posteingang** (Umschlag, rote Zahl = Neues) und das
**Profil** (Jira-Bild). Beides braucht Postgres: `DATABASE_URL` in der `.env`, im Container
setzt Compose sie selbst. Ohne Datenbank antworten beide mit einem Fehler im Tooltip, der Rest des
Boards läuft weiter. Das Schema bringt der Proxy beim Start selbst auf Stand: versionierte
Migrationen in `src/server/rewards/schema.ts`, je eine Transaktion, festgehalten in
`schema_migration`. Ein Advisory-Lock verhindert, dass zwei Replicas gleichzeitig migrieren.

**Wer bekommt die Belohnung einer Quest?** Der Questgeber (Reporter in Jira) entscheidet:

| Schritt | Was passiert |
|---|---|
| Quest abgegeben | Nur die Abgabe im Questlog zählt. Sie zieht den Jira-Task auf erledigt und legt die Quest mit ihren Beteiligten ab, eine Quest nur einmal. Direkt in Jira erledigte Quests bringen nichts |
| Beteiligte | aus dem Jira-Changelog: wer wie lange zugewiesen war. Der Vorschlag ist anteilig nach dieser Zeit |
| Posteingang des Questgebers | Nachricht „Verteilen“. Im Dialog Anteile per Regler verschieben, Personen aus Jira dazusuchen oder entfernen, „Gleich verteilen“ |
| Verteilt | Die Münzen gehen auf die Konten (`player`), jeder Bedachte bekommt eine Nachricht unter „Erhalten“ |
| Niemand verteilt | Am Sprintende verteilt der Proxy von selbst nach Vorschlag. Ohne Sprint nach 14 Tagen |

Gerundet wird nach größtem Rest — die Summe der Anteile ist immer genau die Belohnung der Quest,
im Dialog wie auf dem Server (`split` in `src/shared/rewards.ts`).

**Abbrechen.** Gibt die Quest zurück: Status wieder offen, Zuweisung weg. Nach der Abgabe zieht
Abbrechen auch die noch nicht verteilte Belohnung zurück, der Dialog warnt davor. Verteiltes bleibt.

**Wer ist „ich“?** Der Besitzer des persönlichen Jira-Tokens der angemeldeten Person, gefragt über
`/myself`. Die Antwort wird zehn Minuten je Adresse gemerkt (`src/server/rewards/people.ts`). Ohne
Anmeldung oder ohne Jira-Token gibt es kein „ich“; Profil und Schreibaktionen lehnen dann ab, statt
als jemand anderes zu handeln.

| Was | für wen |
|---|---|
| Profil, Posteingang, Ausrüstung, Körperbau | die angemeldete Person |
| Verteilen | nur, wenn die angemeldete Person Reporter der Quest ist |
| Quest annehmen / abbrechen | weist der angemeldeten Person zu bzw. prüft, ob es ihre ist |
| Quest anlegen | Jira setzt die angemeldete Person als Reporter, also als Questgeber |

Weil jede Aktion mit dem eigenen Token läuft, steht in Jiras Historie die Person, die gehandelt hat.
Rechte im Namen anderer (`Modify Reporter`, Zuweisen an Dritte) braucht das Board nicht mehr. Die
Suche nach Personen im Verteilen-Dialog braucht **Browse users**; wer das Recht nicht hat, findet
dort niemanden.

| Tabelle | Inhalt |
|---|---|
| `player` | Konto je Jira-Benutzer: Münzen in Kupfer, Körperbau der Spielfigur |
| `quest` | abgegebene Quest mit Belohnung, Questgeber, Frist und wann/von wem verteilt (`auto` oder Benutzer) |
| `share` | Beteiligte je Quest: vorgeschlagener Anteil und, nach dem Verteilen, ihre Münzen |
| `message` | Posteingang: `distribute` für den Questgeber, `reward` für die Bedachten |
| `setting` | frei für Einstellungen, derzeit leer |
| `inventory` | Ausrüstung je Spieler: Gegenstand und ob er angelegt ist |

**Spielfigur.** Links im Profil steht die Figur frei, rechts über dem Inventar ihre acht Plätze in
einer Reihe: Kopf, Schultern, Brust, Hände, Beine, Füße, Waffe rechts und links. So
steht kein Platz vor der Figur, auch nicht in der Nahaufnahme. Ein Klick auf einen Platz zeigt
darüber, was dafür im Gepäck liegt — anlegen tauscht den Gegenstand im selben Platz, ablegen lässt
ihn leer. Den Körperbau (Mann oder Frau) zeigt das Profil, eine Wahl bietet es nicht an (nur
`POST /api/body`). Der Katalog liegt in `src/shared/avatar.ts`; jeder Spieler bekommt beim ersten
Öffnen einmal die Grundausrüstung (gewöhnlich, angelegt) und eine zweite Garnitur (ungewöhnlich,
im Gepäck). Kaufen mit Münzen kommt später.

Die Figur ist 3D (three.js, erst beim Öffnen des Profils geladen) und lässt sich mit der Maus
drehen. Sie atmet leicht und steht still, wenn das System reduzierte Bewegung verlangt. Je
Körperbau gibt es ein GLB mit Skelett, Idle-Animation und allen 16 Gegenständen als eigene Meshes
(`item_<id>`); angezeigt wird, was angelegt ist. Die Farben kommen zur Laufzeit aus dem Katalog
(Materialien `<id>.primary` und `<id>.secondary`). Dazu gibt es ein Icon je Gegenstand.

Hinter der Figur steht eine Fantasy-Stadt in Echtzeit-3D, ganz im Browser erzeugt: Treppenweg
zum Stadttor, Mauern, Türme, Burg, Dom, Fachwerkhäuser, Wald und Berge. Bewegung ist immer da:
Wolken ziehen, Banner wehen, Feuerschalen und Laternen flackern, Kamine rauchen. Die Jahreszeit
(`?season=winter|spring|summer|autumn` zum Ausprobieren) bestimmt Licht, Himmel, Wetter und die
Allee entlang des Treppenwegs: blaue Stunde mit Schnee und Schneedecke im Winter (ohne Allee), ein
frischer Morgen mit vielen Wolken, rosa Kirschblüte und Blütenflug im Frühling, ein tiefblauer,
fast wolkenloser Mittag mit sattgrünen Bäumen, Sonnenstäubchen und Vögeln im Sommer, Abendrot mit
orangem Laub, das fällt, im Herbst. Ein kleiner Schalter oben links im Profil zeigt die gewählte
Jahreszeit der Stadt und klappt beim Klick die Auswahl auf: „Aktuell“ folgt der Jahreszeit des
Dashboards, sonst bleibt die gewählte. Die Wahl folgt der angemeldeten Person
(`user_settings.prefs.backdrop`, Kopie im Browser unter `profile-season`), und das Vorbauen im Leerlauf baut gleich die gewählte; Farben und Rahmen des
Dashboards ändert sie nicht.

Die Figur bekommt ihr eigenes Licht im Shader, damit es die Stadt nicht mit anstrahlt, und einen
gemalten Look: Stoff-, Leder- und Metalloberflächen wirken gemalt. Heroische Proportionen, gemalte
Haut und die übergroße Rüstung bringt das Modell aus Blender schon mit.

Ein Klick auf einen Ausrüstungsplatz fährt die Kamera an den Körperteil, der ihn trägt: Kopf,
Schultern, Brust, Hand, Beine, Füße oder die Hand mit der Waffe. Die Figur lässt sich dabei
weiter drehen, die Kamera folgt. Ein Klick auf die Figur, Escape oder derselbe Platz noch einmal
fährt zurück. Wer im System weniger Bewegung eingestellt hat, bekommt einen Schnitt statt der
Fahrt.

Modelle und Icons baut Blender im eigenen Repository
[daily-dashboard-avatar](https://github.com/JulienBeck/daily-dashboard-avatar). Sie kommen als
eigenes Image und liegen für den Browser unter `/avatar/` — die nginx dieses Images leitet den
Pfad an `AVATAR_UPSTREAM` weiter, so wie `/api/` an den Proxy.

| Datei | Inhalt |
|---|---|
| `src/web/components/avatar/scene.ts` | three.js-Bühne: Kamera, Animation, Drehen, Meshopt-Decoder; bleibt zwischen zwei Besuchen im Profil erhalten, damit Wiederöffnen nichts neu lädt, baut oder kompiliert |
| `src/web/components/avatar/warm.ts` | baut Figur und Stadt im Leerlauf des Dashboards vor, damit das Profil sofort aufgeht |
| `src/web/components/avatar/post.ts` | Bloom, der im Ausgabe-Pass addiert wird statt im multigesampelten HDR-Puffer |
| `src/web/components/avatar/figure.ts` | Figur als Held: ein gemeinsames Skelett für alle Teile, gemalte Materialien, Licht der Figur |
| `src/web/components/avatar/spotlight.ts` | Nahaufnahmen je Ausrüstungsplatz (welche Knochen, wie nah) und die gedämpfte Kamerafahrt dorthin |
| `src/web/components/avatar/backdrop.ts`, `SeasonSwitch.tsx` | Jahreszeit der Stadt: aktuelle oder fest gewählte, im Browser gemerkt, und der Schalter dazu |
| `src/web/components/avatar/world/` | die Stadt: `layout.ts` Maße und Gelände, `architecture.ts` Bauten, `landscape.ts` Boden, Wald, Allee, Berge, `sky.ts` Himmel und Wolken, `weather.ts` Schnee, Blüten, Laub, `props.ts` Licht, Feuer, Banner, Rauch, Vögel, `paint.ts` gemalte Oberflächen, `palette.ts` je Jahreszeit ein Look |
| `src/web/components/avatar/wardrobe.ts` | welche Meshes sichtbar sind, welche Farbe ein Material bekommt |
| `src/web/components/avatar/urls.ts` | `/avatar/<body>.glb` und `/avatar/icons/<id>.png` |

Ein neuer Gegenstand im Katalog braucht im Avatar-Repository eine Bauanleitung und einen neuen
Lauf. Bis dahin hat er weder Mesh noch Icon; das Profil funktioniert trotzdem.

| Umgebung | Woher `/avatar/` kommt |
|---|---|
| `npm run dev` | Vite leitet an `AVATAR_TARGET` weiter, Vorgabe `http://localhost:8089` — etwa `docker compose up avatar` |
| `docker compose up` | Dienst `avatar`, gebaut aus `../daily-dashboard-avatar` (`AVATAR_SOURCE`) |
| Cluster | Deployment `daily-dashboard-avatar`, siehe `daily-dashboard-kube` |

Fehlt der Dienst, bleibt die Figur bei „3D-Ansicht nicht verfügbar“ und die Plätze ohne Icon.

Die Tests laufen gegen ein echtes Postgres in WASM (PGlite, `src/server/rewards/memoryDb.ts`) —
kein Docker nötig.

## Was scrollt und wie die Leiste aussieht

Das Board kommt **als Ganzes** ohne Scrollen aus (`body { overflow: hidden }`). Innerhalb einer
Kachel ist eine Leiste aber das kleinere Übel: vorher wurde der Überhang wortlos abgeschnitten, und
genau das ist auf einem Wandbildschirm nicht zu bemerken.

| Stelle | Wann sie scrollt |
|---|---|
| Team-Kachel, die Namensliste | mehr Namen und Commits, als in die Kachel passen |
| Stories, jede der drei Spalten der **offenen** Woche | mehr Karten in dieser Spalte, als in das Band passen |
| Merge Requests | **gar nicht** — dort steht weiterhin `overflow-hidden` |

Die zugeklappten Wochen sind nur Kopfzeilen, da gibt es nichts zu scrollen. Dass die offene Woche
überhaupt scrollen *kann*, hängt an einer Kette von Höhenbegrenzungen: `min-h-0` auf jedem
Grid-Element darüber und `grid-rows-[minmax(0,1fr)]` auf der Spaltenreihe. Fehlt ein Glied, wächst
die Liste einfach weiter und die Leiste erscheint nie — die Tests in `Stories.test.tsx` halten
beides fest, weil jsdom nichts umbricht und der Fehler sonst erst auf dem Board auffällt.

Die Leiste selbst ist die Utility `scroller` in `src/web/index.css`: 8 px schmal, Griff in `--rule`,
Spur unsichtbar, unter dem Zeiger der Jahreszeitenakzent. **Im Ruhezustand bewusst kein Akzent** —
der Akzent trägt auf diesem Board Bedeutung (Kartenrand, Kachelkante), und bis zu vier farbige
Leisten gleichzeitig würden mit ihm um Aufmerksamkeit streiten. Angefasst wird am Wandbildschirm
ohnehin nichts.

## Jahreszeiten

| Monate | Theme | Rahmen |
|---|---|---|
| Mrz – Mai | Frühling | Ranken und Blüten an den Kanten |
| Jun – Aug | Sommer | Sonnenglanz auf den Oberkanten, Funkeln, Libellen und Schmetterlinge |
| Sep – Nov | Herbst | Laub auf Ecken und Unterkante |
| Dez – Feb | Winter | Schnee auf jeder Kachel, Eiszapfen, gefrorene Unterkante |

Die Jahreszeit kommt aus dem Datum und landet als `data-season` am `<html>`-Element; Akzentfarben
sind damit reines CSS. Die Rahmenverzierung zeichnet `src/web/seasonDecor.ts` als SVG-Schicht über
die gemessenen Kacheln — je Kachel anders verteilt, aber bei jedem Laden gleich. `?season=winter` erzwingt eine andere — gedacht zum Vorführen des kommenden
Themes in der Planung. Ab dem 1. des Vormonats erscheint das Erinnerungsband.

**Der Jahreszeitakzent berührt die Ampelzeile nie.** In drei von vier Jahreszeiten liegt er farblich
fast auf einer Ampelstufe; die Begründung samt Messwerten steht in `design/ENTWURF.md`.

## Prüfen

```bash
npm test     # gut 1000 Tests, Logik, Komponenten und Datenbank (PGlite)
npm run lint
npm run build
```
