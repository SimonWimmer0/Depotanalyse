# Depotanalyse

Depot aus Screenshots oder CSV/Excel einlesen und auswerten, mit Durchschau in Fonds und ETFs.
Läuft komplett im Browser auf GitHub Pages: **https://simonwimmer0.github.io/Depotanalyse/**

**Keine Anlageberatung.** Die App liefert eine Analyse, keine Empfehlung. Depotdaten bleiben im Browser.

## Stand: Phase 1 (MVP)

- **Screenshot-Import** mit Texterkennung im Browser (Tesseract.js). Die Tabellen-Erkennung findet die Spalte
  „Kurswert“ über ihre Überschrift und ihre Position im Bild. Dadurch wird nicht versehentlich der Kurs oder die
  Änderung gelesen. Unter jedem Wert stehen die anderen Zahlen der Zeile zum Antippen.
- **CSV/XLSX-Import** mit Spaltenerkennung (`Bezeichnung`, `ISIN`, `Kurswert`, `Stück`, `Kurs`, `Währung`)
  und Fehlermeldungen je Zeile.
- **Prüftabelle**: Name, ISIN (mit Prüfziffer-Kontrolle), Anlageklasse, Währung und Wert korrigieren.
- **Übersicht**: Depotwert, Gewichte, Anlageklassen, Währungen, Einzelpositionen.
- Zahlen im Format 1.234,56 €, Hell/Dunkel-Modus, Handy-tauglich.

## Stand: Phase 2 (Durchschau)

- **Fondsdaten nur aus echten Quellen**, lokal im Browser gelesen:
  - Rechenschafts- oder Halbjahresbericht als PDF (Teil „Vermögensaufstellung in EUR per …“, österreichisches Schema, z. B. Raiffeisen KAG).
    Ein Bericht gilt für alle Anteilsklassen und wird über deren ISINs automatisch zugeordnet.
  - Bestandsliste eines ETF-Anbieters als CSV oder iShares-XLS (Spalte „Gewichtung (%)“ / „Weight (%)“).
- **Rekursive Durchschau** (auch Fonds in Fonds, mit Schutz vor Zirkelbezügen und Tiefenlimit). Gleiche Titel werden
  depotweit zusammengefasst, mit Herkunft „direkt“ und je Fonds.
- **Nicht durchschaubar** (keine Daten, Daten älter als 12 Monate, Unterfonds ohne Daten) wird mit Betrag ausgewiesen, nie geschätzt.
- Branchen, Regionen, Länder und Währungen nach Durchschau. Branche kommt aus den Bestandslisten der Anbieter; Titel aus
  Fondsberichten werden über ISIN, Kürzel oder Namen abgeglichen. Land laut Anbieter, sonst nach ISIN-Länderkürzel.

Als nächstes: Phase 3 (Konzentration, Überschneidungen, gewichtete TER, PDF-Export).

## Entwicklung

Der Quellcode liegt in `app/` (Vite, React, TypeScript, ECharts).

```bash
cd app
npm install
npm run dev     # lokal starten
npm test        # Unit-Tests (Vitest)
npm run build   # baut nach index.html + assets/ im Repo-Hauptverzeichnis (für GitHub Pages)
```

- `app/src/core/` enthält den Rechenkern ohne Oberfläche, mit Tests in `core.test.ts`.
  - `format.ts`: Zahlen lesen und ausgeben
  - `isin.ts`: Prüfziffer und Reparatur typischer Lesefehler
  - `ocrTable.ts`: Tabellen-Erkennung aus Wortpositionen
  - `ocrText.ts`: Ersatzweg für Listen ohne Tabelle
  - `tableImport.ts`: CSV/XLSX
  - `portfolio.ts`: Anlageklasse aus der Bezeichnung, Zusammenfassung
  - `reportParse.ts`, `pdfLines.ts`: Vermögensaufstellung aus Fondsberichten
  - `providerCsv.ts`: Bestandslisten der ETF-Anbieter
  - `lookthrough.ts`: Durchschau und Aufteilungen, Tests in `lookthrough.test.ts`
- `app/src/ocr.ts`: Texterkennung im Browser
- `app/src/ui/`: Oberfläche
