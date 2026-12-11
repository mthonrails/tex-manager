'use strict';
/* Tex Manager — gestão de custos, precificação, vendas e lucro para pequenos negócios */
const ED = () => window.EDICAO || { negocio: 'Meu Negócio', regiao: '', slogan: '', logo: 'logo-padrao.png' };

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\./g, (m, i, s) => (s.includes(',') ? '' : m)).replace(',', '.')); return isFinite(n) ? n : 0; };
const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v, d = 1) => (isFinite(v) ? (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%' : '—');
const fmt = (v, d = 2) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
const inp = (v, d = 2) => String(+(+v || 0).toFixed(d)).replace('.', ',');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const monthKey = (iso) => String(iso || '').slice(0, 7);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (k) => { const [y, m] = k.split('-'); return MESES[+m - 1] + '/' + y.slice(2); };
const dateBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const addMonths = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + String(m).padStart(2, '0'); };

const UNIDADES = ['kg', 'g', 'L', 'ml', 'un', 'pct', 'm³'];
const DEF_LISTAS = {
  catInsumo: ['Matéria-prima', 'Componentes', 'Embalagem', 'Energia / combustível', 'Serviços', 'Outros'],
  catDespesa: ['Aluguel / ponto', 'Transporte / combustível', 'Marketing', 'Mão de obra', 'Equipamento / manutenção', 'Licenças / taxas', 'Água / luz / gás', 'Outros'],
  canais: ['Venda presencial', 'Encomenda antecipada', 'WhatsApp / entrega própria', 'Evento / feira', 'Marketplace / app', 'Outro'],
  pagamentos: [{ id: 'pix', nome: 'Pix' }, { id: 'dinheiro', nome: 'Dinheiro' }, { id: 'debito', nome: 'Débito' }, { id: 'credito', nome: 'Crédito' }, { id: 'app', nome: 'Marketplace / app' }],
};
const LISTA = (k) => (typeof DB !== 'undefined' && DB && DB.settings && DB.settings.listas && DB.settings.listas[k] && DB.settings.listas[k].length ? DB.settings.listas[k] : DEF_LISTAS[k]);
const DEF_ETAPAS = ['Preparação', 'Processo', 'Acabamento'];
const E = (n) => ((typeof DB !== 'undefined' && DB && DB.settings && Array.isArray(DB.settings.etapas) && DB.settings.etapas[n - 1]) || DEF_ETAPAS[n - 1]);
const CATP = () => (typeof DB !== 'undefined' && DB && DB.settings && DB.settings.catPrincipal) || 'Matéria-prima';
const DEF_CHECKLIST = ['Pesar/medir a matéria-prima ao receber', 'Pesar depois da ' + 'preparação', 'Pesar depois do processo', 'Pesar o que ficou pronto para vender', 'Anotar tempo e observações do lote'];
const PAG = () => Object.fromEntries(LISTA('pagamentos').map((x) => [x.id, x.nome]));

// ---------- dados ----------
function seed() {
  return {
    versao: 1,
    settings: {
      negocio: ED().negocio, regiao: ED().regiao, slogan: ED().slogan, logo: '', regime: 'mei', meiDas: 82.05, meiLimite: 81000, simplesAliquota: 4, outroPct: 6,
      taxas: { pix: 0, dinheiro: 0, debito: 1.99, credito: 4.98, app: 23 }, margemAlvo: 40, pagamentoPadrao: 'pix',
      valorHora: 15, metaKgSemana: 0, metaFatSemana: 0, diaVenda: 6, fidelidadeKg: 5, fidelidadePremio: '1 brinde',
      etapas: DEF_ETAPAS.slice(), catPrincipal: 'Matéria-prima', checklist: DEF_CHECKLIST.slice(),
      backupAuto: false, backupPasta: '', backupUltimo: '', celularAtivo: false,
      listas: JSON.parse(JSON.stringify(DEF_LISTAS)),
    },
    insumos: [], produtos: [], compras: [], vendas: [], despesas: [], fixas: [], cotacoes: [], lotes: [], encomendas: [], clientes: [], padroes: JSON.parse(JSON.stringify(PADROES_DEF)),
  };
}

let DB = null;
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => window.tex.save(DB).catch((e) => toast('Erro ao salvar: ' + e.message)), 150);
}
const S = () => DB.settings;

// ---------- cálculos ----------
const insumoById = (id) => DB.insumos.find((i) => i.id === id);
const produtoById = (id) => DB.produtos.find((p) => p.id === id);

// ---------- perdas por etapa e padrões de produção (o usuário cadastra) ----------
const PADROES_DEF = [];
const PADROES_LIST = () => (typeof DB !== 'undefined' && DB && Array.isArray(DB.padroes) ? DB.padroes : PADROES_DEF);
const casaChave = (x, nome) => String(x.chave || '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean).some((t) => String(nome || '').toLowerCase().includes(t));
const padraoDe = (nome) => PADROES_LIST().find((x) => casaChave(x, nome));
function rendEtapas(p) {
  if (p.perdaPreparo == null && p.perdaProcesso == null) return num(p.rendimento);
  return 100 * (1 - num(p.perdaPreparo) / 100) * (1 - num(p.perdaProcesso) / 100) * (1 - num(p.perdaFinal) / 100);
}
function aplicarPadrao(p) {
  const r = padraoDe(p.nome);
  if (r) { p.perdaPreparo = r.preparo; p.perdaProcesso = r.processo; p.perdaFinal = r.final; p.horasProcesso = p.horasProcesso ?? r.horas; p.esperaH = p.esperaH ?? r.espera; }
  else { p.perdaPreparo = 0; p.perdaProcesso = Math.max(0, 100 - num(p.rendimento || 50)); p.perdaFinal = 0; }
  p.sobrasAproveit = p.sobrasAproveit ?? 0; p.sobrasValor = p.sobrasValor ?? 0;
  p.rendimento = +rendEtapas(p).toFixed(2);
  return p;
}

function custoReceita(p, depth = 0) {
  const comps = depth > 4 ? [] : (p.componentes || []).map((c) => {
    const q = produtoById(c.produtoId);
    return { ...c, produto: q, custo: q ? num(c.qtd) * custoReceita(q, depth + 1).unit : 0 };
  });
  const custoComps = comps.reduce((a, c) => a + c.custo, 0);
  const maoObra = num(p.horasTrabalho) * num(DB?.settings?.valorHora);
  const linhas = (p.itens || []).map((l) => {
    const i = insumoById(l.insumoId);
    return { ...l, insumo: i, custo: i ? num(l.qtd) * num(i.preco) : 0 };
  });
  const bruto = linhas.reduce((a, l) => a + l.custo, 0);
  const isKg = p.unidadeVenda === 'kg';
  const sobrasKg = isKg ? num(p.pesoEntrada) * num(p.perdaPreparo) / 100 * num(p.sobrasAproveit) / 100 : 0;
  const creditoSobras = sobrasKg * num(p.sobrasValor);
  const total = bruto + custoComps + maoObra - creditoSobras;
  const rendimentoQtd = isKg ? num(p.pesoEntrada) * rendEtapas(p) / 100 : num(p.porcoes) || 1;
  return { linhas, comps, custoComps, maoObra, bruto, sobrasKg, creditoSobras, total, rendimentoQtd, unit: rendimentoQtd > 0 ? total / rendimentoQtd : 0 };
}

function decompPrincipal(p, c) {
  c = c || custoReceita(p);
  if (p.unidadeVenda !== 'kg') return null;
  const ls = c.linhas.filter((l) => l.insumo && l.insumo.categoria === CATP());
  if (!ls.length) return null;
  const kgEntrada = ls.reduce((a, l) => a + num(l.qtd), 0);
  const pago = ls.reduce((a, l) => a + l.custo, 0);
  const rend = rendEtapas(p) / 100;
  const kgPronto = c.rendimentoQtd;
  const outros = c.total - pago;
  return { kgEntrada, pago, precoKgEntrada: kgEntrada ? pago / kgEntrada : 0, perda: 100 - rend * 100, rend: rend * 100, kgPronto,
    custoKgPrincipal: kgPronto ? pago / kgPronto : 0, outrosKg: kgPronto ? outros / kgPronto : 0, outros, custoKg: c.unit, nomes: ls.map((l) => l.insumo.nome) };
}

function impostoPctSobrePreco() {
  const s = S();
  if (s.regime === 'simples') return num(s.simplesAliquota) / 100;
  if (s.regime === 'outro') return num(s.outroPct) / 100;
  return 0; // MEI: DAS é valor fixo mensal
}

function precoSugerido(custo, margem, taxa, imposto) {
  const d = 1 - margem - taxa - imposto;
  return d > 0 ? custo / d : NaN;
}

function resumoMes(k) {
  const s = S();
  const vendas = DB.vendas.filter((v) => monthKey(v.data) === k);
  const bruto = vendas.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0);
  const cmv = vendas.reduce((a, v) => a + num(v.qtd) * num(v.custoUnit), 0);
  const taxas = vendas.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit) * num(v.taxaPct) / 100, 0);
  let impostos;
  if (s.regime === 'mei') impostos = (vendas.length || despesasMes(k) > 0 || k <= monthKey(today())) && temAtividadeAte(k) ? num(s.meiDas) : 0;
  else impostos = bruto * impostoPctSobrePreco();
  const desp = despesasMes(k);
  const compras = DB.compras.filter((c) => monthKey(c.data) === k).reduce((a, c) => a + num(c.valor), 0);
  const kg = vendas.filter((v) => v.unidade === 'kg').reduce((a, v) => a + num(v.qtd), 0);
  const lucro = bruto - cmv - taxas - impostos - desp;
  return { k, vendas, bruto, cmv, taxas, impostos, desp, compras, kg, lucro, margem: bruto ? lucro / bruto : NaN };
}

function temAtividadeAte(k) {
  const datas = [...DB.vendas, ...DB.compras, ...DB.despesas].map((x) => monthKey(x.data)).filter(Boolean);
  if (!datas.length) return false;
  return datas.sort()[0] <= k;
}

function despesasMes(k) {
  const avulsas = DB.despesas.filter((d) => monthKey(d.data) === k).reduce((a, d) => a + num(d.valor), 0);
  const fixas = DB.fixas.filter((f) => f.ativa !== false && (!f.inicio || monthKey(f.inicio) <= k) && (!f.fim || monthKey(f.fim) >= k))
    .reduce((a, f) => a + num(f.valor), 0);
  return avulsas + fixas;
}


// ---------- cotações ----------
const REF_FONTE = 'Referência';
function cotacoesReferencia() { return []; }
function statsRegiao(insumoId) {
  const cs = (DB.cotacoes || []).filter((c) => c.insumoId === insumoId && num(c.preco) > 0);
  if (!cs.length) return null;
  const ps = cs.map((c) => num(c.preco)).sort((a, b) => a - b);
  const locais = cs.filter((c) => !c.ref);
  const base = locais.length ? locais.map((c) => num(c.preco)) : ps;
  return { n: cs.length, nLocais: locais.length, min: ps[0], max: ps[ps.length - 1], media: ps.reduce((a, b) => a + b, 0) / ps.length,
    mediaBase: base.reduce((a, b) => a + b, 0) / base.length, minBase: Math.min(...base) };
}
// custo do produto trocando o preço da matéria-prima principal pela média das cotações
function custoComRegiao(p, modo) {
  let total = 0, mudou = false;
  (p.itens || []).forEach((l) => {
    const i = insumoById(l.insumoId); if (!i) return;
    let preco = num(i.preco);
    if (i.categoria === CATP()) { const st = statsRegiao(i.id); if (st) { preco = modo === 'min' ? st.minBase : st.mediaBase; mudou = true; } }
    total += num(l.qtd) * preco;
  });
  const r = custoReceita(p).rendimentoQtd;
  return mudou && r > 0 ? total / r : null;
}

// ---------- interface ----------
let page = 'painel';
let mesSel = monthKey(today());
let vendaFiltroMes = monthKey(today());

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

function openModal(html, wide = false) {
  const c = $('#modal-card'); c.innerHTML = html; c.classList.toggle('wide', wide);
  $('#modal').classList.remove('hidden');
  const f = c.querySelector('input,select'); if (f) setTimeout(() => f.focus(), 30);
}
function closeModal() { $('#modal').classList.add('hidden'); $('#modal-card').innerHTML = ''; }
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function confirmar(msg, onYes) {
  openModal(`<h2>Confirmar</h2><p>${esc(msg)}</p><div class="modal-foot"><button class="ghost" data-x="no">Cancelar</button><button data-x="yes">Excluir</button></div>`);
  $('#modal-card [data-x=no]').onclick = closeModal;
  $('#modal-card [data-x=yes]').onclick = () => { closeModal(); onYes(); };
}

const opts = (arr, sel) => arr.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`; }).join('');

function mesesDisponiveis() {
  const ks = new Set([monthKey(today())]);
  [...DB.vendas, ...DB.compras, ...DB.despesas].forEach((x) => x.data && ks.add(monthKey(x.data)));
  return [...ks].sort().reverse();
}

function go(p) {
  page = p;
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === p));
  render();
  $('#main').scrollTop = 0;
}
$$('#nav a').forEach((a) => (a.onclick = () => go(a.dataset.page)));

function render() { const m = $('#main'); m.innerHTML = PAGES[page](); (BIND[page] || (() => {}))(m); }

// ---------- PAINEL ----------
function chartSVG(series) {
  const W = 900, H = 240, pad = 34, n = series.length;
  const max = Math.max(1, ...series.map((s) => Math.max(s.bruto, Math.abs(s.lucro))));
  const min = Math.min(0, ...series.map((s) => s.lucro));
  const range = max - min;
  const y = (v) => pad / 2 + (H - pad * 1.5) * (1 - (v - min) / range);
  const bw = (W - pad) / n;
  let out = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
  out += `<line x1="${pad}" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#3d2f26"/>`;
  series.forEach((s, i) => {
    const x = pad + i * bw + bw * 0.15, w = bw * 0.33;
    const yb = y(s.bruto), yl = y(Math.max(0, s.lucro)), yl0 = y(Math.min(0, s.lucro));
    out += `<rect x="${x}" y="${yb}" width="${w}" height="${Math.max(0, y(0) - yb)}" rx="3" fill="#d9a24a"><title>${monthLabel(s.k)} — Faturamento ${brl(s.bruto)}</title></rect>`;
    out += `<rect x="${x + w + 3}" y="${yl}" width="${w}" height="${Math.max(0, yl0 - yl)}" rx="3" fill="${s.lucro >= 0 ? '#7fb069' : '#e06c5a'}"><title>${monthLabel(s.k)} — Lucro ${brl(s.lucro)}</title></rect>`;
    out += `<text x="${x + w}" y="${H - 4}" fill="#8a7965" font-size="12" text-anchor="middle">${monthLabel(s.k)}</text>`;
  });
  out += `<text x="2" y="${y(max) + 4}" fill="#8a7965" font-size="11">${fmt(max / 1000, 1)}k</text>`;
  return out + '</svg>';
}

const PAGES = {};
const BIND = {};

PAGES.painel = () => {
  const r = resumoMes(mesSel);
  const s = S();
  const ano = mesSel.slice(0, 4);
  const brutoAno = DB.vendas.filter((v) => v.data.startsWith(ano)).reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0);
  const serie = Array.from({ length: 12 }, (_, i) => resumoMes(addMonths(mesSel, i - 11)));
  // ponto de equilíbrio
  const mc = r.bruto ? (r.bruto - r.cmv - r.taxas - (s.regime === 'mei' ? 0 : r.impostos)) / r.bruto : NaN;
  const fixosMes = despesasMes(mesSel) + (s.regime === 'mei' ? num(s.meiDas) : 0);
  const pe = mc > 0 ? fixosMes / mc : NaN;
  const ticket = r.vendas.length ? r.bruto / r.vendas.length : 0;
  const porProduto = {};
  r.vendas.forEach((v) => { const k = v.produtoNome; porProduto[k] = porProduto[k] || { qtd: 0, un: v.unidade, bruto: 0, custo: 0 }; porProduto[k].qtd += num(v.qtd); porProduto[k].bruto += num(v.qtd) * num(v.precoUnit); porProduto[k].custo += num(v.qtd) * num(v.custoUnit); });
  const limitePct = s.regime === 'mei' && num(s.meiLimite) ? brutoAno / num(s.meiLimite) : 0;
  return `
  <div class="head"><div><h1>Painel</h1><p class="sub">Resultado do mês: faturamento, custos, impostos e lucro.</p></div>
    <div class="filters"><label style="margin:0">Mês</label><select id="mesSel">${opts(mesesDisponiveis().map((k) => [k, monthLabel(k)]), mesSel)}</select></div></div>
  ${blocoMetas()}
  <div class="grid g4">
    <div class="kpi"><div class="l">Faturamento bruto</div><div class="v">${brl(r.bruto)}</div><div class="s">${r.vendas.length} vendas · ${fmt(r.kg, 1)} kg vendidos</div></div>
    <div class="kpi"><div class="l">Custos totais</div><div class="v">${brl(r.cmv + r.taxas + r.desp)}</div><div class="s">CMV ${brl(r.cmv)} · despesas ${brl(r.desp)}</div></div>
    <div class="kpi"><div class="l">Impostos</div><div class="v">${brl(r.impostos)}</div><div class="s">${s.regime === 'mei' ? 'DAS MEI (fixo)' : s.regime === 'simples' ? 'Simples ' + fmt(s.simplesAliquota) + '%' : fmt(s.outroPct) + '% sobre vendas'}</div></div>
    <div class="kpi hl"><div class="l">Lucro líquido</div><div class="v">${brl(r.lucro)}</div><div class="s">Margem ${pct(r.margem)}</div></div>
  </div>
  <div style="height:18px"></div>
  <div class="grid g2">
    <div class="card"><h2>Demonstrativo de ${monthLabel(mesSel)}</h2>
      <table class="breakdown">
        <tr><td>Faturamento bruto</td><td class="r">${brl(r.bruto)}</td><td class="r hint">100%</td></tr>
        <tr><td>(−) Custo da mercadoria vendida (CMV)</td><td class="r">${brl(r.cmv)}</td><td class="r hint">${pct(r.cmv / r.bruto)}</td></tr>
        <tr><td>(−) Taxas de cartão / app</td><td class="r">${brl(r.taxas)}</td><td class="r hint">${pct(r.taxas / r.bruto)}</td></tr>
        <tr><td>(−) Impostos</td><td class="r">${brl(r.impostos)}</td><td class="r hint">${pct(r.impostos / r.bruto)}</td></tr>
        <tr><td>(−) Despesas (fixas + avulsas)</td><td class="r">${brl(r.desp)}</td><td class="r hint">${pct(r.desp / r.bruto)}</td></tr>
        <tr class="total"><td>= Lucro líquido</td><td class="r ${r.lucro >= 0 ? 'pos' : 'neg'}">${brl(r.lucro)}</td><td class="r">${pct(r.margem)}</td></tr>
      </table>
      <p class="hint" style="margin-top:12px">Compras de insumos no mês (saída de caixa): <b>${brl(r.compras)}</b>. O lucro usa o CMV (custo do que foi vendido), não o total comprado, para não contar duas vezes o estoque.</p>
    </div>
    <div class="card"><h2>Indicadores</h2>
      <table class="breakdown">
        <tr><td>Valor médio por lançamento</td><td class="r">${brl(ticket)}</td></tr>
        <tr><td>CMV sobre faturamento</td><td class="r">${pct(r.cmv / r.bruto)} <span class="hint">(meta 30–38%)</span></td></tr>
        <tr><td>Margem de contribuição</td><td class="r">${pct(mc)}</td></tr>
        <tr><td>Custos fixos do mês ${s.regime === 'mei' ? '(com DAS)' : ''}</td><td class="r">${brl(fixosMes)}</td></tr>
        <tr><td>Ponto de equilíbrio (faturar no mínimo)</td><td class="r"><b>${isFinite(pe) ? brl(pe) : '—'}</b></td></tr>
      </table>
      ${s.regime === 'mei' ? `<div style="margin-top:16px"><div class="inline" style="justify-content:space-between"><span class="hint">Limite anual MEI ${ano}</span><span class="hint">${brl(brutoAno)} de ${brl(num(s.meiLimite))} (${pct(limitePct, 0)})</span></div>
      <div class="bar ${limitePct > 0.8 ? 'warn' : ''}" style="margin-top:6px"><div style="width:${Math.min(100, limitePct * 100)}%"></div></div>
      ${limitePct > 0.8 ? '<p class="hint neg">Atenção: perto do limite do MEI. Converse com um contador sobre migrar para ME/Simples.</p>' : ''}</div>` : ''}
    </div>
  </div>
  <div class="card chart"><h2>Últimos 12 meses</h2>${chartSVG(serie)}
    <div class="legend"><span><i style="background:#d9a24a"></i>Faturamento bruto</span><span><i style="background:#7fb069"></i>Lucro líquido</span></div></div>
  <div class="card"><h2>Vendas por produto em ${monthLabel(mesSel)}</h2>
    ${Object.keys(porProduto).length ? `<table><tr><th>Produto</th><th class="r">Quantidade</th><th class="r">Faturamento</th><th class="r">Custo</th><th class="r">Lucro bruto</th><th class="r">CMV %</th></tr>
    ${Object.entries(porProduto).sort((a, b) => b[1].bruto - a[1].bruto).map(([n, p]) => `<tr><td>${esc(n)}</td><td class="r">${fmt(p.qtd, 2)} ${esc(p.un)}</td><td class="r">${brl(p.bruto)}</td><td class="r">${brl(p.custo)}</td><td class="r">${brl(p.bruto - p.custo)}</td><td class="r">${pct(p.custo / p.bruto)}</td></tr>`).join('')}</table>`
    : '<div class="empty">Nenhuma venda neste mês. Registre em <b>Vendas</b>.</div>'}
  </div>`;
};
BIND.painel = (m) => { $('#mesSel', m).onchange = (e) => { mesSel = e.target.value; render(); }; $$('[data-goto]', m).forEach((a) => (a.onclick = () => go(a.dataset.goto))); };

