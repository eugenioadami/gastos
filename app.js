"use strict";
{
/* ===================== utilidades ===================== */
const CATS = [["Alimentação","#e8590c"],["Mercado","#2f9e44"],["Transporte","#1971c2"],["Moradia","#7048e8"],["Contas","#0c8599"],["Saúde","#e03131"],["Lazer","#d6336c"],["Compras","#f08c00"],["Educação","#5c940d"],["Outros","#868e96"]];
const CASH = [["pix","Pix"],["debito","Débito"],["dinheiro","Dinheiro"]];
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const MESES_L = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const $ = id => document.getElementById(id);
const color = c => (CATS.find(x => x[0] === c) || CATS[9])[1];
const brl = n => (Math.round(n * 100) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const dim = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const addM = (ym, k) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); };
const ymLabel = ym => MESES[+ym.slice(5, 7) - 1] + "/" + ym.slice(0, 4);
const ddmm = s => s.slice(8, 10) + "/" + s.slice(5, 7);
function parseAmt(s) {
  s = String(s ?? "").trim().replace(/[R$\s]/g, "");
  if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
function parseDate(s) {
  s = String(s ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  m = s.match(/^(\d{8})/);               // OFX: 20261220...
  if (m) return m[1].slice(0, 4) + "-" + m[1].slice(4, 6) + "-" + m[1].slice(6, 8);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + pad(m[2]) + "-" + pad(m[1]); }
  return "";
}

/* ===================== dados (só neste aparelho) ===================== */
const KEY = "meus-gastos-v2";
let S = { cards: [], items: [], budget: 0, paid: {}, lastPay: "pix" };
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Não consegui salvar: armazenamento cheio ou bloqueado"); }
  render();
}
try { navigator.storage?.persist?.(); } catch (e) {}

/* ===================== lógica de fatura ===================== */
const cardOf = id => S.cards.find(c => c.id === id);
const dOff = c => (c.due > c.close ? 0 : 1);           // vencimento no mês do fechamento ou no seguinte
function dueYM(c, date) {                              // fatura (mês de vencimento) de uma compra
  const ym = date.slice(0, 7), d = +date.slice(8, 10);
  return addM(ym, (d >= c.close ? 1 : 0) + dOff(c));
}
const dueDate = (c, ym) => ym + "-" + pad(Math.min(c.due, dim(ym)));
const closeDate = (c, ym) => { const cm = addM(ym, -dOff(c)); return cm + "-" + pad(Math.min(c.close, dim(cm))); };
const openYM = c => dueYM(c, todayStr());

function parts(it) {                                    // cada parcela: {ym, v, i, n, card}
  const c = cardOf(it.pay);
  if (!c || c.ben) return [{ ym: it.date.slice(0, 7), v: it.amount, i: 1, n: 1, card: c || null, ben: !!c?.ben }];
  const n = Math.max(1, it.n | 0), base = it.inv || dueYM(c, it.date);
  const each = Math.floor(it.amount * 100 / n) / 100;
  return Array.from({ length: n }, (_, i) => ({
    ym: addM(base, i), i: i + 1, n, card: c,
    v: i === n - 1 ? Math.round((it.amount - each * (n - 1)) * 100) / 100 : each
  }));
}
const allParts = () => S.items.flatMap(it => parts(it).map(p => Object.assign(p, { it })));
const invTotal = (c, ym, ap) => ap.filter(p => p.card === c && p.ym === ym).reduce((s, p) => s + p.v, 0);
const isPaid = (c, ym) => !!S.paid[c.id]?.[ym];

/* ===================== tela ===================== */
let cur = todayStr().slice(0, 7), editing = null, cat = "Alimentação", lastDel = null;

