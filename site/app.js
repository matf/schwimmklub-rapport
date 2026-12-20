/* Oberfläche: Kalender, Tageseingabe, Total, Vorschau, Download. Logik liegt in rapport.js. */
(function () {
  'use strict';
  const R = window.Rapport;
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = 'rapport.v1';

  // ---------- Zustand ----------
  const todayIso = R.isoDate(new Date());
  const state = {
    name: '',
    ort: 'Interlaken', // Standard, im Feld oben änderbar
    entries: [], // {id, date:'YYYY-MM-DD', cat, text, amount, unit?}
    ym: todayIso.slice(0, 7),
    sel: todayIso,
  };
  let storageOk = true;
  let lastDeleted = null;
  let toastTimer = 0;
  let templatePromise = null;

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.name === 'string') state.name = saved.name;
      if (typeof saved.ort === 'string') state.ort = saved.ort;
      // zuletzt bearbeiteter Monat und Tag: dort geht es beim nächsten Öffnen weiter
      if (/^\d{4}-\d{2}$/.test(saved.ym) && /^\d{4}-\d{2}-\d{2}$/.test(saved.sel) && saved.sel.slice(0, 7) === saved.ym) {
        state.ym = saved.ym;
        state.sel = saved.sel;
      }
      if (Array.isArray(saved.entries)) {
        state.entries = saved.entries.filter((e) => e && R.CAT[e.cat] && /^\d{4}-\d{2}-\d{2}$/.test(e.date));
      }
    } catch (err) {
      storageOk = false;
    }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ name: state.name, ort: state.ort, ym: state.ym, sel: state.sel, entries: state.entries }));
      storageOk = true;
    } catch (err) {
      storageOk = false;
    }
  }

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const monthEntries = () => R.entriesOfMonth(state.entries, state.ym);
  const dayEntries = (iso) => state.entries.filter((e) => e.date === iso);
  function shiftDays(iso, days) {
    const dt = R.parseDate(iso);
    dt.setDate(dt.getDate() + days);
    return R.isoDate(dt);
  }
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) for (const k of Object.keys(props)) {
      if (k === 'class') node.className = props[k];
      else if (k === 'text') node.textContent = props[k];
      else if (k === 'style') node.style.cssText = props[k];
      else node.setAttribute(k, props[k]);
    }
    if (children) for (const c of children) node.append(c);
    return node;
  }
  const catColor = (id) => '--c: var(--c-' + id + ')';

  // ---------- Kalender ----------
  function renderCalendar() {
    $('monthLabel').textContent = R.monthTitle(state.ym);
    const cal = $('cal');
    cal.textContent = '';
    for (const wd of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) cal.append(el('div', { class: 'wd', text: wd }));
    const [y, m] = state.ym.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // Montag = 0
    for (let i = 0; i < lead; i++) cal.append(el('div'));
    const days = new Date(y, m, 0).getDate();
    const byDay = {};
    for (const e of monthEntries()) (byDay[e.date] = byDay[e.date] || new Set()).add(e.cat);
    for (let d = 1; d <= days; d++) {
      const iso = R.isoDate(new Date(y, m - 1, d));
      const dow = new Date(y, m - 1, d).getDay();
      const cats = byDay[iso] ? R.CATS.filter((c) => byDay[iso].has(c.id)) : [];
      const btn = el('button', {
        type: 'button',
        class: 'day' + (dow === 0 || dow === 6 ? ' weekend' : '') + (iso === todayIso ? ' today' : ''),
        'aria-pressed': String(iso === state.sel),
        'aria-label': R.WEEKDAYS_LONG[dow] + ', ' + d + '. ' + R.monthTitle(state.ym) + (cats.length ? ': ' + cats.map((c) => c.short).join(', ') : ''),
        'data-date': iso,
      }, [
        el('span', { class: 'n', text: String(d) }),
        el('span', { class: 'dots' }, cats.map((c) => el('span', { class: 'dot', style: catColor(c.id) }))),
      ]);
      cal.append(btn);
    }
  }

  // ---------- Tag ----------
  function renderDay() {
    const dt = R.parseDate(state.sel);
    $('dayLabel').textContent = R.WEEKDAYS_LONG[dt.getDay()] + ', ' + dt.getDate() + '. ' + R.MONTHS[dt.getMonth()];
    const list = dayEntries(state.sel);
    $('dayHint').textContent = list.length === 1 ? '1 Eintrag' : list.length + ' Einträge';
    const rows = $('rows');
    rows.textContent = '';
    if (!list.length) rows.append(el('p', { class: 'empty', text: 'Noch nichts erfasst für diesen Tag.' }));
    for (const e of list) rows.append(rowFor(e));

    const prevWeek = dayEntries(shiftDays(state.sel, -7)).filter((e) => e.cat !== 'spesen' && e.cat !== 'wett');
    const copyBtn = $('copyWeek');
    copyBtn.hidden = list.length > 0 || prevWeek.length === 0;
    if (!copyBtn.hidden) {
      copyBtn.textContent = 'Wie ' + R.WEEKDAYS_LONG[dt.getDay()] + ' der Vorwoche (' + prevWeek.length + (prevWeek.length === 1 ? ' Eintrag' : ' Einträge') + ')';
    }
  }

  function rowFor(e) {
    const c = R.CAT[e.cat];
    const row = el('div', { class: 'row', style: catColor(c.id), 'data-id': e.id });
    if (e.autoFor) {
      // automatisch aus dem Wettkampf-Eintrag abgeleitet: nicht editierbar
      row.append(
        el('div', { class: 'cat' }, [el('span', { text: c.title }), el('span', { class: 'auto', text: 'automatisch pro Wettkampftag' })]),
        el('span', { class: 'text static', text: e.text }),
        el('span', { class: 'amt static', id: 'e-' + e.id + '-auto', text: R.amountLabel(e) })
      );
      return row;
    }
    const del = el('button', { type: 'button', class: 'del', text: 'Entfernen', 'aria-label': c.short + ' entfernen' });
    del.addEventListener('click', () => removeEntry(e.id));
    row.append(el('div', { class: 'cat' }, [el('span', { text: c.title }), del]));

    const placeholder = c.kind === 'ort' ? (c.id === 'wett' ? 'Ort und Anlass' : 'Ort') : c.kind === 'text' ? 'Was hast du gemacht?' : 'Art, z. B. Fahrt mit Strecke, Parkplatz';
    const text = el('input', { type: 'text', class: 'text', id: 'e-' + e.id + '-text', placeholder, 'aria-label': placeholder });
    text.value = e.text || '';
    text.addEventListener('input', () => { e.text = text.value; changed(); });
    row.append(text);

    if (c.kind === 'spesen') {
      const amt = el('input', { type: 'number', class: 'amt', id: 'e-' + e.id + '-amount', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': 'Betrag oder Kilometer' });
      amt.value = e.amount ? String(e.amount) : '';
      amt.addEventListener('input', () => { e.amount = Math.max(0, parseFloat(amt.value) || 0); changed(); });
      const unit = el('select', { id: 'e-' + e.id + '-unit', 'aria-label': 'Einheit' }, [
        el('option', { value: 'km', text: 'km' }),
        el('option', { value: 'chf', text: 'CHF' }),
      ]);
      unit.value = e.unit === 'chf' ? 'chf' : 'km';
      unit.addEventListener('change', () => { e.unit = unit.value; changed(); });
      row.append(amt, unit);
    } else {
      const input = el('input', { type: 'number', id: 'e-' + e.id + '-amount', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': 'Anzahl ' + c.unit });
      input.value = String(e.amount);
      const set = (n) => { e.amount = Math.max(0, Math.round(n * 100) / 100); input.value = String(e.amount); changed(); };
      input.addEventListener('input', () => { e.amount = Math.max(0, parseFloat(input.value) || 0); changed(); });
      const minus = el('button', { type: 'button', text: '−', 'aria-label': 'Weniger' });
      const plus = el('button', { type: 'button', text: '+', 'aria-label': 'Mehr' });
      minus.addEventListener('click', () => set((Number(e.amount) || 0) - c.step));
      plus.addEventListener('click', () => set((Number(e.amount) || 0) + c.step));
      row.append(el('div', { class: 'stepper' }, [minus, input, plus]), el('span', { class: 'unit', text: c.unit }));
    }
    return row;
  }

  function addEntry(catId) {
    const c = R.CAT[catId];
    const e = { id: newId(), date: state.sel, cat: catId, text: '', amount: 1 };
    if (c.kind === 'ort' && catId !== 'wett') e.text = state.ort.trim();
    if (c.kind === 'spesen') { e.amount = 0; e.unit = 'km'; }
    state.entries.push(e);
    changed(true);
    const focusId = e.text ? 'e-' + e.id + '-amount' : 'e-' + e.id + '-text';
    const target = $(focusId);
    if (target) { target.focus(); if (target.select) target.select(); }
  }
  function removeEntry(id) {
    const i = state.entries.findIndex((e) => e.id === id);
    if (i < 0) return;
    lastDeleted = { entry: state.entries[i], index: i };
    state.entries.splice(i, 1);
    changed(true);
    showToast(R.CAT[lastDeleted.entry.cat].short + ' entfernt');
  }
  function showToast(text) {
    $('toastText').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; lastDeleted = null; }, 7000);
  }

  // ---------- Total + Vorschau ----------
  function renderTotals() {
    const t = R.totals(monthEntries());
    const dl = $('totals');
    dl.textContent = '';
    const rowOf = (label, catId, value, unit, extraClass) => {
      const dt = el('dt', extraClass ? { class: extraClass } : null, [catId ? el('span', { class: 'dot', style: catColor(catId) }) : '', el('span', { text: label })]);
      const dd = el('dd', { class: (value ? '' : 'zero') + (extraClass ? ' ' + extraClass : '') }, value ? [document.createTextNode(value), el('small', { text: unit })] : ['–']);
      dl.append(dt, dd);
    };
    rowOf('Training Kids / Juniors / J+S', 'kids', t.kids && R.num(t.kids), 'h');
    rowOf('Training Lizenzierte', 'liz', t.liz && R.num(t.liz), 'h');
    rowOf('Wettkampfbetreuung', 'wett', t.wett && R.num(t.wett), t.wett === 1 ? 'Tag' : 'Tage');
    rowOf('Schwimmschule', 'schule', t.schule && R.num(t.schule), 'KE');
    rowOf('Sonstige Tätigkeiten', 'sonst', t.sonst && R.num(t.sonst), 'h');
    rowOf('Spesen Fahrten', 'spesen', t.km && R.num(t.km), 'km');
    rowOf('Spesen Auslagen', 'spesen', t.chf && t.chf.toFixed(2), 'CHF');
    const hours = Math.round((t.kids + t.liz + t.sonst) * 100) / 100;
    rowOf('Stunden gesamt', null, hours && R.num(hours), 'h', 'sum');
  }

  function renderPreview() {
    const doc = $('doc');
    doc.textContent = '';
    let ul = null;
    for (const p of R.outline(state.entries, state.ym)) {
      if (p.type === 'heading') { doc.append(el('p', { text: p.text })); ul = null; }
      else {
        if (!ul) { ul = el('ul'); doc.append(ul); }
        ul.append(el('li', { text: p.text }));
      }
    }
  }

  /** Nach jeder Änderung: speichern, abgeleitete Ansichten neu zeichnen.
      structural = Zeilen kamen dazu oder fielen weg (dann auch die Tagesliste neu zeichnen). */
  function changed(structural) {
    const meals = R.syncMeals(state.entries, newId);
    if (meals.structural) structural = true;
    else for (const e of meals.updated) { const node = $('e-' + e.id + '-auto'); if (node) node.textContent = R.amountLabel(e); }
    save();
    if (structural) renderDay();
    renderCalendar();
    renderTotals();
    renderPreview();
    setStatus(storageOk ? '' : 'Dieser Browser speichert nichts (privater Modus?). Lade das Dokument herunter, bevor du die Seite schliesst.', !storageOk);
  }
  function renderAll() {
    renderCalendar(); renderDay(); renderTotals(); renderPreview();
  }

  // ---------- Monat wechseln ----------
  function gotoMonth(ym, sel) {
    state.ym = ym;
    state.sel = sel || (todayIso.slice(0, 7) === ym ? todayIso : ym + '-01');
    save();
    renderAll();
  }
  function shiftMonth(delta) {
    const [y, m] = state.ym.split('-').map(Number);
    gotoMonth(R.isoDate(new Date(y, m - 1 + delta, 1)).slice(0, 7));
  }

  // ---------- Download ----------
  function setStatus(text, isError) {
    const s = $('status');
    s.textContent = text;
    s.className = 'status' + (isError ? ' error' : '');
  }
  function loadTemplate() {
    if (!templatePromise) {
      templatePromise = fetch('template.json').then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).catch((err) => { templatePromise = null; throw err; });
    }
    return templatePromise;
  }
  async function download() {
    const name = state.name.trim();
    if (!name) {
      $('name').classList.add('invalid');
      $('name').focus();
      setStatus('Bitte zuerst oben deinen Namen eingeben.', true);
      return;
    }
    if (!monthEntries().length) {
      setStatus('Im ' + R.monthTitle(state.ym) + ' ist noch nichts erfasst.', true);
      return;
    }
    let tpl;
    try {
      tpl = await loadTemplate();
    } catch (err) {
      setStatus('Die Word-Vorlage konnte nicht geladen werden. Prüfe die Internetverbindung und versuche es nochmals.', true);
      return;
    }
    const bytes = R.buildDocx(tpl, { entries: state.entries, ym: state.ym, name });
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: R.fileName(state.ym, name) });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setStatus('Heruntergeladen: ' + R.fileName(state.ym, name), false);
  }

  // ---------- Start ----------
  load();
  if (R.syncMeals(state.entries, newId).structural) save();
  $('name').value = state.name;
  $('ort').value = state.ort;

  $('legend').append(...R.CATS.map((c) => el('span', null, [el('span', { class: 'dot', style: catColor(c.id) }), c.short])));
  $('adds').append(...R.CATS.map((c) => {
    const b = el('button', { type: 'button', class: 'add', style: catColor(c.id) }, [el('i', { text: '+', 'aria-hidden': 'true' }), c.short]);
    b.addEventListener('click', () => addEntry(c.id));
    return b;
  }));

  // 'change' zusätzlich zu 'input': manche Browser melden automatisch ausgefüllte Felder nur so
  const onName = () => {
    state.name = $('name').value;
    if (state.name.trim()) { $('name').classList.remove('invalid'); setStatus('', false); }
    save();
  };
  const onOrt = () => { state.ort = $('ort').value; save(); };
  for (const type of ['input', 'change']) {
    $('name').addEventListener(type, onName);
    $('ort').addEventListener(type, onOrt);
  }
  $('prev').addEventListener('click', () => shiftMonth(-1));
  $('next').addEventListener('click', () => shiftMonth(1));
  $('today').addEventListener('click', () => gotoMonth(todayIso.slice(0, 7), todayIso));
  $('cal').addEventListener('click', (ev) => {
    const btn = ev.target.closest('.day');
    if (!btn) return;
    state.sel = btn.getAttribute('data-date');
    save();
    renderCalendar();
    renderDay();
  });
  $('copyWeek').addEventListener('click', () => {
    const src = dayEntries(shiftDays(state.sel, -7)).filter((e) => e.cat !== 'spesen' && e.cat !== 'wett');
    for (const e of src) state.entries.push({ id: newId(), date: state.sel, cat: e.cat, text: e.text, amount: e.amount });
    changed(true);
  });
  $('undo').addEventListener('click', () => {
    if (!lastDeleted) return;
    state.entries.splice(Math.min(lastDeleted.index, state.entries.length), 0, lastDeleted.entry);
    lastDeleted = null;
    $('toast').hidden = true;
    changed(true);
  });
  $('download').addEventListener('click', download);

  renderAll();
  loadTemplate().catch(() => {}); // vorladen; Fehler zeigt erst der Download
})();