// ---------- VENDAS ----------
PAGES.vendas = () => {
  const lista = DB.vendas.filter((v) => !vendaFiltroMes || monthKey(v.data) === vendaFiltroMes).sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
  const tot = lista.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0);
  const lucro = lista.reduce((a, v) => a + num(v.qtd) * (num(v.precoUnit) * (1 - num(v.taxaPct) / 100) - num(v.custoUnit)), 0);
  return `
  <div class="head"><div><h1>Vendas</h1><p class="sub">Registre cada venda. O custo do produto é gravado no momento da venda.</p></div>
    <div class="filters"><select id="fMes"><option value="">Todos os meses</option>${opts(mesesDisponiveis().map((k) => [k, monthLabel(k)]), vendaFiltroMes)}</select>
    <button class="ghost" id="csv">Exportar CSV</button><button id="nova">+ Nova venda</button></div></div>
  <div class="grid g3" style="margin-bottom:18px">
    <div class="kpi"><div class="l">Faturamento</div><div class="v">${brl(tot)}</div></div>
    <div class="kpi"><div class="l">Lucro bruto (após CMV e taxas)</div><div class="v">${brl(lucro)}</div></div>
    <div class="kpi"><div class="l">Vendas</div><div class="v">${lista.length}</div></div>
  </div>
  <div class="card">${lista.length ? `<table><tr><th>Data</th><th>Produto</th><th class="r">Qtd</th><th class="r">Preço</th><th class="r">Total</th><th>Canal</th><th>Pagamento</th><th class="r">Lucro bruto</th><th></th></tr>
  ${lista.map((v) => { const t = num(v.qtd) * num(v.precoUnit); const lb = t * (1 - num(v.taxaPct) / 100) - num(v.qtd) * num(v.custoUnit); return `<tr><td>${dateBR(v.data)}</td><td>${esc(v.produtoNome)}${v.cliente ? `<div class="hint">${esc(v.cliente)}</div>` : ''}</td><td class="r">${fmt(v.qtd, 3)} ${esc(v.unidade)}</td><td class="r">${brl(v.precoUnit)}</td><td class="r"><b>${brl(t)}</b></td><td><span class="tag">${esc(v.canal)}</span></td><td>${esc(PAG()[v.pagamento] || v.pagamento)}</td><td class="r ${lb >= 0 ? 'pos' : 'neg'}">${brl(lb)}</td>
  <td><div class="actions"><button class="ghost sm" data-ed="${v.id}">Editar</button><button class="danger sm" data-del="${v.id}">×</button></div></td></tr>`; }).join('')}</table>`
    : '<div class="empty">Nenhuma venda registrada neste período.</div>'}</div>`;
};
BIND.vendas = (m) => {
  $('#fMes', m).onchange = (e) => { vendaFiltroMes = e.target.value; render(); };
  $('#nova', m).onclick = () => formVenda();
  $('#csv', m).onclick = exportarVendasCSV;
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formVenda(DB.vendas.find((v) => v.id === b.dataset.ed))));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta venda?', () => { excluirVenda(b.dataset.del); persist(); render(); })));
};

function formVenda(v) {
  const novo = !v;
  if (!DB.produtos.length) { toast('Cadastre um produto em Precificação primeiro.'); return; }
  v = v || { data: today(), produtoId: DB.produtos[0].id, qtd: 1, canal: LISTA('canais')[0], pagamento: S().pagamentoPadrao || 'pix' };
  const p0 = produtoById(v.produtoId) || DB.produtos[0];
  openModal(`<h2>${novo ? 'Nova venda' : 'Editar venda'}</h2>
  <div class="row"><div class="field"><label>Data</label><input type="date" id="vData" value="${esc(v.data)}"></div>
  <div class="field"><label>Produto</label><select id="vProd">${opts(DB.produtos.map((p) => [p.id, p.nome]), p0.id)}</select></div></div>
  <div class="row"><div class="field"><label>Quantidade (<span id="vUn">${esc(p0.unidadeVenda)}</span>)</label><input id="vQtd" value="${inp(v.qtd, 3)}"></div>
  <div class="field"><label>Preço por <span class="vUn2">${esc(p0.unidadeVenda)}</span></label><input id="vPreco" value="${inp(v.precoUnit ?? p0.preco, 2)}"></div></div>
  <div class="row"><div class="field"><label>Canal</label><select id="vCanal">${opts(LISTA('canais'), v.canal)}</select></div>
  <div class="field"><label>Pagamento</label><select id="vPag">${opts(Object.entries(PAG()), v.pagamento)}</select></div></div>
  <div class="field"><label>Cliente (opcional, entra no programa de fidelidade)</label><input id="vCli" list="dlCli" value="${esc(v.cliente || '')}" placeholder="Nome do cliente">${dlClientes()}</div>
  <div class="card" style="margin:0;padding:12px" id="vResumo"></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button>${novo ? '<button class="ghost" id="okMais">Salvar e nova</button>' : ''}<button id="ok">Salvar</button></div>`);
  const upd = () => {
    const p = produtoById($('#vProd').value);
    const qtd = num($('#vQtd').value), preco = num($('#vPreco').value);
    const custo = novo || p.id !== v.produtoId ? custoReceita(p).unit : num(v.custoUnit);
    const taxa = num(S().taxas[$('#vPag').value]) / 100;
    const total = qtd * preco, lb = total * (1 - taxa) - qtd * custo;
    $('#vResumo').innerHTML = `<div class="inline" style="justify-content:space-between"><span>Total <b style="font-size:18px">${brl(total)}</b></span><span class="hint">Custo ${brl(qtd * custo)} · taxa ${brl(total * taxa)}</span><span>Lucro bruto <b class="${lb >= 0 ? 'pos' : 'neg'}">${brl(lb)}</b></span></div>`;
  };
  $('#vProd').onchange = () => { const p = produtoById($('#vProd').value); $('#vUn').textContent = p.unidadeVenda; $('.vUn2').textContent = p.unidadeVenda; $('#vPreco').value = inp(p.preco, 2); upd(); };
  ['#vQtd', '#vPreco'].forEach((s) => ($(s).oninput = upd)); $('#vPag').onchange = upd;
  upd();
  const salvar = (mais) => {
    const p = produtoById($('#vProd').value);
    const qtd = num($('#vQtd').value);
    if (!$('#vData').value || qtd <= 0) { toast('Informe data e quantidade.'); return; }
    const reg = {
      id: v.id || uid(), data: $('#vData').value, produtoId: p.id, produtoNome: p.nome, unidade: p.unidadeVenda,
      qtd, precoUnit: num($('#vPreco').value), canal: $('#vCanal').value, pagamento: $('#vPag').value,
      taxaPct: num(S().taxas[$('#vPag').value]), cliente: $('#vCli').value.trim(),
      custoUnit: novo || p.id !== v.produtoId ? custoReceita(p).unit : v.custoUnit,
    };
    salvarVenda(reg, novo ? null : v);
    S().pagamentoPadrao = reg.pagamento;
    persist(); closeModal(); render(); toast('Venda salva');
    if (mais) formVenda({ data: reg.data, produtoId: reg.produtoId, qtd: 1, canal: reg.canal, pagamento: reg.pagamento });
  };
  $('#cx').onclick = closeModal; $('#ok').onclick = () => salvar(false);
  if (novo) $('#okMais').onclick = () => salvar(true);
}

