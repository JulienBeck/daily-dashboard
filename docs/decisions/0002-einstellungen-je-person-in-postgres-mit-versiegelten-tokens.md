---
status: superseded by [0003](0003-boards-gemeinsam-mit-reitern-je-person.md) and [0007](0007-nur-persoenliche-tokens-kein-gemeinsamer-token.md)   # 0003: boards; 0007: shared-token fallback; sealing still applies
date: 2026-12-09
---
# Einstellungen je Person in Postgres, persönliche Tokens AES-GCM-versiegelt

## Kontext und Problemstellung

Das Board las Team, Sprint-Board, Epic-Abfrage und GitLab-Gruppen nur aus der Konfigurationsdatei,
einmal beim Start. Wer sich als zweites Team anmeldete, sah das Board des ersten. Jede Änderung –
eine Gruppe mehr in der Ampel, ein anderes Epic-Board – hieß: Konfiguration in
`daily-dashboard-kube` ändern und neu ausrollen. Im Cluster kommt die Konfiguration als
Umgebungsvariable `DASHBOARD_CONFIG_JSON` aus einem Secret; aus der Oberfläche ist sie nicht
schreibbar.

## Entscheidungstreiber

* Ampel, MRs, Epics, Sprint und Team ohne Repository-Änderung umstellen
* Jede angemeldete Person sieht ihr eigenes Board, ohne das der anderen zu verändern
* Wer ein fremdes Team einrichtet, soll mit eigenen Rechten lesen können
* Keine Geheimnisse im Klartext in der Datenbank, kein Token zurück an den Browser
* Start übermorgen: keine neue Abhängigkeit, keine zweite Datenhaltung

## Betrachtete Optionen

* Zurückschreiben in die Konfigurationsdatei
* Eine gemeinsame Überlagerung in Postgres (wie der Theme-Name)
* Je Person eine Überlagerung in Postgres, optional mit persönlichen Tokens

## Entscheidung

Gewählt: „je Person in Postgres“. Die Datei bleibt die Vorgabe für alle, die nichts gespeichert
haben; wer speichert, bekommt eine Zeile in `user_settings`, Schlüssel ist die Mailadresse aus
`X-Forwarded-Email`. Überlagert werden nur `gitlab.groups`, `gitlab.exclude`, `jira.boardId`,
`jira.jql`, `jira.epicsBoardId`, `jira.epicsJql`, `jira.weekComponents` und `team`. Die Adressen von
GitLab und Jira bleiben in der Datei – sonst schickte der Proxy einen Token an ein Ziel, das ein
Nutzer gewählt hat.

Persönliche Tokens sind optional. Sie werden mit AES-256-GCM versiegelt, Schlüssel ist der
SHA-256 von `SETTINGS_KEY`, die Mailadresse ist als Associated Data eingebunden: eine in eine
andere Zeile kopierte Chiffre lässt sich nicht öffnen. Fehlt `SETTINGS_KEY`, speichert der Server
Boards, lehnt Tokens aber ab. Lässt sich ein Token nicht öffnen, gilt der gemeinsame und das Log
sagt warum.

### Konsequenzen

* Gut, weil jede Person ihr Board selbst pflegt und die Datei nur noch Vorgabe ist.
* Gut, weil Kanban-Boards jetzt auch im Sprint-Panel gehen (Filter und Sub-Filter wie im Questlog).
* Schlecht, weil der Cache je Person getrennt ist: N Personen mit eigenem Board heißen N Abfragen
  an GitLab und Jira je Takt.
* Schlecht, weil eine Person **ohne** eigenen Token mit dem gemeinsamen Token beliebige Gruppen und
  Boards abfragen kann, die dieser sieht. Bewusst hingenommen: angemeldet ist nur, wer ein
  Keycloak-Konto bekommen hat. Soll das enger werden, die Überlagerung von GitLab und Jira nur mit
  eigenem Token anwenden.
* Schlecht, weil die Adressen des Datei-Teams jetzt an angemeldete Personen gehen – im
  Einstellungsfenster, nicht in `/api/board`. Ohne Anmeldung bleiben sie im Proxy.
* Wer `SETTINGS_KEY` wechselt, macht alle gespeicherten Tokens unlesbar; die Boards bleiben.
* Die Einstellungen liegen im Speicher der api; bei mehr als einer Replika sähe eine zweite eine
  Änderung erst nach ihrem Neustart.
* Questlog, Karte, Kalender und Urlaubsliste bleiben global.

## Weitere Informationen

`src/server/settings/`, `src/web/components/SettingsWindow.tsx`, Migration 3 in
`src/server/rewards/schema.ts`, verwandt: [0001](0001-dashboard-zweisprachig-mit-eigenen-woerterbuechern.md).
