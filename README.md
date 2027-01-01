# Zonenplan Löhningen

Interaktive Karte: Zonenplan (Grundnutzung und Überlagerungen), Parzellen mit Link zum ÖREB-Auszug, Gebäude, Gemeindegrenzen, Heizungen und CO₂-Ausstoss der Gebäude.
Live-Daten aus geodienste.ch (Kanton Schaffhausen) und geo.admin.ch. Ohne Rechtsverbindlichkeit.

- `index.html`: Zonenplan-Karte, https://6jkw57kngm-cyber.github.io/zonenplan/
- `hausflug.html`: Hausflug 3D, Flug über eine Schweizer Adresse mit Daten von swisstopo

## Qualitäts- und Datenhinweise

- Die Kartenauskunft bezieht sich auf den markierten **Punkt** (Grundnutzung sowie Flächen-, Linien- und Punktüberlagerungen).
- Die separate Auswertung der **ganzen Parzelle** nutzt den amtlichen Schaffhauser ÖREB-XML-Auszug per E-GRID. Wenn die XML-Abfrage oder der Browserzugriff (CORS) scheitert, erscheint ein eindeutiger Hinweis; der PDF-Auszug bleibt verfügbar. Es werden keine Flächenanteile aus Kartenstichproben geschätzt.
- Suchanfragen werden beim Ändern abgebrochen. Parzellennummern und E-GRID werden exakt gefiltert; auswärtige Suchtreffer werden verworfen.
- Leaflet 1.9.4 ist per Subresource Integrity abgesichert. Die Content Security Policy beschränkt Skripte und Geodienste auf die benötigten Quellen.
- Die bestehende Gestaltung und die Datenquellen wurden beibehalten.

## Tests

Voraussetzung: Node.js 22 (für Browsertests zusätzlich npm).

- `node --test test/zonenplan.test.cjs`: Syntax, Suchfilter, Abbruch, Zonenabfrage, URL-Sicherheit, ÖREB-Auswertung, Ebenenfehler.
- `npm install --prefix qa` und `cd qa && npx playwright install chromium && npm run test:browser`: Desktop- und Mobiltests mit kontrollierten Geodienst-Antworten.
- `node qa/live-probe.cjs`: optionale, netzabhängige Prüfung der realen WMS-/ÖREB-Endpunkte und der CORS-Header.
- GitHub Actions führt die Regressionen und die Abhängigkeitsprüfung bei Push und Pull Request aus. Die Live-Probe ist wegen externer Dienste nicht blockierend.

Die Anwendung ist eine Orientierungshilfe und ersetzt den genehmigten Zonenplan und amtlichen ÖREB-Auszug nicht.
