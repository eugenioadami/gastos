"use strict";
{
/* ===================== versão ===================== */
// Se a página (index.html) e este código forem de versões diferentes (cache do iPhone),
// recarrega buscando tudo de novo em vez de quebrar.
const VERSION = "32";
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
const pageV = document.querySelector('meta[name="app-version"]')?.content;
if (pageV !== VERSION) {
  const n = +(sessionStorage.getItem("mg-reload") || 0);
  if (n < 2) {
    sessionStorage.setItem("mg-reload", n + 1);
    location.replace(location.pathname + "?r=" + Date.now());   // endereço novo; o sw.js busca primeiro na rede e guarda a cópia offline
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
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = n => S.priv ? "R$ •••••" : BRL.format(Math.round(n * 100) / 100 || 0);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const DIM = {}, dim = ym => DIM[ym] ||= new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const mdiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));   // meses de a até b
const addM = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return Math.floor(t / 12) + "-" + pad(t % 12 + 1); };
const ymLabel = ym => MESES[+ym.slice(5, 7) - 1] + "/" + ym.slice(0, 4);
const ddmm = s => s.slice(8, 10) + "/" + s.slice(5, 7);
function parseAmt(s) {                                 // aceita R$, sinal − (Unicode), "50,00-", "50,00 D", (50,00) e 1,234.56
  s = String(s ?? "").trim().replace(/[−–]/g, "-").replace(/[R$\s]/g, "");
  if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
  const suf = s.match(/^[+-]?([\d.,]+)([-DC])$/i);
  if (suf) s = (suf[2].toUpperCase() === "C" ? "" : "-") + suf[1];
  if (s.includes(",") && s.lastIndexOf(".") > s.lastIndexOf(",")) s = s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");   // "6.500" = seis mil e quinhentos
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
const isNum = x => /^\(?[-+−]?\s*(R\$)?\s*[-−]?\d[\d.,]*\)?\s*[-DC]?$/i.test(String(x).trim());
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
let saveFail = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFail = false; } catch (e) { saveFail = true; }
  render();
  if ($("bdlg").open) renderBreak();
  if (saveFail) toast("");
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
    if (x.pv) { const p = {}; for (const [i, v] of Object.entries(x.pv)) if (+i >= 1 && isFinite(+v)) p[+i] = +v; x.pv = p; }
    if (x.ov) { const o = {}; for (const [ym, e] of Object.entries(x.ov)) if (/^\d{4}-\d{2}$/.test(ym) && e && e.l) { const l = {}; for (const [k, v] of Object.entries(e.l)) if (isFinite(+v)) l[k] = +v; o[ym] = { imp: +e.imp || 0, l }; } x.ov = o; }
    return x;
  });
  S.apSeen = (Array.isArray(S.apSeen) ? S.apSeen : []).filter(k => typeof k === "string");
  if (!S.apMap || typeof S.apMap !== "object" || Array.isArray(S.apMap)) S.apMap = {};
  S.noK = (Array.isArray(S.noK) ? S.noK : []).filter(k => typeof k === "string");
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
/* conta ou receita fixa: se o banco já informou o valor daquele mês, vale o do banco */
const recVal = (x, ym) => x.rec && x.ov?.[ym] ? Math.round(Object.values(x.ov[ym].l).reduce((s, v) => s + v, 0) * 100) / 100 : x.amount;
function one(it, date, kind) {
  const c = cardOf(it.pay);
  if (!c || c.ben) return [{ ym: date.slice(0, 7), sm: date.slice(0, 7), v: recVal(it, date.slice(0, 7)), i: 1, n: 1, card: c || null, ben: !!c?.ben, kind: c?.ben ? "ben" : kind, date, it }];
  const n = kind === "fix" ? 1 : Math.max(1, it.n | 0), base = (kind !== "fix" && it.inv) || dueYM(c, date);
  const each = Math.round(it.amount * 100 / n) / 100;
  const lag = kind === "fix" ? mdiff(date.slice(0, 7), base) : mdiff(date.slice(0, 7), dueYM(c, date));   // meses entre a compra e a fatura
  return Array.from({ length: n }, (_, i) => ({
    ym: addM(base, i), sm: addM(base, i - lag), i: i + 1, n, card: c, date, it,
    kind: kind === "fix" ? "fix" : n > 1 ? "parc" : "var",
    v: kind === "fix" ? recVal(it, base) : it.pv?.[i + 1] ?? (i === n - 1 ? Math.round((it.amount - each * (n - 1)) * 100) / 100 : each)
  }));
}
/* mês da compra de uma conta fixa que conta no mês ym; e último mês a manter para ela não contar a partir de ym */
const recM = (x, ym) => addM(ym, mdiff(mOf(one(x, ym + "-" + pad(Math.min(+x.date.slice(8, 10), dim(ym))), "fix")[0]), ym));
const endBefore = (x, ym) => [addM(ym, -1), addM(recM(x, ym), -1)].sort().pop();
function parts(it) {
  if (!it.rec) return one(it, it.date, "var");
  const out = [], day = +it.date.slice(8, 10), end = it.to && it.to < horizon ? it.to : horizon;
  for (let ym = it.date.slice(0, 7); ym <= end; ym = addM(ym, 1)) out.push(...one(it, ym + "-" + pad(Math.min(day, dim(ym))), "fix"));
  return it.to ? out.filter(p => mOf(p) <= it.to) : out;
}
const allParts = () => S.items.flatMap(parts);
/* em que mês o gasto conta: no mês em que a fatura é paga (padrão) ou no mês da compra */
const mOf = p => p.m ||= p.card && !p.ben ? addM(p.ym, -1) : p.ym;   // cartão: conta no mês da fatura (a que vence em jan é a de dez)
/* a fatura leva o nome do mês das compras: a que vence em janeiro é a "fatura de dezembro" */
const invRef = ym => addM(ym, -1), invLbl = ym => ymLabel(invRef(ym));
const invTotal = (c, ym, ap) => ap.filter(p => p.card === c && p.ym === ym).reduce((s, p) => s + p.v, 0);
const isPaid = (c, ym) => !!S.paid[c.id]?.[ym];
const incOf = ym => S.incomes.filter(r => r.rec ? r.date.slice(0, 7) <= ym && (!r.to || ym <= r.to) : r.date.slice(0, 7) === ym).map(r => { if (!(r.rec && r.ov?.[ym])) return r; const v = recVal(r, ym); return { ...r, amount: ym >= NOW() && v < r.amount * .8 ? r.amount : v }; });   // mês aberto e só um adiantamento: continua valendo o salário cadastrado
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

/* Previsões: média dos meses normais já fechados (até 6) que têm gastos do dia a dia.
   Mês atual = o que já foi lançado + a média pelos dias que faltam. Sem nenhum mês normal fechado, os meses
   seguintes ficam sem dia a dia (a tela avisa) e o mês atual usa o ritmo só a partir do dia 10, sem a maior compra. */
function model(ap) {
  const now = NOW(), t = todayStr(), day = +t.slice(8, 10), D = dim(now);
  const hist = [];
  const atip = ym => S.skip.includes(ym);                // meses atípicos ficam fora das médias
  for (let k = 1; k <= 6; k++) { const ym = addM(now, -k); if (atip(ym)) continue; const s = stats(ym, ap); if (s.ps.some(p => p.kind === "var")) hist.push(s); }
  const cur = stats(now, ap), avg = f => hist.length ? sum(hist, f) / hist.length : 0, curAtip = atip(now);
  const vs = s => s.ps.filter(p => p.kind === "var"), recN = new Set(S.items.filter(x => x.rec && x.desc).map(x => norm(x.desc)));   // o que virou conta fixa não conta também no dia a dia
  const avgVar = Math.max(0, avg(s => sum(vs(s).filter(p => !recN.has(norm(p.it.desc))), p => p.v)));
  const pace = hist.length ? avgVar : day >= 10 ? Math.max(0, cur.var - Math.max(0, ...vs(cur).map(p => p.v))) / day * D : 0;
  const estVar = cur.var + pace * (D - day) / D;
  const curProj = cur.G - cur.var + estVar;
  const avgG = avg(s => s.G);
  const gOf = (ym, s = stats(ym, ap)) => ym < now ? s.G : ym === now ? curProj : s.fix + s.parc + Math.max(s.var, avgVar);
  return { now, cur, curProj, avgVar, avgG, hist, gOf, avg, curAtip, noAvg: !hist.length };
}

