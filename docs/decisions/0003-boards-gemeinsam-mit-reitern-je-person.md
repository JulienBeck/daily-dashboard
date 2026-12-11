---
status: accepted
date: 2026-12-11
---
# Boards sind gemeinsam, je Person gespeichert sind nur die Reiter

## Kontext und Problemstellung

Seit [0002](0002-einstellungen-je-person-in-postgres-mit-versiegelten-tokens.md) hatte jede
Person genau ein eigenes Board. Inzwischen nutzen mehrere Teams das Dashboard, und einige Leute
arbeiten in mehreren Teams. Jedes Jira-Board hat ein anderes Team, andere GitLab-Gruppen und andere
Epics. Mit einem Board je Person musste jede Person jedes Team selbst pflegen, und dieselben Teams
liefen auseinander.

## Entscheidungstreiber

* Wechsel zwischen Teams im Daily, ohne Adresse oder Einstellungen anzufassen
* Ein Team-Board wird einmal gepflegt, nicht von jedem Mitglied
* Tokens bleiben persönlich und verlassen den Server nicht
* Keine neue Abhängigkeit, Rücksprung auf das alte Image ohne Datenverlust

## Betrachtete Optionen

* Liste von Boards je Person (0002 als Liste)
* Gemeinsamer Katalog von Boards, je Person nur die gewählten Reiter
* Aktives Board in der URL (`?board=`) statt Reiterleiste

## Entscheidung

Gewählt: „gemeinsamer Katalog“. Boards liegen in `board`, jede angemeldete Person darf jedes Board
sehen, als Reiter nehmen und bearbeiten. `user_board` hält je Person die Reiter mit Reihenfolge.
Die Vorgabe aus der Datei ist Board 0, nur lesbar, und lässt sich als Reiter nehmen oder als neues
Board kopieren. Löschen geht nur, solange niemand sonst das Board als Reiter hat.

Das aktive Board wählt eine **Reiterleiste** oben, die erst ab zwei Reitern erscheint; der
Browser merkt sich die Wahl in `localStorage` und schickt sie als Header `x-dashboard-board`. Die
URL-Variante wurde verworfen: sie ist im Daily umständlicher als ein Reiter.

Das Häkchen „ich“ im Team fällt weg. Auf einem gemeinsamen Board kann es nicht für alle stimmen.
Stattdessen markiert der Proxy die Zeile, deren Adresse zum Betrachter passt, und nur dann, wenn
er mit dessen eigenem GitLab-Token liest. Die Vorgabe aus der Datei behält ihr `gitlabUser: true`
für den gemeinsamen Token.

Migration 4 macht aus jedem bisherigen persönlichen Board ein gemeinsames, benannt nach dem Teil
der Adresse vor dem `@`, und hängt es seinem Besitzer als einzigen Reiter an. Die Spalte
`user_settings.settings` bleibt stehen, damit das alte Image nach einem Rücksprung weiterläuft.

### Konsequenzen

* Gut, weil ein Team sein Board einmal pflegt und jedes Mitglied es nur als Reiter nimmt.
* Gut, weil der Cache je Board statt je Person gilt: wer ohne eigenen Token liest, teilt sich die
  Abfragen mit allen anderen auf demselben Board.
* Schlecht, weil jede angemeldete Person jedes Board ändern kann. Hingenommen wie in 0002:
  angemeldet ist nur, wer ein Keycloak-Konto bekommen hat. Das Fenster sagt, wie viele Personen
  eine Änderung trifft.
* Schlecht, weil zwei Personen, die dasselbe Board gleichzeitig bearbeiten, sich überschreiben —
  das zuletzt Gespeicherte gilt.
* Schlecht, weil ein bisheriges Board nach der Migration nur den Kurznamen seines Besitzers trägt
  und umbenannt werden sollte.
* Die Einstellungen liegen weiter im Speicher der api; bei mehr als einer Replika sieht eine zweite
  eine Änderung erst nach ihrem Neustart.
* Questlog, Karte, Kalender, Urlaube und Belohnungen bleiben global.

## Weitere Informationen

`src/server/settings/`, `src/web/components/BoardTabs.tsx`, `src/web/components/SettingsWindow.tsx`,
Migration 4 in `src/server/rewards/schema.ts`. Löst den Board-Teil von
[0002](0002-einstellungen-je-person-in-postgres-mit-versiegelten-tokens.md) ab; die versiegelten
persönlichen Tokens gelten unverändert.
