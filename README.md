# Depotanalyse

Depot aus Screenshots oder CSV/Excel einlesen und auswerten, mit Durchschau in Fonds und ETFs (ab Phase 2).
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

Den Plan für die nächsten Phasen (Durchschau aus Anbieterdaten, Reports, PDF) gibt es als eigenes Dokument.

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
- `app/src/ocr.ts`: Texterkennung im Browser
- `app/src/ui/`: Oberfläche