function render() {
  const ap = allParts(), today = todayStr(), nowYM = today.slice(0, 7);
  const mName = MESES_L[+cur.slice(5, 7) - 1] + " " + cur.slice(0, 4);
  $("mlabel").textContent = mName;

  // -------- destaque do mês --------
  const listP = ap.filter(p => p.ym === cur), mp = listP.filter(p => !p.ben);   // benefício (VA/VR) não conta
  const tot = mp.reduce((s, p) => s + p.v, 0);
  const big = $("hbig");
  big.classList.remove("neg");
  if (S.budget > 0 && cur >= nowYM) {
    const r = S.budget - tot;
    $("hlabel").textContent = cur === nowYM ? "Ainda pode gastar este mês" : "Pode gastar em " + mName;
    big.textContent = brl(r);
    if (r < 0) big.classList.add("neg");
    $("meter").style.width = Math.min(100, tot / S.budget * 100) + "%";
    if (cur === nowYM && r > 0) {
      const left = dim(cur) - +today.slice(8, 10) + 1;
      $("hsub").textContent = "≈ " + brl(r / left) + " por dia · já foram " + brl(tot);
    } else $("hsub").textContent = (cur === nowYM ? "Gasto " : "Já comprometido ") + brl(tot) + " de " + brl(S.budget);
  } else {
    $("hlabel").textContent = "Total de " + mName;
    big.textContent = brl(tot);
    $("meter").style.width = S.budget > 0 ? Math.min(100, tot / S.budget * 100) + "%" : "0";
    $("hsub").textContent = S.budget > 0 ? "Orçamento: " + brl(S.budget) : "Defina um orçamento mensal";
  }

  // -------- cartões --------
  $("cards").innerHTML = S.cards.map(c => {
    if (c.ben) {
      const used = listP.filter(p => p.card === c).reduce((s, p) => s + p.v, 0);
      return `<section class="cc ben"><header><h4>${esc(c.name)}</h4><button data-edit-card="${esc(c.id)}">Editar</button></header><div class="inv"><div>Usado em ${esc(MESES_L[+cur.slice(5, 7) - 1].toLowerCase())}<small>Benefício (VA/VR) · não entra nos seus gastos</small></div><b>${brl(used)}</b></div></section>`;
    }
    const open = openYM(c), prev = addM(open, -1);
    let h = "";
    const pv = invTotal(c, prev, ap), pd = dueDate(c, prev);
    if (pd >= today && pv > 0 && !isPaid(c, prev)) {
      const days = Math.round((new Date(pd + "T12:00") - new Date(today + "T12:00")) / 864e5);
      h += `<div class="inv"><div>Fatura fechada<small class="${days <= 3 ? "warn" : ""}">vence ${ddmm(pd)} · ${days === 0 ? "hoje" : days === 1 ? "amanhã" : "em " + days + " dias"}</small><button class="pay" data-pay="${esc(c.id)}" data-ym="${prev}">Marcar como paga</button></div><b>${brl(pv)}</b></div>`;
    }
    const ov = invTotal(c, open, ap);
    h += `<div class="inv"><div>Fatura aberta<small>fecha ${ddmm(closeDate(c, open))} · vence ${ddmm(dueDate(c, open))}</small></div><b>${brl(ov)}</b></div>`;
    const nv = invTotal(c, addM(open, 1), ap);
    if (nv > 0) h += `<div class="inv"><div>Próximas parcelas<small>fatura de ${ymLabel(addM(open, 1))}</small></div><b>${brl(nv)}</b></div>`;
    if (c.limit > 0) {
      const used = [...new Set(ap.filter(p => p.card === c).map(p => p.ym))]
        .filter(ym => dueDate(c, ym) >= today && !isPaid(c, ym))
        .reduce((s, ym) => s + invTotal(c, ym, ap), 0);
      const free = c.limit - used, pct = Math.min(100, Math.max(0, used / c.limit * 100));
      h += `<div class="lim">Limite disponível: <b style="color:var(--${free < 0 ? "red" : "ink"})">${brl(free)}</b> de ${brl(c.limit)}<div class="bar"><i style="width:${pct}%;background:${pct > 85 ? "var(--red)" : "var(--ink)"}"></i></div></div>`;
    }
    return `<section class="cc"><header><h4>${esc(c.name)}</h4><button data-edit-card="${esc(c.id)}">Editar</button></header>${h}</section>`;
  }).join("") + `<button class="add-card" id="addCard">+ Adicionar cartão</button>`;

  // -------- categorias --------
  const by = {};
  mp.forEach(p => by[p.it.cat] = (by[p.it.cat] || 0) + p.v);
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]), mx = rows[0]?.[1] || 1;
  $("cats").innerHTML = rows.length
    ? rows.map(([c, v]) => `<div class="cat"><b>${esc(c)}</b><div class="bar"><i style="width:${v / mx * 100}%;background:${color(c)}"></i></div><em>${brl(v)}</em></div>`).join("")
    : '<p class="empty">Nada lançado neste mês.</p>';

  // -------- lançamentos --------
  $("ltitle").textContent = "Lançamentos de " + MESES_L[+cur.slice(5, 7) - 1].toLowerCase();
  const sorted = listP.slice().sort((a, b) => b.it.date.localeCompare(a.it.date) || (b.it.ts || 0) - (a.it.ts || 0));
  let html = "", last = "";
  for (const p of sorted) {
    const x = p.it;
    if (x.date !== last) {
      last = x.date;
      const d = new Date(x.date + "T12:00");
      html += `<div class="day">${esc(d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }))}</div>`;
    }
    const how = p.ben ? p.card.name + " · benefício, não conta" : p.card ? p.card.name + (p.n > 1 ? " · parcela " + p.i + "/" + p.n : "") : (CASH.find(c => c[0] === x.pay)?.[1] || "");
    html += `<button class="it" data-id="${esc(x.id)}"><span class="dot" style="background:${color(x.cat)}"></span><div><p>${esc(x.desc || x.cat)}</p><small>${esc(x.cat)} · ${esc(how)}</small></div><strong>${brl(p.v)}</strong></button>`;
  }
  $("list").innerHTML = html || '<p class="empty">Toque em “+ Novo gasto” para começar.</p>';
}

