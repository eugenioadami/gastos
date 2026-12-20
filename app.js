"use strict";
{
/* ===================== versão ===================== */
// Se a página (index.html) e este código forem de versões diferentes (cache do iPhone),
// recarrega buscando tudo de novo em vez de quebrar.
const VERSION = "24";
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
const mdiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));   // meses de a até b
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
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); }
catch (e) { try { localStorage.setItem(KEY + "-corrompido-" + Date.now(), localStorage.getItem(KEY)); } catch (er) {} }   // não perde o original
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
    if (k === "items") x.n = Math.min(72, Math.max(1, x.n | 0));
    if (x.inv != null && !/^\d{4}-\d{2}$/.test(x.inv)) delete x.inv;
    if (x.to != null && !/^\d{4}-\d{2}$/.test(x.to)) delete x.to;
    return x;
  });
  S.cards = (Array.isArray(S.cards) ? S.cards : []).filter(c => c && c.id).map(c => (c.close = Math.min(31, Math.max(1, +c.close || 1)), c.due = Math.min(31, Math.max(1, +c.due || 10)), c.name ||= "Cartão", c));
  if (!S.paid || typeof S.paid !== "object") S.paid = {};
  S.invs = (S.invs || []).filter(v => v && v.id).map(v => (v.bal = Number(v.bal) || 0, v.rate = Number(v.rate) || 0, v.mon = Number(v.mon) || 0, v));
  for (const x of S.items) if (!CATS.some(c => c[0] === x.cat)) x.cat = "Outros";
  if (!S.basisV) { S.basisV = 1; S.basis = "fatura"; }
  S.skip = (Array.isArray(S.skip) ? S.skip : []).filter(ym => /^\d{4}-\d{2}$/.test(ym));
  if (!S.skipV) { S.skipV = 1; if (S.items.some(x => x.date.startsWith("2026-12")) && !S.skip.includes("2026-12")) S.skip.push("2026-12"); }
}
sanitize();
try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {}

/* ===================== lógica de fatura ===================== */
const cardOf = id => S.cards.find(c => c.id === id);
const dOff = c => (c.due > c.close ? 0 : 1);           // vencimento no mês do fechamento ou no seguinte
function dueYM(c, date) {                              // fatura (mês de vencimento) de uma compra
  const ym = date.slice(0, 7), d = +date.slice(8, 10);
  return addM(ym, (d >= Math.min(c.close, dim(ym)) ? 1 : 0) + dOff(c));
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
  if (!c || c.ben) return [{ ym: date.slice(0, 7), sm: date.slice(0, 7), v: it.amount, i: 1, n: 1, card: c || null, ben: !!c?.ben, kind: c?.ben ? "ben" : kind, date, it }];
  const n = kind === "fix" ? 1 : Math.max(1, it.n | 0), base = (kind !== "fix" && it.inv) || dueYM(c, date);
  const each = Math.round(it.amount * 100 / n) / 100;
  const lag = kind === "fix" ? mdiff(date.slice(0, 7), base) : mdiff(date.slice(0, 7), dueYM(c, date));   // meses entre a compra e a fatura
  return Array.from({ length: n }, (_, i) => ({
    ym: addM(base, i), sm: addM(base, i - lag), i: i + 1, n, card: c, date, it,
    kind: kind === "fix" ? "fix" : n > 1 ? "parc" : "var",
    v: i === n - 1 ? Math.round((it.amount - each * (n - 1)) * 100) / 100 : each
  }));
}
function parts(it) {
  if (!it.rec) return one(it, it.date, "var");
  const out = [], day = +it.date.slice(8, 10), end = it.to && it.to < horizon ? it.to : horizon;
  for (let ym = it.date.slice(0, 7); ym <= end; ym = addM(ym, 1)) out.push(...one(it, ym + "-" + pad(Math.min(day, dim(ym))), "fix"));
  return it.to ? out.filter(p => mOf(p) <= it.to) : out;
}
const allParts = () => S.items.flatMap(parts);
/* em que mês o gasto conta: no mês em que a fatura é paga (padrão) ou no mês da compra */
const mOf = p => p.card && !p.ben ? addM(p.ym, -1) : p.ym;   // cartão: conta no mês da fatura (a que vence em jan é a de dez)
/* a fatura leva o nome do mês das compras: a que vence em janeiro é a "fatura de dezembro" */
const invRef = ym => addM(ym, -1), invLbl = ym => ymLabel(invRef(ym));
const invTotal = (c, ym, ap) => ap.filter(p => p.card === c && p.ym === ym).reduce((s, p) => s + p.v, 0);
const isPaid = (c, ym) => !!S.paid[c.id]?.[ym];
const incOf = ym => S.incomes.filter(r => r.rec ? r.date.slice(0, 7) <= ym && (!r.to || ym <= r.to) : r.date.slice(0, 7) === ym);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

function stats(ym, ap) {
  const ps = ap.filter(p => mOf(p) === ym && !p.ben);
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
  const atip = ym => S.skip.includes(ym);                // meses atípicos ficam fora das médias
  for (let k = 1; k <= 6; k++) { const ym = addM(now, -k); if (atip(ym)) continue; const s = stats(ym, ap); if (s.G > 0) hist.push(s); }
  const cur = stats(now, ap), avg = f => hist.length ? sum(hist, f) / hist.length : 0, curAtip = atip(now);
  // dia a dia do mês (Pix e cartão) projetado pelo ritmo; nos primeiros dias usa a média
  const avgVar0 = avg(s => s.var);
  const estVar = day < 5 ? Math.max(cur.var, avgVar0) : Math.max(cur.var, cur.var / day * D);
  const curProj = cur.G - cur.var + estVar;
  const avgVar = hist.length ? avgVar0 : curAtip ? 0 : estVar;
  const avgG = hist.length ? avg(s => s.G) : curAtip ? 0 : curProj;
  const gOf = (ym, s = stats(ym, ap)) => ym < now ? s.G : ym === now ? curProj : s.fix + s.parc + Math.max(s.var, avgVar);
  return { now, cur, curProj, avgVar, avgG, hist, gOf, avg, curAtip, noAvg: !hist.length && curAtip };
}

