"use strict";
{
/* ===================== versão ===================== */
// Se a página (index.html) e este código forem de versões diferentes (cache do iPhone),
// recarrega buscando tudo de novo em vez de quebrar.
const VERSION = "5";
const pageV = document.querySelector('meta[name="app-version"]')?.content;
if (pageV !== VERSION) {
  const n = +(sessionStorage.getItem("mg-reload") || 0);
  if (n < 2) {
    sessionStorage.setItem("mg-reload", n + 1);
    (async () => {                                       // limpa o cache e abre um endereço novo (fura o cache do iPhone)
      try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
      location.replace(location.pathname + "?r=" + Date.now());
    })();
  } else if (window.appRescue) window.appRescue("Versões diferentes: página " + pageV + ", código " + VERSION, "O app não terminou de atualizar", "Conecte-se à internet e toque em Recarregar. Seus dados não foram afetados.");
  else document.body.insertAdjacentHTML("afterbegin", '<p style="position:fixed;inset:0;z-index:99;background:#fff;padding:40px 20px;font:18px system-ui">O app não terminou de atualizar. Conecte-se à internet, feche o app e abra de novo. Seus dados continuam salvos.</p>');
  throw new Error("versão diferente");
}
sessionStorage.removeItem("mg-reload");

/* ===================== utilidades ===================== */
const CATS = [["Alimentação","#e8590c"],["Mercado","#2f9e44"],["Transporte","#1971c2"],["Moradia","#7048e8"],["Contas","#0c8599"],["Saúde","#e03131"],["Lazer","#d6336c"],["Compras","#f08c00"],["Educação","#5c940d"],["Outros","#868e96"]];
const CASH = [["pix","Pix"],["debito","Débito"],["dinheiro","Dinheiro"]];
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const MESES_L = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const $ = id => document.getElementById(id);
const color = c => (CATS.find(x => x[0] === c) || CATS[9])[1];
const brl = n => S.priv ? "R$ •••••" : (Math.round(n * 100) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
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
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");   // "6.500" = seis mil e quinhentos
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
const BLANK = () => ({ cards: [], items: [], incomes: [], invs: [], rates: { cdi: 13.65, ipca: 4.5 }, paid: {}, lastPay: "pix" });
let S = BLANK();
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Não consegui salvar: armazenamento cheio ou bloqueado"); }
  render();
}
S.incomes ||= []; S.invs ||= []; S.rates ||= { cdi: 13.65, ipca: 4.5 }; S.firstUse ||= Date.now();
function sanitize() {                                   // conserta registros incompletos em vez de travar
  const okDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  for (const k of ["items", "incomes"]) S[k] = (Array.isArray(S[k]) ? S[k] : []).filter(x => x && typeof x === "object").map(x => {
    if (!okDate(x.date)) x.date = todayStr();
    x.amount = Number(x.amount) || 0; x.id ||= uid();
    return x;
  });
  S.cards = (S.cards || []).filter(c => c && c.id).map(c => (c.close = +c.close || 1, c.due = +c.due || 10, c.name ||= "Cartão", c));
  S.invs = (S.invs || []).filter(v => v && v.id).map(v => (v.bal = Number(v.bal) || 0, v.rate = Number(v.rate) || 0, v.mon = Number(v.mon) || 0, v));
  for (const x of S.items) if (!CATS.some(c => c[0] === x.cat)) x.cat = "Outros";
}
sanitize();
try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {}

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
const NOW = () => todayStr().slice(0, 7);
let horizon = addM(NOW(), 24);                         // até onde as contas fixas são projetadas

/* Cada gasto vira "parcelas" no mês em que o dinheiro sai:
   cartão → mês de vencimento da fatura; Pix/débito/dinheiro → mês da compra.
   kind: var (variável), parc (parcelado), fix (conta fixa), ben (VA/VR, não conta) */
function one(it, date, kind) {
  const c = cardOf(it.pay);
  if (!c || c.ben) return [{ ym: date.slice(0, 7), v: it.amount, i: 1, n: 1, card: c || null, ben: !!c?.ben, kind: c?.ben ? "ben" : kind, date, it }];
  const n = kind === "fix" ? 1 : Math.max(1, it.n | 0), base = (kind !== "fix" && it.inv) || dueYM(c, date);
  const each = Math.floor(it.amount * 100 / n) / 100;
  return Array.from({ length: n }, (_, i) => ({
    ym: addM(base, i), i: i + 1, n, card: c, date, it,
    kind: kind === "fix" ? "fix" : n > 1 ? "parc" : "var",
    v: i === n - 1 ? Math.round((it.amount - each * (n - 1)) * 100) / 100 : each
  }));
}
function parts(it) {
  if (!it.rec) return one(it, it.date, "var");
  const out = [], day = +it.date.slice(8, 10), end = it.to && it.to < horizon ? it.to : horizon;
  for (let ym = it.date.slice(0, 7); ym <= end; ym = addM(ym, 1)) out.push(...one(it, ym + "-" + pad(Math.min(day, dim(ym))), "fix"));
  return out;
}
const allParts = () => S.items.flatMap(parts);
const invTotal = (c, ym, ap) => ap.filter(p => p.card === c && p.ym === ym).reduce((s, p) => s + p.v, 0);
const isPaid = (c, ym) => !!S.paid[c.id]?.[ym];
const incOf = ym => S.incomes.filter(r => r.rec ? r.date.slice(0, 7) <= ym && (!r.to || ym <= r.to) : r.date.slice(0, 7) === ym);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

function stats(ym, ap) {
  const ps = ap.filter(p => p.ym === ym && !p.ben);
  const s = { ym, R: sum(incOf(ym), r => r.amount), G: 0, fix: 0, parc: 0, var: 0, card: 0, cash: 0, cashVar: 0, cats: {}, ps };
  for (const p of ps) {
    s.G += p.v; s[p.kind] += p.v;
    if (p.card) s.card += p.v; else { s.cash += p.v; if (p.kind === "var") s.cashVar += p.v; }
    s.cats[p.it.cat] = (s.cats[p.it.cat] || 0) + p.v;
  }
  return s;
}

/* Previsões: média dos últimos 6 meses com gastos; mês atual pelo ritmo de gastos */
function model(ap) {
  const now = NOW(), t = todayStr(), day = +t.slice(8, 10), D = dim(now);
  const hist = [];
  for (let k = 1; k <= 6; k++) { const s = stats(addM(now, -k), ap); if (s.G > 0) hist.push(s); }
  const cur = stats(now, ap), avg = f => hist.length ? sum(hist, f) / hist.length : 0;
  const avgCashVar = avg(s => s.cashVar);
  const estCash = day < 5 ? Math.max(cur.cashVar, avgCashVar) : Math.max(cur.cashVar, cur.cashVar / day * D);
  const curProj = cur.G - cur.cashVar + estCash;
  const avgVar = hist.length ? avg(s => s.var) : cur.var - cur.cashVar + estCash;
  const avgG = hist.length ? avg(s => s.G) : curProj;
  const gOf = (ym, s = stats(ym, ap)) => ym < now ? s.G : ym === now ? curProj : s.fix + s.parc + Math.max(s.var, avgVar);
  return { now, cur, curProj, avgVar, avgG, hist, gOf, avg };
}

/* ===================== tela: mês ===================== */
let cur = NOW(), py = +NOW().slice(0, 4), view = "mes", editing = null, cat = "Alimentação", undoFn = null;
const mLong = ym => MESES_L[+ym.slice(5, 7) - 1];

function render() {
  try { renderAll(); } catch (e) { console.error(e); window.appRescue?.(e); }
}
function renderAll() {
  const now = NOW();
  horizon = [addM(now, 24), py + "-12", cur].sort().pop();
  const ap = allParts(), M = model(ap);
  if (view === "mes") { renderMes(ap, M); renderHelpers(); }
  else if (view === "painel") renderPainel(ap, M);
  else renderInv(ap, M);
}

function renderMes(ap, M) {
  const today = todayStr(), now = M.now, mName = mLong(cur) + " " + cur.slice(0, 4), ml = mLong(cur).toLowerCase();
  $("mlabel").textContent = mName;
  const s = stats(cur, ap), listP = ap.filter(p => p.ym === cur);
  const g = M.gOf(cur, s), fore = cur >= now;

  // -------- destaque --------
  const big = $("hbig"); big.classList.remove("neg");
  if (s.R > 0) {
    const r = s.R - g;
    $("hlabel").textContent = cur < now ? "Sobrou em " + ml : "Sobra prevista em " + ml;
    big.textContent = brl(r); if (r < 0) big.classList.add("neg");
    $("meter").style.width = Math.min(100, g / s.R * 100) + "%";
    $("hsub").textContent = "Receitas " + brl(s.R) + " · gastos " + brl(g) + (fore && Math.abs(g - s.G) > 0.5 ? " (previsão)" : "");
  } else {
    $("hlabel").textContent = "Gasto em " + ml;
    big.textContent = brl(s.G); $("meter").style.width = "0";
    $("hsub").textContent = "Cadastre suas receitas para ver quanto sobra";
  }

  // -------- resumo --------
  const tile = (l, v, k) => `<div class="${k || ""}"><small>${l}</small><b>${brl(v)}</b></div>`;
  $("sum").innerHTML = tile("Receitas", s.R, "inc") + tile(cur === now ? "Gasto até agora" : cur > now ? "Já comprometido" : "Gasto total", s.G, "tot") +
    tile("Contas fixas", s.fix) + tile("Parcelas", s.parc) + tile("Variáveis", s.var) +
    tile("Nos cartões", s.card) + tile("Pix, débito e dinheiro", s.cash);

  // -------- receitas --------
  const incs = incOf(cur);
  $("incs").innerHTML = incs.length ? incs.map(r => `<button class="it" data-inc="${esc(r.id)}"><span class="dot" style="background:var(--ok)"></span><div><p>${esc(r.desc || "Receita")}</p><small>${r.rec ? "Fixa, todo mês" : "Só neste mês"} · dia ${r.date.slice(8, 10)}</small></div><strong class="pos">+ ${brl(r.amount)}</strong></button>`).join("")
    : '<p class="empty">Nenhuma receita neste mês. Toque em “+ Receita”.</p>';

  // -------- cartões --------
  $("cards").innerHTML = S.cards.map(c => {
    if (c.ben) {
      const used = sum(listP.filter(p => p.card === c), p => p.v);
      return `<section class="cc ben"><header><h4>${esc(c.name)}</h4><button data-edit-card="${esc(c.id)}">Editar</button></header><div class="inv"><div>Usado em ${esc(ml)}<small>Benefício (VA/VR) · não entra nos seus gastos</small></div><b>${brl(used)}</b></div></section>`;
    }
    const open = openYM(c), prev = addM(open, -1);
    let h = "";
    const pv = invTotal(c, prev, ap), pd = dueDate(c, prev);
    if (pd >= today && pv > 0 && !isPaid(c, prev)) {
      const days = Math.round((new Date(pd + "T12:00") - new Date(today + "T12:00")) / 864e5);
      h += `<div class="inv"><div>Fatura fechada<small class="${days <= 3 ? "warn" : ""}">vence ${ddmm(pd)} · ${days === 0 ? "hoje" : days === 1 ? "amanhã" : "em " + days + " dias"}</small><button class="pay" data-pay="${esc(c.id)}" data-ym="${prev}">Marcar como paga</button></div><b>${brl(pv)}</b></div>`;
    }
    h += `<div class="inv"><div>Fatura aberta<small>fecha ${ddmm(closeDate(c, open))} · vence ${ddmm(dueDate(c, open))}</small></div><b>${brl(invTotal(c, open, ap))}</b></div>`;
    const nv = invTotal(c, addM(open, 1), ap);
    if (nv > 0) h += `<div class="inv"><div>Próximas parcelas e fixas<small>fatura de ${ymLabel(addM(open, 1))}</small></div><b>${brl(nv)}</b></div>`;
    if (c.limit > 0) {
      const used = [...new Set(ap.filter(p => p.card === c && p.ym <= addM(now, 24)).map(p => p.ym))]
        .filter(ym => dueDate(c, ym) >= today && !isPaid(c, ym))
        .reduce((t, ym) => t + sum(ap.filter(p => p.card === c && p.ym === ym && p.kind !== "fix"), p => p.v) + (ym === open || ym === prev ? sum(ap.filter(p => p.card === c && p.ym === ym && p.kind === "fix"), p => p.v) : 0), 0);
      const free = c.limit - used, pct = Math.min(100, Math.max(0, used / c.limit * 100));
      h += `<div class="lim">Limite disponível: <b style="color:var(--${free < 0 ? "red" : "ink"})">${brl(free)}</b> de ${brl(c.limit)}<div class="bar"><i style="width:${pct}%;background:${pct > 85 ? "var(--red)" : "var(--ink)"}"></i></div></div>`;
    }
    return `<section class="cc"><header><h4>${esc(c.name)}</h4><button data-edit-card="${esc(c.id)}">Editar</button></header>${h}</section>`;
  }).join("") + `<button class="add-card" id="addCard">+ Adicionar cartão</button>`;

  // -------- categorias --------
  const rows = Object.entries(s.cats).sort((a, b) => b[1] - a[1]), mx = rows[0]?.[1] || 1;
  $("cats").innerHTML = rows.length
    ? rows.map(([c, v]) => `<div class="cat"><b>${esc(c)}</b><div class="bar"><i style="width:${v / mx * 100}%;background:${color(c)}"></i></div><em>${brl(v)}</em></div>`).join("")
    : '<p class="empty">Nada lançado neste mês.</p>';

  // -------- lançamentos --------
  $("ltitle").textContent = "Lançamentos de " + ml;
  const sorted = listP.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.it.ts || 0) - (a.it.ts || 0));
  let html = "", last = "";
  for (const p of sorted) {
    const x = p.it;
    if (p.date !== last) {
      last = p.date;
      html += `<div class="day">${esc(new Date(p.date + "T12:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }))}</div>`;
    }
    const where = p.card ? p.card.name : (CASH.find(c => c[0] === x.pay)?.[1] || "");
    const how = p.ben ? where + " · benefício, não conta" : where + (p.kind === "fix" ? " · conta fixa" : p.n > 1 ? " · parcela " + p.i + "/" + p.n : "");
    html += `<button class="it${p.ben ? " muted" : ""}" data-id="${esc(x.id)}"><span class="dot" style="background:${color(x.cat)}"></span><div><p>${esc(x.desc || x.cat)}</p><small>${esc(x.cat)} · ${esc(how)}</small></div><strong>${brl(p.v)}</strong></button>`;
  }
  $("list").innerHTML = html || '<p class="empty">Toque em “+ Novo gasto” para começar.</p>';
}

