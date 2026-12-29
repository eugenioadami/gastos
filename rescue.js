"use strict";
/* Tela de recuperação: carrega antes do app e não depende dele.
   Se algo der errado, mostra o erro e permite salvar os dados e recarregar. */
(() => {
  const KEY = "meus-gastos-v2";
  let shown = false;
  const css = "position:fixed;inset:0;z-index:99;background:#fff;color:#101418;font:16px/1.5 -apple-system,system-ui,sans-serif;padding:calc(24px + env(safe-area-inset-top)) 20px 24px;overflow:auto";
  const btn = "display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:14px;font:inherit;font-weight:800;";

  async function backup() {
    const raw = localStorage.getItem(KEY) || "{}";
    let dados = {}; try { dados = JSON.parse(raw); } catch (e) { dados = { bruto: raw }; }
    const d = new Date(), name = "meus-gastos-backup-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".json";
    const blob = new Blob([JSON.stringify({ app: "meus-gastos", v: 2, exportado: d.toISOString(), dados })], { type: "application/json" });
    const file = new File([blob], name, { type: "application/json" });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  }
  async function hardReload() {
    try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.update(); } catch (e) {}
    location.replace(location.pathname + "?r=" + Date.now());
  }
  function show(err, title, text) {
    if (shown) return; shown = true;
    document.querySelectorAll("dialog[open]").forEach(d => d.close());      // senão a tela de erro fica atrás da janela aberta
    const detail = String(err && (err.stack || err.message) || err || "").slice(0, 1500);
    const el = document.createElement("div");
    el.setAttribute("role", "alertdialog");
    el.style.cssText = css;
    el.innerHTML = `<h2 style="margin:0 0 8px;font-size:26px;line-height:1.1"></h2><p style="margin:0 0 6px"></p>
      <p style="margin:0 0 14px;font-weight:700;color:#1d7a4f">Seus dados continuam salvos neste iPhone. Não apague o ícone do app.</p>
      <button data-a="reload" style="${btn}background:#101418;color:#fff">Recarregar o app</button>
      <button data-a="backup" style="${btn}background:#ffd84a;color:#101418">Salvar backup dos dados</button>
      <button data-a="copy" style="${btn}background:#f4f6f7;color:#101418">Copiar detalhes do erro</button>
      <details style="margin-top:16px;font-size:13px;color:#5b6670"><summary>Detalhes técnicos</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details>`;
    el.querySelector("h2").textContent = title || "Algo deu errado";
    el.querySelector("p").textContent = text || "O app encontrou um erro. Toque em Recarregar. Se continuar, salve um backup e me envie os detalhes do erro.";
    el.querySelector("pre").textContent = detail;
    el.onclick = async e => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "reload") hardReload();
      if (a === "backup") backup();
      if (a === "copy") { try { await navigator.clipboard.writeText(detail); e.target.textContent = "Copiado"; } catch (x) { el.querySelector("details").open = true; } }
    };
    (document.body || document.documentElement).append(el);
  }
  window.appRescue = show;
  window.appHardReload = hardReload;
  addEventListener("error", e => { if (!/versão diferente/.test(e.message)) show(e.error || e.message); });
})();