/* ===================== estado da tela ===================== */
let cur = NOW(), py = +NOW().slice(0, 4), view = "home", undoFn = null, filter = "all", selM = null;
const mLong = ym => MESES_L[+ym.slice(5, 7) - 1];
const ico = id => `<svg><use href="#${id}"/></svg>`;
const catIco = c => `<span class="ci" style="--c:${color(c)}"><svg><use href="#c-${esc(c)}"/></svg></span>`;
const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const shiftDay = k => { const d = new Date(); d.setDate(d.getDate() + k); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const daysTo = d => Math.round((new Date(d + "T12:00") - new Date(todayStr() + "T12:00")) / 864e5);
const whenTxt = n => n === 0 ? "hoje" : n === 1 ? "amanhã" : "em " + n + " dias";
const empty = (t, s = "", btn = "") => `<div class="empty"><b>${t}</b>${s}${btn}</div>`;
const GRAD = ["#2b3140,#12151c", "#5b3cc4,#24165e", "#0f7a5c,#053a2b", "#b4532a,#4a1d0c", "#2156c9,#0c1f4d", "#a3245e,#3e0b26"];
const upsert = (arr, x) => { const i = arr.findIndex(y => y.id === x.id); i < 0 ? arr.push(x) : (arr[i] = x); };

function render() {
  try { renderAll(); } catch (e) { console.error(e); window.appRescue?.(e); }
}
function renderAll() {
  const now = NOW();
  horizon = [addM(now, 24), py + "-12", cur].sort().pop();
  const ap = allParts(), M = model(ap);
  const t = $("title");
  $("prev").hidden = $("next").hidden = view === "inv";
  t.textContent = view === "plan" ? String(py) : view === "inv" ? "Investimentos" : mLong(cur) + (cur.slice(0, 4) !== now.slice(0, 4) ? " " + cur.slice(0, 4) : "");
  if (view === "home") renderHome(ap, M);
  else if (view === "list") renderList(ap);
  else if (view === "plan") renderPlan(ap, M);
  else renderInv(ap, M);
}

/* ===================== INÍCIO ===================== */
function renderHome(ap, M) {
  const now = M.now, today = todayStr(), s = stats(cur, ap), ml = mLong(cur).toLowerCase();
  const isNow = cur === now, past = cur < now;

  // avisos: voltar ao mês atual, primeiros passos, faturas vencendo, backup
  $("alerts").innerHTML = (isNow ? "" : `<button class="pill-back" id="goToday">${ico("i-back")}Voltar para ${mLong(now).toLowerCase()}</button>`) +
    onboarding() + (isNow ? dueAlerts(ap, today) : "") + backupAlert();

  // destaque
  let h;
  if (s.R > 0) {
    const livre = s.R - s.G, used = Math.min(100, s.G / s.R * 100), projP = Math.min(100, M.curProj / s.R * 100);
    h = `<p class="hl">${past ? "Sobrou em " + ml : isNow ? "Livre para gastar este mês" : "Livre em " + ml}</p>
      <p class="big${livre < 0 ? " neg" : ""}">${brl(livre)}</p>
      <div class="meter"><i class="${s.G > s.R ? "over" : ""}" style="width:${used}%"></i>${isNow && projP > used ? `<i class="fc" style="left:${used}%;width:${projP - used}%"></i>` : ""}</div>
      <div class="mrow"><span>Gastou ${brl(s.G)}</span><span>Recebe ${brl(s.R)}</span></div>`;
    if (isNow) {
      const left = dim(now) - +today.slice(8, 10) + 1, end = s.R - M.curProj;
      h += livre > 0 ? `<p>Dá para gastar <b>${brl(livre / left)} por dia</b> até o fim do mês</p>` : `<p>Os gastos já passaram da sua receita do mês.</p>`;
      h += `<p class="soft">No seu ritmo, você termina o mês com ${end >= 0 ? "sobra de" : "falta de"} <b>${brl(Math.abs(end))}</b></p>`;
    } else if (past) h += `<p class="soft">Você guardou ${Math.max(0, Math.round(livre / s.R * 100))}% do que recebeu</p>`;
    else h += `<p class="soft">Já comprometido com contas fixas, parcelas e faturas</p>`;
  } else {
    h = `<p class="hl">${isNow || past ? "Gasto em " : "Comprometido em "}${ml}</p><p class="big">${brl(s.G)}</p>
      <p class="soft">Informe quanto você recebe para o app mostrar quanto ainda pode gastar.</p>
      ` + (S.incomes.length || !onboarding() ? `<button class="btn brand" data-new="r">Adicionar receita</button>` : "");
  }
  $("hero").innerHTML = h;

  // entrou x saiu e composição
  const seg = (v, c) => v > 0 ? `<i style="flex:${v};background:var(${c})"></i>` : "";
  $("split").innerHTML = `<button class="tile in" data-go="inc"><small>Entrou ${ico("i-chev")}</small><b>${brl(s.R)}</b></button>
    <button class="tile" data-go="out"><small>Saiu ${ico("i-chev")}</small><b>${brl(s.G)}</b></button>` +
    (s.G > 0 ? `<div class="tile wide"><div class="stack">${seg(s.fix, "--fix")}${seg(s.parc, "--parc")}${seg(s.var, "--var")}</div><div class="leg">
      ${[["--fix", "Contas fixas", s.fix, "fix"], ["--parc", "Parcelas", s.parc, "parc"], ["--var", "Dia a dia", s.var, "out"]].filter(r => r[2] > 0)
        .map(r => `<button data-go="${r[3]}"><i style="background:var(${r[0]})"></i>${r[1]}<b>${brl(r[2])}</b>${ico("i-chev")}</button>`).join("")}</div></div>` : "");

  // cartões
  $("cards").innerHTML = S.cards.map((c, i) => cardTile(c, i, ap, today)).join("") +
    `<button class="ccard add" data-editcard="">${ico("i-plus")}Adicionar cartão</button>`;

  // categorias
  const rows = Object.entries(s.cats).sort((a, b) => b[1] - a[1]);
  $("cats").innerHTML = rows.length ? rows.slice(0, 6).map(([c, v]) => catRow(c, v, s.G || 1)).join("") +
      (rows.length > 6 ? `<p class="note">+ ${rows.length - 6} outras categorias somando ${brl(sum(rows.slice(6), r => r[1]))}</p>` : "")
    : empty("Nada gasto em " + ml, isNow ? "Toque no + para lançar seu primeiro gasto." : "");

  // últimos
  const es = entries(ap, "all").filter(e => !isNow || e.date <= today).slice(0, 5);   // o que ainda vai acontecer não é "último"
  $("recent").innerHTML = es.length ? es.map(e => entryRow(e, true)).join("") : empty("Sem lançamentos", "Eles aparecem aqui assim que você lançar.");
}
function catRow(c, v, tot, extra = "") {
  return `<div class="crow">${catIco(c)}<div class="cmid"><div class="ctop"><b>${esc(c)}</b><span>${brl(v)}</span></div><div class="bar"><i style="width:${Math.min(100, v / tot * 100)}%;background:${color(c)}"></i></div>${extra ? `<small>${extra}</small>` : ""}</div><em>${Math.round(v / tot * 100)}%</em></div>`;
}
function cardUsed(c, ap, today) {
  const o = openYM(c), prev = addM(o, -1);
  return [...new Set(ap.filter(p => p.card === c && p.ym <= addM(NOW(), 24)).map(p => p.ym))]
    .filter(ym => dueDate(c, ym) >= today && !isPaid(c, ym))
    .reduce((t, ym) => t + sum(ap.filter(p => p.card === c && p.ym === ym && p.kind !== "fix"), p => p.v) +
      (ym === o || ym === prev ? sum(ap.filter(p => p.card === c && p.ym === ym && p.kind === "fix"), p => p.v) : 0), 0);
}
function closedInv(c, ap, today) {                     // fatura fechada ainda não paga (se houver)
  const ym = addM(openYM(c), -1), v = invTotal(c, ym, ap), d = dueDate(c, ym);
  return d >= today && v > 0 && !isPaid(c, ym) ? { ym, v, d, n: daysTo(d) } : null;
}
function cardTile(c, i, ap, today) {
  if (c.ben) {
    const used = sum(ap.filter(p => p.card === c && mOf(p) === cur), p => p.v);
    return `<button class="ccard ben" data-card="${esc(c.id)}"><span class="cn">${esc(c.name)}</span><span class="tag">Benefício · não conta nos gastos</span><span class="cl">Usado em ${mLong(cur).toLowerCase()}</span><span class="cv">${brl(used)}</span></button>`;
  }
  const o = openYM(c), cl = closedInv(c, ap, today);
  const badge = cl ? `<span class="cdue${cl.n <= 3 ? " hot" : ""}">Fatura vence ${whenTxt(cl.n)}</span>` : "";
  let foot = `<span class="cf">Fecha dia ${c.close} · vence dia ${c.due}</span>`;
  if (c.limit > 0) {
    const free = c.limit - cardUsed(c, ap, today);
    foot = `<span class="lim"><i style="width:${Math.min(100, Math.max(0, (1 - free / c.limit) * 100))}%"></i></span><span class="cf">Limite disponível ${brl(free)}</span>`;
  }
  // mostra a fatura que importa agora: a fechada a pagar; se não houver, a aberta; se tudo zerado, a última que teve compras
  const ov = invTotal(c, o, ap);
  let lbl, val, sub = "";
  if (cl) { lbl = "Fatura de " + invLbl(cl.ym) + " · vence " + ddmm(cl.d); val = cl.v; sub = "Aberta (" + invLbl(o) + "): " + brl(ov); }
  else if (ov > 0 || !ap.some(p => p.card === c)) { lbl = "Fatura de " + invLbl(o) + " · vence " + ddmm(dueDate(c, o)); val = ov; if (!ap.some(p => p.card === c)) sub = "Nenhuma compra lançada neste cartão"; }
  else {
    const last = [...new Set(ap.filter(p => p.card === c && p.ym < o).map(p => p.ym))].sort().pop();
    lbl = "Fatura de " + invLbl(o) + " · vence " + ddmm(dueDate(c, o)); val = ov;
    if (last) { lbl = "Fatura de " + invLbl(last) + (isPaid(c, last) ? " · paga ✓" : " · venceu " + ddmm(dueDate(c, last))); val = invTotal(c, last, ap); sub = "Aberta (" + invLbl(o) + "): " + brl(ov); }
  }
  return `<button class="ccard" style="background:linear-gradient(135deg,${GRAD[i % GRAD.length]})" data-card="${esc(c.id)}">
    <span class="cn">${esc(c.name)}${badge}</span><span class="cl">${lbl}</span><span class="cv">${brl(val)}</span>${sub ? `<span class="cs">${esc(sub)}</span>` : ""}${foot}</button>`;
}
function dueAlerts(ap, today) {
  return S.cards.filter(c => !c.ben).map(c => {
    const cl = closedInv(c, ap, today);
    return cl && cl.n <= 5 ? `<div class="alert ${cl.n <= 1 ? "bad" : ""}"><div><b>Fatura ${esc(c.name)} vence ${whenTxt(cl.n)}</b><small>${brl(cl.v)} · dia ${ddmm(cl.d)}</small></div><button class="btn sm" data-pay="${esc(c.id)}" data-ym="${cl.ym}">Já paguei</button></div>` : "";
  }).join("");
}
function onboarding() {
  const steps = [[S.incomes.length > 0, "Quanto você recebe", "Salário e outras receitas", "r"],
                 [S.cards.length > 0, "Seus cartões", "Para acompanhar faturas e limite", "card"],
                 [S.items.length > 0, "Seu primeiro gasto", "Ou importe a fatura do banco", "g"]];
  if (S.onbDone || steps.every(s => s[0])) return "";
  const done = steps.filter(s => s[0]).length;
  return `<section class="onb"><header><div><h3>Vamos configurar</h3><small>${done} de 3 passos · leva 2 minutos</small></div><button class="x" id="onbX" aria-label="Dispensar">×</button></header>
    <div class="prog"><i style="width:${done / 3 * 100}%"></i></div>
    ${steps.map((s, i) => `<button class="step${s[0] ? " ok" : ""}" data-step="${s[3]}"><span class="n">${s[0] ? "✓" : i + 1}</span><span class="t"><b>${s[1]}</b><small>${s[2]}</small></span>${s[0] ? "" : ico("i-chev")}</button>`).join("")}</section>`;
}
function backupAlert() {
  const since = S.lastBackup || S.firstUse, days = Math.floor((Date.now() - since) / 864e5);
  if (!S.items.length || days < 30 || (S.bkSnooze && Date.now() - S.bkSnooze < 7 * 864e5)) return "";
  return `<div class="alert info"><div><b>Hora de fazer um backup</b><small>${S.lastBackup ? "O último foi há " + days + " dias." : "Você ainda não fez nenhum."} Seus dados ficam só neste iPhone.</small></div><div class="acts"><button class="btn sm" id="bkNo">Depois</button><button class="btn sm" id="bkGo">Fazer</button></div></div>`;
}

/* ---------- lançamentos do mês (gastos + receitas) ---------- */
function entries(ap, f = filter) {
  const fat = f.startsWith("f:") ? f.slice(2) : null;     // vendo uma fatura: compras pelo mês da fatura
  const ps = ap.filter(p => mOf(p) === cur && (!fat || p.card?.id === fat)).map(p => ({ t: "g", p, date: p.date, v: p.v, ts: p.it.ts || 0 }));
  const rs = incOf(cur).map(r => ({ t: "r", r, date: r.rec ? cur + "-" + pad(Math.min(+r.date.slice(8, 10), dim(cur))) : r.date, v: r.amount, ts: 0 }));
  return ps.concat(rs).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
}
function entryRow(e, showDate) {
  const dt = showDate ? " · " + dayLabel(e.date, true) : "";
  if (e.t === "r") {
    const r = e.r;
    return `<button class="row" data-inc="${esc(r.id)}"><span class="ci in">${ico("i-in")}</span><span class="mid"><b>${esc(r.desc || "Receita")}</b><small>${r.rec ? "Receita fixa" : "Receita"}${dt}</small></span><strong class="pos">+${brl(e.v)}</strong></button>`;
  }
  const p = e.p, x = p.it, where = p.card ? p.card.name : (CASH.find(c => c[0] === x.pay)?.[1] || "");
  const tag = p.ben ? "benefício" : p.kind === "fix" ? "fixa" : p.n > 1 ? p.i + "/" + p.n : "";
  return `<button class="row${p.ben ? " muted" : ""}" data-id="${esc(x.id)}">${catIco(x.cat)}<span class="mid"><b>${esc(x.desc || x.cat)}</b><small>${tag ? `<span class="tg">${tag}</span> ` : ""}${esc(where)}${dt}</small></span><strong>${brl(e.v)}</strong></button>`;
}
function dayLabel(d, short) {
  if (d === todayStr()) return "Hoje";
  if (d === shiftDay(-1)) return "Ontem";
  const t = new Date(d + "T12:00");
  if (short) return ddmm(d);
  const s = t.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return s[0].toUpperCase() + s.slice(1);
}

/* ===================== LANÇAMENTOS ===================== */
/* todas as compras parceladas que ainda têm parcelas a pagar a partir do mês visto */
function openParc(from) {
  return S.items.filter(x => !x.rec && (x.n | 0) > 1).map(x => {
    const ps = one(x, x.date, "var"), left = ps.filter(p => mOf(p) >= from);
    if (!left.length) return null;
    return { x, c: ps[0].card, now: left[0], last: ps[ps.length - 1], left: sum(left, p => p.v), nLeft: left.length };
  }).filter(Boolean).sort((a, b) => a.last.ym.localeCompare(b.last.ym) || b.left - a.left);
}
function parcPanel() {
  const L = openParc(cur);
  if (!L.length) return `<div class="panel" style="margin-top:14px">${empty("Nenhuma compra parcelada em aberto", "Ao lançar um gasto no cartão, escolha o número de parcelas. Na importação da fatura, linhas como “Parcela 3/10” viram parcelas automaticamente.")}</div>`;
  const mes = sum(L.filter(l => mOf(l.now) === cur), l => l.now.v), tot = sum(L, l => l.left), end = L[L.length - 1].last.ym;
  return `<div class="ptop"><div><small>Parcelas em ${esc(mLong(cur).toLowerCase())}</small><b>${brl(mes)}</b></div><div><small>Falta pagar</small><b>${brl(tot)}</b></div><div><small>Acabam em</small><b>${ymLabel(end)}</b></div></div>
    <p class="day"><span>${L.length} compra${L.length > 1 ? "s" : ""} parcelada${L.length > 1 ? "s" : ""} em aberto</span><span></span></p>
    <div class="panel">${L.map(l => {
      const x = l.x, ip = mOf(l.now) === cur ? l.now.i : l.now.i - 1, pct = Math.round(ip / x.n * 100);
      return `<button class="row prow" data-id="${esc(x.id)}">${catIco(x.cat)}<span class="mid"><b>${esc(x.desc || x.cat)}</b>
        <small><span class="tg">${mOf(l.now) === cur ? l.now.i : "próx. " + l.now.i}/${x.n}</span> ${esc(l.c?.name || "")} · ${x.n}x de ${brl(l.now.v)} · até a fatura de ${invLbl(l.last.ym)}</small>
        <span class="pbar"><i style="width:${pct}%"></i></span></span><span class="pv"><strong>${brl(l.left)}</strong><small>faltam ${l.nLeft}</small></span></button>`;
    }).join("")}</div>`;
}
function renderList(ap) {
  const s = stats(cur, ap), q = norm($("q").value.trim());
  $("lsum").innerHTML = `<div><small>Entrou</small><b class="pos">${brl(s.R)}</b></div><div><small>Saiu</small><b>${brl(s.G)}</b></div><div><small>Saldo</small><b class="${s.R - s.G < 0 ? "neg" : ""}">${brl(s.R - s.G)}</b></div>`;
  const F = [["all", "Tudo"], ["out", "Gastos"], ["inc", "Receitas"], ["fix", "Contas fixas"], ["parc", "Parcelas" + ((k => k ? " (" + k + ")" : "")(openParc(cur).length))], ...S.cards.map(c => ["c:" + c.id, c.name]), ["cash", "Pix, débito e dinheiro"]];
  if (filter.startsWith("f:") && cardOf(filter.slice(2))) F.unshift([filter, "Fatura " + cardOf(filter.slice(2)).name + " · " + ymLabel(cur)]);
  if (!F.some(f => f[0] === filter)) filter = "all";
  $("filters").innerHTML = F.map(([k, l]) => `<button aria-pressed="${filter === k}" data-f="${esc(k)}">${esc(l)}</button>`).join("");
  { const fb = $("filters"), on = fb.querySelector("[aria-pressed=true]"); if (on) fb.scrollLeft = Math.max(0, on.offsetLeft - fb.offsetLeft - 16); }
  let es = entries(ap).filter(e => {
    if (filter === "all") return true;
    if (filter === "inc") return e.t === "r";
    if (e.t === "r") return false;
    const p = e.p;
    return filter === "out" ? true : filter === "fix" ? p.kind === "fix" : filter === "parc" ? p.kind === "parc" : filter === "cash" ? !p.card : filter.startsWith("f:") ? true : p.card?.id === filter.slice(2);
  });
  if (filter === "parc" && !q) { $("list").innerHTML = parcPanel(); return; }
  if (q) es = es.filter(e => norm(e.t === "r" ? (e.r.desc || "receita") : (e.p.it.desc || "") + " " + e.p.it.cat).includes(q));
  const groups = [];
  for (const e of es) { const g = groups[groups.length - 1]; if (g && g.d === e.date) g.es.push(e); else groups.push({ d: e.date, es: [e] }); }
  // vendo uma fatura: cabeçalho com total e opção de mover a fatura inteira de mês
  let head = "";
  if (filter.startsWith("f:") && !q) {
    const c = cardOf(filter.slice(2)), tot = sum(es.filter(e => e.t === "g"), e => e.v), due = addM(cur, 1);
    const inv = ym => allParts().filter(p => p.card === c && mOf(p) === ym && !p.it.rec);
    const lbl = r => `fatura de ${ymLabel(r)} (vence ${c ? ddmm(dueDate(c, addM(r, 1))) : ""})`;
    const optsIn = [-3, -2, -1, 1, 2, 3].map(k => { const r = addM(cur, k), ps = inv(r); return ps.length ? `<option value="in:${k}">Da ${lbl(r)} · ${ps.length} compra${ps.length > 1 ? "s" : ""} ${brl(sum(ps, p => p.v))}</option>` : ""; }).join("") || `<option disabled>Nenhuma compra nas faturas vizinhas</option>`;
    const optsOut = [-3, -2, -1, 1, 2, 3].map(k => `<option value="out:${k}">Para a ${lbl(addM(cur, k))}</option>`).join("");
    const paid = c && isPaid(c, due), closed = c && closeDate(c, due) <= todayStr();
    head = `<div class="fhead"><div><small>Você está na fatura ${esc(c?.name || "")} de ${mLong(cur).toLowerCase()}</small><b>${brl(tot)}</b><small>vence ${c ? ddmm(dueDate(c, due)) : ""} · conta no saldo de ${mLong(cur).toLowerCase()}${paid ? " · paga ✓" : closed ? " · fechada" : " · aberta"}</small></div>` +
      (c && tot > 0 && closed && !paid ? `<button class="btn sm pri fpay" data-pay="${esc(c.id)}" data-ym="${due}">Marcar como paga</button>` : "") +
      (c ? `<label class="fld" style="margin:10px 0 0"><select id="mvSel"><option value="">Juntar ou mover compras…</option><optgroup label="Trazer para a fatura de ${ymLabel(cur)}">${optsIn}</optgroup>${es.some(e => e.t === "g" && !e.p.it.rec) ? `<optgroup label="Levar esta fatura para">${optsOut}</optgroup>` : ""}</select></label>` : "") + `</div>`;
  }
  $("list").innerHTML = head + (groups.length ? groups.map(g => {
    const out = sum(g.es.filter(e => e.t === "g" && !e.p.ben), e => e.v);
    return `<p class="day"><span>${esc(dayLabel(g.d))}</span><span>${out ? brl(out) : ""}</span></p><div class="panel">${g.es.map(e => entryRow(e)).join("")}</div>`;
  }).join("") : `<div class="panel" style="margin-top:14px">${q || filter !== "all" ? empty("Nada encontrado", "Tente outra busca ou filtro.") : empty("Nenhum lançamento em " + mLong(cur).toLowerCase(), "", '<br><button class="btn pri" data-new="g">Lançar um gasto</button>')}</div>`);
}
/* move todas as compras (não fixas) de uma fatura (src) k meses; o app passa a mostrar a fatura "show" */
function moveInv(src, k, show) {
  const id = filter.slice(2), c = cardOf(id); if (!c) return;
  const ids = new Set(allParts().filter(p => p.card === c && mOf(p) === src && !p.it.rec).map(p => p.it.id));
  if (!ids.size) return toast("Essa fatura não tem compras para mover");
  const before = S.items.map(x => ({ ...x })), from = cur;
  for (const x of S.items) if (ids.has(x.id)) x.inv = addM(x.inv || dueYM(c, x.date), k);
  cur = show;
  undoFn = () => { S.items = before; cur = from; };
  save(); toast(ids.size + " compra" + (ids.size > 1 ? "s" : "") + " movida" + (ids.size > 1 ? "s" : "") + " para a fatura de " + ymLabel(addM(src, k)), true);
}
$("list").addEventListener("change", e => {
  if (e.target.id !== "mvSel" || !e.target.value) return;
  const [t, k] = e.target.value.split(":"), n = +k;
  if (t === "in") moveInv(addM(cur, n), -n, cur); else moveInv(cur, n, addM(cur, n));
});

/* ===================== PLANEJAR ===================== */
function renderPlan(ap, M) {
  const now = M.now, nowY = +now.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, i) => {
    const ym = py + "-" + pad(i + 1), s = stats(ym, ap), g = M.gOf(ym, s);
    return { ym, s, R: s.R, g, saved: s.R - g, fut: ym > now, curr: ym === now };
  });
  const used = months.filter(m => m.R > 0 || m.g > 0);
  const totR = sum(months, m => m.R), totG = sum(months, m => m.g), totS = totR - totG;
  const savedSoFar = sum(months.filter(m => m.ym < now), m => m.saved);
  const curM = months.find(m => m.curr);

  $("pHero").innerHTML = `<p class="hl">${py < nowY ? "Você guardou em " + py : "Previsão para guardar em " + py}</p>
    <p class="big${totS < 0 ? " neg" : ""}">${brl(totS)}</p>
    <p class="soft">${totR ? "É " + Math.round(totS / totR * 100) + "% de tudo que você recebe no ano. " : ""}${py >= nowY ? (M.noAvg ? "Calculado só com receitas, contas fixas e parcelas: ainda não há meses normais para tirar a média do dia a dia." : "Calculado com suas receitas, contas fixas, parcelas e a sua média de gastos.") : ""}</p>` +
    (S.skip.length ? `<p class="soft">Fora da média (mês atípico): ${S.skip.slice().sort().map(ymLabel).join(", ")}.</p>` : "");
  const k = (l, v, sub) => `<div><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  $("pKpis").innerHTML = k("Recebe no ano", brl(totR), py >= nowY ? "inclui previstas" : "") + k("Gasta no ano", brl(totG), py >= nowY ? "inclui previsão" : "") +
    k("Gasto médio por mês", M.noAvg ? "—" : brl(M.avgG), M.hist.length ? "últimos " + M.hist.length + (M.hist.length > 1 ? " meses" : " mês") : M.noAvg ? "começa no próximo mês" : "estimado pelo mês atual") +
    (curM ? k("Sobra prevista neste mês", brl(curM.saved), curM.R ? Math.round(curM.saved / curM.R * 100) + "% da receita" : "") : k(py < nowY ? "Guardado no ano" : "Guardado até agora", brl(py < nowY ? totS : savedSoFar), ""));

  // gráfico vertical: toque num mês para ver o detalhe
  if (!selM || selM.slice(0, 4) !== String(py)) selM = py === nowY ? now : py + "-01";
  const mx = Math.max(1, ...months.map(m => Math.max(m.R, m.g))), sm = months.find(m => m.ym === selM);
  $("chart").innerHTML = used.length ? `<div class="vbars">${months.map(m => `<button class="vb${m.ym === selM ? " sel" : ""}${m.fut ? " fut" : ""}" data-m="${m.ym}" aria-label="${mLong(m.ym)}"><span class="bars"><i class="r" style="height:${m.R / mx * 100}%"></i><i class="g" style="height:${m.g / mx * 100}%"></i></span><small>${MESES[+m.ym.slice(5, 7) - 1]}</small></button>`).join("")}</div>
    <button class="vdet" data-mdet="${sm.ym}"><p>${mLong(sm.ym)}${sm.fut || sm.curr ? " (previsão)" : ""}${S.skip.includes(sm.ym) ? " · atípico" : ""}</p><div><small>Receitas</small><b class="pos">${brl(sm.R)}</b></div><div><small>Gastos</small><b>${brl(sm.g)}</b></div><div><small>${sm.saved < 0 ? "Faltou" : "Sobra"}</small><b class="${sm.saved < 0 ? "neg" : ""}">${brl(sm.saved)}</b></div><span class="vmore">Ver detalhes do mês ›</span></button>`
    : empty("Sem dados em " + py, "Lance receitas e gastos para ver o gráfico.");

  // composição média
  const base = M.hist.length ? M.hist : [M.cur], avg = f => sum(base, f) / base.length;   // sem meses normais: mostra o mês atual, sem projetar
  const comp = [["Contas fixas", avg(s => s.fix), "--fix"], ["Parcelas", avg(s => s.parc), "--parc"], ["Dia a dia", avg(s => s.var), "--var"]];
  const cT = sum(comp, c => c[1]), avgR = avg(s => s.R) || M.cur.R;
  $("comp").innerHTML = cT ? `<div style="padding:16px 16px 4px"><div class="stack">${comp.map(c => c[1] > 0 ? `<i style="flex:${c[1]};background:var(${c[2]})"></i>` : "").join("")}</div><div class="leg">${comp.map(c => `<span><i style="background:var(${c[2]})"></i>${c[0]}<b>${brl(c[1])}<small style="color:var(--mute);font-weight:500"> · ${avgR ? Math.round(c[1] / avgR * 100) + "% da receita" : Math.round(c[1] / cT * 100) + "%"}</small></b></span>`).join("")}</div></div>
    <p class="note" style="padding-top:12px">${M.hist.length ? "Média por mês dos últimos " + M.hist.length + (M.hist.length > 1 ? " meses" : " mês") : M.curAtip ? "Valores de " + mLong(M.now).toLowerCase() + " (mês atípico, não usado nas previsões)" : "Valores do mês atual"}.</p>` : empty("Sem gastos ainda");

  $("tips").innerHTML = tips(ap, M).map(t => `<div class="tip ${t[0]}"><div><b>${esc(t[1])}</b><p>${esc(t[2])}</p></div></div>`).join("");

  // categorias do ano
  const cats = {}; let nM = 0;
  for (const m of months) if (m.ym <= now && m.s.G > 0) { nM++; for (const [c, v] of Object.entries(m.s.cats)) cats[c] = (cats[c] || 0) + v; }
  const cr = Object.entries(cats).sort((a, b) => b[1] - a[1]), cTot = sum(cr, c => c[1]) || 1;
  $("ycats").innerHTML = cr.length ? cr.map(([c, v]) => catRow(c, v, cTot, brl(v / nM) + " por mês em média")).join("") : empty("Sem gastos em " + py);

  // compromissos futuros
  const fut = Array.from({ length: 6 }, (_, i) => { const ym = addM(now, i + 1), s = stats(ym, ap); return { ym, s, c: s.fix + s.parc }; });
  const fmx = Math.max(1, ...fut.map(f => f.c));
  let lastParc = "";
  for (let i = 1; i <= 36; i++) { const ym = addM(now, i); if (ap.some(p => mOf(p) === ym && p.kind === "parc")) lastParc = ym; }
  $("future").innerHTML = `<p class="legend"><span class="sw fx"></span>Contas fixas <span class="sw pc"></span>Parcelas</p>` +
    fut.map(f => `<div class="hrow"><span>${ymLabel(f.ym)}</span><div class="hb"><i style="width:${f.s.fix / fmx * 100}%;background:var(--fix)"></i><i style="width:${f.s.parc / fmx * 100}%;background:var(--parc)"></i></div><em>${brl(f.c)}</em></div>`).join("") +
    `<p class="note">${lastParc ? "Suas parcelas atuais terminam em " + ymLabel(lastParc) + "." : "Nenhuma parcela em aberto."}</p>`;
}

/* ===================== diálogos ===================== */
function openD(id) { const d = $(id); if (!d.open) d.showModal(); }
document.querySelectorAll("dialog.sheet").forEach(d => d.addEventListener("click", e => {   // toque fora fecha
  if (d.id === "qdlg") return;
  const r = d.getBoundingClientRect();
  if (e.target === d && e.clientY < r.top) d.close();
}));
document.addEventListener("click", e => { const b = e.target.closest("[data-close]"); if (b) b.closest("dialog").close(); });
function toast(msg, undo) {
  $("tmsg").textContent = msg; $("undo").hidden = !undo;
  $("toast").classList.add("show"); clearTimeout(toast.t);
  toast.t = setTimeout(() => $("toast").classList.remove("show"), 5000);
}
function ask(title, msg, yes = "Confirmar") {
  return new Promise(res => {
    $("qtitle").textContent = title; $("qmsg").textContent = msg; $("qyes").textContent = yes;
    $("qyes").onclick = () => { $("qdlg").close(); res(true); };
    $("qno").onclick = () => { $("qdlg").close(); res(false); };
    $("qdlg").oncancel = () => res(false);
    openD("qdlg");
  });
}
$("undo").onclick = () => { if (undoFn) { undoFn(); undoFn = null; save(); } $("toast").classList.remove("show"); };

/* ---------- lançar gasto ou receita ---------- */
let mode = "g", editing = null, editInc = null, cat = "Alimentação", pay = "pix", nInst = 1;
const cents = () => +($("amt").value.replace(/\D/g, "")) || 0;
const fmtC = c => (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function setAmt(v) { $("amt").value = fmtC(Math.round(v * 100)); fitAmt(); }
function fitAmt() { $("amt").style.width = Math.max(4, $("amt").value.length + .5) + "ch"; }
$("amt").addEventListener("input", () => {               // digita como no app do banco: 1 → 0,01 → 0,12 → 1,23
  $("amt").value = fmtC(+$("amt").value.replace(/\D/g, "").slice(-11) || 0); fitAmt(); updHint();
});
$("amt").addEventListener("focus", () => setTimeout(() => { const l = $("amt").value.length; $("amt").setSelectionRange(l, l); }, 0));

function openSheet(m = "g", obj = null, opts = {}) {
  mode = m; editing = m === "g" ? obj : null; editInc = m === "r" ? obj : null;
  setAmt(obj ? obj.amount : 0);
  $("desc").value = obj?.desc || "";
  if (m === "g") {
    const last = S.items.filter(x => !x.rec).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
    cat = obj?.cat || (opts.rec ? "Contas" : last?.cat) || "Alimentação";
    pay = obj?.pay || S.lastPay || "pix"; if (!(cardOf(pay) || CASH.some(c => c[0] === pay))) pay = "pix";
    nInst = obj?.n || 1; $("rec").checked = obj ? !!obj.rec : !!opts.rec;
  } else $("rec").checked = obj ? !!obj.rec : true;
  $("date").value = obj?.date || (cur === NOW() ? todayStr() : cur + (m === "r" ? "-05" : "-01"));
  $("segG").disabled = $("segR").disabled = !!obj;
  $("del").hidden = !obj;
  const seen = new Set();
  $("descs").innerHTML = (m === "g" ? S.items : S.incomes).slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(x => x.desc)
    .filter(d => d && !seen.has(d.toLowerCase()) && seen.add(d.toLowerCase())).slice(0, 300).map(d => `<option value="${esc(d)}">`).join("");
  paintSheet(); openD("sheet");
  $("sheet").scrollTop = 0;
  if (!obj) $("amt").focus();
}
function paintSheet() {
  const g = mode === "g";
  $("segG").setAttribute("aria-selected", g); $("segR").setAttribute("aria-selected", !g);
  $("sheet").classList.toggle("inc", !g);
  $("gOnly").hidden = !g; $("payWrap").hidden = !g;
  $("descLbl").textContent = g ? "Descrição" : "De onde veio";
  $("desc").placeholder = g ? "Ex.: mercado, Uber, farmácia" : "Ex.: salário, freela, 13º";
  $("recLbl").textContent = g ? "Conta fixa (repete todo mês)" : "Recebo todo mês";
  $("save").textContent = (editing || editInc) ? "Salvar alterações" : g ? ($("rec").checked ? "Adicionar conta fixa" : "Adicionar gasto") : "Adicionar receita";
  $("catGrid").innerHTML = CATS.map(([c, col]) => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === cat}" style="--c:${col}"><span><svg><use href="#c-${esc(c)}"/></svg></span>${esc(c)}</button>`).join("");
  $("payChips").innerHTML = CASH.map(([v, l]) => `<button type="button" data-pv="${v}" aria-pressed="${pay === v}">${l}</button>`).join("") +
    S.cards.map(c => `<button type="button" data-pv="${esc(c.id)}" aria-pressed="${pay === c.id}">${esc(c.name)}${c.ben ? " (VA/VR)" : ""}</button>`).join("") +
    `<button type="button" class="addc" data-newcard>+ Cartão</button>`;
  const d = $("date").value, ds = d === todayStr() ? "0" : d === shiftDay(-1) ? "-1" : "x";
  $("dateChips").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.d === ds && ds !== "x"));
  $("dateChips").querySelector('[data-d="x"]').hidden = ds === "x";
  $("date").hidden = ds !== "x";
  const c = cardOf(pay), credit = g && c && !c.ben, rec = $("rec").checked;
  $("instWrap").hidden = !credit;
  $("nLbl").hidden = $("nChips").hidden = rec;
  $("nChips").innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map(n => `<button type="button" data-n="${n}" aria-pressed="${n === nInst}">${n === 1 ? "À vista" : n + "x"}</button>`).join("");
  updHint();
}
function updHint() {
  const c = cardOf(pay);
  if (mode !== "g" || !c || c.ben) return;
  const rec = $("rec").checked, n = rec ? 1 : nInst, d = $("date").value || todayStr();
  const ym = !rec && editing?.inv && editing.pay === c.id ? editing.inv : dueYM(c, d), v = cents() / 100;
  $("invHint").textContent = (rec ? "Todo mês na fatura, a partir da de " : "Entra na fatura de ") + invLbl(ym) + " (vence " + ddmm(dueDate(c, ym)) + ")" +
    (n > 1 ? ". " + n + "x de " + brl(v / n) + ": 1ª na fatura de " + invLbl(ym) + ", 2ª na de " + invLbl(addM(ym, 1)) + (n > 2 ? ", última na de " + invLbl(addM(ym, n - 1)) : "") + "." : ".") +
    (rec ? "" : " Conta no saldo de " + mLong(invRef(ym)).toLowerCase() + ".");
}
$("segG").onclick = () => { mode = "g"; openSheet("g"); };
$("segR").onclick = () => { mode = "r"; const v = cents(); openSheet("r"); if (v) setAmt(v / 100); };
$("catGrid").onclick = e => { const b = e.target.closest("[data-c]"); if (b) { cat = b.dataset.c; paintSheet(); } };
$("payChips").onclick = e => {
  if (e.target.closest("[data-newcard]")) { $("sheet").close(); return openCard(); }
  const b = e.target.closest("[data-pv]"); if (b) { pay = b.dataset.pv; paintSheet(); }
};
$("dateChips").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.d === "x") { $("date").hidden = false; b.hidden = true; try { $("date").showPicker(); } catch (er) { $("date").focus(); } return; }
  $("date").value = shiftDay(+b.dataset.d); paintSheet();
};
$("date").onchange = paintSheet;
$("nChips").onclick = e => { const b = e.target.closest("[data-n]"); if (b) { nInst = +b.dataset.n; paintSheet(); } };
$("rec").onchange = paintSheet;
$("desc").addEventListener("change", () => {               // repete categoria e pagamento da última vez
  if (editing || editInc || mode !== "g") return;
  const d = $("desc").value.trim().toLowerCase(); if (!d) return;
  const last = S.items.filter(x => (x.desc || "").toLowerCase() === d).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
  if (!last) return;
  cat = last.cat;
  if (cardOf(last.pay) || CASH.some(c => c[0] === last.pay)) pay = last.pay;
  if (last.rec) $("rec").checked = true;
  if (!cents()) setAmt(last.amount);
  paintSheet();
});
$("sform").onsubmit = e => {
  e.preventDefault();
  const amount = cents() / 100;
  if (!(amount > 0)) { const a = $("amt"); a.classList.remove("shake"); void a.offsetWidth; a.classList.add("shake"); a.focus(); return; }
  const date = $("date").value || todayStr(), desc = $("desc").value.trim();
  if (mode === "r") {
    const r = { id: editInc?.id || uid(), amount, desc, date, rec: $("rec").checked, ts: editInc?.ts || Date.now() };
    if (r.rec && editInc?.to) r.to = editInc.to;
    if (editInc?.imp) r.imp = editInc.imp;                // continua fazendo parte da importação
    upsert(S.incomes, r); $("sheet").close(); save();
    return toast(editInc ? "Receita atualizada" : "Receita de " + brl(amount) + " adicionada");
  }
  const c = cardOf(pay), credit = c && !c.ben, rec = $("rec").checked;
  if (editing?.rec && rec && editing.date.slice(0, 7) < cur && (Math.abs(editing.amount - amount) > .004 || editing.pay !== pay)) {
    const old = S.items.find(x => x.id === editing.id), before = S.items.map(x => ({ ...x }));
    const nd = cur + "-" + pad(Math.min(+editing.date.slice(8, 10), dim(cur)));
    const prevTo = old.to;                              // guarda antes: editing pode ser o mesmo objeto
    old.to = addM(cur, -1);
    const nx = { id: uid(), amount, cat, desc, date: nd, pay, n: 1, ts: Date.now(), rec: true };
    if (prevTo) nx.to = prevTo;
    S.items.push(nx); S.lastPay = pay;
    undoFn = () => { S.items = before; };
    $("sheet").close(); save();
    return toast("Novo valor vale a partir de " + ymLabel(cur) + "; meses anteriores mantidos", true);
  }
  const it = { id: editing?.id || uid(), amount, cat, desc, date, pay, n: credit && !rec ? nInst : 1, ts: editing?.ts || Date.now() };
  if (rec) { it.rec = true; if (editing?.to) it.to = editing.to; }
  // fatura escolhida à mão/importada: mantém o mesmo deslocamento se a data mudar; some se trocar de cartão
  else if (editing?.inv && editing.pay === pay && credit) it.inv = addM(editing.inv, mdiff(dueYM(c, editing.date), dueYM(c, date)));
  if (editing?.imp) it.imp = editing.imp;
  upsert(S.items, it); S.lastPay = pay;
  $("sheet").close(); save();
  toast(editing ? "Lançamento atualizado" : (rec ? "Conta fixa de " + brl(amount) + " adicionada" : "Gasto de " + brl(amount) + " adicionado") + (credit && !rec ? " na fatura de " + invLbl(it.inv || dueYM(c, date)) : ""));
};
/* Excluir algo que se repete: se começou antes do mês visto, encerra a partir dele (mantém o histórico) */
function removeRec(list, x, label) {
  const before = JSON.parse(JSON.stringify(S[list]));
  if (x.rec && x.date.slice(0, 7) < cur) { x.to = addM(cur, -1); toast(label + " encerrada a partir de " + ymLabel(cur), true); }
  else { S[list] = S[list].filter(y => y.id !== x.id); toast(label + " excluída", true); }
  undoFn = () => { S[list] = before; };
  save();
}
$("del").onclick = () => {
  $("sheet").close();
  if (editInc) removeRec("incomes", S.incomes.find(x => x.id === editInc.id), "Receita");
  else if (editing) removeRec("items", S.items.find(x => x.id === editing.id), editing.rec ? "Conta fixa" : "Despesa");
};

