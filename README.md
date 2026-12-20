# Lohn- und Spesenrapport

Kleine Webseite, um Trainings, Schwimmschule, Wettkampfbetreuung, sonstige Tätigkeiten und Spesen pro Tag zu erfassen. Sie zeigt das Monatstotal und erzeugt den Rapport als Word-Dokument (.docx) zum Herunterladen.

- Alle Eingaben bleiben im Browser (localStorage). Es gibt keinen Server und es wird nichts hochgeladen.
- Das Word-Dokument entsteht direkt im Browser, ohne externe Bibliotheken.
- Pro Wettkampftag wird automatisch CHF 20.00 «Verpflegung Wettkampf» als Spesen eingetragen.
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
