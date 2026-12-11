---
status: accepted
date: 2026-12-11
---
# Die Reiter einer Person sind ihre Teams aus Jira Insight

## Kontext und Problemstellung

Nach [0004](0004-teams-aus-jira-insight-reiter-folgen-der-mitgliedschaft.md) bekommt eine Person
nur dann einen Team-Reiter, wenn schon ein Board mit dem passenden Insight-Schlüssel existiert. Ohne
solche Boards sah jede Person nur die Vorgabe aus der Datei, und deren Team-Liste mischt Leute aus
mehreren Teams. Gewünscht ist: Jede Person sieht genau ihre Teams aus Insight als Reiter, ohne dass
vorher jemand Boards anlegen muss.

## Entscheidungstreiber

* Ohne Einrichtung die richtigen Reiter
* Jira- und GitLab-Einstellungen je Team bleiben bearbeitbar
* Keine neue Abhängigkeit über den gemeinsamen Jira-Token hinaus

## Betrachtete Optionen

* Boards für die Teams der Person beim Besuch anlegen
* Virtuelle Reiter je Team, die erst beim Bearbeiten zu einem Board werden
* Boards weiterhin von Hand anlegen (Stand von 0004)

## Entscheidung

Gewählt: „Boards beim Besuch anlegen“. Der Proxy sucht die Person in Insight über `E-Mail` (Typ aus
`referenceObjectTypeId` des Attributs `Member`) und nimmt die Teams, deren `Member` auf sie verweist.
Fehlt zu einem Team ein Board mit diesem `jira.team`, legt er es an. Damit greifen die vorhandenen
Regeln aus 0003 und 0004 unverändert: gemeinsame Boards, automatische Reiter, Ausblenden je Person.
Virtuelle Reiter hätten eine zweite Art Board neben der gespeicherten verlangt, mit eigener Kennung
im Header und eigenem Weg in den Editor.

Ein neues Board übernimmt GitLab-Gruppen und Wochen-Komponenten aus der Datei, aber **kein**
Jira-Board: Das Board der Vorgabe gehört einem bestimmten Team, und es zu kopieren zeigte allen
anderen Teams dessen Sprint als den eigenen.

### Konsequenzen

* Gut, weil eine Person ohne jede Einrichtung ihre Teams sieht, und eine neue Mitgliedschaft in
  Insight spätestens nach einer Stunde als Reiter erscheint.
* Gut, weil ein Mitglied GitLab-Benutzer und Abwesenheit aus der Team-Liste der Datei erbt, wenn
  Adresse oder Name passen.
* Schlecht, weil Sprint, Burndown und Epics eines neu angelegten Boards leer bleiben, bis jemand die
  Jira-Board-Nummer einträgt.
* Schlecht, weil der Katalog mit jedem Besuch aus einem weiteren Team wächst; ein Board, das niemand
  mehr hat, muss von Hand gelöscht werden.
* Hat eine Person mindestens ein Insight-Team, verliert sie den automatischen Reiter der Vorgabe aus
  der Datei; von Hand hinzugefügt bleibt er.
* Ist Insight nicht lesbar, zählt nur die Mitgliedschaft über `members` und die Team-Listen; das Log
  sagt `Jira-Teams von … nicht lesbar`.

## Weitere Informationen

`fetchTeamsOf` in `src/server/insight.ts`, `ensureTeams` in `src/server/settings/service.ts`.
Ergänzt [0004](0004-teams-aus-jira-insight-reiter-folgen-der-mitgliedschaft.md).