/* ---------- navegação ---------- */
$("prev").onclick = () => { if (view === "plan") py--; else cur = addM(cur, -1); render(); };
$("next").onclick = () => { if (view === "plan") py++; else cur = addM(cur, 1); render(); };
function setView(v) {
  view = v;
  for (const [k, id] of [["home", "vHome"], ["list", "vList"], ["plan", "vPlan"], ["inv", "vInv"]]) $(id).hidden = v !== k;
  document.querySelectorAll(".tab").forEach(t => t.dataset.v === v ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
  $("add").setAttribute("aria-label", v === "inv" ? "Novo investimento" : "Novo lançamento");
  render(); scrollTo(0, 0);
}
document.querySelector(".tabbar").onclick = e => { const t = e.target.closest(".tab"); if (t) setView(t.dataset.v); };
$("add").onclick = () => view === "inv" ? openInv() : openSheet(view === "list" && filter === "inc" ? "r" : "g");
$("q").oninput = () => render();
$("filters").onclick = e => { const b = e.target.closest("[data-f]"); if (b) { filter = b.dataset.f; render(); } };
$("chart").onclick = e => {
  const d = e.target.closest("[data-mdet]"); if (d) return openMonth(d.dataset.mdet);
  const b = e.target.closest("[data-m]"); if (!b) return;
  const again = selM === b.dataset.m; selM = b.dataset.m; render(); if (again) openMonth(selM);   // 2º toque no mesmo mês abre o detalhe
};

/* ===================== detalhe do mês (Planejar) ===================== */
let detM = null;
function openMonth(ym) { detM = ym; renderMonth(); openD("mdlg"); $("mdlg").scrollTop = 0; }
function renderMonth() {
  const ym = detM, now = NOW(), ap = allParts(), M = model(ap), s = stats(ym, ap), g = M.gOf(ym, s);
  const fut = ym > now, isNow = ym === now, saved = s.R - g;
  const estVar = Math.max(0, g - s.G);                  // dia a dia previsto além do já lançado
  const tag = fut ? "Previsão" : isNow ? "Em andamento" : "Realizado";
  const avgRef = M.noAvg ? 0 : M.avgG, diff = avgRef ? (g - avgRef) / avgRef * 100 : 0;
  const li = (a, b, c = "", cls = "") => `<div class="mli${cls ? " " + cls : ""}"><span><b>${a}</b>${c ? `<small>${c}</small>` : ""}</span><em>${b}</em></div>`;
  const sec = (t, sub, body) => body ? `<div class="msec"><p class="mh">${t}${sub ? `<span>${sub}</span>` : ""}</p><div class="mbox">${body}</div></div>` : "";
  const byAmt = (a, b) => b.v - a.v;
  // receitas
  const inc = incOf(ym).slice().sort((a, b) => b.amount - a.amount);
  const incH = inc.map(r => li(esc(r.desc || "Receita"), `<span class="pos">${brl(r.amount)}</span>`, r.rec ? "Receita fixa" : ddmm(r.date))).join("");
  // composição
  const comp = [["Contas fixas", s.fix, "--fix"], ["Parcelas", s.parc, "--parc"], ["Dia a dia", s.var, "--var"], ["Dia a dia previsto", estVar, "--var"]].filter(c => c[1] > 0);
  const cT = sum(comp, c => c[1]);
  const compH = cT ? `<div class="stack big">${comp.map(c => `<i style="flex:${c[1]};background:var(${c[2]})${c[0].includes("previsto") ? ";opacity:.35" : ""}"></i>`).join("")}</div>` +
    comp.map(c => li(`<i class="dot" style="background:var(${c[2]})${c[0].includes("previsto") ? ";opacity:.35" : ""}"></i>${c[0]}`, brl(c[1]), Math.round(c[1] / cT * 100) + "% dos gastos" + (s.R ? " · " + Math.round(c[1] / s.R * 100) + "% da receita" : ""))).join("") : "";
  // faturas por cartão
  const cards = S.cards.filter(c => !c.ben).map(c => ({ c, ps: s.ps.filter(p => p.card === c) })).filter(x => x.ps.length);
  const cardH = cards.map(({ c, ps }) => `<button class="mli link" data-mcard="${esc(c.id)}"><span><b>Fatura ${esc(c.name)}</b><small>vence ${ddmm(dueDate(c, addM(ym, 1)))} · ${ps.length} lançamento${ps.length > 1 ? "s" : ""}${isPaid(c, addM(ym, 1)) ? " · paga ✓" : ""}</small></span><em>${brl(sum(ps, p => p.v))} ›</em></button>`).join("") +
    (s.cash ? li("Pix, débito e dinheiro", brl(s.cash)) : "");
  // fixas, parcelas
  const fixH = s.ps.filter(p => p.kind === "fix").sort(byAmt).map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), esc(p.card ? "Cartão " + p.card.name : p.it.cat))).join("");
  const parcs = s.ps.filter(p => p.kind === "parc").sort(byAmt);
  const parcH = parcs.map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), `${p.i}ª de ${p.n}${p.i === p.n ? " · última" : " · termina em " + ymLabel(addM(ym, p.n - p.i))}`)).join("");
  // categorias e maiores gastos
  const cats = Object.entries(s.cats).sort((a, b) => b[1] - a[1]), catT = sum(cats, c => c[1]) || 1;
  const catH = cats.map(([c, v]) => catRow(c, v, catT)).join("");
  const top = s.ps.filter(p => p.kind === "var").sort(byAmt).slice(0, 5);
  const topH = top.map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), ddmm(p.date) + " · " + esc(p.it.cat) + (p.card ? " · " + esc(p.card.name) : ""))).join("");
  const pct = s.R ? Math.min(100, g / s.R * 100) : 100;
  $("mbody").innerHTML = `
    <div class="mnav"><button type="button" data-mstep="-1" aria-label="Mês anterior">‹</button><div><h3>${mLong(ym)} ${ym.slice(0, 4)}</h3><span class="mtag ${fut ? "f" : isNow ? "n" : "r"}">${tag}</span></div><button type="button" data-mstep="1" aria-label="Próximo mês">›</button></div>
    <div class="mhero">
      <small>${saved < 0 ? "Faltou" : fut || isNow ? "Sobra prevista" : "Sobrou"}</small>
      <b class="${saved < 0 ? "neg" : "pos"}">${brl(saved)}</b>
      <div class="mmeter"><i style="width:${pct}%" class="${saved < 0 ? "over" : ""}"></i></div>
      <div class="mrow"><span>Recebe <b class="pos">${brl(s.R)}</b></span><span>Gasta <b>${brl(g)}</b></span></div>
      ${s.R ? `<p>Os gastos ${fut || isNow ? "devem usar" : "usaram"} ${Math.round(g / s.R * 100)}% da receita.</p>` : ""}
      ${avgRef && Math.abs(diff) >= 3 && !S.skip.includes(ym) ? `<p>${diff > 0 ? "▲ " + Math.round(diff) + "% acima" : "▼ " + Math.round(-diff) + "% abaixo"} da sua média de ${brl(avgRef)} por mês.</p>` : ""}
      ${estVar > 0 ? `<p>Inclui ${brl(estVar)} de dia a dia previsto pela sua média${isNow ? " e pelo ritmo do mês" : ""}.</p>` : ""}
    </div>
    ${sec("Para onde vai o dinheiro", brl(g), compH)}
    ${sec("Receitas", brl(s.R), incH)}
    ${sec("Como você paga", "", cardH)}
    ${sec("Contas fixas", brl(s.fix), fixH)}
    ${sec("Parcelas", brl(s.parc), parcH)}
    ${sec("Por categoria", "", catH ? `<div class="mcats">${catH}</div>` : "")}
    ${sec("Maiores gastos do dia a dia", "", topH)}
    ${!s.G && !s.R ? `<p class="hint center">Nada lançado em ${mLong(ym).toLowerCase()}.</p>` : ""}
    ${ym <= now ? `<label class="switch atip"><input type="checkbox" data-atip="${ym}"${S.skip.includes(ym) ? " checked" : ""}><span></span><div><b>Mês atípico</b><small>${S.skip.includes(ym) ? "Não entra na média nem na previsão dos próximos meses" : "Marque se foi um mês fora do normal (festas, viagem, compras grandes)"}</small></div></label>` : ""}`;
}
$("mdlg").addEventListener("click", e => {
  const st = e.target.closest("[data-mstep]");
  if (st) { detM = addM(detM, +st.dataset.mstep); selM = detM; py = +detM.slice(0, 4); render(); renderMonth(); $("mdlg").scrollTop = 0; return; }
  const c = e.target.closest("[data-mcard]");
  if (c) { $("mdlg").close(); filter = "f:" + c.dataset.mcard; cur = detM; setView("list"); }
});
$("mdlg").onchange = e => {
  const t = e.target.closest("[data-atip]"); if (!t) return;
  const ym = t.dataset.atip; S.skip = S.skip.filter(x => x !== ym); if (t.checked) S.skip.push(ym);
  save(); renderMonth(); toast(ymLabel(ym) + (t.checked ? " fora da média" : " volta para a média"));
};
$("mlist").onclick = () => { $("mdlg").close(); filter = "all"; cur = detM; setView("list"); };
$("seeAll").onclick = () => { filter = "all"; setView("list"); };
$("cardsAdd").onclick = () => openCard();