/* ===================== estado da tela ===================== */
let yOpen = false, cur = NOW(), py = +NOW().slice(0, 4), view = "home", undoFn = null, filter = "all", selM = null;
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
    const livre = s.R - s.G, more = Math.max(0, M.curProj - s.G), used = Math.min(100, s.G / s.R * 100), projP = Math.min(100, M.curProj / s.R * 100);
    h = `<p class="hl">${past ? "Sobrou em " + ml : isNow ? "Livre para gastar este mês" : "Livre em " + ml + ", por enquanto"}</p>
      <p class="big${livre < 0 ? " neg" : ""}">${brl(livre)}</p>
      <div class="meter"><i class="${s.G > s.R ? "over" : ""}" style="width:${used}%"></i>${isNow && projP > used ? `<i class="fc" style="left:${used}%;width:${projP - used}%"></i>` : ""}</div>
      <div class="mrow"><span>${past || isNow ? "Gastou" : "Já comprometido"} ${brl(s.G)}</span><span>${past ? "Recebeu" : "Recebe"} ${brl(s.R)}</span></div>`;
    if (isNow) {
      const left = dim(now) - +today.slice(8, 10) + 1, end = s.R - M.curProj;
      h += livre > 0 ? `<p>Dá para gastar <b>${brl(livre / left)} por dia</b> até o fim do mês</p>` : `<p>Os gastos já passaram da sua receita do mês.</p>`;
      h += `<p class="soft">Previsão para o fim do mês: <b>${brl(end)}</b>${more >= .01 ? ", contando mais " + brl(more) + " de gastos do dia a dia" : ""}</p>`;
    } else if (past) h += `<p class="soft">Você guardou ${Math.max(0, Math.round(livre / s.R * 100))}% do que recebeu</p>`;
    else h += `<p class="soft">Já comprometido com contas fixas, parcelas e faturas</p>`;
  } else {
    h = `<p class="hl">${isNow || past ? "Gasto em " : "Comprometido em "}${ml}</p><p class="big">${brl(s.G)}</p>
      <p class="soft">Informe quanto você recebe para o app mostrar quanto ainda pode gastar.</p>
      ` + (S.incomes.length || !onboarding() ? `<button class="btn brand" data-new="r">Adicionar receita</button>` : "");
  }
  $("hero").innerHTML = h + (s.R || s.G ? `<button class="hwhy" data-why><span>Ver como chegamos nesse valor</span>${ico("i-chev")}</button>` : "");

  // entrou x saiu e composição
  const seg = (v, c) => v > 0 ? `<i style="flex:${v};background:var(${c})"></i>` : "";
  $("split").innerHTML = `<button class="tile in" data-go="inc"><small>Entrou ${ico("i-chev")}</small><b>${brl(s.R)}</b></button>
    <button class="tile" data-go="out"><small>Saiu ${ico("i-chev")}</small><b>${brl(s.G)}</b></button>` +
    (s.G > 0 ? `<div class="tile wide"><div class="stack">${seg(s.fix, "--fix")}${seg(s.parc, "--parc")}${seg(s.var, "--var")}</div><div class="leg">
      ${[["--fix", "Contas fixas", s.fix, "fix"], ["--parc", "Parcelas", s.parc, "parc"], ["--var", "Dia a dia", s.var, "var"]].filter(r => r[2] > 0)
        .map(r => `<button data-go="${r[3]}"><i style="background:var(${r[0]})"></i>${r[1]}<b>${brl(r[2])}</b>${ico("i-chev")}</button>`).join("")}</div></div>` : "");

  // cartões
  $("cards").innerHTML = S.cards.map((c, i) => cardTile(c, i, ap, today)).join("") +
    `<button class="ccard add" data-editcard="">${ico("i-plus")}Adicionar cartão</button>`;

  const apOk = !!S.apLast, strip = $("apStrip"); strip.hidden = !apOk && !IOS;
  strip.innerHTML = `<span class="apic">${ico("i-pay")}</span><span class="mid"><b>${apOk ? "Compras do Apple Pay" : "Ligar o Apple Pay"}</b><small>${apOk ? "Trazer as novas · última vez " + dayLabel(dayOf(S.apLast), true).toLowerCase() : "Suas compras separadas por cartão"}</small></span>${ico("i-chev")}`;
  // categorias
  const rows = Object.entries(s.cats).filter(c => c[1] > 0).sort((a, b) => b[1] - a[1]);
  $("cats").innerHTML = rows.length ? rows.slice(0, 6).map(([c, v]) => catRow(c, v, s.G || 1)).join("") +
      (rows.length > 6 ? `<p class="note">+ ${rows.length - 6} outras categorias somando ${brl(sum(rows.slice(6), r => r[1]))}</p>` : "")
    : empty("Nada gasto em " + ml, isNow ? "Toque no + para lançar seu primeiro gasto." : "");

  // últimos
  const es = entries(ap, "all").filter(e => !isNow || e.date <= today).slice(0, 5);   // o que ainda vai acontecer não é "último"
  $("recent").innerHTML = es.length ? es.map(e => entryRow(e, true)).join("") : empty("Sem lançamentos", "Eles aparecem aqui assim que você lançar.");
}
function catRow(c, v, tot, extra = "") {
  return `<div class="crow">${catIco(c)}<div class="cmid"><div class="ctop"><b>${esc(c)}</b><span>${brl(v)}</span></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, v / tot * 100))}%;background:${color(c)}"></i></div>${extra ? `<small>${extra}</small>` : ""}</div><em>${v > 0 ? Math.round(v / tot * 100) + "%" : "estorno"}</em></div>`;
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
  const o = openYM(c), cl = cur === NOW() ? closedInv(c, ap, today) : null;
  const badge = cl ? `<span class="cdue${cl.n <= 3 ? " hot" : ""}">Fatura vence ${whenTxt(cl.n)}</span>` : "";
  let foot = `<span class="cf">Fecha dia ${c.close} · vence dia ${c.due}</span>`;
  if (c.limit > 0) {
    const free = c.limit - cardUsed(c, ap, today);
    foot = `<span class="lim"><i style="width:${Math.min(100, Math.max(0, (1 - free / c.limit) * 100))}%"></i></span><span class="cf">Limite disponível ${brl(free)}</span>`;
  }
  // mostra a fatura que importa agora: a fechada a pagar; se não houver, a aberta; se tudo zerado, a última que teve compras
  const ov = invTotal(c, o, ap);
  let lbl, val, sub = "";
  if (cur !== NOW()) { const y = addM(cur, 1); lbl = "Fatura de " + invLbl(y) + (isPaid(c, y) ? " · paga ✓" : " · vence " + ddmm(dueDate(c, y))); val = invTotal(c, y, ap); }
  else if (cl) { lbl = "Fatura de " + invLbl(cl.ym) + " · vence " + ddmm(cl.d); val = cl.v; sub = "Aberta (" + invLbl(o) + "): " + brl(ov); }
  else if (ov > 0 || !ap.some(p => p.card === c)) { lbl = "Fatura de " + invLbl(o) + " · vence " + ddmm(dueDate(c, o)); val = ov; if (!ap.some(p => p.card === c)) sub = "Nenhuma compra lançada neste cartão"; }
  else {
    const last = [...new Set(ap.filter(p => p.card === c && p.ym < o).map(p => p.ym))].sort().pop();
    lbl = "Fatura de " + invLbl(o) + " · vence " + ddmm(dueDate(c, o)); val = ov;
    if (last) { lbl = "Fatura de " + invLbl(last) + (isPaid(c, last) ? " · paga ✓" : " · venceu " + ddmm(dueDate(c, last))); val = invTotal(c, last, ap); sub = "Aberta (" + invLbl(o) + "): " + brl(ov); }
  }
  return `<button class="ccard" style="background:linear-gradient(135deg,${GRAD[i % GRAD.length]})" data-card="${esc(c.id)}">
    <span class="cn">${esc(c.name)}${badge}</span><span class="cl">${lbl}</span><span class="cv">${brl(val)}</span>${sub ? `<span class="cs">${esc(sub)}</span>` : ""}${foot}</button>`;
}
/* a mesma fatura que o cartão está mostrando */
function shownInv(c, ap, today) {
  if (cur !== NOW()) return addM(cur, 1);
  const o = openYM(c), cl = closedInv(c, ap, today); if (cl) return cl.ym;
  return invTotal(c, o, ap) > 0 ? o : [...new Set(ap.filter(p => p.card === c && p.ym < o).map(p => p.ym))].sort().pop() || o;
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
  const ps = ap.filter(p => mOf(p) === cur && !(p.kind === "fix" && !p.v && p.it.ov) && (!fat || p.card?.id === fat)).map(p => ({ t: "g", p, date: p.date, v: p.v, ts: p.it.ts || 0 }));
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
  const tag = e.v < 0 ? "estorno" : p.ben ? "benefício" : p.kind === "fix" ? "fixa" : p.n > 1 ? p.i + "/" + p.n : "";
  return `<button class="row${p.ben ? " muted" : ""}" data-id="${esc(x.id)}">${catIco(x.cat)}<span class="mid"><b>${esc(x.desc || x.cat)}</b><small>${tag ? `<span class="tg">${tag}</span> ` : ""}${esc(where)}${p.card && !p.ben ? " · vence " + ddmm(dueDate(p.card, p.ym)) : ""}${x.ap && !showDate ? " · Apple Pay" : ""}${dt}</small></span><strong${e.v < 0 ? ' class="pos"' : ""}>${brl(e.v)}</strong></button>`;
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
  $("lsum").innerHTML = `<div><small>Entrou</small><b class="pos">${brl(s.R)}</b></div><div><small>Saiu</small><b>${brl(s.G)}</b></div><div><small>${cur < NOW() ? (s.R - s.G < 0 ? "Faltou" : "Sobrou") : "Livre"}</small><b class="${s.R - s.G < 0 ? "neg" : ""}">${brl(s.R - s.G)}</b></div>`;
  const F = [["all", "Tudo"], ["out", "Gastos"], ["inc", "Receitas"], ["fix", "Contas fixas"], ["var", "Dia a dia"], ["parc", "Parcelas" + ((k => k ? " (" + k + ")" : "")(openParc(cur).length))], ...S.cards.map(c => ["c:" + c.id, c.name]), ["cash", "Pix, débito e dinheiro"]];
  if (filter.startsWith("f:") && cardOf(filter.slice(2))) F.unshift([filter, "Fatura " + cardOf(filter.slice(2)).name + " · " + ymLabel(cur)]);
  if (!F.some(f => f[0] === filter)) filter = "all";
  $("filters").innerHTML = F.map(([k, l]) => `<button aria-pressed="${filter === k}" data-f="${esc(k)}">${esc(l)}</button>`).join("");
  { const fb = $("filters"), on = fb.querySelector("[aria-pressed=true]"); if (on) fb.scrollLeft = Math.max(0, on.offsetLeft - fb.offsetLeft - 16); }
  let es = entries(ap).filter(e => {
    if (filter === "all") return true;
    if (filter === "inc") return e.t === "r";
    if (e.t === "r") return false;
    const p = e.p;
    return filter === "out" ? true : filter === "fix" ? p.kind === "fix" : filter === "parc" ? p.kind === "parc" : filter === "var" ? p.kind === "var" : filter === "cash" ? !p.card : filter.startsWith("f:") ? true : p.card?.id === filter.slice(2);
  });
  if (filter === "parc" && !q) { $("list").innerHTML = parcPanel(); return; }
  if (q) es = es.filter(e => norm(e.t === "r" ? (e.r.desc || "receita") : (e.p.it.desc || "") + " " + e.p.it.cat).includes(q));
  const groups = [];
  for (const e of es) { const g = groups[groups.length - 1]; if (g && g.d === e.date) g.es.push(e); else groups.push({ d: e.date, es: [e] }); }
  // vendo uma fatura: cabeçalho com total e opção de mover a fatura inteira de mês
  let head = "";
  if (filter.startsWith("f:") && !q) {
    const c = cardOf(filter.slice(2)), tot = sum(es.filter(e => e.t === "g"), e => e.v), due = addM(cur, 1);
    const inv = ym => ap.filter(p => p.card === c && mOf(p) === ym && !p.it.rec);
    const lbl = r => `fatura de ${ymLabel(r)} (vence ${c ? ddmm(dueDate(c, addM(r, 1))) : ""})`;
    const optsIn = [-3, -2, -1, 1, 2, 3].map(k => { const r = addM(cur, k), ps = inv(r); return ps.length ? `<option value="in:${k}">Da ${lbl(r)} · ${ps.length} compra${ps.length > 1 ? "s" : ""} ${brl(sum(ps, p => p.v))}</option>` : ""; }).join("") || `<option disabled>Nenhuma compra nas faturas vizinhas</option>`;
    const optsOut = [-3, -2, -1, 1, 2, 3].map(k => `<option value="out:${k}">Para a ${lbl(addM(cur, k))}</option>`).join("");
    const paid = c && isPaid(c, due), closed = c && closeDate(c, due) <= todayStr();
    head = `<div class="fhead"><div><small>Você está na fatura ${esc(c?.name || "")} de ${mLong(cur).toLowerCase()}</small><b>${brl(tot)}</b><small>vence ${c ? ddmm(dueDate(c, due)) : ""} · conta no saldo de ${mLong(cur).toLowerCase()}${paid ? " · paga ✓" : closed ? " · fechada" : " · aberta"}</small></div>` +
      (c && tot > 0 && closed && !paid ? `<button class="btn sm pri fpay" data-pay="${esc(c.id)}" data-ym="${due}">Marcar como paga</button>` : "") +
      (c ? `<label class="fld" style="margin:10px 0 0"><select id="mvSel"><option value="">Juntar ou mover compras…</option><optgroup label="Trazer para a fatura de ${ymLabel(cur)}">${optsIn}</optgroup>${es.some(e => e.t === "g" && !e.p.it.rec) ? `<optgroup label="Levar esta fatura para">${optsOut}</optgroup>` : ""}</select></label>` : "") + `</div>`;
  }
  if (!head && es.length && (q || filter !== "all")) head = `<p class="day ftot"><span>${es.length} lançamento${es.length > 1 ? "s" : ""}</span><span>${brl(sum(es.filter(e => filter !== "inc" ? e.t === "g" && (!e.p.ben || filter.startsWith("c:")) : true), e => e.v))}</span></p>`;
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

  const S3 = f => sum(months, m => m.s[f]), launched = S3("G"), est = totG - launched, open = py >= nowY, part = open && M.noAvg && months.some(m => m.fut);
  const li = (a, v, sub) => `<div><span>${a}${sub ? `<small>${sub}</small>` : ""}</span><b>${v}</b></div>`, neg = v => (v > 0 ? "− " : v < 0 ? "+ " : "") + brl(Math.abs(v));
  const noG = months.filter(m => m.ym < now && m.R > 0 && !m.s.ps.length).map(m => mLong(m.ym).toLowerCase()), leftM = months.filter(m => m.fut).length;
  $("pHero").innerHTML = `<p class="hl">${!open ? "Você guardou em " + py : part ? "Sobra de " + py + " antes do dia a dia" : "Previsão para guardar em " + py}</p>
    <p class="big${totS < 0 ? " neg" : ""}">${brl(totS)}</p>
    ${part ? `<p>Ainda faltam mercado, transporte, lazer e outras compras. <b>O valor vai diminuir</b> quando fechar um mês normal e o app tiver a sua média.</p>` : `<p class="soft">${totR ? "É " + Math.round(totS / totR * 100) + "% de tudo que você recebe no ano. " : ""}${open ? "Receitas menos contas fixas, parcelas e " + (M.noAvg ? "gastos do dia a dia." : "a média do dia a dia.") : ""}</p>`}
    ${curM && now.slice(5) > "01" ? `<p class="soft">Até ${mLong(addM(now, -1)).toLowerCase()}: <b>${brl(savedSoFar)}</b> · ${leftM ? "Previsto daqui em diante" : "Previsto para " + mLong(now).toLowerCase()}: <b>${brl(totS - savedSoFar)}</b></p>` : ""}
    ${noG.length ? `<p class="soft">Atenção: ${noG.join(", ")} ${noG.length > 1 ? "têm" : "tem"} receita, mas nenhum gasto lançado. Isso aumenta o valor.</p>` : ""}
    ${S.skip.length ? `<p class="soft">Fora da média (mês atípico): ${S.skip.slice().sort().map(ymLabel).join(", ")}.</p>` : ""}
    ${used.length ? `<details class="yhow"${yOpen ? " open" : ""}><summary>Ver como chegamos nesse valor${ico("i-chev")}</summary>
      ${li("Receitas", "+ " + brl(totR), open ? "lançadas e fixas até dezembro" : "")}${li("Contas fixas", neg(S3("fix")))}${li("Parcelas", neg(S3("parc")))}${li("Dia a dia já lançado", neg(S3("var")))}
      ${est >= .005 ? li("Dia a dia previsto", neg(est), M.hist.length ? "média de " + brl(M.avgVar) + " por mês, pelo tempo que falta" : "pelo ritmo de " + mLong(now).toLowerCase()) : part ? li("Dia a dia previsto", "—", "sem média ainda") : ""}
      ${li("<strong>" + (totS < 0 ? "Falta" : part ? "Sobra, por enquanto" : "Sobra") + "</strong>", brl(totS))}</details>` : ""}`;
  const k = (l, v, sub) => `<div><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  $("pKpis").innerHTML = k("Recebe no ano", brl(totR), py >= nowY ? "inclui previstas" : "") + k("Gasta no ano", brl(totG), py >= nowY ? "inclui previsão" : "") +
    k("Gasto médio por mês", M.noAvg ? "—" : brl(M.avgG), M.hist.length ? M.hist.length > 1 ? "média de " + M.hist.length + " meses normais" : "de 1 mês normal" : M.noAvg ? "aparece quando fechar um mês normal" : "") +
    (curM ? k("Sobra prevista neste mês", brl(curM.saved), curM.R ? Math.round(curM.saved / curM.R * 100) + "% da receita" : "") : k(py < nowY ? "Guardado no ano" : "Sobra média por mês", brl(py < nowY ? totS : totS / 12), py > nowY && M.noAvg ? "antes do dia a dia" : ""));

  // gráfico vertical: toque num mês para ver o detalhe
  if (!selM || selM.slice(0, 4) !== String(py)) selM = py === nowY ? now : py + "-01";
  const mx = Math.max(1, ...months.map(m => Math.max(m.R, m.g))), sm = months.find(m => m.ym === selM);
  $("chart").innerHTML = used.length ? `<div class="vbars">${months.map(m => `<button class="vb${m.ym === selM ? " sel" : ""}${m.fut ? " fut" : m.curr ? " now" : ""}" data-m="${m.ym}" aria-pressed="${m.ym === selM}" aria-label="${mLong(m.ym)}${m.fut || m.curr ? ", previsão" : ""}: receitas ${brl(m.R)}, gastos ${brl(m.g)}"><span class="bars"><i class="r" style="height:${Math.max(0, m.R / mx * 100)}%"></i><i class="g" style="height:${Math.max(0, m.g / mx * 100)}%"></i></span><small>${MESES[+m.ym.slice(5, 7) - 1]}</small></button>`).join("")}</div>
    <button class="vdet" data-mdet="${sm.ym}"><p>${mLong(sm.ym)}${sm.fut || sm.curr ? " (previsão)" : ""}${S.skip.includes(sm.ym) ? " · atípico" : ""}</p><div><small>Receitas</small><b class="pos">${brl(sm.R)}</b></div><div><small>Gastos</small><b>${brl(sm.g)}</b></div><div><small>${sm.saved < 0 ? "Faltou" : "Sobra"}</small><b class="${sm.saved < 0 ? "neg" : ""}">${brl(sm.saved)}</b></div><span class="vmore">Ver detalhes do mês ›</span></button>`
    : empty("Sem dados em " + py, "Lance receitas e gastos para ver o gráfico.");

  // composição média
  const base = M.hist.length ? M.hist : [M.cur], avg = f => sum(base, f) / base.length;   // sem meses normais: mostra o mês atual, sem projetar
  const comp = [["Contas fixas", avg(s => s.fix), "--fix"], ["Parcelas", avg(s => s.parc), "--parc"], ["Dia a dia", avg(s => s.var), "--var"]];
  const cT = sum(comp, c => c[1]), avgR = avg(s => s.R) || M.cur.R;
  $("comp").innerHTML = cT ? `<div style="padding:16px 16px 4px"><div class="stack">${comp.map(c => c[1] > 0 ? `<i style="flex:${c[1]};background:var(${c[2]})"></i>` : "").join("")}</div><div class="leg">${comp.map(c => `<span><i style="background:var(${c[2]})"></i>${c[0]}<b>${brl(c[1])}<small style="color:var(--mute);font-weight:500"> · ${avgR ? Math.round(c[1] / avgR * 100) + "% da receita" : Math.round(c[1] / cT * 100) + "%"}</small></b></span>`).join("")}</div></div>
    <p class="note" style="padding-top:12px">${M.hist.length ? (M.hist.length > 1 ? "Média por mês, em " + M.hist.length + " meses normais" : "Valores de 1 mês normal") : M.curAtip ? "Valores de " + mLong(M.now).toLowerCase() + " (mês atípico, não usado nas previsões)" : "Valores do mês atual"}.</p>` : empty("Sem gastos ainda");

  $("tips").innerHTML = tips(ap, M).map(t => `<div class="tip ${t[0]}"><div><b>${esc(t[1])}</b><p>${esc(t[2])}</p></div></div>`).join("");

  // categorias do ano
  const cats = {}, norms = months.filter(m => m.ym < now && !S.skip.includes(m.ym) && m.s.ps.some(p => p.kind === "var"));   // média: só meses fechados e normais
  for (const m of months) if (m.ym <= now) for (const [c, v] of Object.entries(m.s.cats)) cats[c] = (cats[c] || 0) + v;
  const cr = Object.entries(cats).sort((a, b) => b[1] - a[1]), cTot = sum(cr.filter(c => c[1] > 0), c => c[1]) || 1;
  $("ycatS").hidden = $("ycats").hidden = py > nowY;
  $("ycats").innerHTML = cr.length ? cr.map(([c, v]) => catRow(c, v, cTot, norms.length ? brl(sum(norms, m => m.s.cats[c] || 0) / norms.length) + " por mês em média" : "")).join("") : empty("Sem gastos em " + py);

  // compromissos futuros
  const fut = Array.from({ length: 6 }, (_, i) => { const ym = addM(now, i + 1), s = stats(ym, ap); return { ym, s, c: s.fix + s.parc }; });
  const fmx = Math.max(1, ...fut.map(f => f.c));
  let lastParc = "";
  for (let i = 1; i <= 36; i++) { const ym = addM(now, i); if (ap.some(p => mOf(p) === ym && p.kind === "parc")) lastParc = ym; }
  $("future").innerHTML = `<p class="legend"><span class="sw fx"></span>Contas fixas <span class="sw pc"></span>Parcelas</p>` +
    fut.map(f => `<div class="hrow"><span>${ymLabel(f.ym)}</span><div class="hb"><i style="width:${f.s.fix / fmx * 100}%;background:var(--fix)"></i><i style="width:${f.s.parc / fmx * 100}%;background:var(--parc)"></i></div><em>${brl(f.c)}</em></div>`).join("") +
    `<p class="note">${lastParc ? "Suas parcelas atuais terminam em " + ymLabel(lastParc) + "." : "Nenhuma parcela em aberto."} Não inclui compras à vista já feitas no cartão.</p>`;
}

/* ===================== diálogos ===================== */
function openD(id) { const d = $(id); if (!d.open) d.showModal(); }
document.querySelectorAll("dialog.sheet").forEach(d => d.addEventListener("click", e => {   // toque fora fecha
  if (d.id === "qdlg") return;
  const r = d.getBoundingClientRect();
  if (e.target === d && e.clientY < r.top) d.close();
}));
document.querySelectorAll("dialog").forEach(d => d.addEventListener("close", () => { if (d.contains($("toast"))) ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append($("toast")); }));
document.addEventListener("click", e => { const b = e.target.closest("[data-close]"); if (b) b.closest("dialog").close(); });
function toast(msg, undo) {
  if (saveFail) { msg = "NÃO foi salvo: armazenamento cheio ou bloqueado. Faça um backup agora."; undo = false; }
  ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append($("toast"));     // dentro da janela aberta, senão não dá para tocar em Desfazer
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
$("undo").onclick = () => {
  if (undoFn) { undoFn(); undoFn = null; save(); if ($("impdlg").open) renderImps(); if ($("kdlg").open) openCardSheet(kcard); if ($("setdlg").open) wipeLbl(); }
  $("toast").classList.remove("show");
};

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
  setAmt(obj ? Math.abs(obj.amount) : 0);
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
  const af = document.activeElement, fk = ["c", "pv", "n"].find(k => af?.dataset?.[k] != null), fv = fk && af.dataset[fk];
  const g = mode === "g";
  $("segG").setAttribute("aria-selected", g); $("segR").setAttribute("aria-selected", !g);
  $("sheet").classList.toggle("inc", !g);
  $("gOnly").hidden = !g; $("payWrap").hidden = !g;
  $("descLbl").textContent = editing?.amount < 0 ? "Descrição (estorno: abate dos gastos)" : g ? "Descrição" : "De onde veio";
  $("desc").placeholder = g ? "Ex.: mercado, Uber, farmácia" : "Ex.: salário, freela, 13º";
  const eo = editing || editInc, ec = eo && cardOf(eo.pay), ok = ec && !ec.ben ? addM(cur, 1) : cur;
  $("recLbl").textContent = (g ? "Conta fixa (repete todo mês)" : "Recebo todo mês") + (eo?.rec && eo.ov?.[ok] ? " · em " + ymLabel(cur) + " o banco informou " + brl(recVal(eo, ok)) : "");
  $("save").textContent = (editing || editInc) ? "Salvar alterações" : g ? ($("rec").checked ? "Adicionar conta fixa" : "Adicionar gasto") : "Adicionar receita";
  $("catGrid").innerHTML = CATS.map(([c, col]) => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === cat}" style="--c:${col}"><span><svg><use href="#c-${esc(c)}"/></svg></span>${esc(c)}</button>`).join("");
  $("payChips").innerHTML = CASH.map(([v, l]) => `<button type="button" data-pv="${v}" aria-pressed="${pay === v}">${l}</button>`).join("") +
    S.cards.map(c => `<button type="button" data-pv="${esc(c.id)}" aria-pressed="${pay === c.id}">${esc(c.name)}${c.ben ? " (VA/VR)" : ""}</button>`).join("") +
    `<button type="button" class="addc" data-newcard>+ Cartão</button>`;
  const d = $("date").value, ds = d === todayStr() ? "0" : d === shiftDay(-1) ? "-1" : "x";
  $("dateChips").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.d === ds && ds !== "x"));
  $("dateChips").querySelector('[data-d="x"]').hidden = ds === "x";
  $("date").hidden = ds !== "x";
  if (fk) setTimeout(() => $("sheet").querySelector(`[data-${fk}="${CSS.escape(fv)}"]`)?.focus({ preventScroll: true }), 0);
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
const swap = m => { if (m === mode) return; const v = cents(), d = $("desc").value; openSheet(m); if (v) setAmt(v / 100); $("desc").value = d; };
$("segG").onclick = () => swap("g"); $("segR").onclick = () => swap("r");
$("catGrid").onclick = e => { const b = e.target.closest("[data-c]"); if (b) { cat = b.dataset.c; paintSheet(); } };
$("payChips").onclick = e => {
  if (e.target.closest("[data-newcard]")) return openCard();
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
  const amount = cents() / 100 * (editing?.amount < 0 ? -1 : 1);     // estorno continua negativo
  if (!amount) { const a = $("amt"); a.classList.remove("shake"); void a.offsetWidth; a.classList.add("shake"); a.focus(); return; }
  const date = $("date").value || todayStr(), desc = $("desc").value.trim();
  if (mode === "r") {
    const r = { id: editInc?.id || uid(), amount, desc, date, rec: $("rec").checked, ts: editInc?.ts || Date.now() };
    if (r.rec && editInc?.to) r.to = editInc.to;
    if (editInc?.imp) r.imp = editInc.imp;                // continua fazendo parte da importação
    if (editInc?.k) r.k = editInc.k;
    if (r.rec && editInc?.ov) { r.ov = { ...editInc.ov }; if (Math.abs(editInc.amount - amount) > .004) delete r.ov[cur]; }
    upsert(S.incomes, r); $("sheet").close(); save();
    return toast(editInc ? "Receita atualizada" : "Receita de " + brl(amount) + " adicionada");
  }
  const c = cardOf(pay), credit = c && !c.ben, rec = $("rec").checked;
  if (editing?.rec && rec && mOf(parts({ ...editing, to: null })[0]) < cur && (Math.abs(editing.amount - amount) > .004 || editing.pay !== pay)) {
    const old = S.items.find(x => x.id === editing.id), before = S.items.map(x => ({ ...x }));
    const nm = recM({ ...editing, pay }, cur), nd = nm + "-" + pad(Math.min(+editing.date.slice(8, 10), dim(nm)));
    const prevTo = old.to;                              // guarda antes: editing pode ser o mesmo objeto
    old.to = endBefore(old, cur);
    const nx = { id: uid(), amount, cat, desc, date: nd, pay, n: 1, ts: Date.now(), rec: true };
    if (prevTo) nx.to = prevTo;
    if (editing.ov && editing.pay === pay) { nx.ov = { ...editing.ov }; delete nx.ov[credit ? addM(cur, 1) : cur]; }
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
  for (const f of ["k", "ap"]) if (editing?.[f]) it[f] = editing[f];
  const sameV = editing && Math.abs(editing.amount - amount) < .005;
  if (editing?.pv && sameV && editing.n === it.n && editing.pay === pay) it.pv = editing.pv;
  if (rec && editing?.ov && editing.pay === pay) { it.ov = { ...editing.ov }; if (!sameV) delete it.ov[credit ? addM(cur, 1) : cur]; }
  upsert(S.items, it); S.lastPay = pay;
  $("sheet").close(); save();
  toast(editing ? "Lançamento atualizado" : (rec ? "Conta fixa de " + brl(amount) + " adicionada" : "Gasto de " + brl(amount) + " adicionado") + (credit && !rec ? " na fatura de " + invLbl(it.inv || dueYM(c, date)) : ""));
};
/* Excluir algo que se repete: se começou antes do mês visto, encerra a partir dele (mantém o histórico) */
function removeRec(list, x, label) {
  const before = JSON.parse(JSON.stringify(S[list]));
  if (x.rec && (list === "items" ? mOf(parts({ ...x, to: null })[0]) : x.date.slice(0, 7)) < cur) { x.to = list === "items" ? endBefore(x, cur) : addM(cur, -1); toast(label + " encerrada a partir de " + ymLabel(cur), true); }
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
let qT = 0;
$("q").oninput = () => { clearTimeout(qT); qT = setTimeout(render, 150); };
$("filters").onclick = e => { const b = e.target.closest("[data-f]"); if (b) { filter = b.dataset.f; render(); } };
$("chart").onclick = e => {
  const d = e.target.closest("[data-mdet]"); if (d) return openMonth(d.dataset.mdet);
  const b = e.target.closest("[data-m]"); if (!b) return;
  const again = selM === b.dataset.m; selM = b.dataset.m; render(); $("chart").querySelector(`[data-m="${selM}"]`)?.focus({ preventScroll: true }); if (again) openMonth(selM);   // 2º toque no mesmo mês abre o detalhe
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
  const comp = [["Contas fixas", s.fix, "--fix"], ["Parcelas", s.parc, "--parc"], ["Dia a dia", s.var, "--var"], ["Dia a dia previsto", estVar, "--var"]].filter(c => Math.abs(c[1]) >= .005);
  const cT = sum(comp.filter(c => c[1] > 0), c => c[1]);
  const compH = cT ? `<div class="stack big">${comp.filter(c => c[1] > 0).map(c => `<i style="flex:${c[1]};background:var(${c[2]})${c[0].includes("previsto") ? ";opacity:.35" : ""}"></i>`).join("")}</div>` +
    comp.map(c => li(`<i class="dot" style="background:var(${c[2]})${c[0].includes("previsto") ? ";opacity:.35" : ""}"></i>${c[0]}`, brl(c[1]), c[1] < 0 ? "estornos maiores que as compras" : Math.round(c[1] / cT * 100) + "% dos gastos" + (s.R ? " · " + Math.round(c[1] / s.R * 100) + "% da receita" : ""))).join("") : "";
  // faturas por cartão
  const cards = S.cards.filter(c => !c.ben).map(c => ({ c, ps: s.ps.filter(p => p.card === c) })).filter(x => x.ps.length);
  const cardH = cards.map(({ c, ps }) => `<button class="mli link" data-mcard="${esc(c.id)}"><span><b>Fatura ${esc(c.name)}</b><small>vence ${ddmm(dueDate(c, addM(ym, 1)))} · ${ps.length} lançamento${ps.length > 1 ? "s" : ""}${isPaid(c, addM(ym, 1)) ? " · paga ✓" : ""}</small></span><em>${brl(sum(ps, p => p.v))} ›</em></button>`).join("") +
    (s.cash ? li("Pix, débito e dinheiro", brl(s.cash)) : "");
  // fixas, parcelas
  const fixH = s.ps.filter(p => p.kind === "fix").sort(byAmt).map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), esc(p.card ? "Cartão " + p.card.name : p.it.cat))).join("");
  const parcs = s.ps.filter(p => p.kind === "parc").sort(byAmt);
  const parcH = parcs.map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), `${p.i}ª de ${p.n}${p.i === p.n ? " · última" : " · termina em " + ymLabel(addM(ym, p.n - p.i))}`)).join("");
  // categorias e maiores gastos
  const cats = Object.entries(s.cats).filter(c => Math.abs(c[1]) >= .005).sort((a, b) => b[1] - a[1]), catT = sum(cats.filter(c => c[1] > 0), c => c[1]) || 1;
  const catH = cats.map(([c, v]) => catRow(c, v, catT)).join("");
  const top = s.ps.filter(p => p.kind === "var").sort(byAmt).slice(0, 5);
  const topH = top.map(p => li(esc(p.it.desc || p.it.cat), brl(p.v), ddmm(p.date) + " · " + esc(p.it.cat) + (p.card ? " · " + esc(p.card.name) : ""))).join("");
  const pct = s.R ? Math.max(0, Math.min(100, g / s.R * 100)) : g > 0 ? 100 : 0;
  $("mbody").innerHTML = `
    <div class="mnav"><button type="button" data-mstep="-1" aria-label="Mês anterior">‹</button><div><h3>${mLong(ym)} ${ym.slice(0, 4)}</h3><span class="mtag ${fut ? "f" : isNow ? "n" : "r"}">${tag}</span></div><button type="button" data-mstep="1" aria-label="Próximo mês">›</button></div>
    <div class="mhero">
      <small>${saved < 0 ? "Faltou" : fut || isNow ? "Sobra prevista" : "Sobrou"}</small>
      <b class="${saved < 0 ? "neg" : "pos"}">${brl(saved)}</b>
      <div class="mmeter"><i style="width:${pct}%" class="${saved < 0 ? "over" : ""}"></i></div>
      <div class="mrow"><span>Recebe <b class="pos">${brl(s.R)}</b></span><span>Gasta <b>${brl(g)}</b></span></div>
      ${s.R ? `<p>Os gastos ${fut || isNow ? "devem usar" : "usaram"} ${Math.round(g / s.R * 100)}% da receita.</p>` : ""}
      ${avgRef && Math.abs(diff) >= 3 && !S.skip.includes(ym) ? `<p>${diff > 0 ? "▲ " + Math.round(diff) + "% acima" : "▼ " + Math.round(-diff) + "% abaixo"} da sua média de ${brl(avgRef)} por mês.</p>` : ""}
      ${estVar > 0 ? `<p>Inclui ${brl(estVar)} de dia a dia previsto ${M.hist.length ? "pela sua média" + (isNow ? ", nos dias que faltam" : "") : "pelo ritmo do mês"}.</p>` : fut && M.noAvg ? `<p>Ainda sem mercado, transporte e lazer: falta fechar um mês normal para ter a média.</p>` : ""}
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
/* ===================== como chegamos nesse valor ===================== */
/* receitas − fixas fora do cartão − cada fatura − Pix/débito/dinheiro = livre. Parcelas e fixas do cartão já estão na fatura. */
const bOpen = new Set(), bMine = {};
function openBreak() { bOpen.clear(); renderBreak(); openD("bdlg"); $("bdlg").scrollTop = 0; }
function renderBreak() {
  const ym = cur, now = NOW(), isNow = ym === now, past = ym < now, ap = allParts(), s = stats(ym, ap), M = isNow ? model(ap) : null;
  const es = entries(ap, "all"), livre = s.R - s.G, more = M ? Math.max(0, M.curProj - s.G) : 0;
  const pick = f => es.filter(e => e.t === "g" && !e.p.ben && f(e.p)), tot = L => sum(L, e => e.v);
  const box = (k, a, small, v, body) => `<details class="bx" data-b="${esc(k)}"${bOpen.has(k) ? " open" : ""}><summary class="mli"><span><b>${a}</b><small>${small}</small></span><em class="${v > 0 ? "pos" : ""}">${v > 0 ? "+" : ""}${brl(v)}</em>${ico("i-chev")}</summary><div>${body}</div></details>`;
  const plural = n => n + (n === 1 ? " lançamento" : " lançamentos"), rows = L => L.map(e => entryRow(e, true)).join("");
  let h = "";
  const inc = es.filter(e => e.t === "r"), fx = pick(p => !p.card && p.kind === "fix"), cash = pick(p => !p.card && p.kind !== "fix");
  h += inc.length ? box("inc", "Receitas", inc.length + (inc.length === 1 ? " entrada" : " entradas"), s.R, rows(inc)) : `<button class="mli link" data-new="r"><span><b>Receitas</b><small>Nenhuma cadastrada. Toque para adicionar</small></span><em>${brl(0)}</em></button>`;
  if (fx.length) h += box("fix", "Contas fixas fora do cartão", "Pix, débito e dinheiro", -tot(fx), rows(fx));
  for (const c of S.cards.filter(c => !c.ben)) {
    const L = pick(p => p.card === c), pc = tot(L.filter(e => e.p.kind === "parc")), fc = tot(L.filter(e => e.p.kind === "fix")), due = "vence " + ddmm(dueDate(c, addM(ym, 1)));
    const inside = [pc ? brl(pc) + " em parcelas" : "", fc ? brl(fc) + " em contas fixas" : ""].filter(Boolean).join(" e ");
    if (!L.length) { h += `<button class="mli link" data-bimp><span><b>Fatura ${esc(c.name)}</b><small>Nenhuma compra nesta fatura (${due}). Já importou?</small></span><em>${brl(0)}</em></button>`; continue; }
    const g = [["Parcelas", L.filter(e => e.p.kind === "parc")], ["Contas fixas", L.filter(e => e.p.kind === "fix")], ["Compras", L.filter(e => e.p.kind === "var" && e.v >= 0)], ["Estornos", L.filter(e => e.p.kind === "var" && e.v < 0)]].filter(x => x[1].length);
    h += box("c:" + c.id, "Fatura " + esc(c.name), due + (inside ? " · inclui " + inside : ""), -tot(L), g.map(([t, l]) => `<p class="bsub"><span>${t}</span><span>${brl(tot(l))}</span></p>` + rows(l)).join(""));
  }
  if (cash.length) h += box("cash", "Pix, débito e dinheiro", "gastos avulsos · " + plural(cash.length), -tot(cash), rows(cash));
  const lbl = !s.R ? "Total de gastos" : livre < 0 ? past ? "Faltou" : "Passou da receita" : past ? "Sobrou" : isNow ? "Livre para gastar" : "Livre, por enquanto";
  h += `<div class="mli btot"><span><b>${lbl}</b></span><em class="${s.R ? livre < 0 ? "neg" : "pos" : ""}">${brl(s.R ? livre : s.G)}</em></div>`;
  let f = "";
  if (isNow && s.R && more >= .01) f = `<div class="mbox">${[["Ainda deve gastar no dia a dia", "Estimativa pelo seu ritmo", -more], ["Previsão para o fim do mês", "", livre - more]].map(r => `<div class="mli"><span><b>${r[0]}</b>${r[1] ? `<small>${r[1]}</small>` : ""}</span><em>${brl(r[2])}</em></div>`).join("")}</div>`;
  const ben = sum(es.filter(e => e.t === "g" && e.p.ben), e => e.v);
  $("bbody").innerHTML = `<div class="mnav"><button type="button" data-bstep="-1" aria-label="Mês anterior">‹</button><div><h3>${mLong(ym)} ${ym.slice(0, 4)}</h3><span class="mtag">Como chegamos nesse valor</span></div><button type="button" data-bstep="1" aria-label="Próximo mês">›</button></div>
    <div class="mbox bk">${h}</div>
    <p class="hint">Parcelas e contas fixas pagas no cartão já estão dentro da fatura.${ben ? " Vale alimentação/refeição: " + brl(ben) + ", não entra na conta." : ""}${!isNow && !past ? " Conta só o que já está lançado." : ""}</p>
    ${f}
    ${s.R && ym <= now ? `<details class="idet bmine"${bMine[ym] != null ? " open" : ""}><summary>Meu cálculo deu outro valor</summary><div class="bmb">${S.priv ? `<p class="hint">Mostre os valores (ícone do olho) para comparar.</p>` : `<label class="fld"><span>Pelos meus cálculos deveria sobrar</span><input id="b-mine" inputmode="decimal" autocomplete="off" placeholder="Ex.: 542,00" value="${esc(bMine[ym] ?? "")}"></label><div id="bwhy" aria-live="polite"></div>`}</div></details>` : ""}`;
  if ($("b-mine")) { $("b-mine").oninput = () => { bMine[ym] = $("b-mine").value; whyGap(s, ap, es, livre, more); }; if (bMine[ym]) whyGap(s, ap, es, livre, more); }
}
/* compara com a conta do usuário e aponta só o que explica a diferença ao centavo */
function whyGap(s, ap, es, livre, more) {
  const raw = $("b-mine").value.trim(), u = parseAmt(raw), ym = s.ym;
  if (!raw || !isFinite(u)) { $("bwhy").innerHTML = ""; return; }
  const D = Math.round((livre - u) * 100) / 100, A = Math.abs(D), out = [], add = (t, act = "") => { if (out.length < 4) out.push(`<${act ? "button type=\"button\"" : "div"} class="mli${act ? " link" : ""}" ${act}><span class="wrap">${t}</span>${act ? "<em>›</em>" : ""}</${act ? "button" : "div"}>`); };
  if (A < .01) { $("bwhy").innerHTML = `<p class="rst ok">✓ Igual à sua conta</p>`; return; }
  const cards = S.cards.filter(c => !c.ben), T = c => invTotal(c, addM(ym, 1), ap), P = c => invTotal(c, ym, ap), m = mLong(ym).toLowerCase(), nx = mLong(addM(ym, 1)).toLowerCase();
  // 1. usou a fatura que venceu neste mês
  const swapAll = sum(cards, c => T(c) - P(c));
  if (cards.length && cent(D, -swapAll) && A) add(`Sua conta bate se usar as faturas que <b>venceram em ${m}</b>. O app usa a fatura de ${m}, que vence em ${nx}.`);
  else for (const c of cards) if (P(c) && cent(D, P(c) - T(c))) add(`Sua conta bate se usar a fatura ${esc(c.name)} que <b>venceu em ${m}</b> (${brl(P(c))}). O app usa a que vence em ${nx} (${brl(T(c))}).`);
  if (more >= .01 && cent(D, more)) add("Sua conta bate com a <b>previsão para o fim do mês</b>.");
  // 2. um bloco inteiro contado duas vezes ou deixado de fora
  const fixC = sum(s.ps.filter(p => p.card && p.kind === "fix"), p => p.v), fixO = s.fix - fixC;
  if (s.parc && cent(D, s.parc)) add("A diferença é o total das <b>parcelas</b>. Elas já estão dentro da fatura: você pode ter somado duas vezes.");
  if (fixC && cent(D, fixC)) add("A diferença é o total das <b>contas fixas do cartão</b>. Elas já estão dentro da fatura: você pode ter somado duas vezes.");
  for (const [t, v] of [...cards.map(c => ["a fatura " + esc(c.name), T(c)]), ["as contas fixas fora do cartão", fixO], ["todas as contas fixas", s.fix], ["as parcelas", s.parc], ["Pix, débito e dinheiro", s.cashVar]]) if (v > 0 && cent(-D, v)) add(`Sua conta bate sem contar <b>${t}</b> (${brl(v)}).`);
  // 3. linha desmarcada no extrato
  for (const k of S.noK || []) { const t = k.split("|"), v = parseFloat(t.pop()), d = t.pop() || ""; if (d.slice(0, 7) === ym && cent(-v, D)) add(`Você <b>desmarcou no extrato</b> uma linha de ${ddmm(d)} com esse valor (${brl(v)}).`); }
  // 4. um lançamento com exatamente esse valor, ou repetido
  const attr = e => e.t === "r" ? `data-inc="${esc(e.r.id)}"` : `data-id="${esc(e.p.it.id)}"`, nm = e => esc(e.t === "r" ? e.r.desc || "Receita" : e.p.it.desc || e.p.it.cat);
  const G = es.filter(e => e.t === "g" && !e.p.ben), R = es.filter(e => e.t === "r");
  if (D < 0) for (const e of G.filter(e => cent(e.v, A)).slice(0, 2)) { const tw = G.find(o => o !== e && cent(o.v, e.v) && Math.abs(new Date(o.date) - new Date(e.date)) <= 3 * 864e5); add(`“${nm(e)}” (${ddmm(e.date)}) tem exatamente esse valor.${tw ? " <b>Parece repetido.</b>" : " Ele deveria contar?"}`, attr(e)); }
  else { for (const e of R.filter(e => cent(e.v, A)).slice(0, 2)) add(`A receita “${nm(e)}” tem exatamente esse valor. Ela deveria contar?`, attr(e)); for (const c of cards) if (!T(c)) add(`A fatura ${esc(c.name)} está vazia em ${m}. Falta importar?`, "data-bimp"); }
  // 5. repetidos, mesmo sem explicar tudo
  if (!out.length && D < 0) { const seen = []; for (const e of G) { const o = seen.find(o => cent(o.v, e.v) && e.v >= 5 && o.date === e.date && (nk(nm(o)) === nk(nm(e)) || shareWord(nm(o), nm(e)) || o.p.kind === "fix" || e.p.kind === "fix")); if (o) add(`“${nm(e)}” e “${nm(o)}” (${ddmm(e.date)}) têm o mesmo valor, ${brl(e.v)}. É repetido?`, attr(e)); seen.push(e); } }
  $("bwhy").innerHTML = `<p class="rst mid">O app mostra ${brl(A)} a ${D > 0 ? "mais" : "menos"} que a sua conta.</p>` + (out.length ? `<p class="bsub"><span>O que pode explicar</span></p>` + out.join("") : `<p class="rsn">Não achei um motivo com esse valor exato. Compare linha por linha acima, começando pelas faturas.</p>`);
}
$("bbody").addEventListener("toggle", e => { const k = e.target.dataset?.b; if (k) e.target.open ? bOpen.add(k) : bOpen.delete(k); }, true);
$("bbody").addEventListener("click", e => {
  const q = s => e.target.closest(s); let b;
  if ((b = q("[data-bstep]"))) { cur = addM(cur, +b.dataset.bstep); render(); renderBreak(); $("bdlg").scrollTop = 0; }
  else if ((b = q("[data-id]"))) openSheet("g", S.items.find(x => x.id === b.dataset.id));
  else if ((b = q("[data-inc]"))) openSheet("r", S.incomes.find(x => x.id === b.dataset.inc));
  else if (q("[data-new]")) openSheet("r");
  else if (q("[data-bimp]")) { $("bdlg").close(); $("mImport").click(); }
});
$("mdlg").addEventListener("click", e => {
  const st = e.target.closest("[data-mstep]");
  if (st) { detM = addM(detM, +st.dataset.mstep); selM = detM; py = +detM.slice(0, 4); render(); renderMonth(); $("mdlg").scrollTop = 0; $("mbody").querySelector(`[data-mstep="${st.dataset.mstep}"]`)?.focus({ preventScroll: true }); return; }
  const c = e.target.closest("[data-mcard]");
  if (c) { $("mdlg").close(); filter = "f:" + c.dataset.mcard; cur = detM; setView("list"); }
});
$("mdlg").onchange = e => {
  const t = e.target.closest("[data-atip]"); if (!t) return;
  const ym = t.dataset.atip; S.skip = S.skip.filter(x => x !== ym); if (t.checked) S.skip.push(ym);
  save(); renderMonth(); $("mbody").querySelector("[data-atip]")?.focus({ preventScroll: true }); toast(ymLabel(ym) + (t.checked ? " fora da média" : " volta para a média"));
};
$("pHero").addEventListener("toggle", e => { yOpen = e.target.open; }, true);
$("mlist").onclick = () => { $("mdlg").close(); filter = "all"; cur = detM; setView("list"); };
$("homeImp").onclick = () => $("mImport").click();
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
  if (q("[data-why]")) return openBreak();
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
  if (isPaid(c, ym)) { delete S.paid[c.id][ym]; save(); if ($("kdlg").open) openCardSheet(c); return toast("Fatura desmarcada"); }
  (S.paid[c.id] ||= {})[ym] = true;
  undoFn = () => { delete S.paid[c.id][ym]; };
  save(); toast("Fatura de " + invLbl(ym) + " marcada como paga", true);
  if ($("kdlg").open) openCardSheet(c);
}

/* ---------- detalhe do cartão ---------- */
let kcard = null, kshow = null;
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
      h += `<div class="kinv${paid ? " paid" : ""}"><div><b>Fatura de ${invLbl(prev)} · fechada</b><small>${paid ? "Paga ✓" : n >= 0 ? "Vence " + ddmm(pd) + " · " + whenTxt(n) : "Venceu em " + ddmm(pd)}</small><button class="btn sm${paid ? " off" : ""}" data-kpay="${prev}">${paid ? "Desmarcar" : "Marcar como paga"}</button></div><strong>${brl(pv)}</strong></div>`;
    }
    h += `<div class="kinv"><div><b>Fatura de ${invLbl(o)} · aberta</b><small>Fecha ${ddmm(closeDate(c, o))} · vence ${ddmm(dueDate(c, o))}</small></div><strong>${brl(invTotal(c, o, ap))}</strong></div>`;
    const nv = invTotal(c, next, ap);
    if (nv > 0) h += `<div class="kinv"><div><b>Fatura de ${invLbl(next)} · próxima</b><small>Parcelas e contas fixas já lançadas</small></div><strong>${brl(nv)}</strong></div>`;
    if (c.limit > 0) { const u = cardUsed(c, ap, today); h += `<div class="kinv"><div><b>Limite</b><small>Usado ${brl(u)} de ${brl(c.limit)}</small></div><strong class="${c.limit - u < 0 ? "neg" : "pos"}">${brl(c.limit - u)}</strong></div>`; }
    const yms = [...new Set(ap.filter(p => p.card === c && !p.ben).map(p => p.ym))].filter(ym => ym >= addM(o, -12) && ym <= addM(o, 12)).sort().reverse();
    const krow = ym => {
      const v = invTotal(c, ym, ap), st = ym > o ? "futura" : ym === o ? "aberta" : isPaid(c, ym) ? "paga ✓" : dueDate(c, ym) >= todayStr() ? "fechada" : "já venceu";
      return `<button class="krow" data-kym="${ym}"><span><b>Fatura de ${invLbl(ym)}</b><small>vence ${ddmm(dueDate(c, ym))} · ${st}</small></span><strong>${brl(v)}</strong>${ico("i-chev")}</button>`;
    }, fut = yms.filter(ym => ym > o).reverse(), pas = yms.filter(ym => ym <= o);
    if (pas.length) h += `<p class="glbl" style="margin:16px 4px 6px">Faturas deste cartão</p><div class="group">${pas.map(krow).join("")}</div>`;
    if (fut.length) h += `<details class="idet" style="margin-top:12px"><summary>Próximas faturas (${fut.length})</summary>${fut.map(krow).join("")}</details>`;
    if (!yms.length) h += `<p class="hint card">Nenhuma compra neste cartão ainda. Lance pelo + ou importe a fatura em Ajustes › Importar, no modo “Fatura do cartão”.</p>`;
    kshow = shownInv(c, ap, today); $("klist").textContent = "Ver fatura de " + mLong(invRef(kshow)).toLowerCase();
  }
  $("kbody").innerHTML = h; openD("kdlg");
}
$("kbody").onclick = e => {
  const y = e.target.closest("[data-kym]");
  if (y) { $("kdlg").close(); filter = "f:" + kcard.id; cur = invRef(y.dataset.kym); return setView("list"); }
  const b = e.target.closest("[data-kpay]"); if (b) markPaid(kcard.id, b.dataset.kpay);
};
$("kedit").onclick = () => { $("kdlg").close(); openCard(kcard); };
$("klist").onclick = () => { $("kdlg").close(); filter = kcard.ben ? "c:" + kcard.id : "f:" + kcard.id; if (!kcard.ben) cur = invRef(kshow); setView("list"); };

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
  if ($("sheet").open) { if (!editCard) pay = c.id; paintSheet(); }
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
    else if (pct < 20) out.push(["warn", "Este mês deve sobrar " + Math.round(pct) + "% da receita", "Uma meta comum é guardar 20% (" + brl(meta) + " neste mês). Faltam " + brl(meta - sobra) + " para chegar lá."]);
    else out.push(["good", "Este mês deve sobrar " + Math.round(pct) + "% da receita", "Está acima da meta comum de 20%. Se o mês fechar assim, sobram " + brl(sobra) + "."]);
  }

  // categoria que mais pesa
  // só gastos do dia a dia (variáveis): é onde dá para economizar
  const vc = s => { const o = {}; for (const p of s.ps) if (p.kind === "var") o[p.it.cat] = (o[p.it.cat] || 0) + p.v; return o; };
  const cats = {};
  for (const s of base) for (const [c, v] of Object.entries(vc(s))) cats[c] = (cats[c] || 0) + v / base.length;
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]), tot = sum(top, c => c[1]) || 1;
  if (top[0] && !M.hist.length) out.push(["info", top[0][0] + " é onde você mais gastou no dia a dia", "Em " + mLong(now).toLowerCase() + " foram " + brl(top[0][1]) + (M.curAtip ? " (mês atípico)" : "") + ". A sugestão de economia aparece quando fechar um mês normal."]);
  else if (top[0]) {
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
  const fixed = S.items.filter(x => x.rec && x.date.slice(0, 7) <= now && (!x.to || x.to >= now) && !cardOf(x.pay)?.ben);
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
const unent = t => t.replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&(#39|apos);/gi, "'").replace(/&nbsp;/gi, " ");
/* cabeçalho pode vir depois de linhas de título; o separador é o da própria linha de cabeçalho */
function findHead(lines) {
  for (let i = 0; i < Math.min(lines.length, 30); i++) for (const d of [";", "\t", ","]) {
    const h = splitCSV(lines[i], d).map(x => norm(x).replace(/\s+/g, " ").trim());
    if (h.length < 2 || h.some(x => parseDate(x))) continue;
    const iD = h.findIndex(x => /^(data|date|dt)\b/.test(x)); if (iD < 0) continue;
    const find = (re, no) => h.findIndex((x, k) => k !== iD && re.test(x) && !(no && no.test(x)));
    const iS = find(/saldo|balance/), iC = find(/^(valor )?(credito|entrada)s?\b/), iB = find(/^(valor )?(debito|saida)s?\b/);
    const noA = /saldo|balance|us\$|usd|dolar|cotacao/;
    let iA = find(/(valor|amount|montante|quantia).*(r\$|brl)/, noA); if (iA < 0) iA = find(/valor|amount|value|montante|quantia|^r\$$/, noA);
    if (iA === iC || iA === iB) iA = -1;
    if (iA < 0 && iC < 0 && iB < 0) continue;
    const noT = /^(data|date|dt)\b|tipo|codigo/;
    let iT = find(/descri|title|titulo|estabelec|historico|merchant|detalhe|memo/, noT); if (iT < 0) iT = find(/lancamento|transacao|nome/, noT);
    return { i, d, iD, iA, iC, iB, iS, iT, iP: find(/^parcela/), iK: find(/^(tipo|natureza|d\/c|c\/d)/), iI: find(/^(identificador|id|fitid)$/) };
  }
  return null;
}
function parseFile(text) {
  const rows = [];
  if (/<STMTTRN>/i.test(text)) {                               // OFX
    for (const blk of text.split(/<STMTTRN>/i).slice(1)) {
      const g = t => unent((blk.match(new RegExp("<" + t + ">([^<\\r\\n]*)", "i")) || [])[1]?.trim() || "");
      rows.push({ date: parseDate(g("DTPOSTED")), amount: parseAmt(g("TRNAMT")), desc: (g("MEMO") || g("NAME")).replace(/\s+/g, " "), id: g("FITID") });
    }
    rows.ofx = true;
    return rows;
  }
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return rows;
  const H = findHead(lines), f = lines[0], d = H ? H.d : f.includes(";") ? ";" : f.includes("\t") ? "\t" : ",";
  for (const l of lines.slice(H ? H.i + 1 : 0)) {
    const c = splitCSV(l, d);
    if (!H && d === ";" && c.length >= 3 && parseDate(c[0]) && isFinite(parseAmt(c[1]))) {   // formato do Atalho
      rows.push({ date: parseDate(c[0]), amount: parseAmt(c[1]), desc: c[2].replace(/\s+/g, " ").trim(), cardName: (c[3] || "").trim() });
      continue;
    }
    let date, amount = NaN, desc = "", bal = NaN, id = "";
    if (H) {
      date = parseDate(c[H.iD]) || lineDate(c[H.iD] || "", "")?.date || ""; desc = H.iT >= 0 ? c[H.iT] || "" : ""; id = H.iI >= 0 ? c[H.iI] || "" : "";
      if (H.iS >= 0) bal = parseAmt(c[H.iS]);
      if (H.iC >= 0 || H.iB >= 0) {                            // colunas separadas de crédito e débito
        const cr = H.iC >= 0 ? Math.abs(parseAmt(c[H.iC])) || 0 : 0, db = H.iB >= 0 ? Math.abs(parseAmt(c[H.iB])) || 0 : 0;
        if (cr || db) amount = Math.round((cr - db) * 100) / 100;
      }
      if (!isFinite(amount) && H.iA >= 0) amount = parseAmt(c[H.iA]);
      const k = H.iK >= 0 ? norm(c[H.iK]) : "";                // coluna D/C
      if (isFinite(amount) && /^(d|debito|saida)$/.test(k)) amount = -Math.abs(amount); else if (isFinite(amount) && /^(c|credito|entrada)$/.test(k)) amount = Math.abs(amount);
      if (!desc && H.iT < 0) desc = c.filter((x, k) => k !== H.iD && !parseDate(x) && !isNum(x)).sort((a, b) => b.length - a.length)[0] || "";
      if (!date && !isFinite(amount)) continue;                // linhas de rodapé
      if (/^\s*(saldo|sdo)\b(?!.*(atraso|rotativo))/i.test(desc)) { const v = isFinite(bal) ? bal : amount; if (isFinite(v)) rows.push({ mark: v, date }); continue; }
      if (/^\s*(sub)?total\b/i.test(desc || c[0])) continue;
      if (date && !isFinite(amount) && isFinite(bal)) { rows.push({ mark: bal, date }); continue; }
    } else {
      const k = c.findIndex(x => parseDate(x)); date = k >= 0 ? parseDate(c[k]) : "";
      for (let j = c.length - 1; j >= 0; j--) if (/^[-+−(]?\s*(R\$)?\s*[-−]?\d[\d.]*(,\d{1,2})?\)?\s*[-DC]?$/i.test(c[j]) && !parseDate(c[j])) { amount = parseAmt(c[j]); break; }
      desc = c.filter(x => !parseDate(x) && !isNum(x)).sort((a, b) => b.length - a.length)[0] || "";
    }
    desc = desc.replace(/\s+/g, " ").trim();
    if (!splitParc(desc)) {                                    // parcela em coluna separada ("Parcela 3/10", "3/10", "3 de 10")
      const pc = c.find((x, k) => k !== H?.iT && k !== H?.iD && !parseDate(x) && /^(parcela|parc\.?|cuota)?\s*\d{1,2}\s*(\/|de)\s*\d{1,2}$/i.test(x.trim()));
      if (pc) desc += " " + pc.trim();
    }
    rows.push({ date, amount, desc, bal, id });
  }
  // saldos (só linhas de marcação) saem da lista e viram referência para a conferência
  const out = rows.filter(r => r.mark == null);
  out.flow = rows;
  return out;
}
const hasOpt = ym => [...$("i-fat").options].some(o => o.value === ym);
const fatOpt = (c, ym) => `<option value="${ym}">Fatura de ${invLbl(ym)} (vence ${ddmm(dueDate(c, ym))})</option>`;
function fillInvSelect(isShortcut) {
  const c = cardOf($("i-card").value);
  $("i-fat").disabled = !c;
  if (!c) { $("i-fat").innerHTML = '<option value="">Pela data da compra</option>'; return; }
  const o = openYM(c);
  $("i-fat").innerHTML = '<option value="">Pela data da compra</option>' + [-6, -5, -4, -3, -2, -1, 0, 1].map(k => fatOpt(c, addM(o, k))).join("");
  $("i-fat").value = isShortcut ? "" : addM(o, -1);
}
/* ---------- modo da importação: fatura do cartão ou extrato da conta ---------- */
let impMode = "card";
function setImpMode(m) {
  impMode = m;
  $("iseg").querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.m === m));
  $("iCardWrap").hidden = m === "conta"; $("iTotWrap").hidden = m === "conta"; $("iMeWrap").hidden = m !== "conta";
}
$("iseg").onclick = e => {
  const b = e.target.closest("[data-m]"); if (!b || b.dataset.m === impMode) return;
  setImpMode(b.dataset.m);
  if (imp.lines) { const l = imp.lines; imp = parsePdf(l, impMode); fillTot(); }      // o PDF é lido de forma diferente em cada modo
  imp.forEach(r => { delete r.force; delete r.g; delete r.sel; }); imp.drop = new Set();
  if (imp.length) { if (impMode === "card") guessInv($("i-file").files[0]?.name); preview(); }
};
function detectMode(text, name) {
  if (/<BANKACCTFROM>/i.test(text)) return "conta";
  if (/<OFX>/i.test(text)) return /<CCACCTFROM>|<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(text) ? "card" : "conta";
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
function lineDate(s, ref) {                             // data no começo da linha: 15/11, 15/11/2026, 15 NOV, 15 de nov. de 2026
  let m, d, mo, y;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}|\d{2}))?(?!\d|,\d)/))) { d = +m[1]; mo = +m[2]; y = m[3]; }
  else if ((m = s.match(/^(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s*(?:de\s+)?(\d{4}))?(?![a-z])/i))) { d = +m[1]; mo = MON[m[2].toLowerCase()]; y = m[3]; }
  else return null;
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null;
  if (y) y = y.length === 2 ? "20" + y : y;
  else { const t = ref ? new Date(ref + "T12:00") : new Date(); y = t.getFullYear(); if (new Date(y, mo - 1, d) - t > (ref ? 5 : 45) * 864e5) y--; }
  return { date: y + "-" + pad(mo) + "-" + pad(d), rest: s.slice(m[0].length) };
}
const MONEY = /(^|\s)((?:[-−+]\s*R\$\s*|[-−+]?\s?(?:R\$\s*)?)[-−]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(\s?[DC](?![a-z])|\s?-)?(?=\s|$)/gi;
const FUT = /pr[oó]xim[ao]s?\s+faturas?|lan[cç]amentos futuros|parcelas futuras|parcelas a vencer|simula[cç][aã]o/i;
function parsePdf(lines, mode) {
  const rows = [], card = mode === "card", txt = lines.join("\n"), hasSaldo = !card && /saldo/i.test(txt), hasDoc = /doc?to\./i.test(txt);
  let due = "", m0 = txt.match(/vencimento[^\d\n]{0,40}\n?[^\d\n]{0,40}(\d{2}\/\d{2}\/\d{2,4}|\d{1,2}\s+(?:de\s+)?[a-zç]{3,9}\.?\s+(?:de\s+)?\d{4})/i);
  if (m0) due = lineDate(m0[1])?.date || "";
  const money = re => { const m = txt.match(re); return m ? Math.abs(parseAmt(m[m.length - 1])) : null; };
  if (card) {
    rows.due = due;
    rows.tot = money(/(?:total (?:da|desta|de sua) (?:sua )?fatura(?: atual)?|valor (?:total )?(?:da|desta) (?:sua )?fatura|total a pagar|valor a pagar)(?! anterior)[^\d\n]{0,40}\n?[^\d\n]{0,20}((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i);
    rows.prev = money(/(?:saldo anterior|(?:total da |saldo da )?fatura anterior)[^\d\n]{0,40}((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i);
  } else {
    const sg = re => { const m = txt.match(re); return m ? parseAmt(m[1]) : null; };
    rows.s0 = sg(/saldo (?:inicial|anterior)[^\d\n\-−]{0,30}([-−]?\s*(?:R\$\s*)?[-−]?[\d.]+,\d{2}-?)/i);
    rows.s1 = sg(/saldo final(?: do per[ií]odo)?[^\d\n\-−]{0,30}([-−]?\s*(?:R\$\s*)?[-−]?[\d.]+,\d{2}-?)/i);
  }
  let lastDate = "", sec = 0, fut = false, pend = null, prevTxt = "", cont = 0;
  const all = lines.flatMap(l => l.replace(/(,\d{2}-?)\t(?=\d{2}\/\d{2}\s)/g, "$1\n").split("\n"));    // duas colunas na mesma linha
  for (const raw of all) {
    let s = raw;
    const dt = lineDate(s, card ? due : ""); if (dt) { lastDate = dt.date; s = dt.rest; }
    s = s.replace(/\t/g, "  ").trim();
    if (dt) pend = null;
    if (card && !dt) {
      // valor sozinho numa linha abaixo da data e da descrição (estorno do Nubank)
      const only = pend && s.match(/^[-−+]?\s*(?:R\$\s*)?[-−]?[\d.]+,\d{2}\s?-?$/);
      if (only) { const v = Math.abs(parseAmt(only[0].replace(/[−+\-]/g, ""))), neg = /[-−]/.test(only[0]); if (v) rows.push({ date: pend.date, amount: neg ? -v : v, desc: pend.desc, unk: !neg, crd: false, bal: NaN }); pend = null; continue; }
      if (rows.length && s.length < 90 && FUT.test(s)) { fut = true; continue; }
      if (/^(lan[cç]amentos|transa[cç][oõ]es|compras)\b/i.test(s) && !FUT.test(s)) fut = false;
      continue;                                              // na fatura, só vale linha que tem a própria data
    }
    if (fut) { rows.fut = (rows.fut || 0) + 1; continue; }
    if (!card) {
      if (/total de entradas/i.test(s) || !dt && /^(entradas|cr[eé]ditos?)\s*(R\$|[+\-]?\s*[\d.,]+|$)/i.test(s)) { sec = 1; continue; }
      if (/total de sa[ií]das/i.test(s) || !dt && /^(sa[ií]das|d[eé]bitos?)\s*(R\$|[+\-]?\s*[\d.,]+|$)/i.test(s)) { sec = -1; continue; }
    }
    if (/^\W*(saldo|total|subtotal|vencimento|data|limite)\b|\bsaldo (do dia|final|inicial|anterior|dispon|em conta)|limite (total|dispon|de cr)|pagamento m[ií]nimo|valor da fatura|total da fatura|cota[cç][aã]o/i.test(s) && !/saldo em atraso/i.test(s)) continue;
    const ms = [...s.matchAll(MONEY)];
    if (!ms.length) {
      if (card) pend = { date: lastDate, desc: s };
      else if (/^(tem alguma|caso a solu|ouvidoria|extrato gerado|o saldo l|n[aã]o nos resp|asseguramos|cnpj|movimenta|\d+ de \d+$)/i.test(s)) cont = 9;
      else if (!dt && rows.length && lastDate === rows[rows.length - 1].date && cont++ < 3 && !hasDoc) rows[rows.length - 1].desc += " " + s;   // nome de quem recebeu vem na linha de baixo
      prevTxt = s; continue;
    }
    if (!lastDate) continue;
    // com texto de outra coluna à direita, vale o primeiro valor da linha
    const two = hasSaldo && ms.length >= 2, m = two ? ms[ms.length - 2] : card ? ms.find((x, i) => !ms[i + 1] || /^\s{2,}[A-Za-zÀ-ú]{3}/.test(s.slice(x.index + x[0].length))) : ms[ms.length - 1];
    let desc = s.slice(0, card ? ms[0].index : m.index).replace(/R\$\s*$/, "").replace(/\s+/g, " ").replace(/[\s\-–]+$/, "").replace(/\s(US\$|USD|EUR|BRL)$/i, "").trim();
    desc = desc.replace(/^[•·.*]{2,}\s*\d{4}\s+/, "");                       // "•••• 1111 Loja"
    if (two && prevTxt && /^\d*$/.test(desc)) desc = prevTxt;
    if (desc.length < 2 || /^[\d\s.,\/-]+$/.test(desc)) continue;
    if (card && /^((a|até)\s+)?\d{1,2}\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)$/i.test(desc)) continue;    // "27 JAN a 24 FEV"
    cont = 0; prevTxt = "";
    const tok = m[2], suf = (m[3] || "").trim().toUpperCase();
    const v = Math.abs(parseAmt(tok.replace(/[−+\-]/g, "")));
    if (!(v > 0)) continue;
    const word = card ? 0 : /enviad[oa]|compra no|saque/i.test(desc) ? -1 : /recebid[oa]/i.test(desc) ? 1 : 0;
    const sg = /[-−]/.test(tok) || suf === "D" || suf === "-" ? -1 : /\+/.test(tok) || suf === "C" ? 1 : word || sec;
    rows.push({ date: lastDate, amount: sg ? sg * v : v, desc, unk: !sg, crd: suf === "C", bal: two ? parseAmt(ms[ms.length - 1][0]) : NaN });
  }
  if (!card) {                                             // sem sinal no arquivo: o saldo diz se entrou ou saiu
    let b = rows.s0;
    for (const r of rows) { if (!isFinite(r.bal)) continue; const d = Math.round((r.bal - b) * 100) / 100; if (b != null && r.unk && cent(Math.abs(d), Math.abs(r.amount))) { r.amount = d; r.unk = false; } b = r.bal; }
  } else if (rows.tot) {                                   // linha com o nome do titular e o total: não é compra
    const oth = sum(rows.filter(r => !cent(r.amount, rows.tot) && !/^pag/i.test(r.desc)), r => r.unk && REFUND.test(r.desc) ? -r.amount : r.amount);
    if (cent(oth, rows.tot)) for (let i = rows.length; i--;) if (cent(rows[i].amount, rows.tot)) rows.splice(i, 1);
  }
  rows.pdf = true; rows.lines = lines; if (!card) rows.flow = rows.slice();
  return rows;
}

/* ---------- regras financeiras ---------- */
const IN_RE = /recebid|recebiment|cr[eé]dito|sal[aá]rio|dep[oó]sito|estorno|reembolso|devolu|rendiment|proventos/i;
const REFUND = /estorn|devolu|reembols|cancelamento|chargeback/i;
const UTIL = /vivo|claro|\btim\b|\boi\b|\bnet\b|enel|cemig|copel|cpfl|light|sabesp|energia|luz|agua|\bgas\b|internet|telefon|celular/;
const RESERVA = /aplicac|resgate|\brdb\b|\bcdb\b|\blci\b|\blca\b|tesouro direto|tesouro (selic|ipca|pre)|investiment|caixinha|porquinho|dinheiro (guardad|reserv)|cofrinho|entre contas|mesma titularidade|transf.*propria/;
function cleanDesc(t) {                                // "Compra no débito - PADARIA CENTRAL" → "Padaria Central"
  let d = t.replace(/^(transfer[eê]ncia (recebida|enviada)( pelo pix)?|pix (recebido|enviado)|ted (recebida|enviada)|doc (recebido|enviado)|compra (no|com cart[aã]o de) d[eé]bito( via \w+)?|pagamento de boleto( efetuado)?|pag(to)?\.? boleto|d[eé]bito autom[aá]tico|pagamento|pix|ted)\b[\s:\-–]*/i, "").trim();
  d = d.replace(/\s+-\s+[•*.\d][•*.\d\/-]{6,}.*$/, "").trim();            // tira CPF/CNPJ e dados da conta de quem recebeu
  if (d.length < 2) d = t;
  if (d === d.toUpperCase() && /[A-Z]/.test(d)) d = d.toLowerCase().replace(/(^|[\s\-\/*])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());
  return d;
}
/* pagamento de fatura de cartão no extrato (não é gasto: as compras já contam na fatura) */
function isBill(desc) {
  const n = norm(desc);
  if (/cartorio|cartao de debito|compra no debito/.test(n) || UTIL.test(n) && !/cart(ao|oes)/.test(n)) return false;
  if (/\bfatura\b|\bfat\b/.test(n)) return true;
  // boleto ou Pix para o próprio banco do cartão: provável fatura, mas pergunta
  if (/^(nu pagamentos|nubank|banco next|(banco|bco) bradesco|bradesco cart|bradescard)/.test(norm(cleanDesc(desc)).replace(/^.*?\bdes: ?/, ""))) return "ask";
  if (/\bpix\b|transfer/.test(n)) return false;
  return /cart(ao|oes) (de )?cred|pag\w*\.? (de |do )?cart(ao|oes)\b|(boleto|pag\w*|pgto).*(nu pagamentos|nubank|cartoes)|gastos? (com )?cart/.test(n);
}
const days = (a, b) => Math.abs(new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5;
const cent = (a, b) => Math.abs(a - b) < .005;
const words = t => norm(t).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^(compra|pagamento|conta|mensal|cartao|debito|credito|boleto|brasil|ltda|loja)$/.test(w));
const shareWord = (a, b) => { const w = words(b); return words(a).some(x => w.includes(x)); };
/* nomes que você usa × nomes que aparecem no banco */
const CONC = [[/luz|energia|eletric/, /enel|cemig|copel|light|cpfl|energia|eletro|equatorial|energisa|coelba|celpe|cosern|elektro|edp\b/], [/agua|saneam/, /sabesp|copasa|sanepar|cedae|embasa|compesa|caesb|corsan|saneam/],
  [/internet|celular|telefone|wifi|wi-fi|plano/, /vivo|telefonica|claro|\btim\b|\boi\b|\bnet\b|fibra|telecom/], [/\bgas\b/, /comgas|ultragaz|naturgy|liquigas|supergasbras/],
  [/academia/, /smart ?fit|bluefit|gym|academia|wellhub|totalpass/], [/aluguel/, /aluguel|imobili|quinto ?andar/], [/condominio/, /condom/], [/salario|trabalho|empresa/, /salario|folha|proventos|remunera|pagto sal/]];
function nameHit(mine, bank) {
  const a = norm(mine), b = norm(bank);
  return a.split(/[^a-z0-9]+/).some(w => w.length >= 4 ? !/^(conta|casa|fixa|mensal|pagamento|cartao|plano|receita)$/.test(w) && b.includes(w) : w.length === 3 && new RegExp("\\b" + w + "\\b").test(b)) || CONC.some(c => c[0].test(a) && c[1].test(b));
}
const tail = k => k.slice(k.lastIndexOf("|", k.lastIndexOf("|") - 1));      // data e valor da linha
/* a conta fixa ainda não recebeu outro lançamento do banco naquele mês */
const ovFree = (x, ym, key) => { const ks = Object.keys(x.ov?.[ym]?.l || {}).filter(k => k !== "x"); return !ks.length || ks.some(k => tail(k) === tail(key)); };
/* duas linhas iguais no mesmo arquivo são duas compras: a segunda ganha "#2" */
const uniq = L => { const n = {}; for (const l of L) { const c = n[l.key] = (n[l.key] || 0) + 1; if (c > 1) l.key += "#" + c; } };
const rowKey = r => [r.id || nk(r.desc), r.date, r.amount.toFixed(2)].join("|");

/* "Loja - Parcela 3/10", "LOJA PARC 03/10", "Loja (3/10)", "Loja 3 de 10", "LOJA 03/10 SAO PAULO" → parcela 3 de 10 */
function splitParc(desc) {
  desc = desc.replace(/([A-Za-z*.])(\d{2}\/\d{2})(?=\s|$)/, "$1 $2");          // "CURS09/12 Brasilia"
  const mk = (i, n, base) => n >= 2 && n <= 48 && i >= 1 && i <= n && base ? { i, n, base } : null;
  let m = desc.match(/\s*[-–—(]*\s*(parcela|parc\.?|pc|cuota)?\s*(\d{1,2})\s*(\/|\bde\b)\s*(\d{1,2})\s*\)?\s*$/i);
  if (m && m.index > 0) return mk(+m[2], +m[4], desc.slice(0, m.index).replace(/[\s\-–—]+$/, "").trim());
  m = desc.match(/\s[-–(]?\s*(?:parcela|parc\.?)?\s*(\d{2})\/(\d{2})\)?\s+(?=[A-Za-z])/i);
  return m && m.index > 0 ? mk(+m[1], +m[2], (desc.slice(0, m.index) + " " + desc.slice(m.index + m[0].length)).trim()) : null;
}
/* categoria que você já usou para a mesma loja; senão, palpite pelo nome */
function catFor(desc) {
  const k = nk(desc); let best = null;
  for (const x of S.items) if (nk(x.desc) === k && (!best || (x.ts || 0) > (best.ts || 0))) best = x;
  return best ? best.cat : guessCat(desc);
}

/* ---------- fatura: o que fazer com cada linha ---------- */
function classCard(valid, card, inv) {
  const used = new Set(), c0 = cardOf(card), credit = c0 && !c0.ben;
  const PAY = /^pag(amento|to)?\b(?!\s*\*)|^pgto|pagamento (recebido|efetuado|de fatura|da fatura)|obrigad[oa] pelo pag/i, isPay = r => PAY.test(r.desc) && (!/boleto/i.test(r.desc) || /^pag\w*\.?\s+boleto\s+banc/i.test(r.desc));
  // sinal das compras no arquivo: o contrário do sinal dos pagamentos; sem pagamento, o mais comum
  const pays = valid.filter(r => isPay(r) && !imp.pdf && /recebid|efetuad|fatura|obrigad|^pagamento$/i.test(r.desc)), rest = valid.filter(r => !isPay(r));
  const neg = rest.filter(r => r.amount < 0).length, pos = rest.length - neg;
  const sign = imp.pdf ? 1 : pays.length ? -Math.sign(pays[0].amount) : neg > pos || (neg === pos && imp.ofx) ? -1 : 1;
  const match = n => { n = nk(n); return n ? S.cards.find(c => { const m = nk(c.name); return m && (n.includes(m) || m.includes(n)); }) : null; };
  const L = valid.map(r => ({ r, amt: Math.abs(r.amount), isCr: r.crd || Math.sign(r.amount) !== sign, key: rowKey(r), pay: r.cardName && match(r.cardName)?.id || card }));
  uniq(L);
  const put = (l, st, cls, op, ask) => { Object.assign(l, { st, cls, op, ask }); };
  const invOf = l => inv && l.pay === card ? inv : cardOf(l.pay) && !cardOf(l.pay).ben ? dueYM(cardOf(l.pay), l.r.date) : "";
  const pool = l => S.items.filter(x => !used.has(x.id) && !x.rec && x.pay === l.pay);
  const todo = [];
  for (const l of L) {
    const r = l.r, d = r.desc, f = r.force;
    l.v = l.isCr ? -l.amt : l.amt;
    if (f === "skip") { put(l, "Não conta (você escolheu)", "skip", null); continue; }
    if (f === "refund") { l.v = -l.amt; l.t = "one"; todo.push(l); continue; }
    if (f === "buy") { l.v = l.amt; l.t = "one"; todo.push(l); continue; }
    if (isPay(r) && (l.isCr || imp.pdf || /recebido|fatura/i.test(d))) { l.pago = l.amt; put(l, "Pagamento da fatura anterior: não conta", "skip", null); continue; }
    if (/saldo (em atraso|anterior|restante|rotativo|financiado)|cr[eé]dito de atraso|valor em atraso|fatura anterior/i.test(d)) { put(l, "Saldo da fatura anterior: não é gasto novo", "skip", null); continue; }
    if (/parcelamento (de |da )?fatura|fatura parcelada|parc\w* fatura/i.test(d)) { put(l, "Parcelamento de fatura: é dívida antiga, as compras já contaram", "skip", null, true); continue; }
    if (imp.pdf && r.unk && (REFUND.test(d) || /^cr[eé]dito (de|por|ref)/i.test(d))) l.v = -l.amt;
    l.t = l.v < 0 ? "one" : "x"; todo.push(l);
  }
  // 1ª passada: parcelas e lançamentos idênticos já existentes
  for (const l of todo) {
    const r = l.r, c = cardOf(l.pay), pc = l.t !== "one" && c && !c.ben ? splitParc(r.desc) : null, im = invOf(l);
    if (pc) {
      const start = addM(im, -(pc.i - 1)), tol = Math.max(.05, pc.n * .01) + .001;
      const same = x => x.n === pc.n && Math.abs(x.amount / x.n - l.amt) <= tol, st = x => x.inv || dueYM(c, x.date), nm = x => nk(x.desc) === nk(pc.base) || shareWord(x.desc, pc.base);
      const P = pool(l).filter(x => x.n > 1 && same(x));
      const hit = P.find(x => nm(x) && st(x) === start) || P.find(x => nm(x) && Math.abs(mdiff(st(x), start)) === 1), like = hit ? null : P.find(x => !x.imp && st(x) === start);
      // parcelas soltas de importações antigas ("Loja - Parcela 2/10" como compra única)
      const old = S.items.filter(x => !used.has(x.id) && x.pay === l.pay && (!x.n || x.n === 1) && !x.rec && cent(x.amount, l.amt) && (o => o && o.n === pc.n && nk(o.base) === nk(pc.base))(splitParc(x.desc || "")));
      old.forEach(x => used.add(x.id));
      const lab = "Parcela " + pc.i + "/" + pc.n, h = hit || like;
      // compra parcelada que o Apple Pay anotou pelo valor cheio: vira a mesma compra em n vezes
      const apx = h ? null : pool(l).filter(x => x.ap && (x.n || 1) === 1 && Math.abs(x.amount - l.amt * pc.n) <= pc.n * .01 + .001 && (shareWord(x.desc, pc.base) || days(x.date, r.date) <= 3)).sort((a, b) => days(a.date, r.date) - days(b.date, r.date))[0];
      if (apx) { used.add(apx.id); put(l, lab + ": é a compra “" + (apx.desc || apx.cat) + "” do Apple Pay, agora em " + pc.n + "x", "dup", { t: "parc", id: apx.id, start, i: pc.i, v: l.amt, n: pc.n, rm: old.map(x => x.id) }, !shareWord(apx.desc, pc.base)); continue; }
      if (h) { used.add(h.id); put(l, lab + ": compra já está no app" + (like ? " como “" + (h.desc || h.cat) + "”?" : st(h) !== start ? " (mês corrigido)" : ""), "dup", { t: "parc", id: h.id, start, i: pc.i, v: l.amt, rm: old.map(x => x.id) }, !!like); continue; }
      put(l, lab + " → compra de " + pc.n + "x de " + brl(l.amt) + (pc.n > pc.i ? " (faltam " + (pc.n - pc.i) + ")" : " (última)"), "parc", { t: "new", rm: old.map(x => x.id), it: { amount: Math.round(l.amt * pc.n * 100) / 100, desc: pc.base, n: pc.n, inv: start, pv: { [pc.i]: l.amt }, cat: old[0]?.cat } });
      continue;
    }
    const P = pool(l).filter(x => (x.n || 1) === 1), x = P.find(x => x.k === l.key) || P.find(x => cent(x.amount, l.v) && x.date === r.date && nk(x.desc) === nk(r.desc));
    if (x) { used.add(x.id); const mv = credit && inv && l.pay === card && (x.inv || dueYM(c0, x.date)) !== inv; put(l, "Já está no app" + (mv ? " (fatura corrigida)" : ""), "dup", { t: "keep", id: x.id, inv: l.pay === card ? inv : "" }); }
  }
  // 2ª: contas fixas do cartão (primeiro pelo nome, depois pelo valor exato)
  if (!imp.some(r => r.cardName)) for (const byName of [true, false]) for (const l of todo) {
    if (l.op || l.v < 0 || l.r.force) continue;
    const im = invOf(l); if (!im) continue;
    const c = S.items.filter(x => x.rec && x.pay === l.pay && !used.has(x.id) && ovFree(x, im, l.key) && parts(x).some(p => p.ym === im) && (byName ? nameHit(x.desc || x.cat, l.r.desc) && l.amt < x.amount * 2.5 && l.amt > x.amount * .4 : cent(x.amount, l.amt)))
      .sort((a, b) => Math.abs(a.amount - l.amt) - Math.abs(b.amount - l.amt))[0];
    if (c) { used.add(c.id); put(l, "É a sua conta fixa “" + (c.desc || c.cat) + "”" + (cent(c.amount, l.amt) ? "" : ": neste mês vale " + brl(l.amt)) + (byName ? "" : "?"), "dup", { t: "fix", id: c.id, ym: im, v: l.amt }, !byName); }
  }
  // 3ª: mesmo valor em data próxima (lançado à mão ou pelo Apple Pay) → pergunta
  for (const l of todo) {
    if (l.op) continue;
    const x = l.r.force ? null : pool(l).filter(x => (x.n || 1) === 1 && cent(x.amount, l.v) && days(x.date, l.r.date) <= 3 && (!x.imp || x.ap || x.date === l.r.date && shareWord(x.desc, l.r.desc))).sort((a, b) => days(a.date, l.r.date) - days(b.date, l.r.date))[0];
    const sure = x?.ap && (x.date === l.r.date || shareWord(x.desc, l.r.desc));      // veio do Apple Pay com o mesmo valor: é a mesma compra
    if (x) { used.add(x.id); put(l, sure ? "Já veio pelo Apple Pay (" + ddmm(x.date) + ")" : "Parece o “" + (x.desc || x.cat) + "” de " + ddmm(x.date) + " que já está no app", "dup", { t: "keep", id: x.id, inv: l.pay === card ? inv : "" }, !sure); continue; }
    const ben = cardOf(l.pay)?.ben;
    put(l, ben ? "Benefício (não conta)" : l.v < 0 ? "Estorno: abate da fatura" : "Compra à vista", ben ? "skip" : l.v < 0 ? "in" : "ok", { t: "new", it: { amount: l.v, desc: l.r.desc, n: 1, inv: credit && l.pay === card && inv ? inv : undefined } });
  }
  return L;
}

/* ---------- extrato: o que fazer com cada linha ---------- */
function classConta(valid) {
  const used = new Set(), usedRec = new Set(), put = (l, st, cls, b, op, ask) => Object.assign(l, { st, cls, b, op, ask });
  const me = norm(S.me || "").split(/[^a-z]+/).filter(w => w.length >= 3 && !/^(dos|das)$/.test(w)), ap = allParts();
  const isMe = d => { const n = norm(d), h = w => new RegExp("\\b" + w + "\\b").test(n); return me.length >= 2 && h(me[0]) && h(me[me.length - 1]); };
  const L = valid.map(r => { const v = r.unk ? (IN_RE.test(r.desc) ? 1 : -1) * Math.abs(r.amount) : r.amount; return { r, v, amt: Math.abs(v), key: rowKey(r), ym: r.date.slice(0, 7), cd: cleanDesc(r.desc) }; });
  uniq(L);
  const pcr = new Set();                                 // Pix no crédito: entra e sai da conta, e a compra vem na fatura
  for (const a of L) if (a.v > 0 && /valor adicionado na conta por cart/.test(norm(a.r.desc))) { pcr.add(a); const b = L.find(o => o.v < 0 && !pcr.has(o) && cent(o.amt, a.amt) && days(o.r.date, a.r.date) <= 1); if (b) pcr.add(b); }
  const exact = (P, l, v) => P.find(x => x.k === l.key) || P.find(x => cent(x.amount, v) && x.date === l.r.date && nk(x.desc) === nk(l.cd));
  const inP = () => S.incomes.filter(x => !x.rec && !used.has(x.id)), outP = () => S.items.filter(x => !x.rec && !cardOf(x.pay) && !used.has(x.id));
  for (const l of L) {
    const f = l.r.force, n = norm(l.r.desc);
    if (f === "skip" || !f && imp.noK?.has(l.key)) { put(l, "Não entra (você desmarcou)", "skip", "off"); continue; }
    const xi = l.v > 0 ? exact(inP(), l, l.amt) : null, xo = exact(outP(), l, -l.v);
    if (!f && (xi || xo)) { used.add((xi || xo).id); put(l, "Já está no app", "dup", "dup"); continue; }
    if (f) continue;
    if (pcr.has(l)) { put(l, "Pix no crédito: conta só na fatura", "skip", "own"); continue; }
    if (isMe(l.r.desc)) { put(l, "Transferência entre suas contas: não conta", "skip", "own"); continue; }
    if (l.v < 0) {
      const same = S.cards.some(c => !c.ben && [0, 1, -1].some(k => { const ym = addM(l.ym, k), t = invTotal(c, ym, ap); return t > 0 && cent(t, l.amt) && days(dueDate(c, ym), l.r.date) <= 12; }));
      const bl = isBill(l.r.desc);
      if (bl || same && /boleto|pag|pgto|deb/.test(n)) {
        const has = same || S.cards.some(c => !c.ben && [0, 1].some(k => invTotal(c, addM(l.ym, k), ap) > 0));
        put(l, "Pagamento de fatura do cartão: não conta de novo" + (has ? "" : ". Falta importar essa fatura"), "skip", "bill", null, !has || bl === "ask" && !same); continue;
      }
    }
    if (/rendiment|dividendo|juros sobre capital/.test(n) && l.v > 0 || /\bdarf\b|\bgru\b|imposto/.test(n)) continue;
    if (RESERVA.test(n) || /poupanca/.test(n) && !/pix|transf|ted|boleto/.test(n)) put(l, l.v < 0 ? "Dinheiro guardado: não é gasto" : "Resgate do que estava guardado: não é receita", "skip", "inv");
  }
  // fixas: primeiro pelo nome, depois valor exato, depois valor parecido perto do dia
  for (const pass of [0, 1, 2]) for (const l of L) {
    if (l.st || l.r.force || REFUND.test(l.r.desc)) continue;
    const inc = l.v > 0, list = (inc ? S.incomes : S.items.filter(x => !cardOf(x.pay))).filter(x => x.rec && x.date.slice(0, 7) <= l.ym && (!x.to || x.to >= l.ym));
    const near = x => l.amt < x.amount * 2.5 && l.amt > x.amount * (inc ? .1 : .4), dd = x => Math.abs(+x.date.slice(8, 10) - +l.r.date.slice(8, 10));
    const c = list.filter(x => (pass === 0 && inc || !usedRec.has(x.id + l.ym) && ovFree(x, l.ym, l.key)) && (pass === 0 ? nameHit(x.desc || x.cat, l.r.desc) && near(x) : pass === 1 ? cent(x.amount, l.amt) : Math.abs(x.amount - l.amt) <= x.amount * .03 && Math.min(dd(x), 30 - dd(x)) <= 5))
      .sort((a, b) => Math.abs(a.amount - l.amt) - Math.abs(b.amount - l.amt))[0];
    if (!c) continue;
    usedRec.add(c.id + l.ym);
    put(l, "É a sua " + (inc ? "receita" : "conta") + " fixa “" + (c.desc || c.cat || "Receita") + "”" + (cent(c.amount, l.amt) ? "" : ": neste mês vale o valor do banco"), "dup", "rec", { t: inc ? "incfix" : "fix", id: c.id, ym: l.ym, v: l.amt }, pass > 0 && !nameHit(c.desc || c.cat, l.r.desc));
  }
  for (const l of L) {
    if (l.st) continue;
    const f = l.r.force, refund = f === "refund" || !f && l.v > 0 && REFUND.test(l.r.desc), inc = f === "in" || !f && l.v > 0 && !refund;
    const P = f ? [] : (inc ? inP() : outP()).filter(x => cent(x.amount, inc ? l.amt : -l.v) && days(x.date, l.r.date) <= 3 && (!x.imp || x.ap || x.date === l.r.date && shareWord(x.desc, l.cd)));
    if (P[0]) { used.add(P[0].id); put(l, "Parece o “" + (P[0].desc || P[0].cat || "Receita") + "” de " + ddmm(P[0].date) + " que já está no app", "dup", "dup", { t: "keep", id: P[0].id }, true); continue; }
    if (inc) { put(l, "Receita", "in", "in", { t: "inc", it: { amount: l.amt, desc: l.cd } }); continue; }
    const pay = /\bpix\b/i.test(l.r.desc) ? "pix" : /saque/i.test(l.r.desc) ? "dinheiro" : "debito", v = refund ? -l.amt : l.amt;
    const orig = refund ? L.find(o => o.v < 0 && cent(o.amt, l.amt)) : null, cat = catFor(orig ? orig.cd : l.cd) === "Outros" ? guessCat(l.r.desc) : catFor(orig ? orig.cd : l.cd);
    put(l, refund ? "Reembolso: abate dos gastos" : "Gasto · " + (CASH.find(c => c[0] === pay)?.[1] || "") + " · " + cat + (pay === "dinheiro" ? ". Se você lança à mão o que paga em dinheiro, marque “Não contar”" : ""), refund ? "in" : "ok", refund ? "ref" : "out", { t: "new", it: { amount: v, desc: l.cd, n: 1, cat, pay } });
  }
  return L;
}

/* aplica a importação numa cópia; a mesma função serve para simular a conferência e para gravar */
function applyImp(L, stamp, drop, due) {
  const items = JSON.parse(JSON.stringify(S.items)), incomes = JSON.parse(JSON.stringify(S.incomes)), touched = new Set(), rm = new Set();
  const fresh = new Set();
  const ov = (x, ym, key, v) => {
    const o = (x.ov ||= {})[ym] ||= { l: {} };
    // mesma linha vinda de outro formato de arquivo (CSV e depois OFX): substitui em vez de somar
    for (const k of Object.keys(o.l)) if (k !== key && tail(k) === tail(key) && !fresh.has(x.id + ym + k)) delete o.l[k];
    o.imp = stamp; o.l[key] = v; fresh.add(x.id + ym + key);
  };
  for (const l of L) {
    const o = l.op; if (!o) continue;
    (o.rm || []).forEach(id => rm.add(id));
    const x = o.id && (items.find(y => y.id === o.id) || incomes.find(y => y.id === o.id)); if (x) touched.add(x.id);
    if (o.t === "new") { const it = { id: uid(), cat: catFor(o.it.desc), pay: l.pay, ...JSON.parse(JSON.stringify(o.it)), date: l.r.date, ts: stamp, imp: stamp, k: l.key }; if (!it.cat) it.cat = catFor(it.desc); if (l.r.cardName != null) it.ap = 1; items.push(it); }
    else if (o.t === "inc") incomes.push({ id: uid(), ...o.it, date: l.r.date, rec: false, ts: stamp, imp: stamp, k: l.key });
    else if (o.t === "keep" && x) { x.k ||= l.key; if (o.inv) x.inv = o.inv; }
    else if (o.t === "parc" && x) { if (o.n) x.n = o.n; x.inv = o.start; (x.pv ||= {})[o.i] = o.v; }
    else if ((o.t === "fix" || o.t === "incfix") && x) ov(x, o.ym, l.key, o.v);
  }
  for (const id of drop || []) { const x = items.find(y => y.id === id); if (x?.rec) ov(x, due, "x", 0); else rm.add(id); }
  return { items: items.filter(x => !rm.has(x.id)), incomes, touched };
}

/* ---------- prévia e conferência com o banco ---------- */
const OPTS = { card: [["buy", "Compra"], ["refund", "Estorno"], ["skip", "Não contar"]], conta: [["out", "Gasto"], ["in", "Receita"], ["refund", "Reembolso"]] };
const inApp = l => impMode === "conta" ? l.b === "dup" && !l.ask : l.cls === "dup" && !l.ask;      // já lançado antes: não há o que escolher
const isOn = l => l.cls !== "skip";
/* o seletor só aparece na dúvida, quando você já mudou a linha ou ao tocar nela */
function lineHtml(l, i) {
  const conta = impMode === "conta", same = l.ask && l.op && l.op.id, sel = (l.ask || l.r.sel || l.r.force && l.r.force !== "skip") && !(conta && (!isOn(l) && !l.ask || inApp(l)));
  const opts = OPTS[impMode].filter(o => !(same && o[0] === (conta ? l.v > 0 ? "in" : "out" : l.v < 0 ? "refund" : "buy"))), other = conta ? l.v > 0 ? "in" : "out" : l.v < 0 ? "refund" : "buy";
  const o = (v, t) => `<option value="${v}"${(l.r.force || "") === v ? " selected" : ""}>${t}</option>`;
  return `<div class="il ${l.cls}${l.ask ? " ask" : ""}${conta ? " ck" : ""}">${conta ? `<label class="ckb"><input type="checkbox" data-c="${i}" aria-label="Contar ${esc(l.r.desc || "este lançamento")}"${isOn(l) ? " checked" : ""}${inApp(l) ? " disabled" : ""}></label>` : ""}<span>${ddmm(l.r.date)}</span><b data-t="${i}">${esc(l.r.desc || "(sem descrição)")}</b><em data-t="${i}">${brl(l.v)}</em><small data-t="${i}">${esc(l.st)}</small>
  ${sel ? `<select data-l="${i}" aria-label="Como tratar este lançamento">${o("", same ? "É o mesmo, não repetir" : l.ask ? "Está certo" : "Automático")}${same ? o(other, "É outro, somar") : ""}${opts.map(([v, t]) => o(v, t)).join("")}</select>` : ""}</div>`;
}
const GRP = [["ask", "Confirme", true], ["on", "Vão entrar", true], ["off", "O app deixou de fora", false], ["dup", "Já estavam no app", false]];
function linesHtml(L) {
  const conta = impMode === "conta"; imp.go ||= {};
  for (const l of L) l.r.g ||= l.ask ? "ask" : inApp(l) ? "dup" : isOn(l) ? "on" : "off";        // o grupo não muda quando você marca ou desmarca
  const free = L.filter(l => !inApp(l));
  return (conta && free.length ? `<div class="ckall"><b>${free.filter(isOn).length} de ${free.length} marcadas</b><button type="button" class="link" data-all="off">Desmarcar todas</button><button type="button" class="link" data-all="auto">Automático</button></div>` : "") +
    GRP.map(([k, t, open]) => { const G = L.map((l, i) => [l, i]).filter(x => x[0].r.g === k); return G.length ? `<details class="idet" data-g="${k}"${imp.go[k] ?? open ? " open" : ""}><summary>${t} (${G.length})<em>${brl(sum(G, x => x[0].v))}</em></summary>${G.map(x => lineHtml(x[0], x[1])).join("")}</details>` : ""; }).join("");
}
const kv = (a, b, cls = "") => `<div class="kv ${cls}"><span>${a}</span><b>${b}</b></div>`;
function preview() {
  const card = $("i-card").value, inv = $("i-fat").value, c = cardOf(card), isC = impMode === "card";
  imp.drop ||= new Set(); imp.noK ||= new Set(S.noK || []);
  const valid = imp.filter(r => r.date && isFinite(r.amount) && r.amount !== 0), bad = imp.filter(r => !valid.includes(r) && !(r.amount === 0 && r.date));
  const L = imp.L = isC ? classCard(valid, card, inv) : classConta(valid);
  const notes = [], top = $("idlg").scrollTop;
  $("iafter").hidden = !L.length; $("ihint").hidden = !!L.length;
  $("iwhat").textContent = isC ? c ? inv ? "Fatura " + c.name + " de " + mLong(invRef(inv)).toLowerCase() + " · vence " + ddmm(dueDate(c, inv)) : "Compras no " + c.name + ", cada uma na fatura da sua data" : "Compras em " + (CASH.find(x => x[0] === card)?.[1] || "conta") : "Extrato da conta" + (L.length ? " · " + ddmm(L.map(l => l.r.date).sort()[0]) + " a " + ddmm(L.map(l => l.r.date).sort().pop()) : "");
  if (isC && c && inv && !imp.det && !imp.picked) { $("iopts").open = true; notes.push("⚠️ Não descobri de qual fatura é este arquivo. Confira o cartão e a fatura abaixo."); }
  else if (imp.how) notes.push("Reconheci " + imp.how + ".");
  if (!isC && valid.filter(r => splitParc(r.desc)).length > 1) notes.push("⚠️ Há linhas com parcelas (ex.: 3/10). Se este arquivo for a fatura do cartão, toque em “Trocar”.");
  if (bad.length) notes.push("⚠️ Não consegui ler " + bad.length + " linha(s): " + bad.slice(0, 3).map(r => "“" + (r.desc || "sem descrição") + "”").join(", "));
  if (imp.fut) notes.push(imp.fut + " parcela(s) de próximas faturas listadas no PDF não foram somadas agora.");
  $("iprev").textContent = notes.join("\n");
  $("irec").innerHTML = !L.length ? "" : isC ? recCard(L, c, inv) : recConta(L);
  $("ilines").innerHTML = linesHtml(L);
  $("idlg").scrollTop = top;
  const nNew = L.filter(l => l.op && (l.op.t === "new" || l.op.t === "inc")).length, any = L.some(l => l.op) || imp.drop.size;
  $("ibtn").disabled = !any; $("ibtn").textContent = nNew ? "Importar " + nNew + " lançamento" + (nNew > 1 ? "s" : "") : any ? "Atualizar" : "Nada novo";
}
function recCard(L, c, inv) {
  const S1 = f => sum(L.filter(f), l => l.v), cnt = l => l.op && l.cls !== "skip";
  const parc = S1(l => cnt(l) && l.v > 0 && splitParc(l.r.desc) && !l.r.force), ref = S1(l => cnt(l) && l.v < 0), all = S1(cnt);
  const enc = S1(l => cnt(l) && l.v > 0 && /\biof\b|juros|multa|anuidade|encargo|tarifa/i.test(l.r.desc) && !splitParc(l.r.desc));
  const pago = sum(L, l => l.pago || 0);
  let h = kv("Compras à vista", brl(all - parc - ref - enc)) + (parc ? kv("Parcelas deste mês", brl(parc)) : "") + (enc ? kv("Juros, multa, IOF e tarifas", brl(enc)) : "") + (ref ? kv("Estornos", brl(ref)) : "") + kv("Soma das linhas do arquivo", brl(all), "t") + (pago ? kv("Pagamento da fatura anterior (não conta)", brl(pago), "m") : "");
  if (!c || c.ben || !inv) return `<div class="mbox rec">${h}</div>`;
  // simula a importação e compara o que o app vai mostrar nessa fatura com o banco
  const sim = applyImp(L, -1, imp.drop, inv), ps = sim.items.flatMap(parts).filter(p => p.card === c && p.ym === inv), A = sum(ps, p => p.v);
  const extra = ps.filter(p => p.it.imp !== -1 && !sim.touched.has(p.it.id) && !imp.drop.has(p.it.id) && Math.abs(p.v) >= .01);
  const typed = parseAmt($("i-tot").value), hasT = isFinite(typed) && typed !== 0, C = hasT && imp.prev != null && pago > 0 ? imp.prev - pago : 0, G = hasT ? typed - C : all, D = Math.round((G - A) * 100) / 100, F = Math.round((G - all) * 100) / 100;
  if (Math.abs(C) >= .01) h += kv("Ficou da fatura anterior (não é gasto novo)", brl(C), "m");
  h += kv("Total desta fatura no app, depois de importar", brl(A), "t");
  const ok = Math.abs(D) < .01;
  h += `<p class="rst ${ok ? hasT ? "ok" : "mid" : "bad"}">${ok ? hasT ? "✓ Confere com o banco" : "Confere com as linhas do arquivo. Digite acima o total da fatura para confirmar com o banco." : !hasT ? "Diferença de " + brl(Math.abs(D)) + " em relação ao arquivo" : "Diferença de " + brl(Math.abs(D)) + (D < 0 ? ": o app fica com mais que o banco" : ": o app fica com menos que o banco")}</p>`;
  if (!ok && hasT && Math.abs(F) >= .01) h += `<p class="rsn">${brl(Math.abs(F))} ${F > 0 ? "estão no total do banco, mas não nas linhas lidas. Pode ser um lançamento não lido ou saldo da fatura anterior." : "a mais nas linhas lidas. Confira se alguma linha deveria ser “Não contar”."}</p>`;
  if (extra.length) h += `<p class="rsn">Estão no app nesta fatura, mas não no arquivo:</p>` + extra.map(p => `<div class="il"><span>${ddmm(p.date)}</span><b>${esc(p.it.desc || p.it.cat)}${p.n > 1 ? " " + p.i + "/" + p.n : ""}</b><em>${brl(p.v)}</em><small>${p.kind === "fix" ? "Conta fixa" : p.n > 1 ? "Parcela" : p.it.ap ? "Apple Pay: pode ter sido recusada" : p.it.imp ? "De outra importação" : "Lançado à mão"}</small><select data-x="${esc(p.it.id)}" aria-label="O que fazer"><option value="">Manter</option><option value="1">${p.kind === "fix" ? "Não veio neste mês" : p.n > 1 ? "Apagar a compra toda" : "Apagar do app"}</option></select></div>`).join("");
  if (imp.drop.size) h += `<button type="button" class="link" data-undrop>Desfazer as ${imp.drop.size} remoções escolhidas</button>`;
  return `<div class="mbox rec">${h}</div>`;
}
/* confere saldo a saldo: cada saldo informado tem que ser o anterior mais o que entrou e saiu */
function balCheck() {
  const f = imp.flow || []; if (!f.some(x => x.mark != null || isFinite(x.bal))) return null;
  const run = a => { let b = null, acc = 0, n = 0, bad = null, nb = 0; for (const x of a) { if (x.mark == null) acc += isFinite(x.amount) ? (x.unk ? NaN : x.amount) : 0; const y = x.mark != null ? x.mark : x.bal; if (y == null || !isFinite(y)) continue; if (b != null) { n++; if (!(Math.abs(b + acc - y) < .01)) { nb++; bad ||= x; } } b = y; acc = 0; } return { n, nb, bad }; };
  // extrato do mais novo para o mais antigo: inverte
  const p = run(f), q = run(f.slice().reverse()), r = q.nb < p.nb ? q : p;
  return r.n >= 2 ? r : null;
}
function recConta(L) {
  const T = b => sum(L.filter(l => l.b === b), l => l.v), side = (s, b) => sum(L.filter(l => (s > 0 ? l.v > 0 : l.v < 0) && (!b || l.b === b)), l => l.amt);
  const row = (t, v, cls) => v >= .01 ? kv(t, brl(v), cls) : "";
  let h = kv("Entrou na conta", brl(side(1)), "t") + row("Receitas novas", side(1, "in")) + row("Receitas fixas já cadastradas", side(1, "rec")) + row("Reembolsos (abatem gastos)", side(1, "ref")) + row("Resgates (não contam)", side(1, "inv"), "m") + row("Entre suas contas (não contam)", side(1, "own"), "m") + row("Desmarcadas por você", side(1, "off"), "m") + row("Já estavam no app", side(1, "dup"), "m") +
    kv("Saiu da conta", brl(side(-1)), "t") + row("Gastos novos", side(-1, "out")) + row("Contas fixas já cadastradas", side(-1, "rec")) + row("Pagamento de cartão (não conta de novo)", side(-1, "bill"), "m") + row("Guardado ou aplicado (não conta)", side(-1, "inv"), "m") + row("Entre suas contas (não contam)", side(-1, "own"), "m") + row("Desmarcadas por você", side(-1, "off"), "m") + row("Já estavam no app", side(-1, "dup"), "m");
  const E = side(1), X = side(-1), B = balCheck();
  let st;
  if (imp.s0 != null && imp.s1 != null) {
    const calc = imp.s0 + E - X, D = Math.round((imp.s1 - calc) * 100) / 100;
    h += kv("Saldo no início", brl(imp.s0), "t") + kv("Saldo final calculado", brl(calc)) + kv("Saldo final no banco", brl(imp.s1));
    const tw = L.find(l => cent(l.amt * 2, Math.abs(D)));
    st = Math.abs(D) < .01 ? ["ok", "✓ Confere com o saldo do banco"] : ["bad", "Diferença de " + brl(Math.abs(D)) + " para o saldo do banco" + (tw ? ". “" + tw.r.desc + "” pode estar com entrada e saída trocadas" : "")];
  } else if (B) st = B.nb ? ["bad", "O saldo não fecha em " + B.nb + " ponto(s). O primeiro é em " + (B.bad.date ? ddmm(B.bad.date) : "data não lida") + (B.bad.desc ? " (“" + B.bad.desc + "”)" : "")] : ["ok", "✓ Confere com os saldos do extrato"];
  else st = ["mid", "O arquivo não traz os saldos, então não dá para confirmar se está completo. Compare “Entrou” e “Saiu” com o app do banco."];
  return `<div class="mbox rec">${h}<p class="rst ${st[0]}">${st[1].replace(/</g, "&lt;")}</p></div>`;
}
const nk = t => norm(t).replace(/[^a-z0-9]/g, "");
function clearImp() { imp = []; for (const k of ["iprev", "irec", "ilines"]) $(k).textContent = ""; $("i-tot").value = ""; $("totHint").textContent = ""; $("iafter").hidden = true; $("ihint").hidden = false; $("iopts").open = false; $("ibtn").disabled = true; $("ibtn").textContent = "Importar"; }
function fillTot() { $("i-tot").value = imp.tot ? fmtC(Math.round(imp.tot * 100)) : ""; $("totHint").textContent = imp.tot ? "Lido no PDF. Confira com o app do banco." : ""; }
$("mImport").onclick = () => {
  $("setdlg").close(); $("i-file").value = ""; clearImp(); setImpMode("card"); $("i-me").value = S.me || "";
  $("i-card").innerHTML = S.cards.filter(c => !c.ben).map(c => `<option value="${esc(c.id)}">Cartão ${esc(c.name)}</option>`).join("") + CASH.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  fillInvSelect(false); openD("idlg");
};
$("i-file").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  clearImp(); $("iprev").textContent = "Lendo o arquivo…";
  let mode = null;
  try {
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
      const lines = await pdfLines(await f.arrayBuffer());
      mode = detectMode(lines.join("\n"), f.name) || impMode; imp = parsePdf(lines, mode);
    } else {
      let text = await f.text();
      if (text.includes("\uFFFD")) { try { text = new TextDecoder("windows-1252").decode(await f.arrayBuffer()); } catch (er) {} }
      if (!findHead(text.split(/\r?\n/).filter(l => l.trim())) && apParse(text).rows.length && !apParse(text).bad) { $("idlg").close(); clearImp(); openAp(); return apLoad(text); }
      imp = parseFile(text); mode = detectMode(text, f.name) || (imp.flow?.some(r => r.mark != null || isFinite(r.bal)) ? "conta" : null);
    }
  } catch (er) {
    console.error(er); imp = [];
    $("iprev").textContent = er?.name === "PasswordException" ? "Esse PDF está protegido por senha. No app do banco, exporte o extrato ou a fatura em CSV ou OFX, ou gere o PDF sem senha."
      : "Não consegui ler esse arquivo. Tente o CSV ou OFX exportado pelo app do banco.";
    return;
  }
  if (!mode) { const v = imp.filter(r => r.date && r.amount && !r.unk), n = v.filter(r => r.amount < 0).length; mode = n >= 2 && v.length - n >= 2 && Math.min(n, v.length - n) / v.length > .2 ? "conta" : impMode; }
  setImpMode(mode);
  // escolhe o cartão pelo nome do banco no arquivo, se só um combinar
  if (mode === "card") { const n = nk(f.name + " " + (imp.lines || []).slice(0, 40).join(" ")), m = S.cards.filter(c => !c.ben && nk(c.name).length >= 4 && n.includes(nk(c.name))); if (m.length === 1) $("i-card").value = m[0].id; }
  fillInvSelect(/\.txt$/i.test(f.name)); fillTot(); guessInv(f.name);
  if (imp.length) preview();
  else $("iprev").textContent = "Não encontrei lançamentos nesse arquivo." + (/\.pdf$/i.test(f.name) ? " Se o PDF for uma imagem escaneada, use o CSV ou OFX do banco." : "");
};
/* descobre a fatura: vencimento impresso no PDF, vencimento no nome (Nubank_2027-01-08.csv) ou o mês da maioria das compras */
function guessInv(name) {
  imp.det = null; imp.how = "";
  const c = cardOf($("i-card").value), sel = $("i-fat");
  if (!c || c.ben || impMode !== "card" || /\.txt$/i.test(name || "")) return;
  let ym = null, how = "";
  const m = (name || "").match(/(20\d\d)-(\d\d)-(\d\d)/);
  if (imp.due) { ym = imp.due.slice(0, 7); how = "pelo vencimento escrito no PDF"; }
  else if (m && +m[2] >= 1 && +m[2] <= 12 && Math.abs(+m[3] - c.due) <= 5) { ym = m[1] + "-" + m[2]; how = "pela data de vencimento no nome do arquivo"; }
  else {
    const n = {};
    for (const r of imp) if (r.date && isFinite(r.amount) && r.amount && !splitParc(r.desc || "") && !/^pag/i.test(r.desc || "")) { const k = dueYM(c, r.date); n[k] = (n[k] || 0) + 1; }
    ym = Object.keys(n).sort((a, b) => n[b] - n[a] || b.localeCompare(a))[0] || null; how = "pela data das compras";
  }
  if (!ym) return;
  if (!hasOpt(ym)) sel.insertAdjacentHTML("beforeend", fatOpt(c, ym));
  sel.value = ym; imp.det = true; imp.how = "a fatura " + how;
}
$("i-card").onchange = () => { imp.picked = true; imp.forEach(r => delete r.g); fillInvSelect(false); guessInv($("i-file").files[0]?.name); if (imp.length) { imp.drop = new Set(); preview(); } };
$("i-fat").onchange = () => { imp.det = null; imp.how = ""; imp.picked = true; if (imp.length) { imp.drop = new Set(); preview(); } };
$("i-tot").oninput = () => { $("totHint").textContent = ""; if (imp.length) preview(); };
$("i-me").onchange = () => { S.me = $("i-me").value.trim(); save(); if (imp.length) preview(); };
$("idlg").addEventListener("change", e => {
  const l = e.target.closest("[data-l]"), x = e.target.closest("[data-x]"), c = e.target.closest("[data-c]");
  if (c) {                                               // marcar: volta ao automático; se o automático era não contar, entra como gasto ou receita
    const i = +c.dataset.c, want = c.checked, r = imp.L[i].r;
    imp.noK.delete(imp.L[i].key); delete r.force; preview();
    if ((imp.L[i].cls !== "skip") !== want) { r.force = want ? (imp.L[i].v < 0 ? "out" : "in") : "skip"; preview(); }
    $("ilines").querySelector(`[data-c="${i}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (l) { const r = imp.L[+l.dataset.l].r; if (l.value) r.force = l.value; else delete r.force; preview(); }
  else if (x && x.value) { imp.drop.add(x.dataset.x); preview(); }
});
$("ilines").addEventListener("toggle", e => { const g = e.target.dataset?.g; if (g) (imp.go ||= {})[g] = e.target.open; }, true);
$("ilines").addEventListener("click", e => {
  const t = e.target.closest("[data-t]");
  if (t) { const l = imp.L[+t.dataset.t]; if (!inApp(l)) { l.r.sel = !l.r.sel; preview(); } return; }
  const b = e.target.closest("[data-all]"); if (!b) return;
  imp.noK = new Set();
  for (const l of imp.L) if (b.dataset.all === "auto") delete l.r.force; else if (!inApp(l)) l.r.force = "skip";
  preview();
});
$("irec").addEventListener("click", e => { if (e.target.closest("[data-undrop]")) { imp.drop = new Set(); preview(); } });
$("iform").onsubmit = e => {
  e.preventDefault();
  const L = imp.L || [], card = $("i-card").value, inv = $("i-fat").value, c = cardOf(card), isC = impMode === "card";
  if (!L.length) return;
  const bI = S.items, bR = S.incomes, prevCur = cur, prevFilter = filter, now = Date.now();
  const r = applyImp(L, now, imp.drop, inv);
  S.items = r.items; S.incomes = r.incomes;
  const bN = S.noK;
  if (!isC) { const n = new Set(S.noK || []); for (const l of L) l.b === "off" ? n.add(l.key) : n.delete(l.key); S.noK = [...n].slice(-3000); }   // lembra o que foi desmarcado
  const news = L.filter(l => l.op && (l.op.t === "new" || l.op.t === "inc")).length, np = L.filter(l => l.cls === "parc").length;
  const last = L.map(l => l.r.date).sort().pop();
  if (isC && c && !c.ben) { cur = invRef(inv || dueYM(c, last)); if (inv) { filter = "f:" + c.id; setView("list"); } }
  else if (last) cur = last.slice(0, 7);
  undoFn = () => { S.items = bI; S.incomes = bR; S.noK = bN; cur = prevCur; filter = prevFilter; };
  $("idlg").close(); save();
  toast(news + " lançamento" + (news === 1 ? "" : "s") + " importado" + (news === 1 ? "" : "s") + (np ? ", " + np + " parcelado" + (np === 1 ? "" : "s") : ""), true);
};