/* ===================== tela: painel ===================== */
function renderPainel(ap, M) {
  const now = M.now, nowY = +now.slice(0, 4);
  $("ylabel").textContent = py;
  const months = Array.from({ length: 12 }, (_, i) => {
    const ym = py + "-" + pad(i + 1), s = stats(ym, ap), g = M.gOf(ym, s);
    return { ym, s, R: s.R, g, saved: s.R - g, fut: ym > now, curr: ym === now };
  });
  const used = months.filter(m => m.R > 0 || m.g > 0);
  const totR = sum(months, m => m.R), totG = sum(months, m => m.g), totS = totR - totG;
  const real = months.filter(m => m.ym < now), savedSoFar = sum(real, m => m.saved);

  // -------- destaque e números --------
  const big = $("phbig"); big.classList.toggle("neg", totS < 0);
  big.textContent = brl(totS);
  $("phlabel").textContent = py < nowY ? "Guardado em " + py : "Previsão para guardar em " + py;
  const curM = months.find(m => m.curr);
  $("phsub").textContent = curM ? "Este mês: " + brl(curM.saved) + " previstos" + (curM.R ? " (" + Math.round(curM.saved / curM.R * 100) + "% da receita)" : "")
    : py > nowY ? "Baseado nas receitas fixas, parcelas e na sua média de gastos" : "";
  const k = (l, v, sub) => `<div><small>${l}</small><b>${brl(v)}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  $("kpis").innerHTML = k("Receitas no ano", totR, py >= nowY ? "inclui previstas" : "") + k("Gastos no ano", totG, py >= nowY ? "inclui previsão" : "") +
    k("Média mensal de gastos", M.avgG, M.hist.length ? "últimos " + M.hist.length + (M.hist.length > 1 ? " meses" : " mês") : "estimada pelo mês atual") +
    k(py < nowY ? "Guardado no ano" : "Guardado até agora", py < nowY ? totS : savedSoFar, py < nowY ? "" : "meses já fechados");

  // -------- gráfico mês a mês --------
  const mx = Math.max(1, ...months.map(m => Math.max(m.R, m.g)));
  $("chart").innerHTML = used.length ? months.map(m => `<div class="crow${m.curr ? " now" : ""}${m.fut ? " fut" : ""}">
    <span class="cm">${MESES[+m.ym.slice(5, 7) - 1]}</span>
    <div class="cb"><i class="r" style="width:${m.R / mx * 100}%"></i><i class="g" style="width:${m.g / mx * 100}%"></i></div>
    <em class="${m.saved < 0 ? "neg" : "pos"}">${m.R || m.g ? (m.saved < 0 ? "−" : "+") + brl(Math.abs(m.saved)).replace("R$", "").trim() : ""}</em></div>`).join("")
    : '<p class="empty">Sem dados neste ano.</p>';

  // -------- composição média --------
  const base = M.hist.length ? M.hist : [M.cur];
  const avg = f => sum(base, f) / base.length;
  const comp = [["Contas fixas", avg(s => s.fix), "#7048e8"], ["Parcelas", avg(s => s.parc), "#f08c00"], ["Variáveis", avg(s => s.var), "#1971c2"]];
  const cT = sum(comp, c => c[1]) || 1, avgR = avg(s => s.R) || M.cur.R;
  $("comp").innerHTML = `<div class="stack">${comp.map(c => `<i style="width:${c[1] / cT * 100}%;background:${c[2]}"></i>`).join("")}</div>` +
    comp.map(c => `<div class="crow2"><span class="dot" style="background:${c[2]}"></span><span>${c[0]}</span><b>${brl(c[1])}/mês</b><small>${avgR ? Math.round(c[1] / avgR * 100) + "% da receita" : Math.round(c[1] / cT * 100) + "%"}</small></div>`).join("") +
    `<p class="hint">Média ${M.hist.length ? "dos últimos " + M.hist.length + (M.hist.length > 1 ? " meses" : " mês") : "do mês atual"}.</p>`;

  // -------- categorias do ano --------
  const cats = {}; let nM = 0;
  for (const m of months) if (m.ym <= now && m.s.G > 0) { nM++; for (const [c, v] of Object.entries(m.s.cats)) cats[c] = (cats[c] || 0) + v; }
  const cr = Object.entries(cats).sort((a, b) => b[1] - a[1]), cmx = cr[0]?.[1] || 1, cTot = sum(cr, c => c[1]) || 1;
  $("ycats").innerHTML = cr.length ? cr.map(([c, v]) => `<div class="cat"><b>${esc(c)}</b><div class="bar"><i style="width:${v / cmx * 100}%;background:${color(c)}"></i></div><em>${brl(v)}<small>${Math.round(v / cTot * 100)}% · ${brl(v / nM)}/mês</small></em></div>`).join("")
    : '<p class="empty">Sem gastos registrados neste ano.</p>';

  // -------- compromissos futuros --------
  const fut = Array.from({ length: 6 }, (_, i) => { const ym = addM(now, i + 1), s = stats(ym, ap); return { ym, s, c: s.fix + s.parc }; });
  const fmx = Math.max(1, ...fut.map(f => Math.max(f.c, f.s.R)));
  let lastParc = "";
  for (let i = 1; i <= 36; i++) { const ym = addM(now, i); if (ap.some(p => p.ym === ym && p.kind === "parc")) lastParc = ym; }
  $("future").innerHTML = fut.map(f => `<div class="crow"><span class="cm">${ymLabel(f.ym)}</span><div class="cb"><i class="fx" style="width:${f.s.fix / fmx * 100}%"></i><i class="pc" style="width:${f.s.parc / fmx * 100}%"></i></div><em>${brl(f.c)}</em></div>`).join("") +
    `<p class="hint legend"><span class="sw fx"></span>Fixas <span class="sw pc"></span>Parcelas${lastParc ? " · suas parcelas atuais terminam em " + ymLabel(lastParc) : " · nenhuma parcela em aberto"}</p>`;

  // -------- sugestões --------
  $("tips").innerHTML = tips(ap, M).map(t => `<div class="tip ${t[0]}"><b>${esc(t[1])}</b><p>${esc(t[2])}</p></div>`).join("");
}

function tips(ap, M) {
  const out = [], cur = M.cur, now = M.now, base = M.hist.length ? M.hist : [cur];
  const R = cur.R || M.avg(s => s.R);
  if (!S.items.length) return [["info", "Comece registrando", "Lance seus gastos e receitas, ou importe a fatura do cartão, para ver sugestões aqui."]];
  if (!R) out.push(["info", "Cadastre suas receitas", "Sem receitas cadastradas não dá para calcular quanto sobra nem a previsão do que você vai guardar."]);

  // quanto vai guardar
  if (R) {
    const sobra = R - M.curProj, pct = sobra / R * 100, meta = R * 0.2;
    if (sobra < 0) out.push(["bad", "Previsão de fechar o mês no vermelho", "No ritmo atual você gasta " + brl(-sobra) + " a mais do que recebe este mês. Segure os gastos variáveis até o fim do mês."]);
    else if (pct < 20) out.push(["warn", "Você deve guardar " + Math.round(pct) + "% da receita", "Uma meta comum é guardar 20% (" + brl(meta) + " por mês). Faltam " + brl(meta - sobra) + " por mês para chegar lá."]);
    else out.push(["good", "Previsão de guardar " + Math.round(pct) + "% da receita", "Você está acima da meta de 20%. Que tal separar " + brl(sobra) + " logo no início do mês?"]);
  }

  // categoria que mais pesa
  // só gastos do dia a dia (variáveis): é onde dá para economizar
  const vc = s => { const o = {}; for (const p of s.ps) if (p.kind === "var") o[p.it.cat] = (o[p.it.cat] || 0) + p.v; return o; };
  const cats = {};
  for (const s of base) for (const [c, v] of Object.entries(vc(s))) cats[c] = (cats[c] || 0) + v / base.length;
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]), tot = sum(top, c => c[1]) || 1;
  if (top[0]) {
    const [c, v] = top[0], cut = v * 0.15;
    out.push(["info", c + " é onde você mais gasta no dia a dia", brl(v) + " por mês em média (" + Math.round(v / tot * 100) + "% dos gastos variáveis). Reduzir 15% economizaria " + brl(cut) + " por mês, " + brl(cut * 12) + " por ano." +
      (top[1] ? " Depois vem " + top[1][0] + ", com " + brl(top[1][1]) + " por mês." : "")]);
  }
  // categorias acima da média neste mês
  if (M.hist.length) for (const [c, v] of Object.entries(vc(cur))) {
    const a = sum(M.hist, s => vc(s)[c] || 0) / M.hist.length;
    if (a > 0 && v > a * 1.25 && v - a > 50) out.push(["warn", c + " acima da média", "Este mês já são " + brl(v) + ", " + brl(v - a) + " a mais que a sua média de " + brl(a) + "."]);
  }
  // contas fixas
  const fixed = S.items.filter(x => x.rec && (!x.to || x.to >= now) && !cardOf(x.pay)?.ben);
  const fixT = sum(fixed, x => x.amount);
  if (fixed.length) {
    const subs = fixed.filter(x => /Lazer|Outros|Educação/.test(x.cat));
    out.push([R && fixT / R > 0.5 ? "warn" : "info", "Contas fixas: " + brl(fixT) + " por mês", fixed.length + " contas" + (R ? ", " + Math.round(fixT / R * 100) + "% da receita" : "") + ". " +
      (subs.length ? "Reveja assinaturas e serviços (" + subs.map(x => x.desc || x.cat).slice(0, 4).join(", ") + "): cancelar o que usa pouco é economia todo mês." : "Renegociar internet, celular e seguros costuma baixar a conta.")]);
  }
  // parcelas
  const next = stats(addM(now, 1), ap);
  if (next.parc > 0 && R) {
    const p = next.parc / R * 100;
    let free = "";
    for (let i = 2; i <= 36; i++) { const ym = addM(now, i); if (!ap.some(q => q.ym === ym && q.kind === "parc")) { free = ym; break; } }
    out.push([p > 15 ? "warn" : "info", "Parcelas: " + Math.round(p) + "% da receita do próximo mês", (p > 15 ? "Evite novas compras parceladas por enquanto. " : "") + (free ? "A partir de " + ymLabel(free) + " as parcelas atuais acabam e sobram mais " + brl(next.parc) + " por mês." : "")]);
  }
  // cartões
  if (R && next.card / R > 0.4) out.push(["warn", "Fatura alta no próximo mês", "As faturas de " + ymLabel(addM(now, 1)) + " já somam " + brl(next.card) + ", " + Math.round(next.card / R * 100) + "% da receita."]);
  // pequenas compras frequentes
  const small = base.map(s => s.ps.filter(p => p.kind === "var" && p.v < 60 && /Alimentação|Lazer|Compras/.test(p.it.cat)));
  const nSmall = sum(small, a => a.length) / base.length, vSmall = sum(small, a => sum(a, p => p.v)) / base.length;
  if (nSmall >= 10) out.push(["info", "Muitas compras pequenas", "Em média " + Math.round(nSmall) + " compras de até R$ 60 por mês em alimentação, lazer e compras, somando " + brl(vSmall) + ". Delivery e lanches são onde mais dá para cortar sem sentir."]);
  return out;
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
  const c = cardOf($("f-pay").value), rec = $("f-rec").checked;
  $("instWrap").style.display = c && !c.ben ? "" : "none";
  $("f-n").parentElement.style.display = rec ? "none" : "";
  if (!c || c.ben) return;
  const d = $("f-date").value || todayStr(), n = rec ? 1 : +$("f-n").value || 1;
  const ym = !rec && editing?.inv && editing.pay === c.id ? editing.inv : dueYM(c, d);
  $("f-inv").textContent = (rec ? "A partir de " : "") + ymLabel(ym) + " (vence " + ddmm(dueDate(c, ym)) + ")" + (n > 1 ? " até " + ymLabel(addM(ym, n - 1)) : "");
}
function openForm(it) {
  editing = it || null; cat = it?.cat || cat; chips();
  $("dtitle").textContent = it ? (it.rec ? "Editar conta fixa" : "Editar gasto") : "Novo gasto";
  $("f-amt").value = it ? String(it.amount).replace(".", ",") : "";
  $("f-desc").value = it?.desc || "";
  $("f-date").value = it?.date || (cur === NOW() ? todayStr() : cur + "-01");
  $("f-rec").checked = !!it?.rec;
  payOptions(it?.pay || S.lastPay);
  $("f-n").innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i ? (i + 1) + "x" : "À vista"}</option>`).join("");
  $("f-n").value = String(it?.n || 1);
  const seen = new Set();
  $("descs").innerHTML = S.items.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(x => x.desc).filter(d => d && !seen.has(d.toLowerCase()) && seen.add(d.toLowerCase())).slice(0, 300).map(d => `<option value="${esc(d)}">`).join("");
  $("fdel").hidden = !it; updInv(); open("dlg");
  if (!it) setTimeout(() => $("f-amt").focus(), 60);
}
$("add").onclick = () => openForm();
$("chips").onclick = e => { const b = e.target.closest("button"); if (b) { cat = b.dataset.c; chips(); } };
["f-pay", "f-date", "f-n", "f-rec"].forEach(i => $(i).addEventListener("change", updInv));
$("list").onclick = e => { const b = e.target.closest(".it"); if (b) openForm(S.items.find(x => x.id === b.dataset.id)); };
$("f-amt").oninput = () => $("f-amt").setCustomValidity("");
$("f-desc").addEventListener("change", () => {              // repete categoria e pagamento da última compra igual
  if (editing) return;
  const d = $("f-desc").value.trim().toLowerCase(); if (!d) return;
  const last = S.items.filter(x => (x.desc || "").toLowerCase() === d).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
  if (!last) return;
  cat = last.cat; chips();
  if (cardOf(last.pay) || CASH.some(c => c[0] === last.pay)) $("f-pay").value = last.pay;
  if (last.rec) $("f-rec").checked = true;
  updInv();
});
$("form").onsubmit = e => {
  e.preventDefault();
  const amount = parseAmt($("f-amt").value);
  if (!(amount > 0)) { $("f-amt").setCustomValidity("Informe um valor"); $("f-amt").reportValidity(); return; }
  const pay = $("f-pay").value, c = cardOf(pay)?.ben ? null : cardOf(pay), rec = $("f-rec").checked;
  const it = { id: editing?.id || uid(), amount, cat, desc: $("f-desc").value.trim(), date: $("f-date").value || todayStr(), pay, n: c && !rec ? +$("f-n").value || 1 : 1, ts: editing?.ts || Date.now() };
  if (rec) { it.rec = true; if (editing?.to) it.to = editing.to; }
  else if (editing?.inv && editing.pay === pay) it.inv = editing.inv;
  const i = S.items.findIndex(x => x.id === it.id);
  i < 0 ? S.items.push(it) : (S.items[i] = it);
  S.lastPay = pay;
  $("dlg").close();
  save();
  toast(editing ? "Gasto atualizado" : (rec ? "Conta fixa de " : "Gasto de ") + brl(amount) + " salvo");
};
/* Excluir algo que se repete: se começou antes do mês visto, encerra a partir dele (mantém o histórico) */
function removeRec(list, x, label) {
  const before = JSON.parse(JSON.stringify(S[list]));
  if (x.rec && x.date.slice(0, 7) < cur) { x.to = addM(cur, -1); toast(label + " encerrada a partir de " + ymLabel(cur), true); }
  else { S[list] = S[list].filter(y => y.id !== x.id); toast(label + " excluída", true); }
  undoFn = () => { S[list] = before; };
  save();
}
$("fdel").onclick = () => {
  if (!editing) return;
  $("dlg").close();
  removeRec("items", S.items.find(x => x.id === editing.id), editing.rec ? "Conta fixa" : "Despesa");
};
$("undo").onclick = () => { if (undoFn) { undoFn(); undoFn = null; save(); } $("toast").style.display = "none"; };