/* toques nas telas (delegação) */
document.querySelector("main").addEventListener("click", e => {
  const t = e.target, q = s => t.closest(s);
  let b;
  if (q("#goToday")) { cur = NOW(); return render(); }
  if (q("#onbX")) { S.onbDone = true; return save(); }
  if (q("#bkNo")) { S.bkSnooze = Date.now(); return save(); }
  if (q("#bkGo")) return $("mExport").click();
  if ((b = q("[data-step]"))) { if (b.classList.contains("ok")) return; return b.dataset.step === "card" ? openCard() : openSheet(b.dataset.step); }
  if ((b = q("[data-new]"))) return openSheet(b.dataset.new);
  if ((b = q("[data-go]"))) { filter = b.dataset.go; return setView("list"); }
  if ((b = q("[data-pay]"))) return markPaid(b.dataset.pay, b.dataset.ym);
  if ((b = q("[data-card]"))) return openCardSheet(cardOf(b.dataset.card));
  if ((b = q("[data-editcard]"))) return openCard(cardOf(b.dataset.editcard));
  if ((b = q("[data-id]"))) return openSheet("g", S.items.find(x => x.id === b.dataset.id));
  if ((b = q("[data-inc]"))) return openSheet("r", S.incomes.find(x => x.id === b.dataset.inc));
  if ((b = q("[data-inv]"))) return openInv(S.invs.find(v => v.id === b.dataset.inv));
});
function markPaid(id, ym) {
  const c = cardOf(id); if (!c) return;
  (S.paid[c.id] ||= {})[ym] = true;
  undoFn = () => { delete S.paid[c.id][ym]; };
  save(); toast("Fatura de " + invLbl(ym) + " marcada como paga", true);
  if ($("kdlg").open) openCardSheet(c);
}