/* ===================== diálogos ===================== */
const open = id => $(id).showModal();
document.addEventListener("click", e => { const b = e.target.closest("[data-close]"); if (b) b.closest("dialog").close(); });
function toast(msg, undo) {
  $("tmsg").textContent = msg; $("undo").style.display = undo ? "" : "none";
  $("toast").style.display = "flex"; clearTimeout(toast.t);
  toast.t = setTimeout(() => $("toast").style.display = "none", 5000);
}
function ask(title, msg, yes = "Confirmar") {
  return new Promise(res => {
    $("qtitle").textContent = title; $("qmsg").textContent = msg; $("qyes").textContent = yes;
    $("qyes").onclick = () => { $("qdlg").close(); res(true); };
    $("qno").onclick = () => { $("qdlg").close(); res(false); };
    $("qdlg").oncancel = () => res(false);
    open("qdlg");
  });
}

/* ---------- gasto ---------- */
function chips() { $("chips").innerHTML = CATS.map(([c]) => `<button type="button" aria-pressed="${c === cat}" data-c="${esc(c)}">${esc(c)}</button>`).join(""); }
function payOptions(sel) {
  $("f-pay").innerHTML = CASH.map(([v, l]) => `<option value="${v}">${l}</option>`).join("") +
    S.cards.map(c => `<option value="${esc(c.id)}">${c.ben ? "Benefício" : "Cartão"} ${esc(c.name)}</option>`).join("");
  $("f-pay").value = (cardOf(sel) || CASH.some(c => c[0] === sel)) ? sel : "pix";
}
function updInv() {
  const c = cardOf($("f-pay").value);
  $("instWrap").style.display = c ? "" : "none";
  $("instWrap").style.display = c && !c.ben ? "" : "none";
  if (!c || c.ben) return;
  const d = $("f-date").value || todayStr(), n = +$("f-n").value || 1;
  const ym = editing?.inv && editing.pay === c.id ? editing.inv : dueYM(c, d);
  $("f-inv").textContent = ymLabel(ym) + " (vence " + ddmm(dueDate(c, ym)) + ")" + (n > 1 ? " até " + ymLabel(addM(ym, n - 1)) : "");
}
function openForm(it) {
  editing = it || null; cat = it?.cat || cat; chips();
  $("dtitle").textContent = it ? "Editar gasto" : "Novo gasto";
  $("f-amt").value = it ? String(it.amount).replace(".", ",") : "";
  $("f-desc").value = it?.desc || "";
  $("f-date").value = it?.date || todayStr();
  payOptions(it?.pay || S.lastPay);
  $("f-n").innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i ? (i + 1) + "x" : "À vista"}</option>`).join("");
  $("f-n").value = String(it?.n || 1);
  $("fdel").hidden = !it; updInv(); open("dlg");
  if (!it) setTimeout(() => $("f-amt").focus(), 60);
}
$("add").onclick = () => openForm();
$("chips").onclick = e => { const b = e.target.closest("button"); if (b) { cat = b.dataset.c; chips(); } };
["f-pay", "f-date", "f-n"].forEach(i => $(i).addEventListener("change", updInv));
$("list").onclick = e => { const b = e.target.closest(".it"); if (b) openForm(S.items.find(x => x.id === b.dataset.id)); };
$("f-amt").oninput = () => $("f-amt").setCustomValidity("");
$("form").onsubmit = e => {
  e.preventDefault();
  const amount = parseAmt($("f-amt").value);
  if (!(amount > 0)) { $("f-amt").setCustomValidity("Informe um valor"); $("f-amt").reportValidity(); return; }
  const pay = $("f-pay").value, c = cardOf(pay)?.ben ? null : cardOf(pay);
  const it = { id: editing?.id || uid(), amount, cat, desc: $("f-desc").value.trim(), date: $("f-date").value || todayStr(), pay, n: c ? +$("f-n").value || 1 : 1, ts: editing?.ts || Date.now() };
  if (editing?.inv && editing.pay === pay) it.inv = editing.inv;
  const i = S.items.findIndex(x => x.id === it.id);
  i < 0 ? S.items.push(it) : (S.items[i] = it);
  S.lastPay = pay;
  $("dlg").close();
  save();
  toast(editing ? "Gasto atualizado" : "Gasto de " + brl(amount) + " salvo");
};
$("fdel").onclick = () => {
  if (!editing) return;
  lastDel = editing; S.items = S.items.filter(x => x.id !== editing.id);
  $("dlg").close(); save(); toast("Gasto excluído", true);
};
$("undo").onclick = () => { if (lastDel) { S.items.push(lastDel); lastDel = null; save(); } $("toast").style.display = "none"; };

/* ---------- mês ---------- */
$("prev").onclick = () => { cur = addM(cur, -1); render(); };
$("next").onclick = () => { cur = addM(cur, 1); render(); };

/* ---------- orçamento ---------- */
$("budgetBtn").onclick = () => { $("b-amt").value = S.budget ? String(S.budget).replace(".", ",") : ""; open("bdlg"); };
$("bform").onsubmit = e => { e.preventDefault(); const v = parseAmt($("b-amt").value); S.budget = v > 0 ? v : 0; $("bdlg").close(); save(); };

/* ---------- cartões ---------- */
let editCard = null;
function openCard(c) {
  editCard = c || null;
  $("ctitle").textContent = c ? "Editar cartão" : "Novo cartão";
  $("c-name").value = c?.name || ""; $("c-lim").value = c?.limit ? String(c.limit).replace(".", ",") : "";
  $("c-close").value = c?.close || ""; $("c-due").value = c?.due || "";
  $("c-ben").checked = !!c?.ben; benFields();
  $("cdel").hidden = !c; open("cdlg");
}
$("cards").onclick = async e => {
  if (e.target.closest("#addCard")) return openCard();
  const ed = e.target.closest("[data-edit-card]"); if (ed) return openCard(cardOf(ed.dataset.editCard));
  const p = e.target.closest("[data-pay]");
  if (p) {
    const c = cardOf(p.dataset.pay);
    (S.paid[c.id] ||= {})[p.dataset.ym] = true; save();
    toast("Fatura de " + ymLabel(p.dataset.ym) + " marcada como paga");
  }
};
$("cform").onsubmit = e => {
  e.preventDefault();
  const name = $("c-name").value.trim(), close = parseInt($("c-close").value, 10), due = parseInt($("c-due").value, 10);
  const bad = (el, msg) => { el.setCustomValidity(msg); el.reportValidity(); setTimeout(() => el.setCustomValidity(""), 2500); };
  if (!name) return bad($("c-name"), "Dê um nome ao cartão");
  const ben = $("c-ben").checked;
  if (!ben && !(close >= 1 && close <= 31)) return bad($("c-close"), "Dia entre 1 e 31");
  if (!ben && !(due >= 1 && due <= 31)) return bad($("c-due"), "Dia entre 1 e 31");
  const lim = parseAmt($("c-lim").value);
  const c = ben ? { id: editCard?.id || uid(), name, ben: true, close: 1, due: 10, limit: 0 }
                : { id: editCard?.id || uid(), name, close, due, limit: lim > 0 ? lim : 0 };
  const i = S.cards.findIndex(x => x.id === c.id);
  i < 0 ? S.cards.push(c) : (S.cards[i] = c);
  $("cdlg").close(); save();
};
function benFields() { $("cFields").style.display = $("c-ben").checked ? "none" : ""; }
$("c-ben").onchange = benFields;
$("cdel").onclick = async () => {
  if (!editCard) return;
  const n = S.items.filter(x => x.pay === editCard.id).length;
  $("cdlg").close();
  const ok = await ask("Excluir " + editCard.name + "?", n ? "Os " + n + " lançamentos desse cartão também serão excluídos." : "O cartão será removido.", "Excluir");
  if (!ok) return;
  S.items = S.items.filter(x => x.pay !== editCard.id);
  S.cards = S.cards.filter(x => x.id !== editCard.id);
  delete S.paid[editCard.id]; save();
};

/* ---------- menu ---------- */
$("menuBtn").onclick = () => open("mdlg");
$("mCard").onclick = () => { $("mdlg").close(); openCard(); };
$("mHelp").onclick = () => { $("mdlg").close(); open("hdlg"); };

/* ---------- backup ---------- */
$("mExport").onclick = async () => {
  const name = "meus-gastos-backup-" + todayStr() + ".json";
  const blob = new Blob([JSON.stringify({ app: "meus-gastos", v: 2, exportado: new Date().toISOString(), dados: S }, null, 1)], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); toast("Backup pronto"); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast("Backup salvo em Arquivos/Downloads");
};
$("mRestore").onclick = () => $("restoreFile").click();
$("restoreFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), d = j.dados;
    if (j.app !== "meus-gastos" || !d || !Array.isArray(d.items) || !Array.isArray(d.cards)) throw 0;
    $("mdlg").close();
    if (!await ask("Restaurar backup?", "Isso substitui todos os dados atuais por " + d.items.length + " lançamentos e " + d.cards.length + " cartões do backup.", "Restaurar")) return;
    S = Object.assign({ cards: [], items: [], budget: 0, paid: {}, lastPay: "pix" }, d); save(); toast("Backup restaurado");
  } catch (err) { toast("Esse arquivo não é um backup válido"); }
};

/* ---------- importação ---------- */
let imp = [];
function splitCSV(line, d) {
  const out = []; let cell = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { out.push(cell.trim()); cell = ""; }
    else cell += ch;
  }
  out.push(cell.trim()); return out;
}
function parseFile(text) {
  const rows = [];
  if (/<STMTTRN>/i.test(text)) {                               // OFX
    for (const blk of text.split(/<STMTTRN>/i).slice(1)) {
      const g = t => (blk.match(new RegExp("<" + t + ">([^<\\r\\n]*)", "i")) || [])[1]?.trim() || "";
      rows.push({ date: parseDate(g("DTPOSTED")), amount: parseAmt(g("TRNAMT").replace(",", ".")), desc: g("MEMO") || g("NAME") });
    }
    rows.ofx = true;
    return rows;
  }
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return rows;
  const f = lines[0], d = f.includes(";") ? ";" : f.includes("\t") ? "\t" : ",";
  let iD = -1, iA = -1, iT = -1, start = 0;
  const head = splitCSV(f, d).map(h => h.toLowerCase());
  if (!head.some(h => parseDate(h))) {
    iD = head.findIndex(h => /data|date/.test(h));
    iA = head.findIndex(h => /valor|amount|value|r\$/.test(h));
    iT = head.findIndex(h => /descri|title|t[ií]tulo|estabelec|hist[oó]rico|lan[cç]amento|merchant/.test(h));
    start = 1;
  }
  for (const l of lines.slice(start)) {
    const c = splitCSV(l, d);
    if (iD < 0 && d === ";" && c.length >= 3 && parseDate(c[0]) && isFinite(parseAmt(c[1]))) {   // formato do Atalho
      rows.push({ date: parseDate(c[0]), amount: parseAmt(c[1]), desc: c[2].replace(/\s+/g, " ").trim(), cardName: (c[3] || "").trim() });
      continue;
    }
    let date = iD >= 0 ? parseDate(c[iD]) : "", amount = iA >= 0 ? parseAmt(c[iA]) : NaN, desc = iT >= 0 ? c[iT] : "";
    if (!date) { const k = c.findIndex(x => parseDate(x)); if (k >= 0) date = parseDate(c[k]); }
    if (!isFinite(amount)) { for (let k = c.length - 1; k >= 0; k--) { if (/^\(?-?\s*(R\$)?\s*-?[\d.]+(,\d{1,2})?\)?$|^-?\d+\.\d{1,2}$/.test(c[k].replace(/\s/g, "")) && !parseDate(c[k])) { amount = parseAmt(c[k]); break; } } }
    if (!desc) desc = c.filter(x => !parseDate(x) && !isFinite(parseAmt(x))).sort((a, b) => b.length - a.length)[0] || "";
    rows.push({ date, amount, desc: desc.replace(/\s+/g, " ").trim() });
  }
  return rows;
}
function fillInvSelect(isShortcut) {
  const c = cardOf($("i-card").value);
  $("i-inv").disabled = !c;
  if (!c) { $("i-inv").innerHTML = '<option value="">Pela data da compra</option>'; return; }
  const o = openYM(c);
  $("i-inv").innerHTML = '<option value="">Pela data da compra</option>' +
    [-3, -2, -1, 0, 1].map(k => { const ym = addM(o, k); return `<option value="${ym}">Fatura de ${ymLabel(ym)} (vence ${ddmm(dueDate(c, ym))})</option>`; }).join("");
  $("i-inv").value = isShortcut ? "" : addM(o, -1);
}
function preview() {
  const box = $("iprev"), card = $("i-card").value;
  const valid = imp.filter(r => r.date && isFinite(r.amount) && r.amount !== 0);
  const PAG = /^pagamento|pagamento (recebido|efetuado|de fatura)|^pgto|estorno|cr[eé]dito de/i;
  const buys = valid.filter(r => !PAG.test(r.desc));
  const neg = buys.filter(r => r.amount < 0).length, pos = buys.length - neg;
  const sign = neg > pos || (neg === pos && imp.ofx) ? -1 : 1;
  const have = new Map();                       // quantas vezes cada lançamento já existe
  for (const x of S.items) { const k = [x.pay, x.date, x.amount.toFixed(2), (x.desc || "").toLowerCase()].join("|"); have.set(k, (have.get(k) || 0) + 1); }
  let skipPay = valid.length - buys.length, dup = 0, nBen = 0;
  const norm = t => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const match = n => { n = norm(n); return n ? S.cards.find(c => { const m = norm(c.name); return m && (n.includes(m) || m.includes(n)); }) : null; };
  const ok = [];
  for (const r of buys) {
    if (Math.sign(r.amount) !== sign) { skipPay++; continue; }
    const amt = Math.abs(r.amount);
    const pay = r.cardName && match(r.cardName)?.id || card;      // o Atalho diz qual cartão foi usado
    const k = [pay, r.date, amt.toFixed(2), r.desc.toLowerCase()].join("|");
    if (have.get(k) > 0) { have.set(k, have.get(k) - 1); dup++; continue; }
    if (cardOf(pay)?.ben) nBen++;
    ok.push({ date: r.date, amount: amt, desc: r.desc, pay });
  }
  imp.ok = ok;
  const tot = ok.filter(r => !cardOf(r.pay)?.ben).reduce((s, r) => s + r.amount, 0);
  box.textContent = imp.length ? (ok.length + " lançamentos para importar · " + brl(tot) +
    (nBen ? " · " + nBen + " do benefício (não contam)" : "") + (skipPay ? " · " + skipPay + " pagamentos/estornos ignorados" : "") + (dup ? " · " + dup + " já existiam" : "") +
    (imp.length - valid.length ? " · " + (imp.length - valid.length) + " linhas não reconhecidas" : "")) : "";
  $("ibtn").disabled = !ok.length;
}
$("mImport").onclick = () => {
  $("mdlg").close(); imp = []; $("i-file").value = ""; $("iprev").textContent = ""; $("ibtn").disabled = true;
  $("i-card").innerHTML = S.cards.filter(c => !c.ben).map(c => `<option value="${esc(c.id)}">Cartão ${esc(c.name)}</option>`).join("") + CASH.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  fillInvSelect(false); open("idlg");
};
$("i-file").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  let text = await f.text();
  if (text.includes("\uFFFD")) { try { text = new TextDecoder("windows-1252").decode(await f.arrayBuffer()); } catch (er) {} }
  imp = parseFile(text);
  fillInvSelect(/\.txt$/i.test(f.name)); preview();
  if (!imp.length) $("iprev").textContent = "Não encontrei lançamentos nesse arquivo.";
};
$("i-card").onchange = () => { fillInvSelect(false); preview(); };
$("iform").onsubmit = e => {
  e.preventDefault();
  const card = $("i-card").value, inv = $("i-inv").value, c = cardOf(card);
  const guess = d => /uber|99|posto|combust|estacion/i.test(d) ? "Transporte" : /mercado|supermerc|atacad|carrefour|assa[ií]|p[aã]o de a/i.test(d) ? "Mercado" : /ifood|rest|lanch|padar|caf[eé]|burger|pizza/i.test(d) ? "Alimentação" : /farm|drog|droga|hosp|cl[ií]nica|lab/i.test(d) ? "Saúde" : /netflix|spotify|cinema|ingresso|prime|disney/i.test(d) ? "Lazer" : "Outros";
  const now = Date.now();
  for (const r of imp.ok || []) {
    const it = { id: uid(), amount: r.amount, cat: guess(r.desc), desc: r.desc, date: r.date, pay: r.pay, n: 1, ts: now };
    if (c && inv && r.pay === card) it.inv = inv;
    S.items.push(it);
  }
  const n = (imp.ok || []).length;
  if (c && inv) cur = inv;
  $("idlg").close(); save(); toast(n + " lançamentos importados");
};

/* ===================== início ===================== */
render();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
}