/* ---------- receitas ---------- */
let editInc = null;
function openInc(r) {
  editInc = r || null;
  $("rtitle").textContent = r ? "Editar receita" : "Nova receita";
  $("r-amt").value = r ? String(r.amount).replace(".", ",") : "";
  $("r-desc").value = r?.desc || "";
  $("r-date").value = r?.date || (cur === NOW() ? todayStr() : cur + "-05");
  $("r-rec").checked = r ? !!r.rec : true;
  $("rdel").hidden = !r; open("rdlg");
  if (!r) setTimeout(() => $("r-amt").focus(), 60);
}
$("addInc").onclick = () => openInc();
$("incs").onclick = e => { const b = e.target.closest("[data-inc]"); if (b) openInc(S.incomes.find(r => r.id === b.dataset.inc)); };
$("r-amt").oninput = () => $("r-amt").setCustomValidity("");
$("rform").onsubmit = e => {
  e.preventDefault();
  const amount = parseAmt($("r-amt").value);
  if (!(amount > 0)) { $("r-amt").setCustomValidity("Informe um valor"); $("r-amt").reportValidity(); return; }
  const r = { id: editInc?.id || uid(), amount, desc: $("r-desc").value.trim(), date: $("r-date").value || todayStr(), rec: $("r-rec").checked };
  if (r.rec && editInc?.to) r.to = editInc.to;
  const i = S.incomes.findIndex(x => x.id === r.id);
  i < 0 ? S.incomes.push(r) : (S.incomes[i] = r);
  $("rdlg").close(); save();
  toast(editInc ? "Receita atualizada" : "Receita de " + brl(amount) + " salva");
};
$("rdel").onclick = () => { if (!editInc) return; $("rdlg").close(); removeRec("incomes", S.incomes.find(x => x.id === editInc.id), "Receita"); };