/* ---------- detalhe do cartão ---------- */
let kcard = null;
function openCardSheet(c) {
  if (!c) return;
  kcard = c;
  const ap = allParts(), today = todayStr(), i = S.cards.indexOf(c);
  let h = `<div class="kcard">${cardTile(c, i, ap, today).replace("<button", "<div").replace(/<\/button>$/, "</div>")}</div>`;
  if (c.ben) {
    h += `<p class="hint card">Compras com este cartão aparecem nos lançamentos, mas não contam nos seus gastos nem na sobra do mês.</p>`;
    $("klist").textContent = "Ver compras";
  } else {
    const o = openYM(c), prev = addM(o, -1), next = addM(o, 1), pv = invTotal(c, prev, ap), pd = dueDate(c, prev);
    if (pv > 0 && pd >= shiftDay(-20)) {
      const paid = isPaid(c, prev), n = daysTo(pd);
      h += `<div class="kinv${paid ? " paid" : ""}"><div><b>Fatura de ${invLbl(prev)} · fechada</b><small>${paid ? "Paga ✓" : n >= 0 ? "Vence " + ddmm(pd) + " · " + whenTxt(n) : "Venceu em " + ddmm(pd)}</small>${paid ? "" : `<button class="btn sm" data-kpay="${prev}">Marcar como paga</button>`}</div><strong>${brl(pv)}</strong></div>`;
    }
    h += `<div class="kinv"><div><b>Fatura de ${invLbl(o)} · aberta</b><small>Fecha ${ddmm(closeDate(c, o))} · vence ${ddmm(dueDate(c, o))}</small></div><strong>${brl(invTotal(c, o, ap))}</strong></div>`;
    const nv = invTotal(c, next, ap);
    if (nv > 0) h += `<div class="kinv"><div><b>Fatura de ${invLbl(next)} · próxima</b><small>Parcelas e contas fixas já lançadas</small></div><strong>${brl(nv)}</strong></div>`;
    if (c.limit > 0) { const u = cardUsed(c, ap, today); h += `<div class="kinv"><div><b>Limite</b><small>Usado ${brl(u)} de ${brl(c.limit)}</small></div><strong class="${c.limit - u < 0 ? "neg" : "pos"}">${brl(c.limit - u)}</strong></div>`; }
    const yms = [...new Set(ap.filter(p => p.card === c && !p.ben).map(p => p.ym))].filter(ym => ym >= addM(o, -12) && ym <= addM(o, 12)).sort().reverse();
    if (yms.length) h += `<p class="glbl" style="margin:16px 4px 6px">Faturas deste cartão</p><div class="group">` + yms.map(ym => {
      const v = invTotal(c, ym, ap), st = ym > o ? "futura" : ym === o ? "aberta" : isPaid(c, ym) ? "paga ✓" : dueDate(c, ym) >= todayStr() ? "fechada" : "já venceu";
      return `<button class="krow" data-kym="${ym}"><span><b>Fatura de ${invLbl(ym)}</b><small>vence ${ddmm(dueDate(c, ym))} · ${st}</small></span><strong>${brl(v)}</strong>${ico("i-chev")}</button>`;
    }).join("") + `</div>`;
    else h += `<p class="hint card">Nenhuma compra neste cartão ainda. Lance pelo + ou importe a fatura em Ajustes › Importar, no modo “Fatura do cartão”.</p>`;
    $("klist").textContent = "Ver compras da fatura aberta";
  }
  $("kbody").innerHTML = h; openD("kdlg");
}
$("kbody").onclick = e => {
  const y = e.target.closest("[data-kym]");
  if (y) { $("kdlg").close(); filter = "f:" + kcard.id; cur = invRef(y.dataset.kym); return setView("list"); }
  const b = e.target.closest("[data-kpay]"); if (b) markPaid(kcard.id, b.dataset.kpay);
};
$("kedit").onclick = () => { $("kdlg").close(); openCard(kcard); };
$("klist").onclick = () => { $("kdlg").close(); filter = kcard.ben ? "c:" + kcard.id : "f:" + kcard.id; if (!kcard.ben) cur = invRef(openYM(kcard)); setView("list"); };

/* ---------- cadastro de cartão ---------- */
let editCard = null;
function openCard(c) {
  editCard = c || null;
  $("ctitle").textContent = c ? "Editar cartão" : "Novo cartão";
  $("c-name").value = c?.name || ""; $("c-lim").value = c?.limit ? String(c.limit).replace(".", ",") : "";
  $("c-close").value = c?.close || ""; $("c-due").value = c?.due || "";
  $("c-ben").checked = !!c?.ben; benFields();
  $("cdel").hidden = !c; openD("cdlg");
}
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
  upsert(S.cards, c);
  $("cdlg").close(); save(); toast(editCard ? "Cartão atualizado" : "Cartão " + name + " adicionado");
  if ($("setdlg").open) openSettings();
};
function benFields() { $("cFields").hidden = $("c-ben").checked; }
$("c-ben").onchange = benFields;
$("cdel").onclick = async () => {
  if (!editCard) return;
  const n = S.items.filter(x => x.pay === editCard.id).length;
  $("cdlg").close();
  const ok = await ask("Excluir " + editCard.name + "?", n ? "Os " + n + " lançamentos desse cartão também serão excluídos." : "O cartão será removido.", "Excluir");
  if (!ok) return;
  S.items = S.items.filter(x => x.pay !== editCard.id);
  S.cards = S.cards.filter(x => x.id !== editCard.id);
  delete S.paid[editCard.id]; save(); toast("Cartão excluído");
  if ($("setdlg").open) openSettings();
};

