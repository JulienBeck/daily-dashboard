---
status: accepted
date: 2026-12-11
---
# Persönliche Vorlieben folgen der Person, der Browser hält nur eine Kopie

## Kontext und Problemstellung

Sprache, Ton und die Jahreszeit im Profil lagen nur im `localStorage`, ebenso ob die Einführung in
die Einstellungen schon gezeigt wurde. Wer das Dashboard auf einem zweiten Gerät oder dem Bildschirm
im Teamraum öffnete, fing von vorn an. Der Theme-Name lag umgekehrt global, obwohl er zu einem Board
gehört. Gesucht war eine durchgehende Trennung: Was gehört dem Board, was der Person, was nur dem
Gerät?

## Entscheidungstreiber

* Eine Wahl gilt dort, wo sie hingehört — für alle am Board, für die Person überall, oder nur hier
* Kein Flackern beim Start, bevor der Server antwortet
* Ohne Anmeldung weiter benutzbar

## Betrachtete Optionen

* Vorlieben in `user_settings.prefs` (JSON), Browser als Kopie
* Je Vorliebe eine eigene Spalte
* Alles im Browser lassen

## Entscheidung

Gewählt: „`user_settings.prefs`, Browser als Kopie“. Sprache, Ton und Jahreszeit liegen als JSON in
`prefs`; eine neue Vorliebe braucht damit keine Migration, nur einen Eintrag in der Prüfliste
`PREF_CHECKS`. Beim Start liest die Seite die Kopie im Browser, holt dann `/api/settings/prefs`: Der
Stand des Servers gewinnt, was nur der Browser kennt, wird einmal hochgeladen. Jede Änderung geht in
beide.

Die Einführung in die Einstellungen geht in `quiet` auf: Wer sie schließt, hat damit „beim Laden
nicht öffnen“ gewählt. Ein zweites Merkmal mit derselben Wirkung entfällt.

Im Browser bleibt nur Bedienzustand des Geräts: gewählter Reiter, eingeklappte Bereiche, „Später“
bei der Theme-Erinnerung. Der Theme-Name gehört zum Board (Migration 7).

### Konsequenzen

* Gut, weil eine Person auf jedem Gerät dieselbe Sprache, denselben Ton und dieselbe Jahreszeit sieht.
* Gut, weil die Seite mit der Kopie sofort richtig startet und ohne Anmeldung wie bisher funktioniert.
* Schlecht, weil ein Gerät mit einer anderen Wahl beim nächsten Start auf den Stand des Servers
  springt; die zuletzt gespeicherte Wahl gewinnt.
* Das alte Merkmal `settings-intro-seen` wird nicht übernommen. Wer noch keinen Reiter hat, sieht die
  Einführung höchstens einmal wieder.

## Weitere Informationen

`src/web/prefs.ts`, `parsePrefs` und `applyPrefs` in `src/server/settings/overlay.ts`, Migration 8 in
`src/server/rewards/schema.ts`. Ergänzt
[0002](0002-einstellungen-je-person-in-postgres-mit-versiegelten-tokens.md).
