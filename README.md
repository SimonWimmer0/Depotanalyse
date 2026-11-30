# Depotanalyse

Statische Website (GitHub Pages), die Screenshots eines Wertpapierdepots auswertet.

**Keine Anlageberatung.** Alle Auswertungen sind unverbindliche Näherungen.

## Funktionen

1. **Import**: Screenshots per Drag & Drop, Strg+V oder Dateiauswahl einfügen.
   - Texterkennung direkt im Browser (Tesseract.js, kostenlos, nichts wird hochgeladen), oder
   - KI-Erkennung mit Claude (eigener Anthropic API-Key, genauer bei unübersichtlichen Layouts).
   - Alternativ Text/CSV einfügen (`Name; ISIN; Wert`) oder Beispieldepot laden.
   - Alle Positionen lassen sich danach korrigieren (Name, ISIN, Art, Region, Branche, Wert).
2. **Übersicht**: Aufteilung nach Regionen, Branchen, Anlageklassen und Einzelpositionen mit Anteilen,
   plus regelbasierte Hinweise (Klumpenrisiken, Überschneidungen, US-Lastigkeit …).
   Bekannte ETFs werden nach der Zusammensetzung ihres Index aufgeteilt.
3. **Vorschlag**: Zielaufteilung nach Risikoprofil und Anlagehorizont, Aufteilung von Einmalbetrag
   und Sparrate, Rechenbeispiel zur Entwicklung und optional eine KI-Einschätzung.

Die Daten bleiben im Browser (localStorage). Export/Import als JSON ist möglich.

## Aufbau

- `index.html` – Seite
- `css/style.css` – Design (hell/dunkel)
- `js/data.js` – Regionen, Branchen, Index-Profile, bekannte ISINs (hier erweitern)
- `js/parse.js` – Zahlen/ISINs erkennen, OCR-Text zerlegen, Positionen zuordnen
- `js/ai.js` – optionale Claude-API-Aufrufe
- `js/app.js` – Oberfläche, Diagramme, Hinweise, Vorschlag

Lokal testen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