/* ---------- ajustes ---------- */
function openSettings() {
  const now = NOW();
  $("setCards").innerHTML = S.cards.map(c => `<button class="row" data-editcard="${esc(c.id)}"><span class="mid"><b>${esc(c.name)}</b><small>${c.ben ? "Vale alimentação/refeição" : "Fecha dia " + c.close + " · vence dia " + c.due + (c.limit ? " · limite " + brl(c.limit) : "")}</small></span>${ico("i-chev")}</button>`).join("") +
    `<button class="row add" data-editcard="">${ico("i-plus")}<span>Adicionar cartão</span></button>`;
  const incs = S.incomes.filter(r => r.rec && (!r.to || r.to >= now)), fx = S.items.filter(x => x.rec && (!x.to || x.to >= now));
  $("setRec").innerHTML = incs.map(r => `<button class="row" data-inc="${esc(r.id)}"><span class="mid"><b>${esc(r.desc || "Receita")}</b><small>Receita · todo dia ${+r.date.slice(8, 10)}</small></span><strong class="pos">+${brl(r.amount)}</strong></button>`).join("") +
    fx.map(x => `<button class="row" data-id="${esc(x.id)}"><span class="mid"><b>${esc(x.desc || x.cat)}</b><small>Conta fixa · ${esc(cardOf(x.pay)?.name || CASH.find(c => c[0] === x.pay)?.[1] || "")}</small></span><strong>${brl(x.amount)}</strong></button>`).join("") +
    `<button class="row add" data-new="r">${ico("i-plus")}<span>Receita fixa</span></button><button class="row add" data-newfix>${ico("i-plus")}<span>Conta fixa</span></button>`;
  const d = S.lastBackup ? Math.floor((Date.now() - S.lastBackup) / 864e5) : null;
  $("bkInfo").textContent = d == null ? "nunca feito" : d === 0 ? "hoje" : "há " + d + (d > 1 ? " dias" : " dia");
  openD("setdlg");
}
$("setBtn").onclick = openSettings;
$("setdlg").addEventListener("click", e => {
  const t = e.target, q = s => t.closest(s); let b;
  if ((b = q("[data-editcard]"))) return openCard(cardOf(b.dataset.editcard));
  if ((b = q("[data-inc]"))) { $("setdlg").close(); return openSheet("r", S.incomes.find(x => x.id === b.dataset.inc)); }
  if ((b = q("[data-id]"))) { $("setdlg").close(); return openSheet("g", S.items.find(x => x.id === b.dataset.id)); }
  if (q("[data-new]")) { $("setdlg").close(); return openSheet("r"); }
  if (q("[data-newfix]")) { $("setdlg").close(); return openSheet("g", null, { rec: true }); }
});
$("mHelp").onclick = () => { $("setdlg").close(); openD("hdlg"); };

/* ---------- backup ---------- */
$("mExport").onclick = async () => {
  const name = "meus-gastos-backup-" + todayStr() + ".json";
  const blob = new Blob([JSON.stringify({ app: "meus-gastos", v: 2, exportado: new Date().toISOString(), dados: S }, null, 1)], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); S.lastBackup = Date.now(); save(); toast("Backup pronto"); if ($("setdlg").open) openSettings(); return; }
  } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  S.lastBackup = Date.now(); save();
  toast("Backup salvo em Arquivos › Downloads");
};
$("mRestore").onclick = () => $("restoreFile").click();
$("restoreFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), d = j.dados;
    if (j.app !== "meus-gastos" || !d || !Array.isArray(d.items) || !Array.isArray(d.cards)) throw 0;
    $("setdlg").close();
    if (!await ask("Restaurar backup?", "Isso substitui todos os dados atuais por " + d.items.length + " lançamentos e " + d.cards.length + " cartões do backup.", "Restaurar")) return;
    S = Object.assign(BLANK(), d, { firstUse: d.firstUse || Date.now() }); sanitize(); privUI(); save(); toast("Backup restaurado");
  } catch (err) { toast("Esse arquivo não é um backup válido"); }
};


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
    for (let i = 2; i <= 36; i++) { const ym = addM(now, i); if (!ap.some(q => mOf(q) === ym && q.kind === "parc")) { free = ym; break; } }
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
    desc = desc.replace(/\s+/g, " ").trim();
    if (!splitParc(desc)) {                                // parcela em coluna separada ("Parcela 3/10", "3/10", "3 de 10")
      const pc = c.find((x, k) => k !== iT && !parseDate(x) && /^(parcela|parc\.?|cuota)?\s*\d{1,2}\s*(\/|de)\s*\d{1,2}$/i.test(x.trim()));
      if (pc) desc += " " + pc.trim();
    }
    rows.push({ date, amount, desc });
  }
  return rows;
}
function fillInvSelect(isShortcut) {
  const c = cardOf($("i-card").value);
  $("i-fat").disabled = !c;
  if (!c) { $("i-fat").innerHTML = '<option value="">Pela data da compra</option>'; return; }
  const o = openYM(c);
  $("i-fat").innerHTML = '<option value="">Pela data da compra</option>' +
    [-3, -2, -1, 0, 1].map(k => { const ym = addM(o, k); return `<option value="${ym}">Fatura de ${invLbl(ym)} (vence ${ddmm(dueDate(c, ym))})</option>`; }).join("");
  $("i-fat").value = isShortcut ? "" : addM(o, -1);
}
/* ---------- modo da importação: fatura do cartão ou extrato da conta ---------- */
let impMode = "card";
const IHINT = {
  card: "Fatura do cartão em PDF, CSV ou OFX, ou o arquivo do Atalho do Apple Pay. Compras parceladas são reconhecidas.",
  conta: "Extrato da conta em PDF, CSV ou OFX. Entradas viram receitas e saídas viram gastos (Pix, débito, boletos). O pagamento da fatura do cartão e as aplicações e resgates ficam de fora, para nada contar duas vezes."
};
function setImpMode(m) {
  impMode = m;
  $("iseg").querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.m === m));
  $("ihint").textContent = IHINT[m];
  $("iCardWrap").hidden = m === "conta";
}
$("iseg").onclick = e => { const b = e.target.closest("[data-m]"); if (b) { setImpMode(b.dataset.m); if (imp.length) preview(); } };
function detectMode(text, name) {
  if (/<BANKACCTFROM>/i.test(text)) return "conta";
  if (/<CCACCTFROM>/i.test(text) || /\.txt$/i.test(name)) return "card";
  const t = text.slice(0, 20000).replace(/pag(amento|to)?\.?\s*(de\s*|da\s*)?fatura/gi, " pgfat "), cnt = re => (t.match(re) || []).length;
  const card = cnt(/fatura/gi) * 2 + cnt(/vencimento|limite (total|dispon)|pagamento m[ií]nimo|cart[aã]o de cr[eé]dito|anuidade/gi) * 2 +
    cnt(/parcela\s*\d|parc\.?\s*\d{1,2}\s*\/\s*\d{1,2}/gi) + (/^date,title,amount/i.test(t) ? 10 : 0);
  const conta = cnt(/extrato/gi) * 2 + cnt(/identificador|saldo do dia|saldo em conta|conta corrente|ag[eê]ncia|total de entradas|total de sa[ií]das|transfer[eê]ncia (recebida|enviada)|pix (recebido|enviado)|compra no d[eé]bito|saque|pgfat|rendimento/gi) * 2 +
    cnt(/\bpix\b|\bted\b|boleto|d[eé]bito autom/gi);
  return card > conta ? "card" : conta > card ? "conta" : null;
}
const guessCat = d =>
  /uber|\b99\b|posto|combust|estacion|ped[aá]gio|metr[oô]|[oô]nibus|bilhete/i.test(d) ? "Transporte" :
  /mercado|supermerc|atacad|carrefour|assa[ií]|p[aã]o de a|hortifr|a[cç]ougue/i.test(d) ? "Mercado" :
  /ifood|rest|lanch|padar|caf[eé]|burger|pizza|bar\b|rappi|delivery/i.test(d) ? "Alimentação" :
  /farm|drog|droga|hosp|cl[ií]nica|lab|m[eé]dic|odonto|dentist|unimed|amil/i.test(d) ? "Saúde" :
  /netflix|spotify|cinema|ingresso|prime|disney|hbo|max\b|globoplay|show/i.test(d) ? "Lazer" :
  /aluguel|condom[ií]nio|iptu/i.test(d) ? "Moradia" :
  /energia|enel|cemig|copel|light|sabesp|[aá]gua|g[aá]s|internet|vivo|claro|\btim\b|\boi\b|net\b|boleto|tarifa|iof|juros/i.test(d) ? "Contas" :
  /escola|faculdade|curso|udemy|alura|livr/i.test(d) ? "Educação" :
  /shopee|amazon|mercado ?livre|magalu|magazine|renner|riachuelo|c&a|zara|shein|americanas|decathlon/i.test(d) ? "Compras" : "Outros";

