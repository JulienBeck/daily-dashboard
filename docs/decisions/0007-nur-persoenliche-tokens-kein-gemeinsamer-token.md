---
status: accepted
date: 2026-12-14
---
# Nur persönliche Tokens: das Board liest und schreibt nie mehr mit einem gemeinsamen Token

## Kontext und Problemstellung

Am 2026-12-11 hat der CISO das Board unter `daily-dashboard.ct-dev.io` abschalten lassen
(Helpdesk-Ticket 1024393). Der Grund: Das Board war nicht angemeldet und hatte keine Freigabe aus
dem Softwareeinführungsprozess. Außerdem ist es möglicherweise mitbestimmungspflichtig, und
personenbezogene Daten sind möglicherweise betroffen. Wieder eingeführt wird es über den
Einführungsprozess und den Betriebsrat.

Das Argument, das Board stelle nur Daten aus GitLab und Jira anders dar, trägt nicht. Die
Mitbestimmung nach § 87 Abs. 1 Nr. 6 BetrVG greift schon dann, wenn eine Technik vorhandene Daten
neu auswertet (BAG, 23.10.2018, 1 ABN 36/18). Vor allem tat das Board mehr als darstellen:

| Funktion | Warum es mehr als eine Ansicht ist |
|---|---|
| gemeinsamer `GITLAB_TOKEN` / `JIRA_TOKEN` als Rückfall | Wer angemeldet ist, sieht, was der **Besitzer des Tokens** sehen darf, auch private Projekte ohne eigenes Recht. Damit wurden Berechtigungen umgangen |
| Schreiben in Jira mit dem gemeinsamen Token (`Assign Issues`, `Modify Reporter`) | Das Board handelte als Token-Besitzer im Namen anderer Personen |
| eigene Personendaten (`player`, `share`, `quest`) | XP, Münzen, Anteile nach Zuweisungsdauer. So etwas gibt es in Jira nicht |
| Commits je Person über 36 h | Leistungsdaten je Person auf einem Wandbildschirm |
| `absenceKeywords` mit `krank` | indirekt Gesundheitsdaten |
| „Ausformulieren“ an Mistral | externer Anbieter ohne Auftragsverarbeitungsvertrag |

Diese ADR behandelt den ersten und den zweiten Punkt. Die übrigen stehen unten als offen.

## Entscheidungstreiber

* Niemand sieht über das Board mehr, als er in GitLab und Jira selbst sehen darf
* Jede Schreibaktion in Jira steht in der Historie unter der Person, die sie ausgelöst hat
* Der Umfang muss für Betriebsrat und CISO prüfbar und klein sein
* Persönliche Tokens samt Versiegelung gibt es schon ([0002](0002-einstellungen-je-person-in-postgres-mit-versiegelten-tokens.md))

## Betrachtete Optionen

* Gemeinsamer Token als Rückfall wie bisher
* Persönliche Tokens (PAT) als Pflicht, kein gemeinsamer Token mehr
* OAuth gegen GitLab und Jira (Anmeldung im Namen der Person, ohne gespeicherten PAT)

## Entscheidung

Gewählt: „persönliche Tokens als Pflicht“. Das ist schon gebaut, und die Person sieht damit genau
das, was ihre eigenen Rechte hergeben. `GITLAB_TOKEN` und `JIRA_TOKEN` fallen als Laufzeitquelle
weg. Ohne eigenen Token zeigt jedes betroffene Panel einen Hinweis auf die Einstellungen statt
Daten.

OAuth wäre besser: Es speichert keinen PAT, der Umfang ist begrenzt, und die Person kann den
Zugriff selbst widerrufen. Es braucht aber eine App-Registrierung bei der GitLab- und der
Jira-Administration. Dafür ist es der nächste Schritt, falls der CISO die gespeicherten PATs
beanstandet.

### Konsequenzen

* Gut, weil das Board keine Berechtigungen mehr umgeht: Ampel, MRs, Sprint, Epics, Commits und
  Questlog zeigen je Person nur, was diese Person selbst darf.
* Gut, weil Jira jede Aktion unter der handelnden Person führt. `Modify Reporter` und das
  Zuweisen im Namen anderer entfallen.
* Schlecht, weil ein gemeinsames Board für zwei Personen verschieden aussehen kann, je nach ihren
  Rechten.
* Schlecht, weil ein **Wandbildschirm** ohne eigenes Konto nichts mehr zeigt. Ein Konto mit dem
  Token einer Person zeigte wieder deren Sicht allen im Raum, also genau das, was diese ADR
  abschafft. Entschieden: Es gibt keinen Wandbildschirm. Beim Daily teilt eine Person ihren
  eigenen Bildschirm.
* Schlecht, weil auch Insight-Teams, Profilbilder und die Suche nach Personen den Token der
  angemeldeten Person brauchen. Vor dem Hinterlegen gibt es keine automatischen Reiter.
* Die XP fallen weg, Migration 9 löscht die Spalten `experience`. Münzen, Verteilung, Posteingang
  und Spielfigur bleiben. Die Beteiligten einer Quest liest das Board bei der Abgabe mit dem Token
  der abgebenden Person. Die automatische Verteilung am Sprintende arbeitet nur in der Datenbank
  und braucht keinen Token.
* Die versiegelten Tokens in `user_settings` bleiben ein schützenswerter Bestand. Wer
  `SETTINGS_KEY` hat, kann sie öffnen.

### Offen für den Antrag beim Betriebsrat

| Punkt | Vorschlag |
|---|---|
| Commits je Person | nur auf eigenen Wunsch (Opt-in) statt `hideCommits` als Opt-out |
| XP | ausgebaut (Migration 9) |
| Münzen | bleiben vorerst. Die Höhe richtet sich nach Story Points und Priorität der Quest, nicht nach Arbeitszeit. Der Vorschlag zur Aufteilung folgt der Zuweisungsdauer im Changelog, verteilt wird endgültig durch den Questgeber. Fallen nur, wenn der Betriebsrat darauf besteht |
| `krank` in `absenceKeywords` | streichen, Abwesenheit ohne Grund anzeigen |
| „Ausformulieren“ | abschalten oder auf ein freigegebenes Modell umstellen |

## Weitere Informationen

Helpdesk-Ticket 1024393. Löst den Rückfall auf den gemeinsamen Token aus
[0002](0002-einstellungen-je-person-in-postgres-mit-versiegelten-tokens.md) ab. Betroffen sind
`src/server/index.ts` (`jiraCredentials`, `gitlabToken`) und `src/server/settings/service.ts`
(`contextFor`). Das Deployment liegt in `daily-dashboard-kube`, `replicas: 0`.