/* ---------- navegação ---------- */
$("prev").onclick = () => { cur = addM(cur, -1); render(); };
$("next").onclick = () => { cur = addM(cur, 1); render(); };
$("yprev").onclick = () => { py--; render(); };
$("ynext").onclick = () => { py++; render(); };
function setView(v) {
  view = v;
  $("vMes").hidden = v !== "mes"; $("vPainel").hidden = v !== "painel"; $("vInv").hidden = v !== "inv";
  $("add").hidden = v === "inv"; $("tabInv").setAttribute("aria-selected", v === "inv");
  $("tabMes").setAttribute("aria-selected", v === "mes"); $("tabPainel").setAttribute("aria-selected", v === "painel");
  render(); scrollTo(0, 0);
}
$("tabMes").onclick = () => setView("mes");
$("tabPainel").onclick = () => setView("painel");
$("tabInv").onclick = () => setView("inv");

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
$("mInc").onclick = () => { $("mdlg").close(); openInc(); };
$("mHelp").onclick = () => { $("mdlg").close(); open("hdlg"); };

/* ---------- backup ---------- */
$("mExport").onclick = async () => {
  const name = "meus-gastos-backup-" + todayStr() + ".json";
  const blob = new Blob([JSON.stringify({ app: "meus-gastos", v: 2, exportado: new Date().toISOString(), dados: S }, null, 1)], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); S.lastBackup = Date.now(); save(); toast("Backup pronto"); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  S.lastBackup = Date.now(); save();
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
    S = Object.assign(BLANK(), d, { firstUse: d.firstUse || Date.now() }); sanitize(); privUI(); save(); toast("Backup restaurado");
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

/* ===================== investimentos ===================== */
const POUP = 6.17;                                     // 0,5% ao mês (Selic > 8,5%), TR desconsiderada
const pct = n => (Math.round(n * 100) / 100).toLocaleString("pt-BR") + "%";
function annual(v) {
  const r = S.rates;
  if (v.type === "cdi") return r.cdi * v.rate / 100;
  if (v.type === "pre") return v.rate;
  if (v.type === "ipca") return ((1 + r.ipca / 100) * (1 + v.rate / 100) - 1) * 100;
  if (v.type === "poup") return POUP;
  return v.rate || 0;
}
const rateLabel = v => ({ cdi: pct(v.rate) + " do CDI", pre: pct(v.rate) + " ao ano", ipca: "IPCA + " + pct(v.rate), poup: "Poupança", var: "" }[v.type]) + (v.type === "var" ? "Sua expectativa: " + pct(v.rate) + " a.a. (sem garantia)" : " · " + pct(annual(v)) + " a.a.");
function proj(v, months = 12) {
  const m = Math.pow(1 + annual(v) / 100, 1 / 12) - 1, path = [];
  let b = v.bal, ap = 0;
  for (let k = 1; k <= months; k++) { b = b * (1 + m) + (v.mon || 0); ap += v.mon || 0; path.push({ b, ap }); }
  return { path, final: b, ap, gain: b - v.bal - ap, monthNow: v.bal * m };
}
function irRate(v, months) {                           // tabela regressiva da renda fixa
  if (v.free || v.type === "poup" || v.type === "var") return 0;
  const days = (Date.now() - new Date((v.since || todayStr()) + "T12:00")) / 864e5 + months * 30.4;
  return days <= 180 ? 22.5 : days <= 360 ? 20 : days <= 720 ? 17.5 : 15;
}
function renderInv(ap, M) {
  const vs = S.invs, P = vs.map(v => ({ v, p: proj(v) }));
  const bal = sum(vs, v => v.bal), fin = sum(P, x => x.p.final), gain = sum(P, x => x.p.gain);
  const net = sum(P, x => x.p.gain * (1 - irRate(x.v, 12) / 100)), mon = sum(vs, v => v.mon || 0);
  const wavg = bal ? sum(vs, v => v.bal * annual(v)) / bal : 0, nowM = sum(P, x => x.p.monthNow);
  $("ibig").textContent = brl(bal);
  $("isub").textContent = vs.length ? "Hoje rende cerca de " + brl(nowM) + " por mês" : "Cadastre seus investimentos para ver quanto vão render";
  const k = (l, v, sub) => `<div><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  $("ikpis").innerHTML = k("Rendimento em 12 meses", brl(gain), "líquido de IR ≈ " + brl(net)) + k("Patrimônio em 12 meses", brl(fin), "com aportes e rendimento") +
    k("Aportes por mês", brl(mon), brl(mon * 12) + " no ano") + k("Rentabilidade média", pct(wavg) + " a.a.", "CDI hoje: " + pct(S.rates.cdi));
  $("invs").innerHTML = P.length ? P.map(({ v, p }) => `<button class="ivc" data-inv="${esc(v.id)}"><div><p>${esc(v.name)}</p><small>${esc(rateLabel(v))}${v.free ? " · isento" : ""}</small></div><div class="r"><b>${brl(v.bal)}</b><small class="pos">+ ${brl(p.gain)} em 12 meses</small></div></button>`).join("")
    : '<p class="empty">Nenhum investimento cadastrado. Toque em “+ Investimento”.</p>';
  // gráfico 12 meses
  if (P.length) {
    const rows = Array.from({ length: 12 }, (_, i) => {
      const tot = sum(P, x => x.p.path[i].b), base = bal + sum(P, x => x.p.path[i].ap);
      return { ym: addM(NOW(), i + 1), tot, base, g: tot - base };
    });
    const mx = rows[11].tot || 1;
    $("ichart").innerHTML = rows.map(r => `<div class="crow"><span class="cm">${ymLabel(r.ym)}</span><div class="cb st"><i class="g" style="width:${r.base / mx * 100}%"></i><i class="r" style="width:${Math.max(0, r.g) / mx * 100}%"></i></div><em>${brl(r.tot).replace("R$", "").trim()}</em></div>`).join("");
  } else $("ichart").innerHTML = '<p class="empty">O gráfico aparece quando você cadastrar um investimento.</p>';
  // simulação com a sobra prevista
  const sobra = M.cur.R ? M.cur.R - M.curProj : 0, cdi = S.rates.cdi, mm = Math.pow(1 + cdi / 100, 1 / 12) - 1;
  const fv = (pm, n) => pm * ((Math.pow(1 + mm, n) - 1) / mm);
  if (sobra > 0) {
    const y1 = fv(sobra, 12), y5 = fv(sobra, 60);
    $("isim").innerHTML = `<div class="tip good"><b>Investindo a sua sobra prevista de ${brl(sobra)} por mês</b><p>A 100% do CDI (${pct(cdi)} a.a.), em 12 meses você teria <b>${brl(y1)}</b>, sendo ${brl(y1 - sobra * 12)} de rendimento. Em 5 anos, ${brl(y5)}, sendo ${brl(y5 - sobra * 60)} de rendimento (valores brutos, mantendo a taxa atual).</p></div>`;
  } else $("isim").innerHTML = `<div class="tip info"><b>Cadastre receitas e gastos</b><p>Com a sobra prevista do mês, o app simula quanto ela renderia se fosse investida.</p></div>`;
  if (document.activeElement !== $("t-cdi")) $("t-cdi").value = String(S.rates.cdi).replace(".", ",");
  if (document.activeElement !== $("t-ipca")) $("t-ipca").value = String(S.rates.ipca).replace(".", ",");
}
let editInv = null;
function invFields() {
  const t = $("v-type").value;
  $("vRateWrap").style.display = t === "poup" ? "none" : "";
  $("vRateLbl").textContent = { cdi: "Rentabilidade (% do CDI)", pre: "Taxa (% ao ano)", ipca: "Taxa acima do IPCA (% ao ano)", var: "Quanto você espera que renda (% ao ano)" }[t] || "";
  $("v-rate").placeholder = { cdi: "Ex.: 100", pre: "Ex.: 12,5", ipca: "Ex.: 6,5", var: "Ex.: 10" }[t] || "";
  $("vTaxWrap").style.display = t === "poup" || t === "var" ? "none" : "";
}
function openInv(v) {
  editInv = v || null;
  $("vtitle").textContent = v ? "Editar investimento" : "Novo investimento";
  $("v-name").value = v?.name || ""; $("v-type").value = v?.type || "cdi";
  $("v-rate").value = v?.rate != null && v.type !== "poup" ? String(v.rate).replace(".", ",") : "";
  $("v-bal").value = v ? String(v.bal).replace(".", ",") : ""; $("v-mon").value = v?.mon ? String(v.mon).replace(".", ",") : "";
  $("v-free").checked = !!v?.free; $("v-since").value = v?.since || todayStr();
  $("vdel").hidden = !v; invFields(); open("vdlg");
}
$("v-type").onchange = invFields;
$("addInv").onclick = () => openInv();
$("invs").onclick = e => { const b = e.target.closest("[data-inv]"); if (b) openInv(S.invs.find(v => v.id === b.dataset.inv)); };
$("vform").onsubmit = e => {
  e.preventDefault();
  const name = $("v-name").value.trim(), type = $("v-type").value, rate = parseAmt($("v-rate").value), bal = parseAmt($("v-bal").value);
  const bad = (el, msg) => { el.setCustomValidity(msg); el.reportValidity(); setTimeout(() => el.setCustomValidity(""), 2500); };
  if (!name) return bad($("v-name"), "Dê um nome");
  if (type !== "poup" && !(rate >= 0)) return bad($("v-rate"), "Informe a taxa");
  if (!(bal >= 0)) return bad($("v-bal"), "Informe o saldo (pode ser 0)");
  const mon = parseAmt($("v-mon").value);
  const v = { id: editInv?.id || uid(), name, type, rate: type === "poup" ? 0 : rate, bal, mon: mon > 0 ? mon : 0, free: $("v-free").checked, since: $("v-since").value || todayStr(), date: todayStr() };
  const i = S.invs.findIndex(x => x.id === v.id);
  i < 0 ? S.invs.push(v) : (S.invs[i] = v);
  $("vdlg").close(); save(); toast(editInv ? "Investimento atualizado" : "Investimento salvo");
};
$("vdel").onclick = () => {
  if (!editInv) return;
  const before = S.invs.slice(); S.invs = S.invs.filter(v => v.id !== editInv.id);
  undoFn = () => { S.invs = before; }; $("vdlg").close(); save(); toast("Investimento excluído", true);
};
for (const [id, key] of [["t-cdi", "cdi"], ["t-ipca", "ipca"]]) $(id).addEventListener("change", () => {
  const n = parseAmt($(id).value); if (n >= 0) { S.rates[key] = n; save(); } else $(id).value = String(S.rates[key]).replace(".", ",");
});

/* ===================== primeiros passos e backup ===================== */
function renderHelpers() {
  const steps = [[S.incomes.length > 0, "Cadastre sua receita (salário)", "inc"], [S.cards.length > 0, "Adicione seu cartão de crédito", "card"], [S.items.length > 0, "Lance um gasto ou importe a fatura", "add"]];
  $("onb").innerHTML = S.onbDone || steps.every(s => s[0]) ? "" :
    `<section class="onb"><header><h4>Primeiros passos</h4><button id="onbX">Dispensar</button></header>${steps.map(s => `<button class="step${s[0] ? " ok" : ""}" data-step="${s[2]}"><span>${s[0] ? "✓" : ""}</span>${s[1]}</button>`).join("")}</section>`;
  const since = S.lastBackup || S.firstUse, days = Math.floor((Date.now() - since) / 864e5);
  const show = S.items.length && days >= 30 && !(S.bkSnooze && Date.now() - S.bkSnooze < 7 * 864e5);
  $("bk").innerHTML = show ? `<div class="bk"><p>${S.lastBackup ? "Seu último backup foi há " + days + " dias." : "Você ainda não fez nenhum backup."} Os dados ficam só neste iPhone.</p><div><button id="bkNo">Depois</button><button id="bkGo" class="pri">Fazer backup</button></div></div>` : "";
}
$("onb").onclick = e => {
  if (e.target.closest("#onbX")) { S.onbDone = true; save(); return; }
  const b = e.target.closest("[data-step]"); if (!b || b.classList.contains("ok")) return;
  ({ inc: () => openInc(), card: () => openCard(), add: () => openForm() })[b.dataset.step]();
};
$("bk").onclick = e => {
  if (e.target.closest("#bkNo")) { S.bkSnooze = Date.now(); save(); }
  if (e.target.closest("#bkGo")) $("mExport").click();
};

/* ===================== privacidade ===================== */
function privUI() { $("privBtn").setAttribute("aria-pressed", !!S.priv); $("privBtn").textContent = S.priv ? "Mostrar valores" : "Ocultar valores"; }
$("privBtn").onclick = () => { S.priv = !S.priv; privUI(); save(); };
privUI();

/* ===================== início ===================== */
render();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
}