/* ---------- PDF: lido no próprio iPhone com pdf.js (nada é enviado) ---------- */
async function pdfLines(buf) {
  const pdfjs = await import("./lib/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("lib/pdf.worker.min.mjs", location.href).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find(r => Math.abs(r.y - y) < 3);
      if (!r) rows.push(r = { y, its: [] });
      r.its.push({ x, s: it.str, w: it.width || 0 });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.its.sort((a, b) => a.x - b.x);
      let line = "", end = null;
      for (const i of r.its) { line += end == null ? "" : i.x - end > 6 ? "\t" : i.x - end > .8 ? " " : ""; line += i.s; end = i.x + i.w; }
      out.push(line.trim());
    }
  }
  return out;
}
const MON = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
function lineDate(s) {                                  // data no começo da linha: 15/11, 15/11/2026, 15 NOV, 15 de nov. de 2026
  let m, d, mo, y;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}|\d{2}))?(?!\d)/))) { d = +m[1]; mo = +m[2]; y = m[3]; }
  else if ((m = s.match(/^(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s*(?:de\s+)?(\d{4}))?(?![a-z])/i))) { d = +m[1]; mo = MON[m[2].toLowerCase()]; y = m[3]; }
  else return null;
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null;
  if (y) y = y.length === 2 ? "20" + y : y;
  else { const t = new Date(); y = t.getFullYear(); if (new Date(y, mo - 1, d) - t > 45 * 864e5) y--; }
  return { date: y + "-" + pad(mo) + "-" + pad(d), rest: s.slice(m[0].length) };
}
const MONEY = /(^|\s)([-−+]?\s?(?:R\$\s?)?[-−]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(\s?[DC](?![a-z])|\s?-)?(?=\s|$)/gi;
function parsePdf(lines) {
  const rows = [], hasSaldo = lines.some(l => /saldo/i.test(l));
  let lastDate = "", sec = 0;
  for (const raw of lines) {
    let s = raw;
    const dt = lineDate(s); if (dt) { lastDate = dt.date; s = dt.rest; }
    s = s.replace(/\t/g, "  ").trim();
    if (/total de entradas|^entradas\b|^cr[eé]ditos?\b/i.test(s)) { sec = 1; continue; }
    if (/total de sa[ií]das|^sa[ií]das\b|^d[eé]bitos?\b/i.test(s)) { sec = -1; continue; }
    if (/\bsaldo\b|^total\b|\bsubtotal\b|limite dispon|pagamento m[ií]nimo|^vencimento|fatura anterior|^data\b/i.test(s)) continue;
    const ms = [...s.matchAll(MONEY)];
    if (!ms.length || !lastDate) continue;
    const m = ms.length >= 2 && hasSaldo ? ms[ms.length - 2] : ms[ms.length - 1];
    const desc = s.slice(0, m.index).replace(/R\$\s*$/, "").replace(/\s+/g, " ").replace(/[\s\-–]+$/, "").trim();
    if (desc.length < 2 || /^[\d\s.,\/-]+$/.test(desc)) continue;
    const tok = m[2], suf = (m[3] || "").trim().toUpperCase();
    const v = Math.abs(parseAmt(tok.replace(/[−+\-]/g, "")));
    if (!(v > 0)) continue;
    const sg = /[-−]/.test(tok) || suf === "D" || suf === "-" ? -1 : /\+/.test(tok) || suf === "C" ? 1 : sec;
    rows.push({ date: lastDate, amount: sg ? sg * v : v, desc, unk: !sg });
  }
  return rows;
}

/* ---------- extrato da conta: entradas → receitas, saídas → gastos ---------- */
const IN_RE = /recebid|recebiment|cr[eé]dito|sal[aá]rio|dep[oó]sito|estorno|reembolso|devolu|rendiment|proventos|pix recebido|ted recebida|doc recebido/i;
const IGN_FAT = /pagamento (de |da )?fatura|pgto\.? (de )?fatura|fatura (do )?cart|pagto cart|pag(amento)? cart[aã]o|pagamento nubank|nu pagamentos.*fatura/i;
const IGN_INV = /aplica[cç][aã]o|resgate|\brdb\b|\bcdb\b|\blci\b|\blca\b|poupan[cç]a|tesouro|investiment|caixinha|porquinho|guardad|cofrinho|entre contas|mesma titularidade|transf.*pr[oó]pria/i;
function cleanDesc(t) {                                // "Compra no débito - PADARIA CENTRAL" → "Padaria Central"
  let d = t.replace(/^(transfer[eê]ncia (recebida|enviada)( pelo pix)?|pix (recebido|enviado)|ted (recebida|enviada)|doc (recebido|enviado)|compra (no|com cart[aã]o de) d[eé]bito( via \w+)?|pagamento de boleto( efetuado)?|pag(to)?\.? boleto|d[eé]bito autom[aá]tico|pagamento|pix|ted)\b[\s:\-–]*/i, "").trim();
  if (d.length < 2) d = t;
  if (d === d.toUpperCase() && /[A-Z]/.test(d)) d = d.toLowerCase().replace(/(^|[\s\-\/*])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());
  return d;
}
function logRow(r, st, cls, v) { (imp.log ||= []).push({ date: r.date, desc: r.desc, v: v ?? Math.abs(r.amount), st, cls }); }
function renderLog() {
  const L = imp.log || [];
  $("idet").hidden = !L.length; $("idet").open = false;
  $("isum").textContent = "Ver como cada uma das " + L.length + " linhas foi lida";
  $("ilines").innerHTML = L.map(l => `<div class="il ${l.cls}"><span>${l.date ? ddmm(l.date) : "--"}</span><b>${esc(l.desc || "(sem descrição)")}</b><em>${brl(l.v || 0)}</em><small>${esc(l.st)}</small></div>`).join("");
}
function previewConta(valid) {
  const box = $("iprev"); imp.log = [];
  const key = (d, v, t) => [d, v.toFixed(2), (t || "").toLowerCase()].join("|");
  const haveI = new Map(), haveG = new Map();
  for (const r of S.incomes) if (!r.rec) { const k = key(r.date, r.amount, r.desc); haveI.set(k, (haveI.get(k) || 0) + 1); }
  for (const x of S.items) if (!cardOf(x.pay)) { const k = key(x.date, x.amount, x.desc); haveG.set(k, (haveG.get(k) || 0) + 1); }
  const usedRec = new Set(), ok = [];
  let nFat = 0, nInv = 0, nRec = 0, dup = 0, tIn = 0, tOut = 0, nIn = 0, nOut = 0;
  const near = (a, b) => Math.abs(a - b) <= Math.max(1, b * .03);
  for (const r of valid) {
    const amt = r.unk ? (IN_RE.test(r.desc) ? 1 : -1) * Math.abs(r.amount) : r.amount, v = Math.abs(amt), ym = r.date.slice(0, 7), cd = cleanDesc(r.desc);
    if (IGN_FAT.test(r.desc)) { nFat++; logRow(r, "Pagamento da fatura: ignorado (as compras do cartão já contam)", "skip"); continue; }
    if (IGN_INV.test(r.desc)) { nInv++; logRow(r, "Aplicação/resgate: ignorado", "skip"); continue; }
    if (amt > 0) {
      const fx = incOf(ym).find(x => x.rec && near(v, x.amount) && !usedRec.has(x.id + ym));
      if (fx) { usedRec.add(fx.id + ym); nRec++; logRow(r, "Já é a receita fixa “" + (fx.desc || "Receita") + "”", "dup"); continue; }
      const k = key(r.date, v, cd);
      if (haveI.get(k) > 0) { haveI.set(k, haveI.get(k) - 1); dup++; logRow(r, "Já existia", "dup"); continue; }
      ok.push({ kind: "inc", date: r.date, amount: v, desc: cd }); nIn++; tIn += v; logRow(r, "Receita", "in");
    } else {
      const fx = S.items.find(x => x.rec && !cardOf(x.pay) && x.date.slice(0, 7) <= ym && (!x.to || x.to >= ym) && near(v, x.amount) && !usedRec.has(x.id + ym));
      if (fx) { usedRec.add(fx.id + ym); nRec++; logRow(r, "Já é a conta fixa “" + (fx.desc || fx.cat) + "”", "dup"); continue; }
      const k = key(r.date, v, cd);
      if (haveG.get(k) > 0) { haveG.set(k, haveG.get(k) - 1); dup++; logRow(r, "Já existia", "dup"); continue; }
      const pay = /\bpix\b/i.test(r.desc) ? "pix" : /saque/i.test(r.desc) ? "dinheiro" : "debito";
      ok.push({ date: r.date, amount: v, desc: cd, pay, cat: guessCat(r.desc) }); nOut++; tOut += v; logRow(r, "Gasto · " + (CASH.find(c => c[0] === pay)?.[1] || "") + " · " + guessCat(r.desc), "ok");
    }
  }
  imp.ok = ok;
  const parts = [], np = valid.filter(r => splitParc(r.desc)).length;
  if (np) parts.push("⚠️ " + np + " linha(s) com parcelas (ex.: 3/10). Se este arquivo for a fatura do cartão, toque em “Fatura do cartão” acima para as parcelas entrarem certas");
  parts.push(nIn + (nIn === 1 ? " entrada" : " entradas") + " (" + brl(tIn) + ") viram receitas");
  parts.push(nOut + (nOut === 1 ? " saída" : " saídas") + " (" + brl(tOut) + ") viram gastos");
  if (nFat) parts.push(nFat + " pagamento(s) de fatura ignorado(s): as compras do cartão já contam");
  if (nInv) parts.push(nInv + " aplicação(ões)/resgate(s) ignorado(s)");
  if (nRec) parts.push(nRec + " já cadastrado(s) como receita ou conta fixa");
  if (dup) parts.push(dup + " já existiam");
  if (imp.length - valid.length) parts.push((imp.length - valid.length) + " linhas não reconhecidas");
  box.textContent = parts.map(t => /^⚠️/.test(t) ? t : "• " + t).join("\n"); renderLog();
  $("ibtn").disabled = !ok.length;
}

/* "Loja - Parcela 3/10", "LOJA PARC 03/10", "Loja (3/10)", "Loja 3 de 10" → parcela 3 de 10 */
function splitParc(desc) {
  const m = desc.match(/\s*[-–—(]*\s*(parcela|parc\.?|pc|cuota)?\s*(\d{1,2})\s*(\/|\bde\b)\s*(\d{1,2})\s*\)?\s*$/i);
  if (!m || m.index === 0) return null;
  const i = +m[2], n = +m[4];
  if (!(n >= 2 && n <= 48 && i >= 1 && i <= n)) return null;
  return { i, n, base: desc.slice(0, m.index).replace(/[\s\-–—]+$/, "").trim() };
}
const parcKey = (pay, base, n, each, start) => [pay, nk(base), n, each.toFixed(2), start].join("|");
function preview() {
  const box = $("iprev"), card = $("i-card").value, inv = $("i-fat").value;
  const valid = imp.filter(r => r.date && isFinite(r.amount) && r.amount !== 0);
  if (impMode === "conta") return previewConta(valid);
  const PAG = /^pagamento|pagamento (recebido|efetuado|de fatura)|^pgto|estorno|cr[eé]dito de/i;
  imp.log = [];
  const buys = valid.filter(r => !PAG.test(r.desc) || (logRow(r, "Pagamento/estorno: ignorado", "skip"), false));
  const neg = buys.filter(r => r.amount < 0).length, pos = buys.length - neg;
  const sign = imp.pdf ? 1 : neg > pos || (neg === pos && imp.ofx) ? -1 : 1;
  const have = new Map();                       // quantas vezes cada lançamento já existe
  for (const x of S.items) { const k = [x.pay, x.date, x.amount.toFixed(2), (x.desc || "").toLowerCase()].join("|"); have.set(k, (have.get(k) || 0) + 1); }
  let skipPay = valid.length - buys.length, dup = 0, nBen = 0;
  const match = n => { n = nk(n); return n ? S.cards.find(c => { const m = nk(c.name); return m && (n.includes(m) || m.includes(n)); }) : null; };
  const parcHave = new Set(S.items.filter(x => x.n > 1 && !x.rec && cardOf(x.pay)).map(x =>
    parcKey(x.pay, x.desc || "", x.n, Math.round(x.amount * 100 / x.n) / 100, x.inv || dueYM(cardOf(x.pay), x.date))));
  const ok = [], used = new Set();
  let nParc = 0, nFix = 0;
  for (const r of buys) {
    if (Math.sign(r.amount) !== sign) { skipPay++; logRow(r, "Crédito/estorno: ignorado", "skip"); continue; }
    const amt = Math.abs(r.amount);
    const pay = r.cardName && match(r.cardName)?.id || card;      // o Atalho diz qual cartão foi usado
    const c = cardOf(pay), pc = c && !c.ben ? splitParc(r.desc) : null;
    if (pc) {                                                       // compra parcelada: lança a compra inteira, uma vez só
      const lineInv = inv && pay === card ? inv : dueYM(c, r.date), start = addM(lineInv, -(pc.i - 1));
      const k = parcKey(pay, pc.base, pc.n, amt, start);
      // lançamentos antigos desta mesma compra, importados como avulsos ("Loja - Parcela 2/10")
      const old = S.items.filter(x => !used.has(x.id) && x.pay === pay && (!x.n || x.n === 1) && !x.rec && Math.abs(x.amount - amt) < .005 &&
        (o => o && o.n === pc.n && nk(o.base) === nk(pc.base))(splitParc(x.desc || "")));
      old.forEach(x => used.add(x.id)); nFix += old.length;
      if (parcHave.has(k)) { if (old.length) ok.push({ remove: old.map(x => x.id) }); else dup++; logRow(r, "Parcela " + pc.i + "/" + pc.n + ": compra já cadastrada" + (old.length ? " (parcelas soltas serão corrigidas)" : ""), "dup", amt); continue; }
      parcHave.add(k); nParc++;
      ok.push({ date: r.date, amount: Math.round(amt * pc.n * 100) / 100, desc: pc.base, pay, n: pc.n, inv: start, cat: old[0]?.cat, remove: old.map(x => x.id), each: amt, i: pc.i });
      logRow(r, "Parcela " + pc.i + "/" + pc.n + " → compra de " + pc.n + "x de " + brl(amt) + " (faltam " + (pc.n - pc.i) + ")", "parc", amt);
      continue;
    }
    const k = [pay, r.date, amt.toFixed(2), r.desc.toLowerCase()].join("|");
    if (have.get(k) > 0) { have.set(k, have.get(k) - 1); dup++; logRow(r, "Já existia", "dup", amt); continue; }
    if (cardOf(pay)?.ben) nBen++;
    ok.push({ date: r.date, amount: amt, desc: r.desc, pay }); logRow(r, cardOf(pay)?.ben ? "Benefício (não conta)" : "Compra à vista", cardOf(pay)?.ben ? "skip" : "ok", amt);
  }
  imp.ok = ok;
  const add = ok.filter(r => r.date), tot = add.filter(r => !cardOf(r.pay)?.ben).reduce((s, r) => s + (r.each || r.amount), 0);
  box.textContent = (imp.det && $("i-fat").value ? "✓ " + imp.det + "\n" : "") + (imp.length ? (add.length + " lançamentos nesta fatura: " + brl(tot) +
    (nParc ? " · " + nParc + " compras parceladas: as próximas parcelas já entram nas faturas seguintes" : "") +
    (nFix ? " · " + nFix + " parcelas importadas antes serão corrigidas" : "") +
    (nBen ? " · " + nBen + " do benefício (não contam)" : "") + (skipPay ? " · " + skipPay + " pagamentos/estornos ignorados" : "") + (dup ? " · " + dup + " já existiam" : "") +
    (imp.length - valid.length ? " · " + (imp.length - valid.length) + " linhas não reconhecidas" : "")) : "").split(" · ").map(t => "• " + t).join("\n");
  $("ibtn").disabled = !ok.length; renderLog();
}
const nk = t => norm(t).replace(/[^a-z0-9]/g, "");
$("mImport").onclick = () => {
  $("setdlg").close(); imp = []; $("i-file").value = ""; $("iprev").textContent = ""; $("idet").hidden = true; $("ibtn").disabled = true; setImpMode("card");
  $("i-card").innerHTML = S.cards.filter(c => !c.ben).map(c => `<option value="${esc(c.id)}">Cartão ${esc(c.name)}</option>`).join("") + CASH.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  fillInvSelect(false); openD("idlg");
};
$("i-file").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  imp = []; $("ibtn").disabled = true; $("iprev").textContent = "Lendo o arquivo…"; $("idet").hidden = true;
  let mode = null;
  try {
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
      const lines = await pdfLines(await f.arrayBuffer());
      imp = parsePdf(lines); imp.pdf = true; mode = detectMode(lines.join("\n"), f.name);
    } else {
      let text = await f.text();
      if (text.includes("\uFFFD")) { try { text = new TextDecoder("windows-1252").decode(await f.arrayBuffer()); } catch (er) {} }
      imp = parseFile(text); mode = detectMode(text, f.name);
    }
  } catch (er) {
    console.error(er); imp = [];
    $("iprev").textContent = er?.name === "PasswordException" ? "Esse PDF está protegido por senha. No app do banco, exporte o extrato ou a fatura em CSV ou OFX, ou gere o PDF sem senha."
      : "Não consegui ler esse arquivo. Tente o CSV ou OFX exportado pelo app do banco.";
    return;
  }
  if (!mode) { const v = imp.filter(r => r.date && r.amount && !r.unk), n = v.filter(r => r.amount < 0).length; mode = n >= 2 && v.length - n >= 2 && Math.min(n, v.length - n) / v.length > .2 ? "conta" : impMode; }
  setImpMode(mode);
  fillInvSelect(/\.txt$/i.test(f.name)); guessInv(f.name); preview();
  if (!imp.length) $("iprev").textContent = "Não encontrei lançamentos nesse arquivo." + (/\.pdf$/i.test(f.name) ? " Se o PDF for uma imagem escaneada, use o CSV ou OFX do banco." : "");
};
/* descobre a fatura do arquivo: pela data de vencimento no nome (Nubank_2027-01-08.csv) ou pela compra mais recente */
function guessInv(name) {
  imp.det = null;
  const c = cardOf($("i-card").value), sel = $("i-fat");
  if (!c || c.ben || impMode !== "card" || /\.txt$/i.test(name || "")) return;
  const has = ym => [...sel.options].some(o => o.value === ym);
  let ym = null, how = "";
  const m = (name || "").match(/(20\d\d)-(\d\d)-(\d\d)/);
  if (m && Math.abs(+m[3] - c.due) <= 3 && has(m[1] + "-" + m[2])) { ym = m[1] + "-" + m[2]; how = "pela data de vencimento no nome do arquivo"; }
  if (!ym) {
    const ds = imp.filter(r => r.date && isFinite(r.amount) && r.amount && !splitParc(r.desc || "")).map(r => r.date).sort();
    const last = ds[ds.length - 1];
    if (last && has(dueYM(c, last))) { ym = dueYM(c, last); how = "pela data da compra mais recente (" + ddmm(last) + ")"; }
  }
  if (ym) { sel.value = ym; imp.det = "Reconheci a fatura de " + invLbl(ym) + " (vence " + ddmm(dueDate(c, ym)) + "), " + how + ". Se o vencimento não for o da sua fatura, troque no campo acima."; }
}
$("i-card").onchange = () => { fillInvSelect(false); guessInv($("i-file").files[0]?.name); preview(); };
$("i-fat").onchange = () => { imp.det = null; if (imp.length) preview(); };
$("iform").onsubmit = e => {
  e.preventDefault();
  const card = $("i-card").value, inv = $("i-fat").value, c = cardOf(card);
  const guess = guessCat;
  if (impMode === "conta") {
    const bI = S.items.slice(), bR = S.incomes.slice(), rows = imp.ok || [], now = Date.now();
    for (const r of rows) {
      if (r.kind === "inc") S.incomes.push({ id: uid(), amount: r.amount, desc: r.desc, date: r.date, rec: false, ts: now, imp: now });
      else S.items.push({ id: uid(), amount: r.amount, cat: r.cat || guess(r.desc), desc: r.desc, date: r.date, pay: r.pay, n: 1, ts: now, imp: now });
    }
    const last = rows.map(r => r.date).sort().pop(); if (last) cur = last.slice(0, 7);
    undoFn = () => { S.items = bI; S.incomes = bR; };
    const ni = rows.filter(r => r.kind === "inc").length;
    $("idlg").close(); save(); toast(ni + " receitas e " + (rows.length - ni) + " gastos importados", true);
    return;
  }
  const now = Date.now(), before = S.items.slice(), rows = imp.ok || [];
  const drop = new Set(rows.flatMap(r => r.remove || []));
  S.items = S.items.filter(x => !drop.has(x.id));
  for (const r of rows) {
    if (!r.date) continue;
    const it = { id: uid(), amount: r.amount, cat: r.cat || guess(r.desc), desc: r.desc, date: r.date, pay: r.pay, n: r.n || 1, ts: now, imp: now };
    if (r.n > 1) it.inv = r.inv;
    else if (c && inv && r.pay === card) it.inv = inv;
    S.items.push(it);
  }
  const n = rows.filter(r => r.date).length, np = rows.filter(r => r.n > 1).length;
  const prevCur = cur, prevFilter = filter;
  if (c && !c.ben) { const last = rows.map(r => r.date).filter(Boolean).sort().pop(); cur = inv ? invRef(inv) : last ? invRef(dueYM(c, last)) : cur; }
  if (np) { filter = "parc"; setView("list"); }
  undoFn = () => { S.items = before; cur = prevCur; filter = prevFilter; };
  $("idlg").close(); save();
  toast(n + " lançamentos importados" + (np ? ", " + np + " parcelados" : "") + (drop.size ? " · " + drop.size + " corrigidos" : ""), true);
};

/* ===================== importações feitas (para excluir de uma vez) ===================== */
function impGroups() {
  const all = [...S.items.map(x => ({ x, inc: false })), ...S.incomes.map(x => ({ x, inc: true }))];
  const m = new Map();
  for (const e of all) { const k = e.x.imp || e.x.ts; if (!k) continue; (m.get(k) || m.set(k, []).get(k)).push(e); }
  // lançamentos antigos sem a marca: só conta como importação se vieram juntos (2 ou mais no mesmo instante)
  return [...m.entries()].filter(([k, es]) => es.some(e => e.x.imp) || es.length >= 2 && !es.some(e => e.x.rec)).sort((a, b) => b[0] - a[0]).map(([k, es]) => {
    const g = es.filter(e => !e.inc), r = es.filter(e => e.inc), ds = es.map(e => e.x.date).filter(Boolean).sort();
    const where = [...new Set(g.map(e => cardOf(e.x.pay)?.name || "Conta"))].join(", ");
    return { k, n: es.length, g: g.length, r: r.length, out: sum(g, e => e.x.amount), inc: sum(r, e => e.x.amount), where, d1: ds[0], d2: ds[ds.length - 1] };
  });
}
let impArm = null;
function renderImps() {
  const G = impGroups();
  $("impList").innerHTML = G.length ? G.map(gp => `<div class="row improw"><span class="mid"><b>${esc(gp.where || "Extrato")} · ${gp.n} lançamento${gp.n > 1 ? "s" : ""}</b><small>Importado em ${new Date(+gp.k).toLocaleDateString("pt-BR")} · compras de ${gp.d1 ? ddmm(gp.d1) : "?"} a ${gp.d2 ? ddmm(gp.d2) : "?"}${gp.g ? " · " + brl(gp.out) + " em gastos" : ""}${gp.r ? " · " + brl(gp.inc) + " em receitas" : ""}</small></span><button type="button" class="btn sm ${impArm === String(gp.k) ? "danger" : ""}" data-delimp="${gp.k}">${impArm === String(gp.k) ? "Confirmar" : "Excluir"}</button></div>`).join("")
    : `<p class="hint center">Nenhuma importação encontrada.</p>`;
}
/* apaga todos os lançamentos avulsos (gastos e receitas); mantém cartões, contas e receitas fixas e investimentos */
let wipeArm = false, wipeT = 0;
function wipeLbl() {
  const n = S.items.filter(x => !x.rec).length + S.incomes.filter(x => !x.rec).length;
  $("mWipe").querySelector("span").textContent = wipeArm ? "Toque de novo para apagar " + n + " lançamento" + (n === 1 ? "" : "s") : "Apagar todos os lançamentos";
  $("mWipe").classList.toggle("armed", wipeArm);
}
$("mWipe").onclick = () => {
  if (!wipeArm) { wipeArm = true; wipeLbl(); clearTimeout(wipeT); wipeT = setTimeout(() => { wipeArm = false; wipeLbl(); }, 5000); return; }
  clearTimeout(wipeT); wipeArm = false;
  const bI = S.items.slice(), bR = S.incomes.slice();
  const n = S.items.filter(x => !x.rec).length + S.incomes.filter(x => !x.rec).length;
  S.items = S.items.filter(x => x.rec); S.incomes = S.incomes.filter(x => x.rec);
  undoFn = () => { S.items = bI; S.incomes = bR; };
  save(); wipeLbl(); toast(n + " lançamentos apagados", true);
};
$("mImps").onclick = () => { impArm = null; renderImps(); openD("impdlg"); };
$("impList").onclick = e => {
  const b = e.target.closest("[data-delimp]"); if (!b) return;
  const k = b.dataset.delimp;
  if (impArm !== k) { impArm = k; return renderImps(); }   // primeiro toque pede confirmação
  const bI = S.items.slice(), bR = S.incomes.slice(), hit = x => String(x.imp || x.ts) === k;
  const n = S.items.filter(hit).length + S.incomes.filter(hit).length;
  S.items = S.items.filter(x => !hit(x)); S.incomes = S.incomes.filter(x => !hit(x));
  impArm = null; undoFn = () => { S.items = bI; S.incomes = bR; };
  save(); renderImps(); toast(n + " lançamento" + (n > 1 ? "s" : "") + " da importação excluído" + (n > 1 ? "s" : ""), true);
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
  $("iHero").innerHTML = vs.length
    ? `<p class="hl">Você tem investido</p><p class="big">${brl(bal)}</p>
       <p>Em 12 meses: <b>${brl(fin)}</b></p><p class="soft">Rende hoje cerca de ${brl(nowM)} por mês · ${pct(wavg)} ao ano em média</p>`
    : `<p class="hl">Investimentos</p><p class="big">${brl(0)}</p><p class="soft">Cadastre onde seu dinheiro está aplicado para ver quanto ele vai render no ano.</p><button class="btn brand" id="invFirst">Adicionar investimento</button>`;
  const k = (l, v, sub) => `<div><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  $("ikpis").hidden = !vs.length;
  $("ikpis").innerHTML = k("Rendimento em 12 meses", brl(gain), "≈ " + brl(net) + " líquido de IR") + k("Aportes por mês", brl(mon), brl(mon * 12) + " no ano");
  $("invs").innerHTML = P.length ? P.map(({ v, p }) => `<button class="row" data-inv="${esc(v.id)}"><span class="ci iv">${ico("i-inv")}</span><span class="mid"><b>${esc(v.name)}</b><small>${esc(rateLabel(v))}${v.free ? " · isento" : ""}</small></span><strong>${brl(v.bal)}<small class="pos">+${brl(p.gain)} em 12m</small></strong></button>`).join("")
    : empty("Nenhum investimento", "CDB, Tesouro, poupança, ações…", '<br><button class="btn pri" id="invFirst2">Adicionar</button>');
  if (P.length) {
    const rows = Array.from({ length: 12 }, (_, i) => {
      const tot = sum(P, x => x.p.path[i].b), base = bal + sum(P, x => x.p.path[i].ap);
      return { ym: addM(NOW(), i + 1), tot, base, g: Math.max(0, tot - base) };
    });
    const mx = rows[11].tot || 1, last = rows[11];
    $("ichart").innerHTML = `<div class="vbars">${rows.map((r, i) => `<div class="vb st${i === 11 ? " sel" : ""}"><span class="bars"><i class="gn" style="height:${r.g / mx * 100}%"></i><i class="bs" style="height:${r.base / mx * 100}%"></i></span><small>${MESES[+r.ym.slice(5, 7) - 1]}</small></div>`).join("")}</div>
      <div class="vdet"><p>${ymLabel(last.ym)}</p><div><small>Total</small><b>${brl(last.tot)}</b></div><div><small>Você aplicou</small><b>${brl(last.base)}</b></div><div><small>Rendeu</small><b class="pos">${brl(last.g)}</b></div></div>`;
  } else $("ichart").innerHTML = empty("Sem projeção ainda", "O gráfico aparece quando você cadastrar um investimento.");
  const sobra = M.cur.R ? M.cur.R - M.curProj : 0, cdi = S.rates.cdi, mm = Math.pow(1 + cdi / 100, 1 / 12) - 1;
  const fv = (pm, n) => pm * ((Math.pow(1 + mm, n) - 1) / mm);
  if (sobra > 0) {
    const y1 = fv(sobra, 12), y5 = fv(sobra, 60);
    $("isim").innerHTML = `<div class="tip good"><div><b>Investindo a sobra prevista de ${brl(sobra)} por mês</b><p>A 100% do CDI (${pct(cdi)} ao ano), em 12 meses você teria ${brl(y1)}, sendo ${brl(y1 - sobra * 12)} de rendimento. Em 5 anos, ${brl(y5)}, sendo ${brl(y5 - sobra * 60)} de rendimento. Valores brutos, mantendo a taxa atual.</p></div></div>`;
  } else $("isim").innerHTML = `<div class="tip info"><div><b>Cadastre receitas e gastos</b><p>Com a sobra prevista do mês, o app simula quanto ela renderia se fosse investida.</p></div></div>`;
  if (document.activeElement !== $("t-cdi")) $("t-cdi").value = String(S.rates.cdi).replace(".", ",");
  if (document.activeElement !== $("t-ipca")) $("t-ipca").value = String(S.rates.ipca).replace(".", ",");
}
$("vInv").addEventListener("click", e => { if (e.target.closest("#invFirst,#invFirst2")) openInv(); });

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
  $("vdel").hidden = !v; invFields(); openD("vdlg");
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

/* ===================== privacidade ===================== */
function privUI() {
  $("privBtn").setAttribute("aria-pressed", !!S.priv);
  $("privBtn").setAttribute("aria-label", S.priv ? "Mostrar valores" : "Ocultar valores");
  $("privBtn").querySelector("use").setAttribute("href", S.priv ? "#i-eyeoff" : "#i-eye");
}
$("privBtn").onclick = () => { S.priv = !S.priv; privUI(); save(); };
privUI();

/* ===================== início ===================== */
render();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
}