async function exportarVendasCSV() {
  const linhas = [['Data', 'Produto', 'Quantidade', 'Unidade', 'Preço unitário', 'Total', 'Custo unitário', 'Taxa %', 'Canal', 'Pagamento', 'Cliente']];
  DB.vendas.slice().sort((a, b) => a.data.localeCompare(b.data)).forEach((v) => linhas.push([dateBR(v.data), v.produtoNome, fmt(v.qtd, 3), v.unidade, fmt(v.precoUnit), fmt(num(v.qtd) * num(v.precoUnit)), fmt(v.custoUnit), fmt(v.taxaPct), v.canal, PAG()[v.pagamento] || v.pagamento, v.cliente || '']));
  const csv = '﻿' + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const f = await window.tex.saveFile({ defaultName: `tex-vendas-${today()}.csv`, content: csv, filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (f) toast('CSV exportado');
}

// ---------- PRODUTOS / PRECIFICAÇÃO ----------
let produtoSel = null;
PAGES.produtos = () => {
  if (!produtoSel || !produtoById(produtoSel)) produtoSel = DB.produtos[0]?.id || null;
  const s = S();
  const imp = impostoPctSobrePreco();
  const taxaP = num(s.taxas[s.pagamentoPadrao || 'pix']) / 100;
  const kgs = DB.produtos.filter((p) => p.unidadeVenda === 'kg');
  const outrosP = DB.produtos.filter((p) => p.unidadeVenda !== 'kg');
  const sel = (p) => `data-sel="${p.id}" style="cursor:pointer;${p.id === produtoSel ? 'background:#3a2a20' : ''}"`;
  const linhaKg = (p) => {
    const c = custoReceita(p); const d = decompPrincipal(p, c); const lucroUn = p.preco * (1 - taxaP - imp) - c.unit;
    if (!d) return `<tr ${sel(p)}><td><b>${esc(p.nome)}</b></td><td colspan=5 class="hint">sem ${esc(CATP().toLowerCase())} na ficha</td><td class="r"><b>${brl(c.unit)}</b></td><td class="r">${brl(p.preco)}</td><td class="r">${pct(c.unit / p.preco)}</td><td class="r ${lucroUn >= 0 ? 'pos' : 'neg'}">${brl(lucroUn)}</td></tr>`;
    return `<tr ${sel(p)}><td><b>${esc(p.nome)}</b></td><td class="r">${brl(d.precoKgEntrada)}</td><td class="r neg">−${fmt(d.perda, 1)}%</td><td class="r">${fmt(d.rend / 100, 3)} kg</td><td class="r"><b>${brl(d.custoKgPrincipal)}</b></td><td class="r">+ ${brl(d.outrosKg)}</td><td class="r"><b>${brl(c.unit)}</b></td><td class="r">${brl(p.preco)}</td><td class="r">${pct(c.unit / p.preco)}</td><td class="r ${lucroUn >= 0 ? 'pos' : 'neg'}"><b>${brl(lucroUn)}</b></td></tr>`;
  };
  const linhaOutro = (p) => { const c = custoReceita(p); const lucroUn = p.preco * (1 - taxaP - imp) - c.unit;
    return `<tr ${sel(p)}><td><b>${esc(p.nome)}</b></td><td class="r">${brl(c.unit)}/${esc(p.unidadeVenda)}</td><td class="r">${brl(p.preco)}</td><td class="r">${pct(c.unit / p.preco)}</td><td class="r ${lucroUn >= 0 ? 'pos' : 'neg'}">${brl(lucroUn)}</td></tr>`; };
  return `
  <div class="head"><div><h1>Precificação</h1><p class="sub">Custo real do kg pronto: preço pago pela ${esc(CATP().toLowerCase())} ÷ o que sobra depois das perdas do processo.</p></div>
  <button id="novoP">+ Novo produto</button></div>
  <div class="card"><h2>Produtos por peso: do kg de entrada ao lucro por kg pronto</h2><div style="overflow-x:auto"><table class="tpeso"><tr><th>Produto</th><th class="r">Kg de entrada</th><th class="r">Perda</th><th class="r">Sobra de 1 kg</th><th class="r">${esc(CATP())} / kg pronto</th><th class="r">+ Outros / kg</th><th class="r">Custo kg pronto</th><th class="r">Preço</th><th class="r">CMV</th><th class="r">Lucro / kg*</th></tr>${kgs.map(linhaKg).join('') || '<tr><td colspan=10 class="empty">Nenhum produto vendido por kg.</td></tr>'}</table></div>
  <p class="hint" style="margin:10px 0 0">Exemplo: kg de entrada a R$ 30 com perda de 50% sobra 0,5 kg, então o kg pronto custa R$ 30 ÷ 0,5 = R$ 60. "Outros" = demais insumos, embalagem e mão de obra divididos pelo peso pronto. A perda de cada produto é a que você informa na ficha (ajuste pela média real dos seus lotes). *Lucro depois da taxa de ${PAG()[s.pagamentoPadrao || 'pix']} e do imposto sobre o preço. Clique num produto para ver o cálculo passo a passo.</p></div>
  ${outrosP.length ? `<div class="card"><h2>Produtos por unidade e kits</h2><table><tr><th>Produto</th><th class="r">Custo</th><th class="r">Preço atual</th><th class="r">CMV %</th><th class="r">Lucro por unidade*</th></tr>${outrosP.map(linhaOutro).join('')}</table></div>` : ''}
  <div id="detalhe">${produtoSel ? detalheProduto(produtoById(produtoSel)) : ''}</div>`;
};

function detalheProduto(p) {
  const s = S(); const c = custoReceita(p); const imp = impostoPctSobrePreco();
  const pagSim = p._simPag || s.pagamentoPadrao || 'pix';
  const taxa = num(s.taxas[pagSim]) / 100;
  const margem = (p._simMargem ?? s.margemAlvo) / 100;
  const sug = precoSugerido(c.unit, margem, taxa, imp);
  const lucroAtual = p.preco * (1 - taxa - imp) - c.unit;
  const margemAtual = p.preco ? lucroAtual / p.preco : NaN;
  const markup = c.unit ? p.preco / c.unit : NaN;
  const un = p.unidadeVenda;
  return `<div class="grid g2">
  <div class="card"><div class="inline" style="justify-content:space-between"><h2 style="margin:0">Ficha técnica: ${esc(p.nome)}</h2>
    <div class="actions"><button class="ghost sm" id="edP">Editar</button><button class="ghost sm" id="dupP">Duplicar</button><button class="danger sm" id="delP">Excluir</button></div></div>
    <p class="hint">${un === 'kg' ? `Lote de <b>${fmt(p.pesoEntrada)} kg de entrada</b> → ${esc(E(1))} −${fmt(p.perdaPreparo)}% → ${esc(E(2))} −${fmt(p.perdaProcesso)}% → ${esc(E(3))} −${fmt(p.perdaFinal)}% = <b>${fmt(c.rendimentoQtd, 2)} kg vendáveis (${fmt(rendEtapas(p), 1)}%)</b>.${c.creditoSobras ? ` Sobras reaproveitadas (${fmt(c.sobrasKg, 2)} kg) abatem ${brl(c.creditoSobras)} do custo.` : ''}${mediaLotes(p.id) ? ` <br>Média real dos seus lotes: <b>${fmt(mediaLotes(p.id).rend, 1)}%</b> (${mediaLotes(p.id).n}).` : ''}` : `Cada lote/receita rende <b>${fmt(p.porcoes)} ${esc(un)}</b>.`}</p>
    ${passoAPasso(p, c)}
    <table><tr><th>Insumo</th><th class="r">Qtd</th><th class="r">Custo</th></tr>
    ${c.linhas.map((l) => `<tr><td>${l.insumo ? esc(l.insumo.nome) : '<span class="neg">insumo removido</span>'}</td><td class="r">${fmt(l.qtd, 3)} ${esc(l.insumo?.unidade || '')}</td><td class="r">${brl(l.custo)}</td></tr>`).join('')}
    ${c.comps.map((x) => `<tr><td>${esc(x.produto?.nome || 'produto removido')} <span class="tag">produto</span></td><td class="r">${fmt(x.qtd, 3)} ${esc(x.produto?.unidadeVenda || '')}</td><td class="r">${brl(x.custo)}</td></tr>`).join('')}
    ${c.maoObra ? `<tr><td>Mão de obra (${fmt(p.horasTrabalho, 1)} h × ${brl(num(S().valorHora))})</td><td></td><td class="r">${brl(c.maoObra)}</td></tr>` : ''}
    ${c.creditoSobras ? `<tr><td>(−) Sobras reaproveitadas</td><td class="r">${fmt(c.sobrasKg, 2)} kg</td><td class="r pos">−${brl(c.creditoSobras)}</td></tr>` : ''}
    <tr><td><b>Total do lote</b></td><td></td><td class="r"><b>${brl(c.total)}</b></td></tr></table>
    ${blocoRegiao(p, c)}
    <div class="grid g3" style="margin-top:14px">
      <div class="kpi"><div class="l">Custo por ${esc(un)}</div><div class="v">${brl(c.unit)}</div></div>
      <div class="kpi"><div class="l">Preço atual</div><div class="v">${brl(p.preco)}</div><div class="s">markup ${isFinite(markup) ? fmt(markup, 2) + 'x' : '—'}</div></div>
      <div class="kpi"><div class="l">Margem atual</div><div class="v ${margemAtual >= 0 ? 'pos' : 'neg'}">${pct(margemAtual)}</div><div class="s">${brl(lucroAtual)} por ${esc(un)}</div></div>
    </div>
  </div>
  <div class="card"><h2>Simulador de preço</h2>
    <div class="row"><div class="field"><label>Margem de lucro desejada: <b id="mLbl">${fmt(margem * 100, 0)}%</b></label><input type="range" min="5" max="80" step="1" id="simM" value="${margem * 100}"></div>
    <div class="field" style="flex:0 0 170px"><label>Forma de pagamento</label><select id="simPag">${opts(Object.entries(PAG()), pagSim)}</select></div></div>
    <div id="simOut">${simOut(p)}</div>
  </div></div>`;
}

function passoAPasso(p, c) {
  const d = decompPrincipal(p, c); if (!d) return '';
  const s = S(); const imp = impostoPctSobrePreco(); const taxa = num(s.taxas[s.pagamentoPadrao || 'pix']) / 100;
  const taxaR = p.preco * taxa, impR = p.preco * imp; const lucro = p.preco - taxaR - impR - d.custoKg;
  const L = (n, t, v, cls = '') => `<tr><td style="width:28px" class="hint">${n}</td><td>${t}</td><td class="r ${cls}">${v}</td></tr>`;
  return `<div class="card" style="margin:10px 0 14px;padding:12px;background:var(--panel2)"><div class="hint" style="margin-bottom:6px;text-transform:uppercase;letter-spacing:.5px">Custo real do kg pronto, passo a passo</div>
  <table>
  ${L('1', `Você paga a ${esc(CATP().toLowerCase())}: ${fmt(d.kgEntrada, 3)} kg × ${brl(d.precoKgEntrada)}/kg`, brl(d.pago))}
  ${L('2', `Perde ${fmt(d.perda, 1)}% (${esc(E(1))} ${fmt(p.perdaPreparo, 1)}%, ${esc(E(2))} ${fmt(p.perdaProcesso, 1)}%, ${esc(E(3))} ${fmt(p.perdaFinal, 1)}%)`, `sobram ${fmt(d.kgPronto, 2)} kg`)}
  ${L('3', `Custo real do kg pronto (só ${esc(CATP().toLowerCase())}): ${brl(d.pago)} ÷ ${fmt(d.kgPronto, 2)} kg`, `<b>${brl(d.custoKgPrincipal)}</b>`)}
  ${L('4', `Demais insumos e embalagem${c.maoObra ? ', mão de obra' : ''}${c.creditoSobras ? ' (menos sobras)' : ''}: ${brl(d.outros)} ÷ ${fmt(d.kgPronto, 2)} kg`, '+ ' + brl(d.outrosKg))}
  ${L('5', '<b>Custo total do kg pronto</b> (base da lucratividade)', `<b>${brl(d.custoKg)}</b>`)}
  ${L('6', `Preço de venda`, brl(p.preco))}
  ${L('7', `(−) Taxa ${PAG()[s.pagamentoPadrao || 'pix']} ${pct(taxa)}${imp ? ` e imposto ${pct(imp)}` : ''}`, '−' + brl(taxaR + impR), 'neg')}
  ${L('8', `<b>Lucro por kg vendido</b> (margem ${pct(lucro / p.preco)}, CMV ${pct(d.custoKg / p.preco)})`, `<b>${brl(lucro)}</b>`, lucro >= 0 ? 'pos' : 'neg')}
  </table></div>`;
}

function blocoRegiao(p, c) {
  const porPeso = (p.itens || []).map((l) => insumoById(l.insumoId)).filter((i) => i && i.categoria === CATP());
  if (!porPeso.length) return '';
  const linhas = porPeso.map((i) => { const st = statsRegiao(i.id); return `<div class="inline" style="justify-content:space-between"><span>${esc(i.nome)}: você paga <b>${brl(i.preco)}</b></span><span class="hint">${st ? `cotações ${brl(st.min)} a ${brl(st.max)} · média ${brl(st.mediaBase)}` : 'sem cotações'}</span></div>`; }).join('');
  const cMin = custoComRegiao(p, 'min'), cMed = custoComRegiao(p, 'media');
  return `<div class="card" style="margin:14px 0 0;padding:12px;background:var(--panel2)"><div class="hint" style="margin-bottom:6px;text-transform:uppercase;letter-spacing:.5px">Cotações da ${esc(CATP().toLowerCase())}</div>${linhas}
    ${cMed != null ? `<div class="inline" style="justify-content:space-between;margin-top:8px"><span>Custo/${esc(p.unidadeVenda)} com a média das cotações: <b>${brl(cMed)}</b> <span class="hint">(CMV ${pct(cMed / p.preco)})</span></span><span>com o menor: <b>${brl(cMin)}</b> <span class="hint">(CMV ${pct(cMin / p.preco)})</span></span></div>` : ''}
    <div style="margin-top:8px"><button class="ghost sm" data-goreg="1">Ver e anotar cotações</button></div></div>`;
}

function simOut(p) {
  const s = S(); const c = custoReceita(p); const imp = impostoPctSobrePreco();
  const taxa = num(s.taxas[p._simPag || s.pagamentoPadrao || 'pix']) / 100;
  const margem = (p._simMargem ?? s.margemAlvo) / 100;
  const sug = precoSugerido(c.unit, margem, taxa, imp);
  const un = esc(p.unidadeVenda);
  const tabela = [30, 40, 50, 60, 70].map((m) => { const pr = precoSugerido(c.unit, m / 100, taxa, imp); return `<tr><td>${m}%</td><td class="r">${isFinite(pr) ? brl(pr) : '—'}</td><td class="r">${isFinite(pr) ? pct(c.unit / pr) : '—'}</td><td class="r">${isFinite(pr) ? brl(pr * m / 100) : '—'}</td></tr>`; }).join('');
  return `<div class="inline" style="justify-content:space-between;align-items:flex-end"><div><div class="hint">Preço sugerido por ${un}</div><div class="price-big">${isFinite(sug) ? brl(sug) : 'inviável'}</div></div>
    ${isFinite(sug) ? `<button class="sm" id="aplicar">Usar ${brl(Math.ceil(sug))}</button>` : ''}</div>
    <p class="hint">Preço = custo ÷ (1 − margem − taxa ${pct(taxa)} − imposto ${pct(imp)})${s.regime === 'mei' ? '. No MEI o DAS é fixo e entra no ponto de equilíbrio, não no preço.' : '.'}</p>
    <table style="margin-top:8px"><tr><th>Margem</th><th class="r">Preço</th><th class="r">CMV %</th><th class="r">Lucro por ${un}</th></tr>${tabela}</table>`;
}

BIND.produtos = (m) => {
  $('#novoP', m).onclick = () => formProduto();
  $$('[data-sel]', m).forEach((tr) => (tr.onclick = () => { produtoSel = tr.dataset.sel; render(); }));
  const p = produtoById(produtoSel); if (!p) return;
  $('#edP', m).onclick = () => formProduto(p);
  $$('[data-goreg]', m).forEach((b) => (b.onclick = () => go('regiao')));
  $('#dupP', m).onclick = () => { const n = JSON.parse(JSON.stringify(p)); n.id = uid(); n.nome += ' (cópia)'; delete n._simMargem; delete n._simPag; DB.produtos.push(n); produtoSel = n.id; persist(); render(); };
  $('#delP', m).onclick = () => confirmar(`Excluir o produto "${p.nome}"? As vendas já registradas continuam.`, () => { DB.produtos = DB.produtos.filter((x) => x.id !== p.id); persist(); render(); });
  const bindAp = () => { const ap = $('#aplicar', m); if (ap) ap.onclick = aplicar; };
  $('#simM', m).oninput = (e) => { p._simMargem = +e.target.value; $('#mLbl', m).textContent = e.target.value + '%'; $('#simOut', m).innerHTML = simOut(p); bindAp(); };
  $('#simPag', m).onchange = (e) => { p._simPag = e.target.value; $('#simOut', m).innerHTML = simOut(p); bindAp(); };
  bindAp();
  function aplicar() { const s = S(); const c = custoReceita(p); const pr = precoSugerido(c.unit, (p._simMargem ?? s.margemAlvo) / 100, num(s.taxas[p._simPag || s.pagamentoPadrao || 'pix']) / 100, impostoPctSobrePreco()); p.preco = Math.ceil(pr); persist(); render(); toast('Preço atualizado para ' + brl(p.preco)); }
};

function formProduto(p) {
  const novo = !p;
  p = p ? JSON.parse(JSON.stringify(p)) : { nome: '', unidadeVenda: 'kg', preco: 0, pesoEntrada: 10, perdaPreparo: 10, perdaProcesso: 35, perdaFinal: 5, sobrasAproveit: 0, sobrasValor: 0, horasProcesso: 10, esperaH: 1, porcoes: 10, itens: [] };
  if (!DB.insumos.length) { toast('Cadastre insumos primeiro.'); return; }
  const linhaK = (k = {}) => `<div class="recipe-row kit-row"><select class="kProd">${opts(DB.produtos.filter((x) => x.id !== p.id).map((x) => [x.id, `${x.nome} (custo ${brl(custoReceita(x).unit)}/${x.unidadeVenda})`]), k.produtoId)}</select><input class="kQtd" placeholder="Qtd" value="${k.qtd != null ? inp(k.qtd, 3) : ''}"><span class="hint kCusto"></span><button class="danger sm kDel">×</button></div>`;
  const linha = (l = {}) => `<div class="recipe-row"><select class="rIns">${opts(DB.insumos.map((i) => [i.id, `${i.nome} (${brl(i.preco)}/${i.unidade})`]), l.insumoId)}</select><input class="rQtd" placeholder="Qtd" value="${l.qtd != null ? fmt(l.qtd, 3) : ''}"><span class="hint rCusto"></span><button class="danger sm rDel">×</button></div>`;
  openModal(`<h2>${novo ? 'Novo produto' : 'Editar produto'}</h2>
  <div class="row"><div class="field"><label>Nome</label><input id="pNome" value="${esc(p.nome)}"></div>
  <div class="field" style="flex:0 0 160px"><label>Vendido por</label><select id="pUn">${opts([['kg', 'kg (com perda no processo)'], ['un', 'unidade'], ['pct', 'pacote'], ['L', 'litro'], ['m', 'metro'], ['h', 'hora de serviço'], ['kit', 'kit / combo']], p.unidadeVenda)}</select></div>
  <div class="field" style="flex:0 0 140px"><label>Preço de venda (R$)</label><input id="pPreco" value="${inp(p.preco, 2)}"></div></div>
  <div id="boxKg"><div class="row"><div class="field"><label>Kg de entrada por lote</label><input id="pEnt" value="${inp(p.pesoEntrada, 3)}"></div>
  <div class="field"><label>Perda: ${esc(E(1))} (%)</label><input id="pPL" value="${inp(p.perdaPreparo, 1)}"></div>
  <div class="field"><label>Perda: ${esc(E(2))} (%)</label><input id="pPC" value="${inp(p.perdaProcesso, 1)}"></div>
  <div class="field"><label>Perda: ${esc(E(3))} (%)</label><input id="pPF" value="${inp(p.perdaFinal, 1)}"></div></div>
  <div class="row"><div class="field"><label>Sobras reaproveitadas (% da 1ª perda)</label><input id="pAA" value="${inp(p.sobrasAproveit, 1)}"></div>
  <div class="field"><label>Valor da sobra reaproveitada (R$/kg)</label><input id="pAV" value="${inp(p.sobrasValor, 2)}"></div>
  <div class="field"><label>Tempo de processo (h)</label><input id="pHoras" value="${inp(p.horasProcesso, 1)}"></div>
  <div class="field"><label>Espera / cura (h)</label><input id="pDesc" value="${inp(p.esperaH, 1)}"></div></div>
  <div class="row"><div class="field"><label>Rendimento final</label><input id="pPronto" disabled></div><div class="field" style="flex:0 0 auto"><button class="ghost sm" id="pPadrao">Usar perdas do padrão</button></div></div></div>
  <div class="field" id="boxPor"><label>Cada lote/receita rende quantas unidades?</label><input id="pPor" value="${inp(p.porcoes, 2)}"></div>
  <p class="hint">Informe quanto se perde em cada etapa. Registre seus lotes para o app calcular o seu número real. Sobras reaproveitadas (vendidas ou usadas em outro produto) abatem do custo. Os nomes das etapas podem ser trocados em Configurações.</p>
  <label>Insumos do lote/receita (inclua a matéria-prima, componentes, embalagem…)</label>
  <div id="rLinhas">${(p.itens.length ? p.itens : (p.componentes?.length ? [] : [{}])).map(linha).join('')}</div>
  <button class="ghost sm" id="rAdd">+ Adicionar insumo</button>
  <div style="margin-top:14px"><label>Produtos dentro deste (para combos e kits, ex.: 1 produto A + 1 produto B)</label>
  <div id="kLinhas">${(p.componentes || []).map(linhaK).join('')}</div>
  <button class="ghost sm" id="kAdd">+ Adicionar produto</button></div>
  <div class="row" style="margin-top:14px"><div class="field"><label>Horas de trabalho por lote/receita (suas e de ajudantes)</label><input id="pHT" value="${inp(p.horasTrabalho || 0, 1)}"></div>
  <div class="field"><label>Valor da hora (em Configurações)</label><input disabled value="${brl(num(S().valorHora))}/h"></div></div>
  <div class="card" style="margin:14px 0 0;padding:12px" id="pResumo"></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`, true);
  const coletar = () => ({
    ...p, nome: $('#pNome').value.trim(), unidadeVenda: $('#pUn').value, preco: num($('#pPreco').value),
    pesoEntrada: num($('#pEnt').value), perdaPreparo: num($('#pPL').value), perdaProcesso: num($('#pPC').value), perdaFinal: num($('#pPF').value),
    sobrasAproveit: num($('#pAA').value), sobrasValor: num($('#pAV').value), horasProcesso: num($('#pHoras').value), esperaH: num($('#pDesc').value), porcoes: num($('#pPor').value),
    itens: $$('#rLinhas .recipe-row').map((r) => ({ insumoId: $('.rIns', r).value, qtd: num($('.rQtd', r).value) })).filter((l) => l.qtd > 0),
    componentes: $$('#kLinhas .kit-row').map((r) => ({ produtoId: $('.kProd', r).value, qtd: num($('.kQtd', r).value) })).filter((l) => l.qtd > 0),
    horasTrabalho: num($('#pHT').value),
  });
  const upd = () => {
    const isKg = $('#pUn').value === 'kg';
    $('#boxKg').classList.toggle('hidden', !isKg); $('#boxPor').classList.toggle('hidden', isKg);
    { const r = rendEtapas(coletar()); $('#pPronto').value = `${fmt(r, 1)}% = ${fmt(num($('#pEnt').value) * r / 100, 2)} kg vendáveis`; }
    $$('#rLinhas .recipe-row').forEach((r) => { const i = insumoById($('.rIns', r).value); $('.rCusto', r).textContent = i ? brl(num($('.rQtd', r).value) * num(i.preco)) : ''; });
    $$('#kLinhas .kit-row').forEach((r) => { const q = produtoById($('.kProd', r).value); $('.kCusto', r).textContent = q ? brl(num($('.kQtd', r).value) * custoReceita(q).unit) : ''; });
    const c = custoReceita(coletar());
    const pr = num($('#pPreco').value);
    $('#pResumo').innerHTML = `<div class="inline" style="justify-content:space-between"><span>Total ${brl(c.total)}</span><span>Custo por ${esc($('#pUn').value)}: <b>${brl(c.unit)}</b></span><span>CMV no preço atual: <b>${pct(c.unit / pr)}</b></span></div>`;
  };
  const bindLinhas = () => $$('#rLinhas .recipe-row').forEach((r) => { $('.rIns', r).onchange = upd; $('.rQtd', r).oninput = upd; $('.rDel', r).onclick = () => { r.remove(); upd(); }; });
  $('#rAdd').onclick = () => { $('#rLinhas').insertAdjacentHTML('beforeend', linha()); bindLinhas(); upd(); };
  const bindK = () => $$('#kLinhas .kit-row').forEach((r) => { $('.kProd', r).onchange = upd; $('.kQtd', r).oninput = upd; $('.kDel', r).onclick = () => { r.remove(); upd(); }; });
  $('#kAdd').onclick = () => { $('#kLinhas').insertAdjacentHTML('beforeend', linhaK()); bindK(); upd(); };
  bindK(); $('#pHT').oninput = upd;
  ['#pEnt', '#pPL', '#pPC', '#pPF', '#pAA', '#pAV', '#pPor', '#pPreco'].forEach((s) => ($(s).oninput = upd)); $('#pUn').onchange = upd;
  $('#pPadrao').onclick = () => { const r = padraoDe($('#pNome').value); if (!r) { toast('Nenhum padrão de produção combina com este nome. Cadastre em Produção > Padrões.'); return; } $('#pPL').value = inp(r.preparo, 1); $('#pPC').value = inp(r.processo, 1); $('#pPF').value = inp(r.final, 1); $('#pHoras').value = inp(r.horas, 1); $('#pDesc').value = inp(r.espera, 1); upd(); };
  bindLinhas(); upd();
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = coletar();
    if (!n.nome) { toast('Dê um nome ao produto.'); return; }
    if (n.unidadeVenda === 'kg') n.rendimento = +rendEtapas(n).toFixed(2);
    if (novo) { n.id = uid(); DB.produtos.push(n); produtoSel = n.id; } else Object.assign(produtoById(p.id), n);
    persist(); closeModal(); render(); toast('Produto salvo');
  };
}

// ---------- INSUMOS ----------
let insumoFiltro = '';
PAGES.insumos = () => {
  const lista = DB.insumos.filter((i) => !insumoFiltro || i.categoria === insumoFiltro).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));
  const usado = (id) => DB.produtos.filter((p) => p.itens.some((l) => l.insumoId === id)).map((p) => p.nome);
  return `
  <div class="head"><div><h1>Insumos e materiais</h1><p class="sub">Preço atual de cada insumo. Ele alimenta o custo de todos os produtos.</p></div>
  <div class="filters"><select id="fCat"><option value="">Todas as categorias</option>${opts(LISTA('catInsumo'), insumoFiltro)}</select><button id="novoI">+ Novo insumo</button></div></div>
  <div class="card">${lista.length ? `<table><tr><th>Insumo</th><th>Categoria</th><th class="r">Preço</th><th class="r">Estoque</th><th>Atualizado</th><th>Usado em</th><th></th></tr>
  ${lista.map((i) => `<tr><td><b>${esc(i.nome)}</b></td><td><span class="tag">${esc(i.categoria)}</span></td><td class="r">${brl(i.preco)} / ${esc(i.unidade)}</td><td class="r">${i.controlaEstoque ? `<b class="${estoqueBaixo(i) ? 'neg' : ''}">${fmt(i.estoque, 2)} ${esc(i.unidade)}</b>${estoqueBaixo(i) ? '<div class="hint neg">repor</div>' : ''}` : '<span class="hint">—</span>'}</td><td class="hint">${i.atualizado ? dateBR(i.atualizado) : 'estimativa inicial'}</td><td class="hint">${esc(usado(i.id).join(', ')) || '—'}</td>
  <td><div class="actions"><button class="ghost sm" data-ed="${i.id}">Editar</button><button class="danger sm" data-del="${i.id}">×</button></div></td></tr>`).join('')}</table>` : '<div class="empty">Nenhum insumo.</div>'}</div>
  ${(() => { const b = DB.insumos.filter(estoqueBaixo); return b.length ? `<div class="card" style="border-color:var(--red)"><b class="neg">Estoque baixo:</b> ${b.map((i) => `${esc(i.nome)} (${fmt(i.estoque, 2)} ${esc(i.unidade)})`).join(', ')}</div>` : ''; })()}
  <p class="hint">Estoque: as compras somam, os lotes produzidos e as vendas descontam. Ative "Controlar estoque" no insumo e defina o mínimo para receber o alerta.</p>
  <p class="hint">Os preços marcados como "estimativa inicial" são só um ponto de partida. Troque pelos valores reais dos seus fornecedores (ou registre uma compra, que atualiza o preço automaticamente).</p>`;
};
BIND.insumos = (m) => {
  $('#fCat', m).onchange = (e) => { insumoFiltro = e.target.value; render(); };
  $('#novoI', m).onclick = () => formInsumo();
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formInsumo(insumoById(b.dataset.ed))));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => {
    const usados = DB.produtos.filter((p) => p.itens.some((l) => l.insumoId === b.dataset.del));
    confirmar(usados.length ? `Este insumo é usado em ${usados.map((p) => p.nome).join(', ')}. Excluir mesmo assim?` : 'Excluir este insumo?', () => { DB.insumos = DB.insumos.filter((i) => i.id !== b.dataset.del); persist(); render(); });
  }));
};
function formInsumo(i, after) {
  const novo = !i; i = i || { nome: '', categoria: LISTA('catInsumo')[0], unidade: 'kg', preco: 0 };
  openModal(`<h2>${novo ? 'Novo insumo' : 'Editar insumo'}</h2>
  <div class="field"><label>Nome</label><input id="iNome" value="${esc(i.nome)}"></div>
  <div class="row"><div class="field"><label>Categoria</label><select id="iCat">${opts(LISTA('catInsumo'), i.categoria)}</select></div>
  <div class="field"><label>Unidade</label><select id="iUn">${opts(UNIDADES, i.unidade)}</select></div>
  <div class="field"><label>Preço por unidade (R$)</label><input id="iPreco" value="${inp(i.preco, 4)}"></div></div>
  <div class="field"><label>Fornecedor (opcional)</label><input id="iForn" value="${esc(i.fornecedor || '')}"></div>
  <label class="inline" style="color:var(--cream)"><input type="checkbox" id="iCtl" ${i.controlaEstoque ? 'checked' : ''} style="width:auto"> Controlar estoque deste insumo</label>
  <div class="row" style="margin-top:8px"><div class="field"><label>Estoque atual</label><input id="iEst" value="${inp(i.estoque || 0, 3)}"></div>
  <div class="field"><label>Estoque mínimo (alerta)</label><input id="iMin" value="${inp(i.estoqueMin || 0, 3)}"></div></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = { nome: $('#iNome').value.trim(), categoria: $('#iCat').value, unidade: $('#iUn').value, preco: num($('#iPreco').value), fornecedor: $('#iForn').value.trim(),
      controlaEstoque: $('#iCtl').checked, estoque: num($('#iEst').value), estoqueMin: num($('#iMin').value) };
    if (!n.nome) { toast('Informe o nome.'); return; }
    if (novo || n.preco !== i.preco) n.atualizado = today();
    let id;
    if (novo) { id = uid(); DB.insumos.push({ id, ...n }); } else { id = i.id; Object.assign(insumoById(i.id), n); }
    persist(); closeModal(); if (after) after(id); else render(); toast('Insumo salvo');
  };
}

// ---------- COMPRAS ----------
let compraFiltroMes = monthKey(today());
PAGES.compras = () => {
  const lista = DB.compras.filter((c) => !compraFiltroMes || monthKey(c.data) === compraFiltroMes).sort((a, b) => b.data.localeCompare(a.data));
  const tot = lista.reduce((a, c) => a + num(c.valor), 0);
  const porCat = {}; lista.forEach((c) => { const i = insumoById(c.insumoId); const k = i?.categoria || 'Outros'; porCat[k] = (porCat[k] || 0) + num(c.valor); });
  return `
  <div class="head"><div><h1>Compras</h1><p class="sub">Anote cada compra de insumo ou material. O preço do insumo é atualizado pelo valor pago.</p></div>
  <div class="filters"><select id="fMes"><option value="">Todos os meses</option>${opts(mesesDisponiveis().map((k) => [k, monthLabel(k)]), compraFiltroMes)}</select><button id="nova">+ Nova compra</button></div></div>
  <div class="grid g4" style="margin-bottom:18px"><div class="kpi hl"><div class="l">Total comprado</div><div class="v">${brl(tot)}</div><div class="s">${lista.length} compras</div></div>
  ${Object.entries(porCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `<div class="kpi"><div class="l">${esc(k)}</div><div class="v">${brl(v)}</div><div class="s">${pct(v / tot, 0)} do total</div></div>`).join('')}</div>
  <div class="card">${lista.length ? `<table><tr><th>Data</th><th>Insumo</th><th class="r">Quantidade</th><th class="r">Valor pago</th><th class="r">Preço unitário</th><th>Fornecedor</th><th></th></tr>
  ${lista.map((c) => { const i = insumoById(c.insumoId); return `<tr><td>${dateBR(c.data)}</td><td>${esc(i?.nome || c.insumoNome || '—')}</td><td class="r">${fmt(c.qtd, 3)} ${esc(i?.unidade || '')}</td><td class="r"><b>${brl(c.valor)}</b></td><td class="r">${brl(num(c.valor) / num(c.qtd))}</td><td class="hint">${esc(c.fornecedor || '')}</td>
  <td><div class="actions"><button class="ghost sm" data-ed="${c.id}">Editar</button><button class="danger sm" data-del="${c.id}">×</button></div></td></tr>`; }).join('')}</table>` : '<div class="empty">Nenhuma compra neste período.</div>'}</div>`;
};
BIND.compras = (m) => {
  $('#fMes', m).onchange = (e) => { compraFiltroMes = e.target.value; render(); };
  $('#nova', m).onclick = () => formCompra();
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formCompra({}, DB.compras.find((c) => c.id === b.dataset.ed))));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta compra? (o preço do insumo não volta ao anterior)', () => { const c = DB.compras.find((x) => x.id === b.dataset.del); if (c?.entrada) movEstoque([{ insumoId: c.insumoId, qtd: c.qtd }], -1); DB.compras = DB.compras.filter((x) => x.id !== b.dataset.del); persist(); render(); })));
};
function formCompra(pre = {}, edit = null) {
  if (!DB.insumos.length) { formInsumo(null, (id) => formCompra({ insumoId: id })); return; }
  const e = edit || {};
  openModal(`<h2>${edit ? 'Editar compra' : 'Nova compra'}</h2>
  <div class="row"><div class="field" style="flex:0 0 160px"><label>Data</label><input type="date" id="cData" value="${e.data || pre.data || today()}"></div>
  <div class="field"><label>Insumo</label><select id="cIns">${opts(DB.insumos.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map((i) => [i.id, `${i.nome} (${i.unidade})`]), e.insumoId || pre.insumoId)}</select></div>
  ${edit ? '' : '<div class="field" style="flex:0 0 auto"><button class="ghost sm" id="cNovoIns">+ Insumo novo</button></div>'}</div>
  <div class="row"><div class="field"><label>Quantidade (<span id="cUn"></span>)</label><input id="cQtd" value="${e.qtd != null ? inp(e.qtd, 3) : ''}"></div>
  <div class="field"><label>Valor total pago (R$)</label><input id="cVal" value="${e.valor != null ? inp(e.valor, 2) : ''}"></div>
  <div class="field"><label>Preço por unidade</label><input id="cUnit" disabled></div></div>
  <div class="field"><label>Fornecedor (opcional)</label><input id="cForn" value="${esc(e.fornecedor || '')}"></div>
  <label class="inline" style="color:var(--cream)"><input type="checkbox" id="cAtu" ${edit ? '' : 'checked'} style="width:auto"> Atualizar o preço do insumo com este valor</label>
  <label class="inline" style="color:var(--cream);margin-top:6px"><input type="checkbox" id="cEst" ${edit ? (e.entrada ? 'checked' : '') : 'checked'} style="width:auto"> Somar ao estoque</label>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`);
  const upd = () => { const i = insumoById($('#cIns').value); $('#cUn').textContent = i?.unidade || ''; const q = num($('#cQtd').value); $('#cUnit').value = q ? brl(num($('#cVal').value) / q) : ''; if (!$('#cForn').value && i?.fornecedor) $('#cForn').value = i.fornecedor; };
  $('#cIns').onchange = upd; $('#cQtd').oninput = upd; $('#cVal').oninput = upd; upd();
  if (!edit) $('#cNovoIns').onclick = () => formInsumo(null, (id) => formCompra({ insumoId: id, data: $('#cData')?.value }));
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const q = num($('#cQtd').value), v = num($('#cVal').value), i = insumoById($('#cIns').value);
    if (q <= 0 || v <= 0) { toast('Informe quantidade e valor.'); return; }
    if (edit && edit.entrada) movEstoque([{ insumoId: edit.insumoId, qtd: edit.qtd }], -1);
    const reg = { data: $('#cData').value, insumoId: i.id, insumoNome: i.nome, qtd: q, valor: v, fornecedor: $('#cForn').value.trim(), entrada: $('#cEst').checked };
    if (reg.entrada) movEstoque([{ insumoId: i.id, qtd: q }], +1);
    if (edit) Object.assign(DB.compras.find((c) => c.id === edit.id), reg);
    else {
      DB.compras.push({ id: uid(), ...reg });
      DB.cotacoes.push({ id: uid(), insumoId: i.id, local: reg.fornecedor || 'Compra registrada', preco: +(v / q).toFixed(2), data: reg.data, fonte: 'Compra realizada', ref: false });
    }
    if ($('#cAtu').checked) { i.preco = v / q; i.atualizado = reg.data; if (reg.fornecedor) i.fornecedor = reg.fornecedor; }
    persist(); closeModal(); go('compras'); toast(edit ? 'Compra atualizada' : 'Compra registrada');
  };
}

// ---------- DESPESAS ----------
let despFiltroMes = monthKey(today());
PAGES.despesas = () => {
  const lista = DB.despesas.filter((d) => !despFiltroMes || monthKey(d.data) === despFiltroMes).sort((a, b) => b.data.localeCompare(a.data));
  const totFixas = DB.fixas.filter((f) => f.ativa !== false).reduce((a, f) => a + num(f.valor), 0);
  return `
  <div class="head"><div><h1>Despesas</h1><p class="sub">Custos que não entram na ficha técnica do produto: fixos do mês e gastos avulsos.</p></div></div>
  <div class="card"><div class="inline" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Despesas fixas mensais <span class="tag gold">${brl(totFixas)}/mês</span></h2><button class="sm" id="novaF">+ Despesa fixa</button></div>
  ${DB.fixas.length ? `<table><tr><th>Descrição</th><th>Categoria</th><th class="r">Valor / mês</th><th>Desde</th><th>Situação</th><th></th></tr>
  ${DB.fixas.map((f) => `<tr><td><b>${esc(f.descricao)}</b></td><td><span class="tag">${esc(f.categoria)}</span></td><td class="r">${brl(f.valor)}</td><td class="hint">${f.inicio ? monthLabel(monthKey(f.inicio)) : '—'}</td><td>${f.ativa === false ? `<span class="tag">encerrada ${f.fim ? monthLabel(monthKey(f.fim)) : ''}</span>` : '<span class="tag gold">ativa</span>'}</td>
  <td><div class="actions"><button class="ghost sm" data-tog="${f.id}">${f.ativa === false ? 'Reativar' : 'Encerrar'}</button><button class="ghost sm" data-edf="${f.id}">Editar</button><button class="danger sm" data-delf="${f.id}">×</button></div></td></tr>`).join('')}</table>`
    : '<div class="empty">Ex.: aluguel do ponto, internet, contador, pró-labore. (O DAS do MEI já é calculado em Impostos.)</div>'}</div>
  <div class="card"><div class="inline" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Despesas avulsas</h2>
  <div class="filters"><select id="fMes"><option value="">Todos os meses</option>${opts(mesesDisponiveis().map((k) => [k, monthLabel(k)]), despFiltroMes)}</select><button class="sm" id="nova">+ Despesa avulsa</button></div></div>
  ${lista.length ? `<table><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="r">Valor</th><th></th></tr>
  ${lista.map((d) => `<tr><td>${dateBR(d.data)}</td><td>${esc(d.descricao)}</td><td><span class="tag">${esc(d.categoria)}</span></td><td class="r"><b>${brl(d.valor)}</b></td><td><div class="actions"><button class="ghost sm" data-ed="${d.id}">Editar</button><button class="danger sm" data-del="${d.id}">×</button></div></td></tr>`).join('')}
  <tr><td colspan=3><b>Total</b></td><td class="r"><b>${brl(lista.reduce((a, d) => a + num(d.valor), 0))}</b></td><td></td></tr></table>`
    : '<div class="empty">Ex.: combustível, manutenção de equipamento, anúncios nas redes sociais.</div>'}</div>`;
};
BIND.despesas = (m) => {
  $('#fMes', m).onchange = (e) => { despFiltroMes = e.target.value; render(); };
  $('#nova', m).onclick = () => formDespesa(false);
  $('#novaF', m).onclick = () => formDespesa(true);
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formDespesa(false, DB.despesas.find((d) => d.id === b.dataset.ed))));
  $$('[data-edf]', m).forEach((b) => (b.onclick = () => formDespesa(true, DB.fixas.find((d) => d.id === b.dataset.edf))));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta despesa?', () => { DB.despesas = DB.despesas.filter((d) => d.id !== b.dataset.del); persist(); render(); })));
  $$('[data-delf]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta despesa fixa de todos os meses? Para parar de contar só daqui pra frente, use "Encerrar".', () => { DB.fixas = DB.fixas.filter((d) => d.id !== b.dataset.delf); persist(); render(); })));
  $$('[data-tog]', m).forEach((b) => (b.onclick = () => { const f = DB.fixas.find((d) => d.id === b.dataset.tog); if (f.ativa === false) { f.ativa = true; delete f.fim; } else { f.ativa = false; f.fim = today(); } persist(); render(); }));
};
function formDespesa(fixa, d) {
  const novo = !d; d = d || { data: today(), inicio: today(), descricao: '', categoria: LISTA('catDespesa')[0], valor: 0 };
  openModal(`<h2>${novo ? 'Nova' : 'Editar'} despesa ${fixa ? 'fixa mensal' : 'avulsa'}</h2>
  <div class="field"><label>Descrição</label><input id="dDesc" value="${esc(d.descricao)}"></div>
  <div class="row"><div class="field"><label>Categoria</label><select id="dCat">${opts(LISTA('catDespesa'), d.categoria)}</select></div>
  <div class="field"><label>Valor${fixa ? ' por mês' : ''} (R$)</label><input id="dVal" value="${inp(d.valor, 2)}"></div>
  <div class="field"><label>${fixa ? 'Começa a contar em' : 'Data'}</label><input type="date" id="dData" value="${esc(fixa ? d.inicio : d.data)}"></div></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = { descricao: $('#dDesc').value.trim(), categoria: $('#dCat').value, valor: num($('#dVal').value) };
    if (fixa) n.inicio = $('#dData').value; else n.data = $('#dData').value;
    if (!n.descricao || n.valor <= 0) { toast('Informe descrição e valor.'); return; }
    const arr = fixa ? DB.fixas : DB.despesas;
    if (novo) arr.push({ id: uid(), ativa: true, ...n }); else Object.assign(arr.find((x) => x.id === d.id), n);
    persist(); closeModal(); render(); toast('Despesa salva');
  };
}


