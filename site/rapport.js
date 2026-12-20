/* Rapport-Logik: Zeilenformat, Totale, Word-Dokument (docx) erzeugen.
   Keine Abhängigkeiten. Läuft im Browser (globalThis.Rapport) und in Node (module.exports). */
(function (root) {
  'use strict';

  const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  // kind: 'ort' = Ort + Menge, 'text' = Beschreibung + Stunden, 'spesen' = Art + km oder CHF
  const CATS = [
    { id: 'kids', title: 'Training Kids / Juniors / J+S', short: 'Kids / Juniors / J+S', kind: 'ort', unit: 'h', step: 0.25, numId: 1 },
    { id: 'liz', title: 'Training Lizenzierte', short: 'Lizenzierte', kind: 'ort', unit: 'h', step: 0.25, numId: 2 },
    { id: 'wett', title: 'Wettkampfbetreuung', short: 'Wettkampf', kind: 'ort', unit: 'Tage', step: 1, numId: 3 },
    { id: 'schule', title: 'Schwimmschule', short: 'Schwimmschule', kind: 'ort', unit: 'KE', step: 1, numId: 4 },
    { id: 'sonst', title: 'Sonstige Tätigkeiten', short: 'Sonstiges', kind: 'text', unit: 'h', step: 0.25, numId: 5 },
    { id: 'spesen', title: 'Spesen', short: 'Spesen', kind: 'spesen', unit: null, step: 1, numId: 6 },
  ];
  const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

  function parseDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function isoDate(dt) {
    const p = (n) => String(n).padStart(2, '0');
    return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
  }
  function num(n) {
    return String(Math.round((Number(n) || 0) * 100) / 100);
  }
  function dayLabel(iso) {
    const dt = parseDate(iso);
    return WEEKDAYS[dt.getDay()] + ', ' + dt.getDate() + '.' + (dt.getMonth() + 1) + '.';
  }
  function monthTitle(ym) {
    const [y, m] = ym.split('-').map(Number);
    return MONTHS[m - 1] + ' ' + y;
  }

  function amountLabel(e) {
    const n = Number(e.amount) || 0;
    if (e.cat === 'spesen') return e.unit === 'chf' ? 'CHF ' + n.toFixed(2) : num(n) + ' km';
    if (e.cat === 'wett') return n === 1 ? '1 Tag' : num(n) + ' Tage';
    return num(n) + ' ' + CAT[e.cat].unit;
  }

  /** Eine Zeile nach Vorlage: "Fr, 4.12. – Ort – 2 h" */
  function line(e) {
    const parts = [dayLabel(e.date)];
    const text = (e.text || '').trim();
    if (text) parts.push(text);
    if ((Number(e.amount) || 0) > 0) parts.push(amountLabel(e));
    return parts.join(' – ');
  }

  function entriesOfMonth(entries, ym) {
    return entries.filter((e) => e.date.slice(0, 7) === ym);
  }
  /** Einträge einer Kategorie, nach Datum sortiert (bei gleichem Datum in Eingabereihenfolge). */
  function entriesOfCat(entries, catId) {
    return entries
      .map((e, i) => [e, i])
      .filter(([e]) => e.cat === catId)
      .sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1]))
      .map(([e]) => e);
  }

  // Pro Wettkampftag wird automatisch eine Verpflegungspauschale als Spesen geführt.
  const MEAL = { text: 'Verpflegung Wettkampf', perDay: 20 };

  /** Gleicht die automatischen Verpflegungs-Einträge mit den Wettkampf-Einträgen ab (ändert `entries`).
      Jeder Wettkampf-Eintrag bekommt genau einen Spesen-Eintrag mit autoFor = seine id.
      Liefert {structural: Zeilen kamen dazu/fielen weg, updated: [geänderte Einträge]}. */
  function syncMeals(entries, newId) {
    const wett = new Map(entries.filter((e) => e.cat === 'wett').map((e) => [e.id, e]));
    const result = { structural: false, updated: [] };
    const seen = new Set();
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (!e.autoFor) continue;
      const w = wett.get(e.autoFor);
      if (!w || seen.has(e.autoFor)) { entries.splice(i, 1); result.structural = true; continue; }
      seen.add(e.autoFor);
      const amount = Math.round((Number(w.amount) || 0) * MEAL.perDay * 100) / 100;
      if (e.date !== w.date) { e.date = w.date; result.structural = true; }
      if (e.amount !== amount) { e.amount = amount; result.updated.push(e); }
    }
    for (const w of wett.values()) {
      if (seen.has(w.id)) continue;
      entries.push({
        id: newId(), date: w.date, cat: 'spesen', unit: 'chf', text: MEAL.text, autoFor: w.id,
        amount: Math.round((Number(w.amount) || 0) * MEAL.perDay * 100) / 100,
      });
      result.structural = true;
    }
    return result;
  }

  function totals(entries) {
    const t = { kids: 0, liz: 0, wett: 0, schule: 0, sonst: 0, km: 0, chf: 0 };
    for (const e of entries) {
      const n = Number(e.amount) || 0;
      if (e.cat === 'spesen') t[e.unit === 'chf' ? 'chf' : 'km'] += n;
      else t[e.cat] += n;
    }
    for (const k of Object.keys(t)) t[k] = Math.round(t[k] * 100) / 100;
    return t;
  }

  /** Aufbau des Dokuments als Liste: {type:'heading'|'item', text, numId?} */
  function outline(entries, ym) {
    const month = entriesOfMonth(entries, ym);
    const out = [{ type: 'heading', text: 'Lohn- und Spesenrapport ' + monthTitle(ym) }];
    for (const c of CATS) {
      out.push({ type: 'heading', text: c.title });
      for (const e of entriesOfCat(month, c.id)) {
        if (e.autoFor && !(Number(e.amount) > 0)) continue; // Wettkampf mit 0 Tagen: keine Verpflegung
        out.push({ type: 'item', text: line(e), numId: c.numId });
      }
    }
    return out;
  }

  function xmlEscape(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>';
  function paragraphXml(p) {
    const numPr = p.type === 'item' ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + p.numId + '"/></w:numPr>' : '';
    const bold = p.type === 'heading' ? '<w:rStyle w:val="Fett"/>' : '';
    return (
      '<w:p><w:pPr><w:pStyle w:val="StandardWeb"/>' + numPr + '<w:rPr>' + FONT + '</w:rPr></w:pPr>' +
      '<w:r><w:rPr>' + bold + FONT + '</w:rPr><w:t xml:space="preserve">' + xmlEscape(p.text) + '</w:t></w:r></w:p>'
    );
  }
  function documentXml(tpl, entries, ym) {
    return tpl.docOpen + outline(entries, ym).map(paragraphXml).join('') + tpl.docClose;
  }
  function coreXml(name, now) {
    const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
    const who = xmlEscape(name);
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:creator>' + who + '</dc:creator><cp:lastModifiedBy>' + who + '</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + stamp + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + stamp + '</dcterms:modified></cp:coreProperties>'
    );
  }

  // --- ZIP (unkomprimiert, "stored"): reicht für ein docx und braucht keine Bibliothek ---
  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  /** files: [{name: string, data: Uint8Array}] → Uint8Array */
  function zip(files) {
    const enc = new TextEncoder();
    const DOS_DATE = 0x0021; // 1980-01-01
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const crc = crc32(f.data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 names
      lv.setUint16(8, 0, true); // stored
      lv.setUint16(10, 0, true);
      lv.setUint16(12, DOS_DATE, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, f.data.length, true);
      lv.setUint32(22, f.data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);

      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, DOS_DATE, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, f.data.length, true);
      cv.setUint32(24, f.data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      central.set(name, 46);

      locals.push(local, f.data);
      centrals.push(central);
      offset += local.length + f.data.length;
    }
    const centralSize = centrals.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + 22);
    let pos = 0;
    for (const part of [...locals, ...centrals, end]) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  }

  /** tpl: Inhalt von template.json. Liefert das docx als Uint8Array. */
  function buildDocx(tpl, opts) {
    const enc = new TextEncoder();
    const parts = {};
    for (const path of tpl.order) parts[path] = tpl.files[path];
    parts['word/document.xml'] = documentXml(tpl, opts.entries, opts.ym);
    parts['docProps/core.xml'] = coreXml(opts.name, opts.now || new Date());
    const order = ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']
      .concat(tpl.order.filter((p) => p !== '[Content_Types].xml' && p !== '_rels/.rels'))
      .concat(['docProps/core.xml']);
    return zip(order.map((name) => ({ name, data: enc.encode(parts[name]) })));
  }

  function fileName(ym, name) {
    const clean = String(name).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
    return ym + ' ' + clean + '.docx';
  }

  const api = {
    CATS, CAT, MONTHS, WEEKDAYS, WEEKDAYS_LONG,
    parseDate, isoDate, num, dayLabel, monthTitle, amountLabel, line,
    entriesOfMonth, entriesOfCat, totals, MEAL, syncMeals, outline, documentXml, buildDocx, zip, fileName,
  };
  root.Rapport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
