---
status: accepted
date: 2026-12-08
---
# Das Dashboard spricht Deutsch und Englisch, mit Wörterbüchern je Komponente

## Kontext und Problemstellung

Das Dashboard war fest deutsch, nur Questlog und Karte hatten eine deutsche und eine englische
Fassung. Deren Sprachwahl (`pickLang`) war aber nie verdrahtet, in der App liefen sie immer
deutsch. Das Dashboard wird teamübergreifend gezeigt und soll sich per Adressparameter `?lang=`
und per Schalter unter dem Avatar umstellen lassen.

## Entscheidungstreiber

* Keine neue Laufzeitabhängigkeit für etwa 200 Texte in zwei Sprachen
* Typprüfung: Fehlt einer Sprache ein Text, schlägt der Build fehl
* Das Questlog hat seine Texte schon als typisiertes Objekt, das soll weiter gelten

## Betrachtete Optionen

* Bibliothek (i18next/react-i18next) mit Schlüsseln und JSON-Dateien
* Ein zentrales Wörterbuch für das ganze Dashboard
* Je Komponente ein `TEXT = { de, en }` neben dem Code, gelesen über `useText`

## Entscheidung

Gewählt: „Wörterbuch je Komponente“, weil die Texte neben dem Markup stehen, das sie benutzen,
TypeScript die Vollständigkeit beider Sprachen erzwingt und keine Abhängigkeit hinzukommt. Questlog
und Karte behalten ihre `Strings`-Objekte und hängen am selben Sprach-Context.

Rangfolge der Sprachwahl: `?lang=` vor der gespeicherten Wahl des Schalters (`localStorage`
`dashboard-lang`) vor der Browsersprache. Stellt der Schalter um, während die Adresse `?lang=`
trägt, wird der Parameter mit umgeschrieben, sonst würde ihn ein Reload zurückdrehen. Damit
weicht das Dashboard bewusst von der früheren Regel des Questlogs ab, die Sprache nur per
Lesezeichen festzulegen und keinen Schalter anzubieten.

Bewusst ausgenommen:

* **Meldungen des Servers** (Fehler, GitLab- und Jira-Diagnosen) bleiben deutsch. Sie richten sich
  an den Betrieb und stehen so auch im Server-Log.
* **Item-, Slot-, Qualitäts- und Stat-Namen** bleiben in beiden Sprachen englisch, wie Spielbegriffe.
* **Inhalte aus Jira, GitLab und der Konfiguration** (Abwesenheiten, Wochen, Inselnamen) werden
  unverändert angezeigt.

### Konsequenzen

* Gut, weil jede Komponente ihre Übersetzung selbst trägt und eine fehlende Sprache nicht kompiliert.
* Gut, weil Questlog und Karte jetzt der Wahl des Dashboards folgen.
* Schlecht, weil es keinen Überblick über alle Texte an einer Stelle gibt. Wer eine dritte Sprache
  einführt, muss jede `TEXT`-Konstante anfassen.
* Schlecht, weil Fehlertexte in der englischen Fassung deutsch bleiben.

## Weitere Informationen

* `src/web/i18n.ts`: `pickLang`, `useLangChoice`, `useText`, `dateFormat`
* `src/web/Localized.tsx` umschließt `App` in `main.tsx`
* `src/web/components/LangSwitch.tsx` sitzt in `SeasonHeader` unter dem Avatar
* Tests in fremder Sprache: `inLang('en', …)` aus `src/web/inLang.tsx`
