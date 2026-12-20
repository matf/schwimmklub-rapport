# Lohn- und Spesenrapport

Kleine Webseite, um Trainings, Schwimmschule, Wettkampfbetreuung, sonstige Tätigkeiten und Spesen pro Tag zu erfassen. Sie zeigt die Abrechnung in CHF und erzeugt den Rapport als Word-Dokument (.docx) zum Herunterladen.

- Alle Eingaben bleiben im Browser (localStorage). Es gibt keinen Server und es wird nichts hochgeladen.
- Das Word-Dokument entsteht direkt im Browser, ohne externe Bibliotheken.
- Pro Wettkampftag wird automatisch CHF 20.00 «Verpflegung Wettkampf» als Spesen eingetragen.
- Ansätze (in `site/rapport.js`, `RATES`): Training CHF 40/h, Schwimmschule CHF 60/KE, Wettkampf CHF 70/Tag, Verpflegung CHF 20/Wettkampftag, CHF 0.50/km. Für einen bestimmten Namen gilt ein reduzierter Ansatz von CHF 15/h und CHF 15/KE. Die Abrechnung steht auf der Seite und am Schluss des Word-Dokuments.
- Die Seite enthält keine Personendaten; der Name wird vor dem Download eingegeben.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `site/index.html` | Seite und Gestaltung |
| `site/app.js` | Kalender, Tageseingabe, Total, Vorschau, Download |
| `site/rapport.js` | Zeilenformat, Totale, docx-Erzeugung |
| `site/template.json` | Formatvorlagen des Word-Dokuments (Stile, Aufzählungen) |

## Veröffentlichung

Jeder Push auf `main`, der `site/` ändert, veröffentlicht die Seite über den Workflow `.github/workflows/pages.yml` auf GitHub Pages.

## Lokal ansehen

```sh
cd site && python3 -m http.server 8000
```