// ---------- PREÇOS DA REGIÃO ----------
let regiaoTodos = false;
PAGES.regiao = () => {
  const s = S();
  const lista = DB.insumos.filter((i) => regiaoTodos || i.categoria === CATP()).sort((a, b) => a.nome.localeCompare(b.nome));
  return `
  <div class="head"><div><h1>Cotações</h1><p class="sub">Compare o preço que você paga com o mercado${s.regiao ? ' em ' + esc(s.regiao) : ''}. Anote cada cotação de fornecedor, atacado ou loja.</p></div>
  <div class="filters"><label class="inline" style="margin:0;color:var(--cream)"><input type="checkbox" id="rTodos" style="width:auto" ${regiaoTodos ? 'checked' : ''}> Todos os insumos</label><button id="rNova">+ Nova cotação</button></div></div>
  ${lista.map((i) => { const st = statsRegiao(i.id); const cs = (DB.cotacoes || []).filter((c) => c.insumoId === i.id).sort((a, b) => num(a.preco) - num(b.preco));
    const dif = st ? (num(i.preco) - st.mediaBase) / st.mediaBase : NaN;
    return `<div class="card">
    <div class="inline" style="justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">${esc(i.nome)}</h2>
      <div class="actions"><button class="ghost sm" data-add="${i.id}">+ Cotação</button>${st ? `<button class="ghost sm" data-usa="${i.id}" data-modo="min">Usar menor (${brl(st.minBase)})</button><button class="sm" data-usa="${i.id}" data-modo="media">Usar média (${brl(st.mediaBase)})</button>` : ''}</div></div>
    <div class="grid g4" style="margin:12px 0">
      <div class="kpi"><div class="l">Você paga hoje</div><div class="v">${brl(i.preco)}<span class="hint">/${esc(i.unidade)}</span></div><div class="s">${i.fornecedor ? esc(i.fornecedor) : (i.atualizado ? 'atualizado ' + dateBR(i.atualizado) : 'estimativa inicial')}</div></div>
      <div class="kpi"><div class="l">Menor cotação</div><div class="v">${st ? brl(st.min) : '—'}</div></div>
      <div class="kpi"><div class="l">Média ${st && st.nLocais ? 'das suas cotações' : 'de referência'}</div><div class="v">${st ? brl(st.mediaBase) : '—'}</div><div class="s">${st ? st.n + ' cotações' : 'sem cotações'}</div></div>
      <div class="kpi"><div class="l">Seu preço x média</div><div class="v ${dif > 0.05 ? 'neg' : 'pos'}">${isFinite(dif) ? (dif > 0 ? '+' : '') + pct(dif, 0) : '—'}</div><div class="s">${isFinite(dif) ? (dif > 0.05 ? 'acima do mercado: negocie' : 'dentro ou abaixo do mercado') : ''}</div></div>
    </div>
    ${cs.length ? `<table><tr><th>Onde</th><th>Fonte</th><th>Data</th><th class="r">Preço / ${esc(i.unidade)}</th><th></th></tr>
    ${cs.map((c) => `<tr><td>${esc(c.local)}</td><td>${c.ref ? '<span class="tag">referência</span>' : `<span class="tag gold">${esc(c.fonte || 'minha cotação')}</span>`}</td><td class="hint">${dateBR(c.data)}</td><td class="r"><b>${brl(c.preco)}</b></td><td><div class="actions"><button class="ghost sm" data-edc="${c.id}">Editar</button><button class="danger sm" data-delc="${c.id}">×</button></div></td></tr>`).join('')}</table>` : '<div class="hint">Nenhuma cotação ainda.</div>'}
    </div>`; }).join('') || `<div class="empty">Nenhum insumo da categoria ${esc(CATP())}. Marque "Todos os insumos" ou defina a categoria principal em Configurações.</div>`}
  <p class="hint">Quanto mais cotações, melhor a média. Use "Usar menor" ou "Usar média" para atualizar o preço do insumo e recalcular todos os produtos.</p>`;
};
BIND.regiao = (m) => {
  $('#rTodos', m).onchange = (e) => { regiaoTodos = e.target.checked; render(); };
  $('#rNova', m).onclick = () => formCotacao();
  $$('[data-add]', m).forEach((b) => (b.onclick = () => formCotacao(b.dataset.add)));
  $$('[data-edc]', m).forEach((b) => (b.onclick = () => formCotacao(null, DB.cotacoes.find((c) => c.id === b.dataset.edc))));
  $$('[data-delc]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta cotação?', () => { DB.cotacoes = DB.cotacoes.filter((c) => c.id !== b.dataset.delc); persist(); render(); })));
  $$('[data-usa]', m).forEach((b) => (b.onclick = () => { const i = insumoById(b.dataset.usa); const st = statsRegiao(i.id); i.preco = +(b.dataset.modo === 'min' ? st.minBase : st.mediaBase).toFixed(2); i.atualizado = today(); persist(); render(); toast(`${i.nome}: ${brl(i.preco)}. Custos dos produtos atualizados.`); }));
};
function formCotacao(insumoId, edit = null) {
  const ins = DB.insumos.slice().sort((a, b) => (a.categoria === CATP() ? 0 : 1) - (b.categoria === CATP() ? 0 : 1) || a.nome.localeCompare(b.nome));
  const e = edit || {};
  openModal(`<h2>${edit ? 'Editar cotação' : 'Nova cotação'}</h2>
  <div class="field"><label>Insumo</label><select id="qIns">${opts(ins.map((i) => [i.id, `${i.nome} (${i.unidade})`]), e.insumoId || insumoId)}</select></div>
  <div class="row"><div class="field"><label>Onde (fornecedor, atacado, loja, cidade)</label><input id="qLocal" placeholder="Ex.: Frigorífico X - Centro" value="${esc(e.local || '')}"></div>
  <div class="field" style="flex:0 0 150px"><label>Preço por unidade (R$)</label><input id="qPreco" value="${e.preco != null ? inp(e.preco, 2) : ''}"></div></div>
  <div class="row"><div class="field"><label>Data</label><input type="date" id="qData" value="${e.data || today()}"></div>
  <div class="field"><label>Tipo</label><select id="qFonte">${opts(['Cotação no local', 'WhatsApp / telefone', 'Encarte / site', 'Compra realizada', 'Referência'], e.fonte)}</select></div></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const preco = num($('#qPreco').value);
    if (!$('#qLocal').value.trim() || preco <= 0) { toast('Informe onde e o preço.'); return; }
    const reg = { insumoId: $('#qIns').value, local: $('#qLocal').value.trim(), preco, data: $('#qData').value, fonte: $('#qFonte').value };
    if (edit) Object.assign(DB.cotacoes.find((c) => c.id === edit.id), reg, { ref: reg.fonte === 'Referência' && edit.ref });
    else DB.cotacoes.push({ id: uid(), ...reg, ref: false });
    persist(); closeModal(); if (page === 'regiao') render(); else go('regiao'); toast('Cotação salva');
  };
}

// ---------- LOTES (produção) ----------
function calcLote(f) {
  const ent = num(f.pesoEntrada), prep = num(f.pesoPreparo) || ent, proc = num(f.pesoProcesso), final = num(f.pesoFinal) || proc;
  const pl = ent ? 1 - prep / ent : 0, pc = prep && proc ? 1 - proc / prep : 0, pf = proc && final ? 1 - final / proc : 0;
  return { pl, pc, pf, rend: ent && final ? final / ent : 0, final };
}
function mediaLotes(produtoId) {
  const fs = (DB.lotes || []).filter((f) => f.produtoId === produtoId && num(f.pesoEntrada) > 0 && num(f.pesoFinal || f.pesoProcesso) > 0);
  if (!fs.length) return null;
  // média ponderada pelo peso de entrada
  const tot = fs.reduce((a, f) => a + num(f.pesoEntrada), 0);
  const w = (fn) => fs.reduce((a, f) => a + fn(calcLote(f)) * num(f.pesoEntrada), 0) / tot;
  const horas = fs.filter((f) => num(f.horas) > 0);
  return { n: fs.length, rend: w((c) => c.rend) * 100, pl: w((c) => c.pl) * 100, pc: w((c) => c.pc) * 100, pf: w((c) => c.pf) * 100,
    horas: horas.length ? horas.reduce((a, f) => a + num(f.horas), 0) / horas.length : null };
}
const hhmm = (h) => { const d = new Date(2000, 0, 1, 0, 0); d.setMinutes(Math.round(h * 60)); return d.toTimeString().slice(0, 5); };

let prodAba = 'registro';
let planoMeta = {};
let planoHora = '11:00';
PAGES.lotes = () => {
  const tabs = [['registro', 'Registro de lotes'], ['plano', 'Planejar produção'], ['padrao', 'Padrões de produção']];
  return `
  <div class="head"><div><h1>Produção</h1><p class="sub">Processo definido: pese em cada etapa, compare com a média e planeje o próximo lote.</p></div>
  <div class="filters">${tabs.map(([k, l]) => `<button class="${prodAba === k ? '' : 'ghost'} sm" data-aba="${k}">${l}</button>`).join('')}</div></div>
  ${prodAba === 'registro' ? abaRegistro() : prodAba === 'plano' ? abaPlano() : abaPadrao()}`;
};

function abaRegistro() {
  const porPeso = DB.produtos.filter((p) => p.unidadeVenda === 'kg');
  const lista = (DB.lotes || []).slice().sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
  const resumo = porPeso.map((p) => {
    const m = mediaLotes(p.id); const ficha = rendEtapas(p);
    return `<tr><td><b>${esc(p.nome)}</b></td><td class="r">${fmt(ficha, 1)}%</td>
      <td class="r">${m ? `<b class="${m.rend < ficha - 2 ? 'neg' : 'pos'}">${fmt(m.rend, 1)}%</b>` : '—'}</td>
      <td class="r hint">${m ? `−${fmt(m.pl, 0)}% / −${fmt(m.pc, 0)}% / −${fmt(m.pf, 0)}%` : `−${fmt(p.perdaPreparo, 0)}% / −${fmt(p.perdaProcesso, 0)}% / −${fmt(p.perdaFinal, 0)}%`}</td>
      <td class="r">${m ? m.n : 0}</td>
      <td><div class="actions">${m ? `<button class="sm" data-aplica="${p.id}">Usar média na ficha</button>` : ''}</div></td></tr>`;
  }).join('');
  return `
  <div class="card"><div class="inline" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Rendimento: ficha x realidade</h2><button id="novaF">+ Registrar lote</button></div>
  <table><tr><th>Produto</th><th class="r">Ficha técnica</th><th class="r">Média real</th><th class="r">Perdas: ${esc(E(1))} / ${esc(E(2))} / ${esc(E(3))}</th><th class="r">Lotes</th><th></th></tr>${resumo}</table>
  <p class="hint" style="margin-top:10px">A média real é ponderada pelo peso de entrada. Quando ela ficar estável (3–4 lotes), clique em "Usar média na ficha" para o preço refletir o seu rendimento de verdade. Se a média ficar em vermelho, você está perdendo mais do que a ficha prevê.</p></div>
  <div class="card"><h2>Lotes registrados</h2>
  ${lista.length ? `<table><tr><th>Data</th><th>Produto</th><th class="r">Entrada</th><th class="r">Após ${esc(E(1))}</th><th class="r">Após ${esc(E(2))}</th><th class="r">Vendável</th><th class="r">Rendimento</th><th class="r">Horas</th><th class="r">Sobrou</th><th></th></tr>
  ${lista.map((f) => { const c = calcLote(f); const p = produtoById(f.produtoId); const ref = p ? rendEtapas(p) / 100 : 0;
    return `<tr><td>${dateBR(f.data)}</td><td>${esc(p?.nome || f.produtoNome)}${f.obs ? `<div class="hint">${esc(f.obs)}</div>` : ''}</td><td class="r">${fmt(f.pesoEntrada, 2)} kg</td><td class="r">${f.pesoPreparo ? fmt(f.pesoPreparo, 2) + ' kg' : '—'}</td><td class="r">${fmt(f.pesoProcesso, 2)} kg</td><td class="r">${f.pesoFinal ? fmt(f.pesoFinal, 2) + ' kg' : '—'}</td>
    <td class="r"><b class="${c.rend < ref - 0.02 ? 'neg' : 'pos'}">${pct(c.rend)}</b></td><td class="r">${f.horas ? fmt(f.horas, 1) + ' h' : '—'}</td><td class="r">${f.sobra ? fmt(f.sobra, 2) + ' kg' : '—'}</td>
    <td><div class="actions"><button class="ghost sm" data-edf="${f.id}">Editar</button><button class="danger sm" data-delf="${f.id}">×</button></div></td></tr>`; }).join('')}</table>`
    : `<div class="empty">Nenhum lote ainda. Pese a matéria-prima na entrada e depois de cada etapa (${esc(E(1))}, ${esc(E(2))}, ${esc(E(3))}).</div>`}</div>`;
}

BIND.lotes = (m) => {
  $$('[data-aba]', m).forEach((b) => (b.onclick = () => { prodAba = b.dataset.aba; render(); }));
  if (prodAba === 'registro') {
    $('#novaF', m).onclick = () => formLote();
    $$('[data-edf]', m).forEach((b) => (b.onclick = () => formLote(DB.lotes.find((f) => f.id === b.dataset.edf))));
    $$('[data-delf]', m).forEach((b) => (b.onclick = () => confirmar('Excluir este lote? O estoque baixado volta.', () => { const f = DB.lotes.find((x) => x.id === b.dataset.delf); if (f?.baixa) movEstoque(f.baixa, +1); DB.lotes = DB.lotes.filter((x) => x.id !== b.dataset.delf); persist(); render(); })));
    $$('[data-aplica]', m).forEach((b) => (b.onclick = () => {
      const p = produtoById(b.dataset.aplica); const md = mediaLotes(p.id);
      p.perdaPreparo = +md.pl.toFixed(1); p.perdaProcesso = +md.pc.toFixed(1); p.perdaFinal = +md.pf.toFixed(1);
      if (md.horas) p.horasProcesso = +md.horas.toFixed(1);
      p.rendimento = +rendEtapas(p).toFixed(2); persist(); render(); toast(`${p.nome}: rendimento ${fmt(p.rendimento, 1)}%. Custo e preço sugerido atualizados.`);
    }));
  }
  if (prodAba === 'padrao') {
    $('#padNovo', m).onclick = () => formPadrao();
    $('#padPdf', m).onclick = () => relatorio('padrao');
    $('#padReset', m).onclick = () => confirmar('Apagar todos os padrões de produção?', () => { DB.padroes = JSON.parse(JSON.stringify(PADROES_DEF)); persist(); render(); });
    $$('[data-edp]', m).forEach((b) => (b.onclick = () => formPadrao(+b.dataset.edp)));
    $$('[data-delp]', m).forEach((b) => (b.onclick = () => confirmar('Excluir este padrão?', () => { DB.padroes.splice(+b.dataset.delp, 1); persist(); render(); })));
  }
  if (prodAba === 'plano') {
    $('#planoData', m).onchange = (e) => { planoData = e.target.value; render(); };
    $('#planoPdf', m).onclick = () => relatorio('compras');
    $('#planoHora', m).onchange = (e) => { planoHora = e.target.value || '11:00'; render(); };
    $$('[data-meta]', m).forEach((i) => (i.onchange = () => { planoMeta[i.dataset.meta] = num(i.value); render(); }));
  }
};

function formLote(f) {
  const porPeso = DB.produtos.filter((p) => p.unidadeVenda === 'kg');
  if (!porPeso.length) { toast('Cadastre um produto vendido por kg.'); return; }
  const novo = !f; f = f || { data: today(), produtoId: porPeso[0].id };
  const v = (k, d = 2) => (f[k] != null && f[k] !== '' ? inp(f[k], d) : '');
  openModal(`<h2>${novo ? 'Registrar lote' : 'Editar lote'}</h2>
  <div class="row"><div class="field" style="flex:0 0 160px"><label>Data</label><input type="date" id="fData" value="${esc(f.data)}"></div>
  <div class="field"><label>Produto</label><select id="fProd">${opts(porPeso.map((p) => [p.id, p.nome]), f.produtoId)}</select></div></div>
  <div class="row"><div class="field"><label>1. Entrada (kg)</label><input id="fEnt" value="${v('pesoEntrada')}"></div>
  <div class="field"><label>2. Após ${esc(E(1))} (kg)</label><input id="fPrep" value="${v('pesoPreparo')}"></div>
  <div class="field"><label>3. Após ${esc(E(2))} (kg)</label><input id="fProc" value="${v('pesoProcesso')}"></div>
  <div class="field"><label>4. Vendável, após ${esc(E(3))} (kg)</label><input id="fFinal" value="${v('pesoFinal')}"></div></div>
  <div class="row"><div class="field"><label>Tempo de processo (h)</label><input id="fHoras" value="${v('horas', 1)}"></div>
  <div class="field"><label>Parâmetro do processo (ex.: temperatura)</label><input id="fParam" value="${v('parametro', 0)}"></div>
  <div class="field"><label>Medição final (opcional)</label><input id="fMed" value="${v('medicao', 0)}"></div>
  <div class="field"><label>Combustível / energia usada</label><input id="fEnergia" value="${v('energia', 1)}"></div></div>
  <div class="row"><div class="field"><label>Sobras reaproveitadas (kg)</label><input id="fSobrasR" value="${v('sobrasReap')}"></div>
  <div class="field"><label>Sobrou sem vender (kg)</label><input id="fSobra" value="${v('sobra')}"></div>
  <div class="field" style="flex:2"><label>Observações (qualidade, clima, problemas…)</label><input id="fObs" value="${esc(f.obs || '')}"></div></div>
  <label class="inline" style="color:var(--cream)"><input type="checkbox" id="fBaixa" ${novo || f.baixa?.length ? 'checked' : ''} style="width:auto"> Dar baixa no estoque dos insumos da ficha técnica</label>
  <div class="card" style="margin:6px 0 0;padding:12px" id="fRes"></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`, true);
  const col = () => ({ data: $('#fData').value, produtoId: $('#fProd').value, pesoEntrada: num($('#fEnt').value), pesoPreparo: num($('#fPrep').value), pesoProcesso: num($('#fProc').value), pesoFinal: num($('#fFinal').value),
    horas: num($('#fHoras').value), parametro: num($('#fParam').value), medicao: num($('#fMed').value), energia: num($('#fEnergia').value), sobrasReap: num($('#fSobrasR').value), sobra: num($('#fSobra').value), obs: $('#fObs').value.trim() });
  const upd = () => {
    const n = col(); const c = calcLote(n); const p = produtoById(n.produtoId);
    if (!n.pesoEntrada || !n.pesoProcesso) { $('#fRes').innerHTML = '<span class="hint">Preencha ao menos o peso de entrada e o peso após a 2ª etapa.</span>'; return; }
    const ficha = rendEtapas(p) / 100;
    $('#fRes').innerHTML = `<div class="inline" style="justify-content:space-between;flex-wrap:wrap"><span>${esc(E(1))} −${pct(c.pl, 0)} · ${esc(E(2))} −${pct(c.pc, 0)} · ${esc(E(3))} −${pct(c.pf, 0)}</span>
    <span>Rendimento <b class="${c.rend < ficha - 0.02 ? 'neg' : 'pos'}">${pct(c.rend)}</b> <span class="hint">(ficha ${pct(ficha)})</span></span>
    <span>Custo real/kg ≈ <b>${brl(custoReceita(p).total * (n.pesoEntrada / (num(p.pesoEntrada) || 1)) / (c.final || 1))}</b></span></div>`;
  };
  $$('#modal-card input, #modal-card select').forEach((e) => (e.oninput = upd)); upd();
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = col(); if (!n.pesoEntrada || !n.pesoProcesso) { toast('Informe o peso de entrada e o peso após a 2ª etapa.'); return; }
    n.produtoNome = produtoById(n.produtoId).nome;
    salvarLote(n, novo ? null : f, $('#fBaixa').checked);
    persist(); closeModal(); render(); toast('Lote salvo');
  };
}


// ---------- núcleo: estoque, clientes, vendas, semanas ----------
const estoqueBaixo = (i) => !!i.controlaEstoque && num(i.estoque) <= num(i.estoqueMin);
function movEstoque(movs, sinal) {
  (movs || []).forEach((m) => { const i = insumoById(m.insumoId); if (i) i.estoque = +(num(i.estoque) + sinal * num(m.qtd)).toFixed(4); });
}
function consumoReceita(p, fator, depth = 0) {
  const out = [];
  (p.itens || []).forEach((l) => out.push({ insumoId: l.insumoId, qtd: num(l.qtd) * fator }));
  if (depth < 4) (p.componentes || []).forEach((c) => {
    const q = produtoById(c.produtoId);
    if (!q || q.unidadeVenda === 'kg') return; // produto por kg já sai do estoque no lote
    out.push(...consumoReceita(q, num(c.qtd) * fator / (num(q.porcoes) || 1), depth + 1));
  });
  return out;
}
function baixaVenda(reg) {
  const p = produtoById(reg.produtoId);
  if (!p || p.unidadeVenda === 'kg') return [];
  return consumoReceita(p, num(reg.qtd) / (num(p.porcoes) || 1));
}
function kgDaVenda(v) {
  if (v.unidade === 'kg') return num(v.qtd);
  const p = produtoById(v.produtoId);
  return p ? (p.componentes || []).reduce((a, c) => a + (produtoById(c.produtoId)?.unidadeVenda === 'kg' ? num(c.qtd) * num(v.qtd) : 0), 0) : 0;
}
function clientePorNome(nome, criar = true) {
  nome = String(nome || '').trim(); if (!nome) return null;
  let c = DB.clientes.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
  if (!c && criar) { c = { id: uid(), nome, whatsapp: '', criado: today(), premiosUsados: 0 }; DB.clientes.push(c); }
  return c;
}
const dlClientes = () => `<datalist id="dlCli">${(DB.clientes || []).map((c) => `<option value="${esc(c.nome)}">`).join('')}</datalist>`;
function salvarVenda(reg, old) {
  const o = old ? DB.vendas.find((x) => x.id === old.id) : null;
  if (o?.baixa) movEstoque(o.baixa, +1);
  const c = clientePorNome(reg.cliente);
  reg.clienteId = c ? c.id : null;
  reg.baixa = baixaVenda(reg); movEstoque(reg.baixa, -1);
  if (o) Object.assign(o, reg); else DB.vendas.push(reg);
  return reg;
}
function excluirVenda(id) {
  const v = DB.vendas.find((x) => x.id === id);
  if (v?.baixa) movEstoque(v.baixa, +1);
  DB.vendas = DB.vendas.filter((x) => x.id !== id);
}
function novaVenda({ data, produtoId, qtd, preco, canal, pagamento, cliente, origem }) {
  const p = produtoById(produtoId); if (!p) throw new Error('produto não encontrado');
  pagamento = pagamento || S().pagamentoPadrao || 'pix';
  return salvarVenda({
    id: uid(), data: data || today(), hora: new Date().toTimeString().slice(0, 5), produtoId, produtoNome: p.nome, unidade: p.unidadeVenda,
    qtd: num(qtd), precoUnit: preco != null && preco !== '' ? num(preco) : num(p.preco), canal: canal || LISTA('canais')[0], pagamento,
    taxaPct: num(S().taxas[pagamento]), cliente: cliente || '', custoUnit: custoReceita(p).unit, origem: origem || '',
  }, null);
}
function salvarLote(n, old, baixa) {
  const o = old ? DB.lotes.find((x) => x.id === old.id) : null;
  if (o?.baixa) movEstoque(o.baixa, +1);
  const p = produtoById(n.produtoId);
  n.baixa = baixa && p ? consumoReceita(p, num(n.pesoEntrada) / (num(p.pesoEntrada) || 1)) : [];
  movEstoque(n.baixa, -1);
  if (o) Object.assign(o, n); else DB.lotes.push({ id: uid(), ...n });
}
const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const diaSemana = (iso) => new Date(iso + 'T12:00:00').getDay();
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function inicioSemana(iso) { return addDias(iso, -((diaSemana(iso) + 6) % 7)); }
function proximoDiaVenda() { const t = today(); for (let i = 0; i < 7; i++) { const d = addDias(t, i); if (diaSemana(d) === num(S().diaVenda)) return d; } return t; }
function resumoPeriodo(ini, fim) {
  const vs = DB.vendas.filter((v) => v.data >= ini && v.data <= fim);
  return { n: vs.length, kg: vs.reduce((a, v) => a + kgDaVenda(v), 0), fat: vs.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0) };
}
function blocoMetas() {
  const s = S(); const ini = inicioSemana(today()); const r = resumoPeriodo(ini, addDias(ini, 6)); const ant = resumoPeriodo(addDias(ini, -7), addDias(ini, -1));
  const barra = (v, meta) => { const p = meta ? v / meta : 0; return `<div class="bar" style="margin-top:6px"><div style="width:${Math.min(100, p * 100)}%;background:${p >= 1 ? 'var(--green)' : 'var(--gold)'}"></div></div>`; };
  const comp = (a, b) => (b ? `<span class="${a >= b ? 'pos' : 'neg'}">${a >= b ? '▲' : '▼'} ${pct(Math.abs(a - b) / b, 0)}</span> vs semana passada` : 'sem dados da semana passada');
  const baixos = DB.insumos.filter(estoqueBaixo);
  const dv = proximoDiaVenda(); const encs = DB.encomendas.filter((e) => e.data === dv && e.status !== 'cancelado' && e.status !== 'entregue');
  return `<div class="grid g3" style="margin-bottom:18px">
    <div class="kpi"><div class="l">Meta da semana: kg vendidos</div><div class="v">${fmt(r.kg, 1)} <span class="hint">/ ${fmt(s.metaKgSemana)} kg</span></div>${barra(r.kg, num(s.metaKgSemana))}<div class="s">${comp(r.kg, ant.kg)}</div></div>
    <div class="kpi"><div class="l">Meta da semana: faturamento</div><div class="v">${brl(r.fat)} <span class="hint">/ ${brl(num(s.metaFatSemana))}</span></div>${barra(r.fat, num(s.metaFatSemana))}<div class="s">${comp(r.fat, ant.fat)}</div></div>
    <div class="kpi"><div class="l">Atenção</div><div class="s" style="font-size:13px;line-height:1.7;color:var(--cream)">
      ${encs.length ? `<a data-goto="encomendas" style="cursor:pointer;color:var(--gold)">${encs.length} encomenda(s) para ${DIAS[diaSemana(dv)]} ${dateBR(dv)}</a><br>` : ''}
      ${baixos.length ? `<a data-goto="insumos" style="cursor:pointer;color:var(--red)">Estoque baixo: ${baixos.map((i) => esc(i.nome)).slice(0, 3).join(', ')}${baixos.length > 3 ? '…' : ''}</a>` : ''}
      ${!encs.length && !baixos.length ? '<span class="hint">Tudo em ordem.</span>' : ''}</div></div>
  </div>`;
}

// ---------- ENCOMENDAS ----------
const STATUS_ENC = [['reservado', 'Reservado'], ['pago', 'Pago (sinal ou total)'], ['entregue', 'Entregue'], ['cancelado', 'Cancelado']];
let encData = null;
const totalEnc = (e) => (e.itens || []).reduce((a, it) => a + num(it.qtd) * num(it.preco), 0);
function reservasPorProduto(data) {
  const map = {};
  DB.encomendas.filter((e) => e.data === data && e.status !== 'cancelado').forEach((e) => (e.itens || []).forEach((it) => {
    const p = produtoById(it.produtoId); if (!p) return;
    if (p.unidadeVenda === 'kg') map[p.id] = (map[p.id] || 0) + num(it.qtd);
    (p.componentes || []).forEach((c) => { const q = produtoById(c.produtoId); if (q) map[q.id] = (map[q.id] || 0) + num(c.qtd) * num(it.qtd); });
    if (p.unidadeVenda !== 'kg') map[p.id] = (map[p.id] || 0) + num(it.qtd);
  }));
  return map;
}
const waLink = (num_) => { const d = String(num_ || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : ''; };
PAGES.encomendas = () => {
  if (!encData) encData = proximoDiaVenda();
  const datas = [...new Set([proximoDiaVenda(), encData, ...DB.encomendas.map((e) => e.data)])].sort().reverse();
  const lista = DB.encomendas.filter((e) => e.data === encData).sort((a, b) => a.cliente.localeCompare(b.cliente));
  const ativas = lista.filter((e) => e.status !== 'cancelado');
  const tot = ativas.reduce((a, e) => a + totalEnc(e), 0), sinal = ativas.reduce((a, e) => a + num(e.sinal), 0);
  const res = reservasPorProduto(encData);
  const kgRes = Object.entries(res).filter(([id]) => produtoById(id)?.unidadeVenda === 'kg').reduce((a, [, v]) => a + v, 0);
  return `
  <div class="head"><div><h1>Encomendas</h1><p class="sub">Reservas para o dia de venda. O total reservado entra direto no planejador de produção.</p></div>
  <div class="filters"><select id="eData">${opts(datas.map((d) => [d, `${DIAS[diaSemana(d)]} ${dateBR(d)}`]), encData)}</select><input type="date" id="eOutra" style="width:150px" title="Outra data"><button id="eNova">+ Nova encomenda</button></div></div>
  <div class="grid g4" style="margin-bottom:18px">
    <div class="kpi"><div class="l">Encomendas</div><div class="v">${ativas.length}</div><div class="s">${lista.filter((e) => e.status === 'entregue').length} entregues</div></div>
    <div class="kpi"><div class="l">Kg reservados</div><div class="v">${fmt(kgRes, 1)} kg</div><div class="s">meta de reserva: ${fmt(num(S().metaKgSemana) / 2)} kg</div></div>
    <div class="kpi"><div class="l">Valor das encomendas</div><div class="v">${brl(tot)}</div></div>
    <div class="kpi hl"><div class="l">A receber</div><div class="v">${brl(tot - sinal)}</div><div class="s">sinais recebidos ${brl(sinal)}</div></div>
  </div>
  <div class="grid g2">
  <div class="card" style="grid-column:span 2">${lista.length ? `<table><tr><th>Cliente</th><th>Itens</th><th class="r">Total</th><th class="r">Sinal</th><th>Status</th><th></th></tr>
  ${lista.map((e) => `<tr><td><b>${esc(e.cliente)}</b>${e.whatsapp ? `<div class="hint">${esc(e.whatsapp)}</div>` : ''}${e.obs ? `<div class="hint">${esc(e.obs)}</div>` : ''}</td>
    <td>${(e.itens || []).map((it) => { const p = produtoById(it.produtoId); return `${fmt(it.qtd, 2)} ${esc(p?.unidadeVenda || '')} ${esc(p?.nome || it.nome || '?')}`; }).join('<br>')}</td>
    <td class="r"><b>${brl(totalEnc(e))}</b></td><td class="r">${brl(e.sinal)}</td>
    <td><span class="tag ${e.status === 'entregue' ? 'gold' : ''}">${esc((STATUS_ENC.find((x) => x[0] === e.status) || [, e.status])[1])}</span></td>
    <td><div class="actions">${e.whatsapp ? `<button class="ghost sm" data-wa="${e.id}">WhatsApp</button>` : ''}${e.status !== 'entregue' && e.status !== 'cancelado' ? `<button class="sm" data-ent="${e.id}">Entregar</button>` : ''}<button class="ghost sm" data-ed="${e.id}">Editar</button><button class="danger sm" data-del="${e.id}">×</button></div></td></tr>`).join('')}</table>`
    : `<div class="empty">Nenhuma encomenda para ${dateBR(encData)}. Clique em "+ Nova encomenda".</div>`}</div>
  <div class="card"><h2>Reservado por produto</h2>${Object.keys(res).length ? `<table>${Object.entries(res).map(([id, q]) => { const p = produtoById(id); return `<tr><td>${esc(p?.nome || '?')}</td><td class="r"><b>${fmt(q, 2)} ${esc(p?.unidadeVenda || '')}</b></td></tr>`; }).join('')}</table>
    <button class="ghost sm" id="ePlano" style="margin-top:10px">Planejar produção com essas reservas</button>` : '<div class="hint">Sem reservas.</div>'}</div>
  </div>`;
};
BIND.encomendas = (m) => {
  $('#eData', m).onchange = (e) => { encData = e.target.value; render(); };
  $('#eOutra', m).onchange = (e) => { if (e.target.value) { encData = e.target.value; render(); } };
  $('#eNova', m).onclick = () => formEncomenda();
  const pl = $('#ePlano', m); if (pl) pl.onclick = () => { planoData = encData; prodAba = 'plano'; go('lotes'); };
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formEncomenda(DB.encomendas.find((e) => e.id === b.dataset.ed))));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta encomenda? (vendas já geradas continuam)', () => { DB.encomendas = DB.encomendas.filter((e) => e.id !== b.dataset.del); persist(); render(); })));
  $$('[data-wa]', m).forEach((b) => (b.onclick = () => { const e = DB.encomendas.find((x) => x.id === b.dataset.wa); window.open(waLink(e.whatsapp)); }));
  $$('[data-ent]', m).forEach((b) => (b.onclick = () => entregarEncomenda(DB.encomendas.find((e) => e.id === b.dataset.ent))));
};
function formEncomenda(e) {
  const novo = !e;
  e = e ? JSON.parse(JSON.stringify(e)) : { data: encData || proximoDiaVenda(), cliente: '', whatsapp: '', itens: [], sinal: 0, sinalPag: 'pix', status: 'reservado', obs: '' };
  const linha = (it = {}) => { const p = produtoById(it.produtoId) || DB.produtos[0]; return `<div class="recipe-row" style="grid-template-columns:1fr 100px 120px 32px"><select class="eProd">${opts(DB.produtos.map((x) => [x.id, `${x.nome} (${brl(x.preco)}/${x.unidadeVenda})`]), p.id)}</select><input class="eQtd" placeholder="Qtd" value="${it.qtd != null ? inp(it.qtd, 3) : ''}"><input class="ePreco" placeholder="Preço" value="${inp(it.preco ?? p.preco, 2)}"><button class="danger sm eDel">×</button></div>`; };
  openModal(`<h2>${novo ? 'Nova encomenda' : 'Editar encomenda'}</h2>
  <div class="row"><div class="field"><label>Cliente</label><input id="eCli" list="dlCli" value="${esc(e.cliente)}">${dlClientes()}</div>
  <div class="field"><label>WhatsApp</label><input id="eWa" value="${esc(e.whatsapp)}" placeholder="(62) 9…"></div>
  <div class="field" style="flex:0 0 160px"><label>Data de retirada</label><input type="date" id="eDt" value="${esc(e.data)}"></div></div>
  <label>Itens (produto, quantidade, preço por unidade)</label>
  <div id="eLinhas">${(e.itens.length ? e.itens : [{}]).map(linha).join('')}</div>
  <button class="ghost sm" id="eAdd">+ Item</button>
  <div class="row" style="margin-top:12px"><div class="field"><label>Sinal recebido (R$)</label><input id="eSinal" value="${inp(e.sinal, 2)}"></div>
  <div class="field"><label>Sinal pago via</label><select id="eSPag">${opts(Object.entries(PAG()), e.sinalPag)}</select></div>
  <div class="field"><label>Status</label><select id="eSt">${opts(STATUS_ENC, e.status)}</select></div></div>
  <div class="field"><label>Observações (ponto, horário de retirada…)</label><input id="eObs" value="${esc(e.obs)}"></div>
  <div class="card" style="margin:0;padding:12px" id="eRes"></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`, true);
  const col = () => ({ ...e, cliente: $('#eCli').value.trim(), whatsapp: $('#eWa').value.trim(), data: $('#eDt').value, sinal: num($('#eSinal').value), sinalPag: $('#eSPag').value, status: $('#eSt').value, obs: $('#eObs').value.trim(),
    itens: $$('#eLinhas .recipe-row').map((r) => ({ produtoId: $('.eProd', r).value, qtd: num($('.eQtd', r).value), preco: num($('.ePreco', r).value) })).filter((it) => it.qtd > 0) });
  const upd = () => { const n = col(); const t = totalEnc(n); $('#eRes').innerHTML = `<div class="inline" style="justify-content:space-between"><span>Total <b>${brl(t)}</b></span><span>Falta receber <b>${brl(t - n.sinal)}</b></span></div>`; };
  const bind = () => $$('#eLinhas .recipe-row').forEach((r) => { $('.eProd', r).onchange = () => { $('.ePreco', r).value = inp(produtoById($('.eProd', r).value).preco, 2); upd(); }; $('.eQtd', r).oninput = upd; $('.ePreco', r).oninput = upd; $('.eDel', r).onclick = () => { r.remove(); upd(); }; });
  $('#eAdd').onclick = () => { $('#eLinhas').insertAdjacentHTML('beforeend', linha()); bind(); upd(); };
  $('#eCli').onchange = () => { const c = clientePorNome($('#eCli').value, false); if (c?.whatsapp && !$('#eWa').value) $('#eWa').value = c.whatsapp; };
  $('#eSinal').oninput = upd; bind(); upd();
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = col();
    if (!n.cliente || !n.itens.length || !n.data) { toast('Informe cliente, data e ao menos um item.'); return; }
    const c = clientePorNome(n.cliente); if (c && n.whatsapp && !c.whatsapp) c.whatsapp = n.whatsapp;
    if (novo) DB.encomendas.push({ id: uid(), ...n }); else Object.assign(DB.encomendas.find((x) => x.id === e.id), n);
    encData = n.data; persist(); closeModal(); if (page === 'encomendas') render(); else go('encomendas'); toast('Encomenda salva');
  };
}
function entregarEncomenda(e) {
  const t = totalEnc(e);
  openModal(`<h2>Entregar encomenda de ${esc(e.cliente)}</h2>
  <p>Total <b>${brl(t)}</b> · sinal ${brl(e.sinal)} · falta receber <b>${brl(t - num(e.sinal))}</b></p>
  <div class="field"><label>Forma de pagamento do restante</label><select id="enPag">${opts(Object.entries(PAG()), e.sinalPag || 'pix')}</select></div>
  <p class="hint">Cada item vira uma venda (canal "Encomenda antecipada") na data de hoje, com o cliente vinculado para a fidelidade.</p>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Confirmar entrega</button></div>`);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const pag = $('#enPag').value; const canal = LISTA('canais').find((c) => /encomenda/i.test(c)) || LISTA('canais')[0];
    e.vendaIds = e.itens.map((it) => novaVenda({ data: today(), produtoId: it.produtoId, qtd: it.qtd, preco: it.preco, canal, pagamento: pag, cliente: e.cliente, origem: 'encomenda' }).id);
    e.status = 'entregue'; e.entregueEm = today();
    persist(); closeModal(); render(); toast('Encomenda entregue e vendas registradas');
  };
}

// ---------- CAIXA RÁPIDO ----------
let caixaData = null;
PAGES.caixa = () => {
  if (!caixaData) caixaData = today();
  const vs = DB.vendas.filter((v) => v.data === caixaData).sort((a, b) => String(b.hora || '').localeCompare(String(a.hora || '')));
  const porPag = {}; vs.forEach((v) => { porPag[v.pagamento] = (porPag[v.pagamento] || 0) + num(v.qtd) * num(v.precoUnit); });
  const tot = vs.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0), kg = vs.reduce((a, v) => a + kgDaVenda(v), 0);
  const encHoje = DB.encomendas.filter((e) => e.data === caixaData && e.status !== 'entregue' && e.status !== 'cancelado').length;
  return `
  <div class="head"><div><h1>Caixa rápido</h1><p class="sub">Toque no produto, digite o peso da balança e escolha a forma de pagamento.</p></div>
  <div class="filters"><input type="date" id="cxData" value="${caixaData}" style="width:160px">${encHoje ? `<button class="ghost" id="cxEnc">${encHoje} encomenda(s) para entregar</button>` : ''}<button class="ghost" id="cxPdf">Fechamento em PDF</button></div></div>
  <div class="pgrid">${DB.produtos.map((p) => `<button class="pbtn" data-pv="${p.id}"><span class="pn">${esc(p.nome)}</span><span class="pp">${brl(p.preco)} / ${esc(p.unidadeVenda)}</span></button>`).join('')}</div>
  <div class="grid g2" style="margin-top:18px">
  <div class="card"><h2>Fechamento de ${dateBR(caixaData)}</h2>
    <table class="breakdown">${Object.entries(PAG()).map(([k, l]) => `<tr><td>${esc(l)}</td><td class="r">${brl(porPag[k] || 0)}</td></tr>`).join('')}
    <tr class="total"><td>Total (${vs.length} vendas · ${fmt(kg, 2)} kg)</td><td class="r">${brl(tot)}</td></tr></table></div>
  <div class="card"><h2>Vendas do dia</h2>${vs.length ? `<table>${vs.map((v) => `<tr><td class="hint">${esc(v.hora || '')}</td><td>${esc(v.produtoNome)}${v.cliente ? `<div class="hint">${esc(v.cliente)}</div>` : ''}</td><td class="r">${fmt(v.qtd, 3)} ${esc(v.unidade)}</td><td class="r"><b>${brl(num(v.qtd) * num(v.precoUnit))}</b></td><td class="hint">${esc(PAG()[v.pagamento] || v.pagamento)}</td><td><button class="danger sm" data-del="${v.id}">×</button></td></tr>`).join('')}</table>` : '<div class="empty">Nenhuma venda ainda.</div>'}</div>
  </div>`;
};
BIND.caixa = (m) => {
  $('#cxData', m).onchange = (e) => { caixaData = e.target.value || today(); render(); };
  const enc = $('#cxEnc', m); if (enc) enc.onclick = () => { encData = caixaData; go('encomendas'); };
  $('#cxPdf', m).onclick = () => relatorio('caixa', caixaData);
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir esta venda?', () => { excluirVenda(b.dataset.del); persist(); render(); })));
  $$('[data-pv]', m).forEach((b) => (b.onclick = () => vendaRapida(produtoById(b.dataset.pv))));
};
function vendaRapida(p) {
  const isKg = p.unidadeVenda === 'kg';
  const chips = isKg ? [0.25, 0.5, 1, 1.5, 2] : [1, 2, 3, 4];
  openModal(`<h2>${esc(p.nome)} <span class="hint">${brl(p.preco)} / ${esc(p.unidadeVenda)}</span></h2>
  <div class="field"><label>${isKg ? 'Peso da balança (kg)' : 'Quantidade'}</label><input id="rqQtd" style="font-size:28px;padding:12px" value="${isKg ? '' : '1'}" placeholder="${isKg ? '0,000' : '1'}"></div>
  <div class="inline" style="flex-wrap:wrap;margin-bottom:12px">${chips.map((c) => `<button class="ghost sm" data-chip="${c}">${fmt(c, 2)}${isKg ? ' kg' : ''}</button>`).join('')}</div>
  <div class="row"><div class="field"><label>Preço por ${esc(p.unidadeVenda)}</label><input id="rqPreco" value="${inp(p.preco, 2)}"></div>
  <div class="field"><label>Cliente (opcional)</label><input id="rqCli" list="dlCli">${dlClientes()}</div></div>
  <div class="price-big" id="rqTot" style="margin:6px 0 14px">R$ 0,00</div>
  <label>Forma de pagamento (salva na hora)</label>
  <div class="paygrid">${Object.entries(PAG()).map(([k, l]) => `<button data-pag="${k}">${esc(l)}</button>`).join('')}</div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button></div>`);
  const upd = () => { $('#rqTot').textContent = brl(num($('#rqQtd').value) * num($('#rqPreco').value)); };
  $('#rqQtd').oninput = upd; $('#rqPreco').oninput = upd; upd();
  $$('[data-chip]').forEach((b) => (b.onclick = () => { $('#rqQtd').value = inp(+b.dataset.chip, 3); upd(); }));
  $('#cx').onclick = closeModal;
  $$('[data-pag]').forEach((b) => (b.onclick = () => {
    const q = num($('#rqQtd').value); if (q <= 0) { toast('Informe o peso ou a quantidade.'); return; }
    novaVenda({ data: caixaData || today(), produtoId: p.id, qtd: q, preco: $('#rqPreco').value, canal: LISTA('canais')[0], pagamento: b.dataset.pag, cliente: $('#rqCli').value, origem: 'caixa' });
    S().pagamentoPadrao = b.dataset.pag;
    persist(); closeModal(); render(); toast(`${p.nome}: ${brl(q * num($('#rqPreco')?.value || p.preco))} registrado`);
  }));
}

// ---------- CLIENTES ----------
let cliBusca = '';
function statsCliente(c) {
  const vs = DB.vendas.filter((v) => v.clienteId === c.id || (!v.clienteId && v.cliente && v.cliente.toLowerCase() === c.nome.toLowerCase()));
  const kg = vs.reduce((a, v) => a + kgDaVenda(v), 0); const gasto = vs.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0);
  const dias = new Set(vs.map((v) => v.data)); const ult = [...dias].sort().pop();
  const meta = num(S().fidelidadeKg) || 0; const ganhos = meta ? Math.floor(kg / meta) : 0;
  return { n: dias.size, kg, gasto, ult, disp: Math.max(0, ganhos - num(c.premiosUsados)), falta: meta ? meta - (kg % meta) : 0 };
}
PAGES.clientes = () => {
  const s = S();
  const lista = DB.clientes.filter((c) => !cliBusca || c.nome.toLowerCase().includes(cliBusca.toLowerCase())).map((c) => ({ c, st: statsCliente(c) })).sort((a, b) => b.st.gasto - a.st.gasto);
  return `
  <div class="head"><div><h1>Clientes</h1><p class="sub">Histórico de cada cliente e programa de fidelidade: a cada ${fmt(s.fidelidadeKg)} kg, ${esc(s.fidelidadePremio)}.</p></div>
  <div class="filters"><input id="cliQ" placeholder="Buscar cliente" value="${esc(cliBusca)}" style="width:200px"><button class="ghost" id="cliCopy">Copiar números de WhatsApp</button><button id="cliNovo">+ Novo cliente</button></div></div>
  <div class="card">${lista.length ? `<table><tr><th>Cliente</th><th>WhatsApp</th><th class="r">Compras</th><th class="r">Kg</th><th class="r">Total gasto</th><th>Última</th><th>Fidelidade</th><th></th></tr>
  ${lista.map(({ c, st }) => `<tr><td><b>${esc(c.nome)}</b>${c.obs ? `<div class="hint">${esc(c.obs)}</div>` : ''}</td><td class="hint">${esc(c.whatsapp || '—')}</td><td class="r">${st.n}</td><td class="r">${fmt(st.kg, 2)} kg</td><td class="r"><b>${brl(st.gasto)}</b></td><td class="hint">${dateBR(st.ult)}</td>
    <td>${st.disp ? `<span class="tag gold">${st.disp} prêmio(s) disponível(is)</span>` : `<span class="hint">faltam ${fmt(st.falta, 2)} kg</span>`}</td>
    <td><div class="actions">${st.disp ? `<button class="sm" data-pr="${c.id}">Prêmio entregue</button>` : ''}${c.whatsapp ? `<button class="ghost sm" data-wa="${c.id}">WhatsApp</button>` : ''}<button class="ghost sm" data-ed="${c.id}">Editar</button><button class="danger sm" data-del="${c.id}">×</button></div></td></tr>`).join('')}</table>`
    : '<div class="empty">Nenhum cliente. Eles são criados automaticamente quando você informa o nome numa venda ou encomenda.</div>'}</div>`;
};
BIND.clientes = (m) => {
  $('#cliQ', m).onchange = (e) => { cliBusca = e.target.value; render(); };
  $('#cliNovo', m).onclick = () => formCliente();
  $('#cliCopy', m).onclick = () => { const ns = DB.clientes.map((c) => c.whatsapp).filter(Boolean); navigator.clipboard.writeText(ns.join('\n')); toast(`${ns.length} números copiados. Cole numa lista de transmissão do WhatsApp.`); };
  $$('[data-ed]', m).forEach((b) => (b.onclick = () => formCliente(DB.clientes.find((c) => c.id === b.dataset.ed))));
  $$('[data-wa]', m).forEach((b) => (b.onclick = () => window.open(waLink(DB.clientes.find((c) => c.id === b.dataset.wa).whatsapp))));
  $$('[data-pr]', m).forEach((b) => (b.onclick = () => { const c = DB.clientes.find((x) => x.id === b.dataset.pr); c.premiosUsados = num(c.premiosUsados) + 1; persist(); render(); toast('Prêmio registrado'); }));
  $$('[data-del]', m).forEach((b) => (b.onclick = () => confirmar('Excluir este cliente? As vendas continuam.', () => { DB.clientes = DB.clientes.filter((c) => c.id !== b.dataset.del); persist(); render(); })));
};
function formCliente(c) {
  const novo = !c; c = c || { nome: '', whatsapp: '', obs: '' };
  openModal(`<h2>${novo ? 'Novo cliente' : 'Editar cliente'}</h2>
  <div class="row"><div class="field"><label>Nome</label><input id="clNome" value="${esc(c.nome)}"></div><div class="field"><label>WhatsApp</label><input id="clWa" value="${esc(c.whatsapp || '')}"></div></div>
  <div class="field"><label>Observações (preferências, aniversário…)</label><input id="clObs" value="${esc(c.obs || '')}"></div>
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = { nome: $('#clNome').value.trim(), whatsapp: $('#clWa').value.trim(), obs: $('#clObs').value.trim() };
    if (!n.nome) { toast('Informe o nome.'); return; }
    if (novo) DB.clientes.push({ id: uid(), criado: today(), premiosUsados: 0, ...n });
    else { const o = DB.clientes.find((x) => x.id === c.id); DB.vendas.forEach((v) => { if (v.clienteId === o.id) v.cliente = n.nome; }); Object.assign(o, n); }
    persist(); closeModal(); render(); toast('Cliente salvo');
  };
}