/* ===================== Apple Pay (anotações do Atalhos) ===================== */
const dayOf = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const AP_FX = /US\$|\bUSD\b|\bEUR\b|€|£|\bGBP\b|\bARS\b/i;
let apR = [];
/* cada linha: data e hora;valor;estabelecimento;cartão */
function apParse(text) {
  const rows = [], seen = {}; let bad = 0, test = 0;
  for (const l of String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!l.trim()) continue;
    const c = l.split(";").map(x => x.replace(/\s+/g, " ").trim()), date = parseDate(c[0]) || lineDate(c[0], "")?.date || "";
    if (c.length < 3 || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) { bad++; continue; }
    const card = c.length > 3 ? c[c.length - 1] : "", shop = c.slice(2, c.length > 3 ? -1 : undefined).join(" ").trim();
    if (!c[1] && !shop && !card) { test++; continue; }         // automação rodada à mão, sem compra
    const fx = AP_FX.test(c[1]), v = fx ? NaN : Math.abs(parseAmt(c[1].replace(/[^\d.,-]/g, ""))), hm = c[0].match(/(\d{1,2}):(\d{2})/);
    apName[nk(card)] = card;
    let key = [c[0], c[1], nk(shop), nk(card)].join("|"); seen[key] = (seen[key] || 0) + 1; if (seen[key] > 1) key += "#" + seen[key];
    rows.push({ date, min: hm ? +hm[1] * 60 + +hm[2] : null, v: v > 0 ? v : NaN, raw: c[1], fx, desc: shop || "Compra no Apple Pay", card, ck: nk(card), key });
  }
  return { rows, bad, test };
}
const apValid = p => p === "-" || !!cardOf(p) || CASH.some(c => c[0] === p);
/* palavras que identificam o cartão: tira bandeira, categoria e números */
const apWords = t => norm(t).split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !/^\d+$/.test(w) && !/^(cartao|cartoes|card|credito|credit|virtual|visa|master|mastercard|elo|amex|gold|platinum|black|infinite|signature|classic|internacional|banco|conta|final|de|do|da|meu|refeicao|alimentacao|beneficio|vale)$/.test(w)).map(w => w === "nu" ? "nubank" : w);
const apName = {};                                         // chave → nome como veio da Carteira
function apPay(ck) {                                       // cartão da Carteira → cartão do app
  if (apValid(S.apMap[ck])) return S.apMap[ck];
  const raw = apName[ck] || ck; if (!ck || /\bdebit/.test(norm(raw))) return "";                     // débito: pergunta uma vez se é a conta ou o cartão
  const one = m => m.length === 1 ? m[0].id : "", w = apWords(raw);
  return one(S.cards.filter(c => nk(c.name) === ck)) || one(S.cards.filter(c => { const n = apWords(c.name); return n.length && w.length && (n.every(x => w.includes(x)) || w.every(x => n.includes(x))); })) || one(S.cards.filter(c => apWords(c.name).some(x => x.length >= 3 && w.includes(x))));
}
const apSel = (ck, p) => `<select data-apc="${esc(ck)}" aria-label="Cartão no app">${p ? "" : '<option value="">Escolha o cartão</option>'}${S.cards.map(c => `<option value="${esc(c.id)}"${p === c.id ? " selected" : ""}>${esc(c.name)}${c.ben ? " (não conta)" : ""}</option>`).join("")}<option value="debito"${p === "debito" ? " selected" : ""}>Débito (sai da conta)</option><option value="-"${p === "-" ? " selected" : ""}>Não registrar</option></select>`;
function openAp() {
  apR = []; $("apTxt").value = ""; $("apFile").value = ""; $("apMsg").textContent = ""; $("apIn").hidden = false; $("apOut").innerHTML = ""; $("apBtn").hidden = true;
  openD("apdlg");
}
function apLoad(text, from) {
  const say = t => { $("apMsg").textContent = t; };
  if (!String(text || "").trim()) return say(from === "file" ? "Esse arquivo está vazio: ainda não há compras anotadas." : "Não chegou nenhum texto. Se você ainda não fez compras, é normal. Se já fez, use “Escolher o arquivo”.");
  const { rows, bad, test } = apParse(text), seen = new Set(S.apSeen);
  if (!rows.length && test) return say("O arquivo só tem o registro de teste, sem compra. Pague algo aproximando o iPhone e tente de novo.");
  if (!rows.length) return say("Isto não parece a lista de compras. Esperado: data;valor;loja;cartão. Chegou: “" + String(text).trim().split(/\r?\n/)[0].slice(0, 90) + "”");
  apR = rows.filter(r => !seen.has(r.key));
  if (!apR.length) { S.apLast = Date.now(); save(); return say("Tudo em dia: nenhuma compra nova." + (bad ? " " + bad + " linha(s) não puderam ser lidas." : "")); }
  // recusada e passada de novo: mesmo valor, loja e cartão em até 5 minutos
  rows.forEach((r, i) => { r.rep = r.min != null && rows.slice(0, i).some(o => o.date === r.date && o.min != null && Math.abs(o.min - r.min) <= 5 && o.ck === r.ck && nk(o.desc) === nk(r.desc) && o.raw === r.raw); });
  apR.bad = bad; $("apIn").hidden = true; paintAp();
}
/* já lançada à mão ou já importada da fatura */
function apMatch() {
  const used = new Set();
  for (const r of apR) {
    r.p = apPay(r.ck); r.dup = null;
    if (!r.p || r.p === "-" || !(r.v > 0)) continue;
    r.dup = S.items.find(x => !used.has(x.id) && !x.rec && !x.ap && x.pay === r.p && cent(x.amount, r.v) && (days(x.date, r.date) <= 1 || days(x.date, r.date) <= 3 && shareWord(x.desc, r.desc))) || null;
    if (r.dup) used.add(r.dup.id);
  }
}
const apOn = r => r.p && r.p !== "-" && r.v > 0 && (r.on ?? !(r.dup || r.rep));
function paintAp() {
  apMatch();
  const g = new Map(); apR.forEach((r, i) => (g.get(r.ck) || g.set(r.ck, []).get(r.ck)).push([r, i]));
  const rank = ck => { const p = apPay(ck); return p ? p === "-" ? 2 : 1 : 0; }, G = [...g.entries()].sort((a, b) => rank(a[0]) - rank(b[0])), top = $("apdlg").scrollTop;
  $("apOut").innerHTML = `<p class="hint">Confira e toque em Adicionar. ${G.some(x => !apPay(x[0])) ? "Escolha o cartão marcado em laranja: só pergunto uma vez." : "Os cartões foram reconhecidos pelo nome."}${apR.bad ? " " + apR.bad + " linha(s) não puderam ser lidas." : ""}</p>` + G.map(([ck, L]) => {
    const p = apPay(ck), c = cardOf(p), off = p === "-";
    return `<section class="apg${p ? "" : " need"}"><header><span class="dotc">${ico("i-pay")}</span><span class="mid"><b>${esc(L[0][0].card || "Cartão não informado")}</b><small>${off ? "Não registrar" : p ? L.length + (L.length === 1 ? " compra" : " compras") + (c?.ben ? " · vale, não conta nos gastos" : "") : "Qual é este cartão no app?"}</small></span>${off || !p ? "" : `<em>${brl(sum(L.filter(x => apOn(x[0])), x => x[0].v))}</em>`}</header>
      ${p && !apR.ed?.has(ck) ? `<div class="apto"><span>Lançar em <b>${esc(c?.name || (off ? "nenhum lugar" : CASH.find(x => x[0] === p)?.[1] || ""))}</b>${c && !c.ben ? `<small>fecha dia ${c.close} · vence dia ${c.due}</small>` : ""}</span><button type="button" class="link" data-aped="${esc(ck)}">Trocar</button></div>` : `<label class="fld aps"><span>Lançar em</span>${apSel(ck, p)}</label>`}${off || !p ? "" : L.map(([r, k]) => apLine(r, k)).join("")}</section>`;
  }).join("");
  $("apdlg").scrollTop = top;
  const n = apR.filter(apOn).length, wait = apR.some(r => !r.p), done = apR.some(r => r.p && r.p !== "-" && r.v > 0);
  $("apBtn").hidden = false; $("apBtn").disabled = !n && !done;
  $("apBtn").textContent = n ? "Adicionar " + n + (n === 1 ? " compra" : " compras") : done ? "Concluir" : wait ? "Escolha o cartão" : "Nada a adicionar";
}
function apLine(r, k) {
  const no = !(r.v > 0) || r.typed, c = cardOf(r.p), on = apOn(r);
  const st = r.dup ? "Parece o “" + (r.dup.desc || r.dup.cat) + "” de " + ddmm(r.dup.date) + " que já está no app" : r.rep ? "Repetida em poucos minutos: uma delas pode ter sido recusada. Marque se foram duas compras" : r.fx ? "Em moeda estrangeira (" + r.raw + "). Digite o valor em reais" : no ? "O banco não informou o valor. Digite para adicionar" : catFor(r.desc) + (c && !c.ben ? " · paga em " + ddmm(dueDate(c, dueYM(c, r.date))) + " (fatura de " + mLong(invRef(dueYM(c, r.date))).toLowerCase() + ")" : "");
  return `<div class="il ck${on ? " ok" : " skip"}${r.dup || r.rep || no ? " ask" : ""}"><label class="ckb"><input type="checkbox" data-apk="${k}" aria-label="Adicionar ${esc(r.desc)}"${on ? " checked" : ""}${r.v > 0 ? "" : " disabled"}></label><span>${ddmm(r.date)}</span><b>${esc(r.desc)}</b><em>${r.v > 0 ? brl(r.v) : "—"}</em><small>${esc(st)}</small>${no ? `<input class="apv" data-apv="${k}" inputmode="decimal" placeholder="Valor em R$" aria-label="Valor de ${esc(r.desc)}" value="${r.v > 0 ? fmtC(Math.round(r.v * 100)) : ""}">` : ""}</div>`;
}
$("apOut").addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.apc != null) { if (t.value) { S.apMap[d.apc] = t.value; apR.ed?.delete(d.apc); save(); } }
  else if (d.apk != null) apR[+d.apk].on = t.checked;
  else if (d.apv != null) { const r = apR[+d.apv], v = parseAmt(t.value); r.v = v > 0 ? v : NaN; r.typed = true; r.on = v > 0 ? true : undefined; }
  else return;
  paintAp();
});
$("apOut").addEventListener("click", e => { const b = e.target.closest("[data-aped]"); if (b) { (apR.ed ||= new Set()).add(b.dataset.aped); paintAp(); $("apOut").querySelector(`[data-apc="${CSS.escape(b.dataset.aped)}"]`)?.focus({ preventScroll: true }); } });
$("apBtn").onclick = () => {
  const add = apR.filter(apOn), now = Date.now(), b = { items: S.items.slice(), seen: S.apSeen, last: S.apLast };
  // sem cartão escolhido, sem valor ou "Não registrar": volta a aparecer na próxima vez
  const done = apR.filter(r => r.p && r.p !== "-" && r.v > 0).map(r => r.key);
  for (const r of add) S.items.push({ id: uid(), amount: r.v, cat: catFor(r.desc), desc: r.desc, date: r.date, pay: r.p, n: 1, ts: now, imp: now, ap: 1, apk: r.key });
  S.apSeen = [...S.apSeen, ...done].slice(-6000); S.apLast = now;
  undoFn = () => { S.items = b.items; S.apSeen = b.seen; S.apLast = b.last; };
  $("apdlg").close();
  const other = add.map(r => { const c = cardOf(r.p); return c && !c.ben ? invRef(dueYM(c, r.date)) : r.date.slice(0, 7); }).filter(m => m > cur);
  save(); toast(add.length ? add.length + (add.length === 1 ? " compra adicionada" : " compras adicionadas") + (other.length ? ", " + other.length + " na fatura de " + mLong(other.sort().pop()).toLowerCase() : "") : "Tudo em dia", !!add.length);
};
$("apPaste").onclick = async () => {
  let t;
  try { t = await navigator.clipboard.readText(); }
  catch (e) { $("apMsg").textContent = "O iPhone não entregou o que foi copiado. Use “Escolher o arquivo”, ou segure o dedo no campo abaixo e toque em Colar."; return; }
  apLoad(t);
};
$("apTxt").oninput = () => { if ($("apTxt").value.trim()) apLoad($("apTxt").value); };
const apRead = async f => {
  try { const b = await f.arrayBuffer(), u = new Uint8Array(b), enc = u[0] === 255 && u[1] === 254 ? "utf-16le" : u[0] === 254 && u[1] === 255 ? "utf-16be" : "utf-8"; apLoad(new TextDecoder(enc).decode(b), "file"); }
  catch (e) { $("apMsg").textContent = "Não consegui abrir esse arquivo. Se ele está no iCloud, abra-o uma vez no app Arquivos e tente de novo."; }
};
$("apFile").onclick = e => { e.target.value = ""; };                            // permite escolher o mesmo arquivo de novo
$("apFile").onchange = e => { const f = e.target.files[0]; e.target.blur(); if (f) apRead(f); };
// o atalho às vezes copia o arquivo em vez do texto
$("apTxt").addEventListener("paste", e => { const f = e.clipboardData?.files?.[0]; if (f && !e.clipboardData.getData("text")) { e.preventDefault(); apRead(f); } });
function openHelp() {
  const ks = Object.keys(S.apMap).filter(k => k && apValid(S.apMap[k]));
  $("apMaps").innerHTML = ks.length ? `<p class="glbl">Cartões já ligados</p><div class="group aplk">${ks.map(k => `<label class="fld aps"><span>${esc(k)}</span>${apSel(k, S.apMap[k])}</label>`).join("")}</div>` : "";
  openD("hdlg"); $("hdlg").scrollTop = 0;
}
$("apMaps").addEventListener("change", e => { const d = e.target.dataset; if (d.apc != null && e.target.value) { S.apMap[d.apc] = e.target.value; save(); toast("Vale para as próximas compras"); } });
$("apHelp").onclick = () => { $("apdlg").close(); openHelp(); };
$("hGo").onclick = () => { $("hdlg").close(); openAp(); };
$("mAp").onclick = () => { $("setdlg").close(); S.apLast ? openAp() : openHelp(); };
$("apStrip").onclick = () => S.apLast ? openAp() : openHelp();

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
  const bS = S.apSeen; S.apSeen = [];
  undoFn = () => { S.items = bI; S.incomes = bR; S.apSeen = bS; };
  save(); wipeLbl(); toast(n + " lançamentos apagados", true);
};
$("mImps").onclick = () => { impArm = null; renderImps(); openD("impdlg"); };
$("impList").onclick = e => {
  const b = e.target.closest("[data-delimp]"); if (!b) return;
  const k = b.dataset.delimp;
  if (impArm !== k) { impArm = k; return renderImps(); }   // primeiro toque pede confirmação
  const bI = JSON.parse(JSON.stringify(S.items)), bR = JSON.parse(JSON.stringify(S.incomes)), hit = x => String(x.imp || x.ts) === k;
  const n = S.items.filter(hit).length + S.incomes.filter(hit).length;
  const bS = S.apSeen, gone = new Set(S.items.filter(x => hit(x) && x.apk).map(x => x.apk)); S.apSeen = bS.filter(q => !gone.has(q));   // compras do Apple Pay excluídas em lote podem ser trazidas de novo
  S.items = S.items.filter(x => !hit(x)); S.incomes = S.incomes.filter(x => !hit(x));
  for (const x of [...S.items, ...S.incomes]) if (x.ov) for (const ym of Object.keys(x.ov)) if (String(x.ov[ym].imp) === k) delete x.ov[ym];
  impArm = null; undoFn = () => { S.items = bI; S.incomes = bR; S.apSeen = bS; };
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
  } else $("isim").innerHTML = `<div class="tip info"><div>${S.incomes.length && S.items.length ? "<b>Este mês não deve sobrar para investir</b><p>Quando sobrar, a simulação aparece aqui.</p>" : "<b>Cadastre receitas e gastos</b><p>Com a sobra prevista do mês, o app simula quanto ela renderia se fosse investida.</p>"}</div></div>`;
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
let seenDay = todayStr();
const wake = () => { const t = todayStr(); if (document.hidden || t === seenDay) return; if (cur === seenDay.slice(0, 7)) cur = t.slice(0, 7); seenDay = t; render(); };
document.addEventListener("visibilitychange", wake); addEventListener("pageshow", wake);
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
}