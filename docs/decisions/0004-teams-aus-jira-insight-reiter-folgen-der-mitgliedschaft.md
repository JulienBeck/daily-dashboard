---
status: accepted
date: 2026-12-11
---
# Teams kommen aus Jira Insight, die Reiter folgen der Mitgliedschaft

## Kontext und Problemstellung

Seit [0003](0003-boards-gemeinsam-mit-reitern-je-person.md) wählt jede Person ihre Reiter von
Hand, und das Team eines Boards ist eine von Hand gepflegte Liste. Wer im Team steht und wer den
Reiter hat, waren damit zwei getrennte Pflegestellen. Gesucht war eine Quelle, aus der sich die
Zugehörigkeit zu einem Team ablesen lässt.

## Entscheidungstreiber

* Zugehörigkeit an einer Stelle pflegen, die es im Haus schon gibt
* Mit dem vorhandenen gemeinsamen Jira-Token lesbar
* Zuordnung zur Anmeldung über die Adresse aus Keycloak

## Betrachtete Optionen

* Teams von Advanced Roadmaps (`/rest/teams/1.0`)
* Projektrollen des Board-Projekts
* Bearbeiter der letzten Sprints
* Team-Liste des Boards (von Hand)
* Objekte „Service Team“ in Jira Insight

## Entscheidung

Gewählt: „Jira Insight“. Ein Prüflauf am 2026-12-11 ergab:

* Advanced Roadmaps kennt nur sechs Bereichsteams, keins der Entwicklungsteams.
* Die Boards hängen an Filtern über mehrere Projekte, es gibt keine Projektrollen am Board.
* Bearbeiter der letzten Sprints sind eine Schätzung und fehlen bei Kanban ganz.
* Insight führt die Teams als Objekttyp 47 „Service Team“ mit 59 Objekten. `Member` verweist auf
  „Serviceportal User“, und die tragen `E-Mail` und `JIRA User`. Der gemeinsame Token darf das lesen.

Ein Board bekommt dafür den Insight-Schlüssel seines Teams (`jira.team`, etwa `ITSM-26486`); einen
Verweis vom Team auf ein Board gibt es in Insight nicht. Der Proxy liest die Mitglieder, hält sie
eine Stunde und behält bei einem Fehler den letzten Stand. Die Team-Liste des Boards bleibt und
ergänzt, was Insight nicht kennt: den GitLab-Benutzer, zugeordnet über Adresse oder Namen, und
Gäste. Wer im Team steht, hat den Reiter automatisch; von Hand hinzufügen und ausblenden bleibt.

Typ und Attributnamen stehen mit Vorgaben in der Konfiguration (`jira.insight.teamType`,
`memberAttribute`, `emailAttribute`).

### Konsequenzen

* Gut, weil eine Änderung in Insight ohne Zutun im Dashboard ankommt.
* Gut, weil Boards ohne Insight-Team weiter mit ihrer Team-Liste funktionieren; deren Adressen
  ergeben ebenfalls automatische Reiter.
* Schlecht, weil das Dashboard an einem Datenmodell hängt, das das Service-Management pflegt.
  Ändert sich dort ein Attributname, fällt das Board still auf die eigene Team-Liste zurück; das
  Log sagt `Jira-Team … nicht lesbar`.
* Schlecht, weil ein Board ohne GitLab-Benutzer für Insight-Mitglieder keine Commits zeigt, bis
  jemand sie einträgt.
* Wer aus dem Insight-Team fällt, verliert den Reiter, außer er hat ihn von Hand hinzugefügt.

## Weitere Informationen

`src/server/insight.ts`, `withMembers` in `src/server/settings/overlay.ts`, Migration 6 in
`src/server/rewards/schema.ts`. Ergänzt [0003](0003-boards-gemeinsam-mit-reitern-je-person.md).