// ---------- RELATÓRIOS (PDF) ----------
let relMes = null;
PAGES.relatorios = () => {
  if (!relMes) relMes = monthKey(today());
  return `
  <div class="head"><div><h1>Relatórios</h1><p class="sub">Gera PDFs para imprimir, guardar ou mandar para o contador.</p></div></div>
  <div class="grid g2">
  <div class="card"><h2>Resultado do mês</h2><p class="hint">Faturamento, custos, impostos, despesas, lucro e vendas por produto.</p>
    <div class="inline"><select id="rMes" style="width:160px">${opts(mesesDisponiveis().map((k) => [k, monthLabel(k)]), relMes)}</select><button id="rDre">Gerar PDF</button></div></div>
  <div class="card"><h2>Fichas técnicas</h2><p class="hint">Uma ficha por produto: insumos, perdas, custo por kg e preço.</p><button id="rFichas">Gerar PDF</button></div>
  <div class="card"><h2>Lista de compras da produção</h2><p class="hint">Usa as reservas e as metas da aba Planejar produção (${dateBR(planoData || proximoDiaVenda())}).</p><button id="rCompras">Gerar PDF</button></div>
  <div class="card"><h2>Fechamento do caixa</h2><p class="hint">Vendas do dia por forma de pagamento.</p><div class="inline"><input type="date" id="rDia" value="${today()}" style="width:160px"><button id="rCaixa">Gerar PDF</button></div></div>
  <div class="card"><h2>Encomendas do dia</h2><p class="hint">Lista para separar e entregar, com valores a receber.</p><div class="inline"><input type="date" id="rEnc" value="${proximoDiaVenda()}" style="width:160px"><button id="rEncB">Gerar PDF</button></div></div>
  <div class="card"><h2>Padrões de produção</h2><p class="hint">Tabela de perdas, tempos, parâmetros e checklist para deixar na área de produção.</p><button id="rPad">Gerar PDF</button></div>
  </div>`;
};
BIND.relatorios = (m) => {
  $('#rMes', m).onchange = (e) => (relMes = e.target.value);
  $('#rDre', m).onclick = () => relatorio('dre', relMes);
  $('#rFichas', m).onclick = () => relatorio('fichas');
  $('#rCompras', m).onclick = () => relatorio('compras');
  $('#rCaixa', m).onclick = () => relatorio('caixa', $('#rDia', m).value);
  $('#rEncB', m).onclick = () => relatorio('encomendas', $('#rEnc', m).value);
  $('#rPad', m).onclick = () => relatorio('padrao');
};
function relHTML(titulo, corpo) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body{font-family:Segoe UI,Arial,sans-serif;color:#222;font-size:11px;margin:0}
  .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #a4402a;padding-bottom:8px;margin-bottom:14px}
  .brand{font-family:Georgia,serif;font-size:22px;color:#a4402a;font-weight:bold}.t{font-family:Georgia,serif;font-size:16px}
  h2{font-family:Georgia,serif;font-size:14px;margin:16px 0 6px;color:#5a2a1a}
  table{width:100%;border-collapse:collapse;margin-bottom:8px}th{background:#f3ebe1;text-align:left;padding:5px 6px;font-size:10px;text-transform:uppercase}
  td{padding:5px 6px;border-bottom:1px solid #e6dccf}.r{text-align:right}.tot td{font-weight:bold;border-top:2px solid #a4402a}
  .ficha{page-break-inside:avoid;margin-bottom:14px}.muted{color:#777}.box{display:inline-block;width:12px;height:12px;border:1px solid #444;margin-right:6px;vertical-align:middle}
  </style></head><body><div class="top"><div style="display:flex;gap:12px;align-items:center">${REL_LOGO ? `<img src="${REL_LOGO}" style="max-height:52px;max-width:140px">` : ''}<div><div class="brand">${esc(S().negocio)}</div><div class="muted">${esc(S().regiao || '')}</div></div></div><div class="t">${esc(titulo)}<div class="muted" style="font-size:10px;text-align:right">gerado em ${dateBR(today())}</div></div></div>${corpo}</body></html>`;
}
let REL_LOGO = '';
async function relatorio(tipo, arg) {
  REL_LOGO = await logoParaRelatorio();
  let titulo = '', corpo = '', nome = '';
  if (tipo === 'dre') {
    const r = resumoMes(arg); titulo = 'Resultado de ' + monthLabel(arg); nome = `tex-resultado-${arg}.pdf`;
    const pp = {}; r.vendas.forEach((v) => { pp[v.produtoNome] = pp[v.produtoNome] || { q: 0, u: v.unidade, b: 0, c: 0 }; pp[v.produtoNome].q += num(v.qtd); pp[v.produtoNome].b += num(v.qtd) * num(v.precoUnit); pp[v.produtoNome].c += num(v.qtd) * num(v.custoUnit); });
    corpo = `<table><tr><th>Demonstrativo</th><th class="r">Valor</th><th class="r">%</th></tr>
    ${[['Faturamento bruto', r.bruto], ['(−) CMV', r.cmv], ['(−) Taxas de cartão / app', r.taxas], ['(−) Impostos', r.impostos], ['(−) Despesas', r.desp]].map(([l, v]) => `<tr><td>${l}</td><td class="r">${brl(v)}</td><td class="r">${pct(v / r.bruto)}</td></tr>`).join('')}
    <tr class="tot"><td>Lucro líquido</td><td class="r">${brl(r.lucro)}</td><td class="r">${pct(r.margem)}</td></tr></table>
    <p class="muted">${r.vendas.length} vendas · ${fmt(r.vendas.reduce((a, v) => a + kgDaVenda(v), 0), 1)} kg · compras de insumos no mês: ${brl(r.compras)}</p>
    <h2>Vendas por produto</h2><table><tr><th>Produto</th><th class="r">Qtd</th><th class="r">Faturamento</th><th class="r">Custo</th><th class="r">CMV</th></tr>
    ${Object.entries(pp).sort((a, b) => b[1].b - a[1].b).map(([n, x]) => `<tr><td>${esc(n)}</td><td class="r">${fmt(x.q, 2)} ${esc(x.u)}</td><td class="r">${brl(x.b)}</td><td class="r">${brl(x.c)}</td><td class="r">${pct(x.c / x.b)}</td></tr>`).join('')}</table>`;
  } else if (tipo === 'fichas') {
    titulo = 'Fichas técnicas'; nome = `tex-fichas-${today()}.pdf`;
    corpo = DB.produtos.map((p) => { const c = custoReceita(p); return `<div class="ficha"><h2>${esc(p.nome)} — ${brl(p.preco)} / ${esc(p.unidadeVenda)}</h2>
      ${p.unidadeVenda === 'kg' ? `<p>Lote de ${fmt(p.pesoEntrada)} kg de entrada · ${esc(E(1))} −${fmt(p.perdaPreparo)}% · ${esc(E(2))} −${fmt(p.perdaProcesso)}% · ${esc(E(3))} −${fmt(p.perdaFinal)}% · <b>rende ${fmt(rendEtapas(p), 1)}% = ${fmt(c.rendimentoQtd, 2)} kg</b> · processo ${fmt(p.horasProcesso, 1)} h + espera ${fmt(p.esperaH, 1)} h</p>` : `<p>Rende ${fmt(p.porcoes)} ${esc(p.unidadeVenda)}</p>`}
      <table><tr><th>Item</th><th class="r">Qtd</th><th class="r">Custo</th></tr>${c.linhas.map((l) => `<tr><td>${esc(l.insumo?.nome || '?')}</td><td class="r">${fmt(l.qtd, 3)} ${esc(l.insumo?.unidade || '')}</td><td class="r">${brl(l.custo)}</td></tr>`).join('')}
      ${c.comps.map((x) => `<tr><td>${esc(x.produto?.nome || '?')} (produto)</td><td class="r">${fmt(x.qtd, 3)}</td><td class="r">${brl(x.custo)}</td></tr>`).join('')}
      ${c.maoObra ? `<tr><td>Mão de obra (${fmt(p.horasTrabalho, 1)} h)</td><td></td><td class="r">${brl(c.maoObra)}</td></tr>` : ''}${c.creditoSobras ? `<tr><td>(−) Sobras reaproveitadas</td><td></td><td class="r">−${brl(c.creditoSobras)}</td></tr>` : ''}
      <tr class="tot"><td>Custo por ${esc(p.unidadeVenda)}</td><td></td><td class="r">${brl(c.unit)} (CMV ${pct(c.unit / p.preco)})</td></tr></table></div>`; }).join('');
  } else if (tipo === 'compras') {
    const d = planoData || proximoDiaVenda(); titulo = `Lista de compras · produção de ${dateBR(d)}`; nome = `tex-compras-${d}.pdf`;
    const linhas = planoLinhas(d).filter((l) => l.meta > 0); const ins = {};
    linhas.forEach((l) => consumoReceita(l.p, l.ent / (num(l.p.pesoEntrada) || 1)).forEach((m) => { ins[m.insumoId] = (ins[m.insumoId] || 0) + m.qtd; }));
    corpo = linhas.length ? `<h2>Produtos por peso</h2><table><tr><th>Produto</th><th class="r">Reservado</th><th class="r">Venda presencial</th><th class="r">Total pronto</th><th class="r">Comprar (entrada)</th></tr>${linhas.map((l) => `<tr><td>${esc(l.p.nome)}</td><td class="r">${fmt(l.res, 1)} kg</td><td class="r">${fmt(l.extra, 1)} kg</td><td class="r">${fmt(l.meta, 1)} kg</td><td class="r"><b>${fmt(l.ent, 1)} kg</b></td></tr>`).join('')}</table>
      <h2>Todos os insumos</h2><table><tr><th></th><th>Insumo</th><th class="r">Precisa</th><th class="r">Em estoque</th><th class="r">Comprar</th><th class="r">Custo estimado</th></tr>
      ${Object.entries(ins).map(([id, q]) => { const i = insumoById(id); if (!i) return ''; const comprar = i.controlaEstoque ? Math.max(0, q - num(i.estoque)) : q; return `<tr><td><span class="box"></span></td><td>${esc(i.nome)}</td><td class="r">${fmt(q, 2)} ${esc(i.unidade)}</td><td class="r">${i.controlaEstoque ? fmt(i.estoque, 2) : '—'}</td><td class="r"><b>${fmt(comprar, 2)} ${esc(i.unidade)}</b></td><td class="r">${brl(comprar * num(i.preco))}</td></tr>`; }).join('')}</table>`
      : '<p>Nenhuma meta ou reserva para essa data. Preencha a aba Planejar produção.</p>';
  } else if (tipo === 'caixa') {
    const vs = DB.vendas.filter((v) => v.data === arg); titulo = `Fechamento do caixa · ${dateBR(arg)}`; nome = `tex-caixa-${arg}.pdf`;
    const pp = {}; vs.forEach((v) => { pp[v.pagamento] = (pp[v.pagamento] || 0) + num(v.qtd) * num(v.precoUnit); });
    corpo = `<table><tr><th>Forma de pagamento</th><th class="r">Valor</th></tr>${Object.entries(pp).map(([k, v]) => `<tr><td>${esc(PAG()[k] || k)}</td><td class="r">${brl(v)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${brl(vs.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0))}</td></tr></table>
    <h2>Vendas</h2><table><tr><th>Hora</th><th>Produto</th><th class="r">Qtd</th><th class="r">Valor</th><th>Pagamento</th><th>Cliente</th></tr>${vs.map((v) => `<tr><td>${esc(v.hora || '')}</td><td>${esc(v.produtoNome)}</td><td class="r">${fmt(v.qtd, 3)} ${esc(v.unidade)}</td><td class="r">${brl(num(v.qtd) * num(v.precoUnit))}</td><td>${esc(PAG()[v.pagamento] || v.pagamento)}</td><td>${esc(v.cliente || '')}</td></tr>`).join('')}</table>`;
  } else if (tipo === 'encomendas') {
    const es = DB.encomendas.filter((e) => e.data === arg && e.status !== 'cancelado'); titulo = `Encomendas · ${dateBR(arg)}`; nome = `tex-encomendas-${arg}.pdf`;
    corpo = `<table><tr><th></th><th>Cliente</th><th>WhatsApp</th><th>Itens</th><th class="r">Total</th><th class="r">Sinal</th><th class="r">A receber</th></tr>${es.map((e) => `<tr><td><span class="box"></span></td><td>${esc(e.cliente)}</td><td>${esc(e.whatsapp || '')}</td><td>${e.itens.map((it) => `${fmt(it.qtd, 2)} ${esc(produtoById(it.produtoId)?.nome || '?')}`).join('<br>')}</td><td class="r">${brl(totalEnc(e))}</td><td class="r">${brl(e.sinal)}</td><td class="r"><b>${brl(totalEnc(e) - num(e.sinal))}</b></td></tr>`).join('')}</table>
    <h2>Separar</h2><table>${Object.entries(reservasPorProduto(arg)).map(([id, q]) => `<tr><td>${esc(produtoById(id)?.nome || '?')}</td><td class="r"><b>${fmt(q, 2)} ${esc(produtoById(id)?.unidadeVenda || '')}</b></td></tr>`).join('')}</table>`;
  } else if (tipo === 'padrao') {
    titulo = 'Padrões de produção'; nome = 'padroes-de-producao.pdf';
    corpo = `<table><tr><th>Padrão</th><th class="r">${esc(E(1))}</th><th class="r">${esc(E(2))}</th><th class="r">${esc(E(3))}</th><th>Parâmetro</th><th>Ponto / critério</th><th class="r">Horas</th><th>Dica</th></tr>${PADROES_LIST().map((r) => `<tr><td><b>${esc(r.nome)}</b></td><td class="r">−${fmt(r.preparo)}%</td><td class="r">−${fmt(r.processo)}%</td><td class="r">−${fmt(r.final)}%</td><td>${esc(r.proc)}</td><td>${esc(r.criterio)}</td><td class="r">${fmt(r.horas, 1)} h</td><td>${esc(r.obs)}</td></tr>`).join('') || '<tr><td colspan=8 class="muted">Nenhum padrão cadastrado.</td></tr>'}</table>
    <h2>Checklist do lote</h2>${(S().checklist || []).map((t) => `<p><span class="box"></span>${esc(t)}</p>`).join('')}`;
  }
  const f = await window.tex.savePdf({ html: relHTML(titulo, corpo), defaultName: nome });
  if (f) toast('PDF salvo');
}

// ---------- BACKUP AUTOMÁTICO ----------
let backupRodando = false;
async function checarBackupAuto(forcar = false) {
  const s = S(); if (!s.backupPasta || (!s.backupAuto && !forcar) || backupRodando) return;
  const dias = s.backupUltimo ? (Date.parse(today()) - Date.parse(s.backupUltimo)) / 864e5 : 999;
  if (!forcar && dias < 7) return;
  backupRodando = true;
  try {
    const r = await window.tex.writeBackup({ pasta: s.backupPasta, content: JSON.stringify(DB, null, 2) });
    s.backupUltimo = today(); persist(); if (forcar) toast('Backup salvo em ' + r);
  } catch (e) { toast('Backup automático falhou: ' + e.message); }
  backupRodando = false;
}

// ---------- CELULAR (Wi-Fi) ----------
window.remoteEstado = () => {
  const hoje = today(); const vs = DB.vendas.filter((v) => v.data === hoje);
  return {
    negocio: S().negocio, hoje, etapas: [E(1), E(2), E(3)],
    produtos: DB.produtos.map((p) => ({ id: p.id, nome: p.nome, unidade: p.unidadeVenda, preco: num(p.preco) })),
    pagamentos: Object.entries(PAG()).map(([id, nome]) => ({ id, nome })),
    vendas: vs.map((v) => ({ id: v.id, hora: v.hora, nome: v.produtoNome, qtd: v.qtd, unidade: v.unidade, total: num(v.qtd) * num(v.precoUnit), pagamento: PAG()[v.pagamento] || v.pagamento })),
    total: vs.reduce((a, v) => a + num(v.qtd) * num(v.precoUnit), 0),
  };
};
window.remoteAdd = (b) => {
  try {
    if (b.tipo === 'venda') novaVenda({ produtoId: b.produtoId, qtd: b.qtd, preco: b.preco, pagamento: b.pagamento, cliente: b.cliente, origem: 'celular' });
    else if (b.tipo === 'lote') {
      const p = produtoById(b.produtoId); if (!p) throw new Error('produto');
      salvarLote({ data: today(), produtoId: p.id, produtoNome: p.nome, pesoEntrada: num(b.pesoEntrada), pesoPreparo: num(b.pesoPreparo), pesoProcesso: num(b.pesoProcesso), pesoFinal: num(b.pesoFinal), horas: num(b.horas), obs: String(b.obs || '') }, null, true);
    } else if (b.tipo === 'excluir') excluirVenda(b.id);
    else throw new Error('tipo inválido');
    persist(); render(); return { ok: true };
  } catch (e) { return { ok: false, erro: e.message }; }
};

let planoData = null;
function planoLinhas(data) {
  const res = reservasPorProduto(data);
  return DB.produtos.filter((p) => p.unidadeVenda === 'kg').map((p) => {
    const m = mediaLotes(p.id);
    const rend = (m && m.n >= 2 ? m.rend : rendEtapas(p)) / 100;
    const resKg = num(res[p.id]), extra = num(planoMeta[p.id] ?? 0), meta = resKg + extra;
    const ent = rend > 0 ? meta / rend : 0;
    const c = custoReceita(p);
    const custo = num(p.pesoEntrada) > 0 ? ent * c.total / num(p.pesoEntrada) : meta * c.unit;
    return { p, m, rend, res: resKg, extra, meta, ent, custo, venda: meta * num(p.preco) };
  });
}
function abaPlano() {
  if (!planoData) planoData = proximoDiaVenda();
  const linhasD = planoLinhas(planoData);
  let totCusto = 0, totVenda = 0, totMeta = 0;
  const linhas = linhasD.map((l) => {
    const { p, m, rend, meta, ent, custo } = l; totCusto += custo; totVenda += l.venda; totMeta += meta;
    const horas = num(m?.horas || p.horasProcesso), desc = num(p.esperaH);
    const [hh, mm] = planoHora.split(':').map(Number);
    const inicio = hh + mm / 60 - horas - desc - 0.75;
    const base = p.itens?.[0] ? insumoById(p.itens[0].insumoId) : null;
    return `<tr><td><b>${esc(p.nome)}</b></td><td class="r">${l.res ? fmt(l.res, 1) + ' kg' : '—'}</td><td style="width:110px"><input data-meta="${p.id}" value="${l.extra ? inp(l.extra, 1) : ''}" placeholder="0"></td><td class="r"><b>${meta ? fmt(meta, 1) + ' kg' : '—'}</b></td>
      <td class="r">${fmt(rend * 100, 1)}%${m && m.n >= 2 ? ' <span class="tag gold">real</span>' : ''}</td>
      <td class="r"><b>${meta ? fmt(ent, 1) + ' kg' : '—'}</b>${meta && base ? `<div class="hint">${esc(base.nome)}</div>` : ''}</td>
      <td class="r">${meta ? brl(custo) : '—'}</td><td class="r">${meta ? brl(l.venda) : '—'}</td>
      <td class="r">${meta && horas ? `${inicio < 0 ? 'véspera ' : ''}${hhmm((inicio + 24) % 24)}` : '—'}<div class="hint">${horas ? fmt(horas, 1) + ' h + ' + fmt(desc, 1) + ' h desc.' : ''}</div></td></tr>`;
  }).join('');
  const datas = [...new Set([proximoDiaVenda(), planoData, ...DB.encomendas.map((e) => e.data).filter((d) => d >= today())])].sort();
  return `
  <div class="card"><div class="inline" style="justify-content:space-between;margin-bottom:10px;flex-wrap:wrap"><h2 style="margin:0">Quanto comprar e a que horas começar</h2>
  <div class="inline"><label style="margin:0">Produção de</label><select id="planoData" style="width:190px">${opts(datas.map((d) => [d, `${DIAS[diaSemana(d)]} ${dateBR(d)}`]), planoData)}</select><label style="margin:0">Pronto às</label><input type="time" id="planoHora" value="${planoHora}" style="width:120px"><button class="ghost sm" id="planoPdf">Lista de compras (PDF)</button></div></div>
  <table><tr><th>Produto</th><th class="r">Reservado</th><th>Extra p/ venda direta (kg)</th><th class="r">Total pronto</th><th class="r">Rendimento</th><th class="r">Comprar (entrada)</th><th class="r">Custo</th><th class="r">Venda prevista</th><th class="r">Começar às</th></tr>${linhas}
  <tr><td colspan=3><b>Total</b></td><td class="r"><b>${fmt(totMeta, 1)} kg</b></td><td colspan=2></td><td class="r"><b>${brl(totCusto)}</b></td><td class="r"><b>${brl(totVenda)}</b></td><td class="r ${totVenda - totCusto >= 0 ? 'pos' : 'neg'}">${totVenda ? 'lucro bruto ' + brl(totVenda - totCusto) : ''}</td></tr></table>
  <p class="hint" style="margin-top:10px">"Reservado" vem das Encomendas desta data (inclusive o que está dentro de kits). Some o extra que você quer produzir para a venda direta. Meta da semana: ${fmt(S().metaKgSemana)} kg. O horário considera tempo de processo + espera + 45 min de acabamento e embalagem.</p></div>`;
}

function abaPadrao() {
  return `
  <div class="card"><div class="inline" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Padrões de produção</h2><div class="actions"><button class="ghost sm" id="padReset">Apagar todos</button><button class="ghost sm" id="padPdf">PDF</button><button class="sm" id="padNovo">+ Novo padrão</button></div></div>
  ${PADROES_LIST().length ? `<table><tr><th>Padrão</th><th class="r">${esc(E(1))}</th><th class="r">${esc(E(2))}</th><th class="r">${esc(E(3))}</th><th class="r">Rendimento</th><th>Parâmetro</th><th>Ponto / critério</th><th class="r">Horas</th><th>Dica</th><th></th></tr>
  ${PADROES_LIST().map((r, i) => `<tr><td><b>${esc(r.nome)}</b><div class="hint">palavras: ${esc(r.chave)}</div></td><td class="r">−${fmt(r.preparo)}%</td><td class="r">−${fmt(r.processo)}%</td><td class="r">−${fmt(r.final)}%</td><td class="r"><b>${fmt(rendEtapas({ perdaPreparo: r.preparo, perdaProcesso: r.processo, perdaFinal: r.final }), 0)}%</b></td><td>${esc(r.proc)}</td><td>${esc(r.criterio)}</td><td class="r">~${fmt(r.horas, 1)} h</td><td class="hint">${esc(r.obs)}</td>
  <td><div class="actions"><button class="ghost sm" data-edp="${i}">Editar</button><button class="danger sm" data-delp="${i}">×</button></div></td></tr>`).join('')}</table>` : '<div class="empty">Nenhum padrão ainda. Um padrão guarda as perdas, o tempo e os parâmetros de um tipo de produto, para todo lote sair igual.</div>'}
  <p class="hint" style="margin-top:10px">As "palavras" ligam o padrão ao produto pelo nome (botão "Usar perdas do padrão" na ficha técnica).</p></div>
  <div class="card"><h2>Checklist do lote</h2><table class="breakdown">
    ${(S().checklist || []).map((t, i) => `<tr><td>${i + 1}. ${esc(t)}</td></tr>`).join('') || '<tr><td class="hint">Sem itens.</td></tr>'}
  </table><p class="hint">Edite os passos em Configurações.</p></div>`;
}
function formPadrao(idx) {
  const novo = idx == null; const r = novo ? { nome: '', chave: '', preparo: 0, processo: 0, final: 0, proc: '', criterio: '', horas: 1, espera: 0, obs: '' } : DB.padroes[idx];
  const f = (id, l, v, w = '') => `<div class="field" ${w}><label>${l}</label><input id="${id}" value="${esc(v)}"></div>`;
  openModal(`<h2>${novo ? 'Novo padrão' : 'Editar padrão'}</h2>
  <div class="row">${f('pdNome', 'Nome do padrão', r.nome)}${f('pdChave', 'Palavras do nome do produto (separe por vírgula)', r.chave)}</div>
  <div class="row">${f('pdL', 'Perda: ' + esc(E(1)) + ' (%)', inp(r.preparo, 1))}${f('pdC', 'Perda: ' + esc(E(2)) + ' (%)', inp(r.processo, 1))}${f('pdF', 'Perda: ' + esc(E(3)) + ' (%)', inp(r.final, 1))}</div>
  <div class="row">${f('pdParam', 'Parâmetro (ex.: temperatura, velocidade)', r.proc)}${f('pdCrit', 'Ponto / critério de qualidade', r.criterio)}${f('pdH', 'Tempo de processo (h)', inp(r.horas, 1))}${f('pdD', 'Espera (h)', inp(r.espera, 1))}</div>
  ${f('pdObs', 'Dica', r.obs)}
  <div class="modal-foot"><button class="ghost" id="cx">Cancelar</button><button id="ok">Salvar</button></div>`, true);
  $('#cx').onclick = closeModal;
  $('#ok').onclick = () => {
    const n = { nome: $('#pdNome').value.trim(), chave: $('#pdChave').value.trim(), preparo: num($('#pdL').value), processo: num($('#pdC').value), final: num($('#pdF').value), proc: $('#pdParam').value.trim(), criterio: $('#pdCrit').value.trim(), horas: num($('#pdH').value), espera: num($('#pdD').value), obs: $('#pdObs').value.trim() };
    if (!n.nome) { toast('Informe o nome do padrão.'); return; }
    if (novo) DB.padroes.push(n); else DB.padroes[idx] = n;
    persist(); closeModal(); render(); toast('Padrão salvo');
  };
}

// ---------- CONFIG ----------
let celularInfo = null;
PAGES.config = () => {
  const s = S(); const L = s.listas;
  const ta = (id, arr) => `<textarea id="${id}" rows="7">${esc(arr.join('\n'))}</textarea>`;
  return `
  <div class="head"><div><h1>Configurações</h1><p class="sub">Impostos, taxas, listas, metas e tudo que você pode ajustar. Clique em Salvar no fim da página.</p></div><button id="salvarCfg">Salvar configurações</button></div>
  <div class="grid g2">
  <div class="card"><h2>Negócio</h2>
    <div class="row"><div class="field"><label>Nome do negócio</label><input id="negocio" value="${esc(s.negocio)}"></div>
    <div class="field"><label>Cidade / região</label><input id="regiao" value="${esc(s.regiao || '')}"></div></div>
    <div class="row"><div class="field"><label>Dia principal de venda / entrega</label><select id="diaVenda">${opts(DIAS.map((d, i) => [String(i), d]), String(s.diaVenda))}</select></div>
    <div class="field"><label>Margem padrão no simulador (%)</label><input id="margemAlvo" value="${inp(s.margemAlvo, 1)}"></div></div>
    <div class="field"><label>Frase no rodapé do menu (opcional)</label><input id="slogan" value="${esc(s.slogan || '')}"></div>
  </div>
  <div class="card"><h2>Sua logo</h2>
    <p class="hint">Aparece no menu, nos relatórios em PDF e no celular. Use PNG ou JPG; imagem quadrada ou horizontal fica melhor. O nome do app continua Tex Manager.</p>
    <div class="inline" style="gap:16px;align-items:center"><div class="logo-prev"><img id="logoPrev" src="${esc(logoAtual())}" alt="logo"></div>
    <div><input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp" class="hidden"><button class="ghost sm" id="logoTrocar">Escolher imagem</button>
    ${s.logo ? '<button class="ghost sm" id="logoPadrao">Voltar à logo padrão</button>' : ''}</div></div>
  </div>
  <div class="card"><h2>Regime de impostos</h2>
    <div class="field"><label>Regime</label><select id="regime">${opts([['mei', 'MEI (DAS fixo mensal)'], ['simples', 'Simples Nacional (% sobre faturamento)'], ['outro', 'Outro / percentual personalizado']], s.regime)}</select></div>
    <div id="bMei" class="${s.regime === 'mei' ? '' : 'hidden'}"><div class="row"><div class="field"><label>DAS mensal (R$)</label><input id="meiDas" value="${inp(s.meiDas, 2)}"></div>
      <div class="field"><label>Limite anual (R$)</label><input id="meiLimite" value="${inp(s.meiLimite, 2)}"></div></div>
      <p class="hint">2026: DAS MEI R$ 81,05 (INSS) + R$ 1,00 de ICMS (comércio) = R$ 82,05. Limite R$ 81.000/ano.</p></div>
    <div id="bSimples" class="${s.regime === 'simples' ? '' : 'hidden'}"><div class="field"><label>Alíquota efetiva (%)</label><input id="simplesAliquota" value="${inp(s.simplesAliquota, 2)}"></div>
      <p class="hint">Comércio (Anexo I) começa em 4%. Peça ao contador a alíquota efetiva.</p></div>
    <div id="bOutro" class="${s.regime === 'outro' ? '' : 'hidden'}"><div class="field"><label>Percentual sobre o faturamento (%)</label><input id="outroPct" value="${inp(s.outroPct, 2)}"></div></div>
  </div>
  <div class="card"><h2>Formas de pagamento e taxas (%)</h2>
    <div id="pagLinhas">${LISTA('pagamentos').map((x) => `<div class="row pag-row" style="align-items:center;margin-bottom:8px" data-id="${esc(x.id)}"><div><input class="pgNome" value="${esc(x.nome)}"></div><div style="flex:0 0 110px"><input class="pgTaxa" value="${inp(s.taxas[x.id] ?? 0, 2)}"></div><div style="flex:0 0 32px"><button class="danger sm pgDel">×</button></div></div>`).join('')}</div>
    <button class="ghost sm" id="pagAdd">+ Forma de pagamento</button>
    <p class="hint">Use as taxas da sua maquininha. App de delivery costuma cobrar 12–27%.</p>
  </div>
  <div class="card"><h2>Custos, metas e fidelidade</h2>
    <div class="row"><div class="field"><label>Valor da hora de trabalho (R$)</label><input id="valorHora" value="${inp(s.valorHora, 2)}"></div>
    <div class="field"><label>Meta semanal (kg)</label><input id="metaKgSemana" value="${inp(s.metaKgSemana, 1)}"></div>
    <div class="field"><label>Meta semanal (faturamento R$)</label><input id="metaFatSemana" value="${inp(s.metaFatSemana, 2)}"></div></div>
    <div class="row"><div class="field"><label>Fidelidade: a cada (kg)</label><input id="fidelidadeKg" value="${inp(s.fidelidadeKg, 1)}"></div>
    <div class="field" style="flex:2"><label>O cliente ganha</label><input id="fidelidadePremio" value="${esc(s.fidelidadePremio)}"></div></div>
    <p class="hint">A hora de trabalho entra no custo dos produtos que têm "horas de trabalho" na ficha técnica.</p>
  </div>
  <div class="card"><h2>Listas (uma por linha)</h2>
    <div class="grid g3"><div><label>Categorias de insumo</label>${ta('lCatIns', L.catInsumo)}</div><div><label>Categorias de despesa</label>${ta('lCatDesp', L.catDespesa)}</div><div><label>Canais de venda</label>${ta('lCanais', L.canais)}</div></div>
    <p class="hint">Renomear aqui não muda os registros antigos, que continuam com o nome que tinham.</p>
  </div>
  <div class="card"><h2>Processo de produção</h2>
    <div class="row"><div class="field"><label>Nome da etapa 1</label><input id="et1" value="${esc(E(1))}"></div><div class="field"><label>Nome da etapa 2</label><input id="et2" value="${esc(E(2))}"></div><div class="field"><label>Nome da etapa 3</label><input id="et3" value="${esc(E(3))}"></div></div>
    <div class="field"><label>Categoria da matéria-prima principal</label><select id="catPrincipal">${opts(LISTA('catInsumo'), CATP())}</select></div>
    <label>Checklist do lote (um passo por linha)</label>${ta('lCheck', s.checklist || [])}
    <p class="hint">As etapas são onde há perda de peso (ex.: corte, processo, secagem, acabamento). A categoria principal é usada no cálculo do custo real do kg pronto e nas cotações.</p>
  </div>
  <div class="card"><h2>Backup automático</h2>
    <label class="inline" style="color:var(--cream)"><input type="checkbox" id="backupAuto" ${s.backupAuto ? 'checked' : ''} style="width:auto"> Fazer backup toda semana (ao abrir o app)</label>
    <div class="inline" style="margin:10px 0"><input id="backupPasta" value="${esc(s.backupPasta || '')}" placeholder="Escolha uma pasta (ex.: Google Drive)" disabled><button class="ghost sm" id="bkPasta">Escolher pasta</button></div>
    <div class="inline"><button class="ghost sm" id="bkAgora">Fazer backup agora</button><span class="hint">Último: ${s.backupUltimo ? dateBR(s.backupUltimo) : 'nunca'}. Guarda os 10 mais recentes.</span></div>
  </div>
  <div class="card" style="grid-column:span 2"><h2>Usar no celular (mesma rede Wi-Fi)</h2>
    <p class="hint">Liga um acesso pelo Wi-Fi: o celular abre uma página para lançar vendas (caixa rápido) e lotes, que caem direto aqui. O computador precisa estar ligado com o Tex Manager aberto, e os dois na mesma rede (pode ser o roteador do celular). Na primeira vez o Windows pergunta se libera o acesso: marque "Redes privadas" e clique em Permitir.</p>
    <div class="inline" style="margin-top:8px"><button id="celBtn">${celularInfo ? 'Desligar acesso pelo celular' : 'Ligar acesso pelo celular'}</button><span class="hint" id="celStatus">${celularInfo ? 'Ligado' : 'Desligado'}</span></div>
    <div id="celBox" style="margin-top:14px">${celularInfo ? celularBox() : ''}</div>
  </div>
  </div>`;
};
function celularBox() {
  const u = celularInfo.urls[0];
  let qr = '';
  try { const q = qrcode(0, 'M'); q.addData(u); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: false }); } catch (e) { qr = ''; }
  return `<div class="inline" style="align-items:flex-start;gap:20px"><div style="background:#fff;padding:8px;border-radius:8px">${qr}</div>
  <div><p>Aponte a câmera do celular para o QR code, ou digite no navegador do celular:</p>${celularInfo.urls.map((x) => `<p><b style="font-size:16px;user-select:all">${esc(x)}</b></p>`).join('')}
  <p class="hint">O endereço tem uma chave secreta: só quem tem o link consegue lançar. Se trocar de rede, volte aqui e leia o QR de novo.</p></div></div>`;
}
BIND.config = (m) => {
  $('#regime', m).onchange = (e) => { ['mei', 'simples', 'outro'].forEach((r) => $('#b' + r[0].toUpperCase() + r.slice(1), m).classList.toggle('hidden', r !== e.target.value)); };
  const bindPag = () => $$('.pag-row', m).forEach((r) => { $('.pgDel', r).onclick = () => r.remove(); });
  $('#pagAdd', m).onclick = () => { $('#pagLinhas', m).insertAdjacentHTML('beforeend', `<div class="row pag-row" style="align-items:center;margin-bottom:8px" data-id="pg_${uid()}"><div><input class="pgNome" placeholder="Nome"></div><div style="flex:0 0 110px"><input class="pgTaxa" value="0"></div><div style="flex:0 0 32px"><button class="danger sm pgDel">×</button></div></div>`); bindPag(); };
  bindPag();
  $('#logoTrocar', m).onclick = () => $('#logoFile', m).click();
  $('#logoFile', m).onchange = (e) => { const f = e.target.files[0]; if (f) carregarLogo(f).then((url) => { S().logo = url; persist(); aplicarMarca(); render(); toast('Logo atualizada'); }).catch(() => toast('Não consegui ler essa imagem.')); };
  const lp = $('#logoPadrao', m); if (lp) lp.onclick = () => { S().logo = ''; persist(); aplicarMarca(); render(); };
  $('#bkPasta', m).onclick = async () => { const d = await window.tex.pickFolder(); if (d) { $('#backupPasta', m).value = d; S().backupPasta = d; persist(); } };
  $('#bkAgora', m).onclick = () => { if (!S().backupPasta) { toast('Escolha a pasta primeiro.'); return; } checarBackupAuto(true).then(() => render()); };
  $('#celBtn', m).onclick = async () => {
    try {
      if (celularInfo) { await window.tex.celularStop(); celularInfo = null; S().celularAtivo = false; }
      else { if (!S().celularToken) S().celularToken = uid() + uid(); celularInfo = await window.tex.celularStart({ token: S().celularToken }); S().celularAtivo = true; }
      persist(); render();
    } catch (e) { toast('Não foi possível: ' + e.message); }
  };
  $('#salvarCfg', m).onclick = () => {
    const s = S();
    s.regime = $('#regime', m).value;
    ['meiDas', 'meiLimite', 'simplesAliquota', 'outroPct', 'margemAlvo', 'valorHora', 'metaKgSemana', 'metaFatSemana', 'fidelidadeKg'].forEach((k) => (s[k] = num($('#' + k, m).value)));
    s.negocio = $('#negocio', m).value.trim() || ED().negocio;
    s.regiao = $('#regiao', m).value.trim();
    s.slogan = $('#slogan', m).value.trim();
    s.diaVenda = +$('#diaVenda', m).value;
    s.fidelidadePremio = $('#fidelidadePremio', m).value.trim();
    s.backupAuto = $('#backupAuto', m).checked;
    const linhas = (id) => $(id, m).value.split('\n').map((x) => x.trim()).filter(Boolean);
    s.etapas = ['#et1', '#et2', '#et3'].map((id, i) => $(id, m).value.trim() || DEF_ETAPAS[i]);
    s.catPrincipal = $('#catPrincipal', m).value; s.checklist = linhas('#lCheck');
    s.listas.catInsumo = linhas('#lCatIns'); s.listas.catDespesa = linhas('#lCatDesp'); s.listas.canais = linhas('#lCanais');
    const pags = $$('.pag-row', m).map((r) => ({ id: r.dataset.id, nome: $('.pgNome', r).value.trim(), taxa: num($('.pgTaxa', r).value) })).filter((x) => x.nome);
    if (!pags.length) { toast('Deixe ao menos uma forma de pagamento.'); return; }
    s.listas.pagamentos = pags.map(({ id, nome }) => ({ id, nome })); pags.forEach((x) => (s.taxas[x.id] = x.taxa));
    if (!PAG()[s.pagamentoPadrao]) s.pagamentoPadrao = pags[0].id;
    persist(); render(); toast('Configurações salvas');
  };
};

// ---------- BACKUP ----------
PAGES.backup = () => `
  <div class="head"><div><h1>Backup</h1><p class="sub">Seus dados ficam só neste computador. Faça cópias de segurança com frequência.</p></div></div>
  <div class="grid g2">
  <div class="card"><h2>Exportar</h2><p class="hint">Salva um arquivo .json com tudo: insumos, produtos, vendas, compras, despesas e configurações. Guarde no Google Drive ou pendrive.</p><button id="exp">Exportar backup</button></div>
  <div class="card"><h2>Restaurar</h2><p class="hint">Substitui todos os dados atuais pelos do arquivo de backup.</p><button class="ghost" id="imp">Importar backup…</button></div>
  <div class="card"><h2>Onde os dados ficam</h2><p class="hint" id="caminho">…</p><button class="ghost" id="pasta">Abrir pasta</button></div>
  <div class="card"><h2>Backup automático</h2><p class="hint">${S().backupAuto && S().backupPasta ? `Ligado: toda semana em ${esc(S().backupPasta)}. Último: ${S().backupUltimo ? dateBR(S().backupUltimo) : 'nunca'}.` : 'Desligado. Ligue em Configurações escolhendo uma pasta (ex.: Google Drive).'}</p><button class="ghost" id="bkCfg">Configurar</button></div>
  <div class="card"><h2>Recomeçar</h2><p class="hint">Apaga vendas, compras e despesas e volta aos produtos e insumos de exemplo. Exporte um backup antes.</p><div class="inline"><button class="danger" id="reset">Voltar ao exemplo</button><button class="danger" id="zero">Começar do zero</button></div><p class="hint" style="margin-top:8px">"Começar do zero" apaga também os produtos, insumos e cotações de exemplo e mantém só suas configurações e logo.</p></div>
  </div>`;
BIND.backup = (m) => {
  window.tex.dataPath().then((p) => ($('#caminho', m).textContent = p));
  $('#pasta', m).onclick = () => window.tex.openFolder();
  $('#bkCfg', m).onclick = () => go('config');
  $('#exp', m).onclick = async () => { const f = await window.tex.saveFile({ defaultName: `tex-manager-backup-${today()}.json`, content: JSON.stringify(DB, null, 2), filters: [{ name: 'Backup Tex Manager', extensions: ['json'] }] }); if (f) toast('Backup salvo'); };
  $('#imp', m).onclick = async () => {
    const txt = await window.tex.openFile({ filters: [{ name: 'Backup Tex Manager', extensions: ['json'] }] }); if (!txt) return;
    try { const d = JSON.parse(txt); if (!d.settings || !Array.isArray(d.insumos)) throw new Error('arquivo inválido'); DB = normalizar(d); persist(); go('painel'); toast('Backup restaurado'); }
    catch (e) { toast('Não foi possível importar: ' + e.message); }
  };
  $('#reset', m).onclick = () => confirmar('Apagar todos os dados e recomeçar?', () => { DB = seed(); persist(); go('painel'); });
  $('#zero', m).onclick = () => confirmar('Apagar TUDO (inclusive produtos e insumos) e começar do zero? Suas configurações e logo continuam.', () => {
    const st = DB.settings; DB = seed(); DB.settings = st;
    ['insumos', 'produtos', 'cotacoes', 'compras', 'vendas', 'despesas', 'fixas', 'lotes', 'encomendas', 'clientes'].forEach((k) => (DB[k] = []));
    persist(); go('painel');
  });
};

function normalizar(d) {
  const base = seed();
  d.settings = { ...base.settings, ...d.settings, listas: d.settings?.listas, taxas: { ...base.settings.taxas, ...(d.settings?.taxas || {}) } };
  ['insumos', 'produtos', 'compras', 'vendas', 'despesas', 'fixas'].forEach((k) => (d[k] = Array.isArray(d[k]) ? d[k] : []));
  if (!Array.isArray(d.cotacoes)) d.cotacoes = cotacoesReferencia(d.insumos);
  if (!Array.isArray(d.lotes)) d.lotes = [];
  ['encomendas', 'clientes'].forEach((k) => (d[k] = Array.isArray(d[k]) ? d[k] : []));
  if (!Array.isArray(d.padroes)) d.padroes = JSON.parse(JSON.stringify(PADROES_DEF));
  d.settings.listas = { ...JSON.parse(JSON.stringify(DEF_LISTAS)), ...(d.settings.listas || {}) };
  d.produtos.forEach((p) => { if (p.unidadeVenda === 'kg' && p.perdaProcesso == null) aplicarPadrao(p); });
  d.settings.regiao = d.settings.regiao ?? ED().regiao;
  if (d.settings.slogan == null) d.settings.slogan = ED().slogan;
  if (d.settings.logo == null) d.settings.logo = '';
  return d;
}

// ---------- marca (logo, nome, frase) ----------
const logoAtual = () => (DB && S().logo) || ED().logo;
function aplicarMarca() {
  const img = document.getElementById('brandLogo'); if (img) { img.src = logoAtual(); img.alt = S().negocio; }
  const f = document.getElementById('sideFoot'); if (f) f.textContent = S().slogan || '';
  document.title = 'Tex Manager · ' + S().negocio;
}
function carregarLogo(file) {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onerror = erro;
    r.onload = () => { const im = new Image(); im.onerror = erro; im.onload = () => {
      const max = 480, k = Math.min(1, max / Math.max(im.width, im.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      ok(cv.toDataURL('image/png'));
    }; im.src = r.result; };
    r.readAsDataURL(file);
  });
}
async function logoParaRelatorio() {
  const src = logoAtual(); if (src.startsWith('data:')) return src;
  try { const b = await (await fetch(src)).blob(); return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); } catch (e) { return ''; }
}

// ---------- início ----------
(async () => {
  const d = await window.tex.load();
  DB = d ? normalizar(d) : seed();
  if (!d) persist();
  aplicarMarca();
  go('painel');
  setTimeout(() => checarBackupAuto(false), 3000);
  if (S().celularAtivo && S().celularToken) window.tex.celularStart({ token: S().celularToken }).then((r) => { celularInfo = r; }).catch(() => {});
  if (window.tex.onRemote) window.tex.onRemote(() => render());
})();
