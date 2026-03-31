// /api/sheets-sync.js — versão FINAL estável

export const config = { maxDuration: 30 };

const SHEET_ID = '1AFY4M75vhZpvN6oEs-t1XyOHDxqJcyqlJGybpP_SaeU';

// ═══════════════════════════════════
// CSV PARSER
// ═══════════════════════════════════
function parseCSV(text) {
  return text.split('\n').map(row => row.split(','));
}

// ═══════════════════════════════════
// FETCH
// ═══════════════════════════════════
async function fetchSheet(name) {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}&_t=${Date.now()}`;
  const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) return null;
  return parseCSV(await res.text());
}

// ═══════════════════════════════════
// HELPERS
// ═══════════════════════════════════
function toDate(v) {
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

function num(v) {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/[^\d.-]/g, ''));
  return isNaN(n) ? 0 : n;
}

function isSameMonth(date) {
  const now = new Date();
  return date &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
}

// ═══════════════════════════════════
// DETECTA COLUNA DE DATA
// ═══════════════════════════════════
function findDateColumn(rows) {
  for (let col = 0; col < 10; col++) {
    let valid = 0;

    for (let i = 0; i < rows.length; i++) {
      if (toDate(rows[i][col])) valid++;
    }

    if (valid > 5) return col;
  }
  return -1;
}

// ═══════════════════════════════════
// HANDLER
// ═══════════════════════════════════
export default async function handler(req, res) {

  try {
    const result = {
      vendas: {},
      leads: {},
      capacity: {},
      debug: {}
    };

    // ═══════════════════════════════
    // VENDAS
    // ═══════════════════════════════
    const vendasRows = await fetchSheet('Acompanhamento de Vendas');

    const dateCol = findDateColumn(vendasRows);
    result.debug.dateColVendas = dateCol;

    let colAum = -1;
    let colCli = -1;

    // detectar colunas por comportamento
    for (let col = 0; col < 20; col++) {
      let sum = 0;

      for (let i = 0; i < vendasRows.length; i++) {
        sum += num(vendasRows[i][col]);
      }

      if (sum > 1000000 && colAum === -1) colAum = col;
      if (sum > 0 && sum < 500 && colCli === -1) colCli = col;
    }

    result.debug.colAum = colAum;
    result.debug.colCli = colCli;

    for (let row of vendasRows) {
      const date = toDate(row[dateCol]);
      if (!isSameMonth(date)) continue;

      const day = date.getDate();

      result.vendas[day] = {
        aum: num(row[colAum]),
        clientes: num(row[colCli])
      };
    }

    // ═══════════════════════════════
    // LEADS
    // ═══════════════════════════════
    const leadsRows = await fetchSheet('Visão de Leads');

    const leadsDateCol = findDateColumn(leadsRows);
    result.debug.dateColLeads = leadsDateCol;

    let colApl, colSes, colLM, colMgm;

    for (let col = 0; col < 20; col++) {
      let sum = 0;

      for (let i = 0; i < leadsRows.length; i++) {
        sum += num(leadsRows[i][col]);
      }

      if (!colApl && sum > 50 && sum < 500) colApl = col;
      else if (!colSes && sum > 200 && sum < 2000) colSes = col;
      else if (!colLM && sum > 10 && sum < 300) colLM = col;
      else if (!colMgm && sum > 0 && sum < 100) colMgm = col;
    }

    result.debug.leadsCols = { colApl, colSes, colLM, colMgm };

    for (let row of leadsRows) {
      const date = toDate(row[leadsDateCol]);
      if (!isSameMonth(date)) continue;

      const day = date.getDate();

      result.leads[day] = {
        aplicacao: num(row[colApl]),
        sessao: num(row[colSes]),
        leadmagnet: num(row[colLM]),
        mgm: num(row[colMgm])
      };
    }

    return res.status(200).json({
      success: true,
      ...result
    });

  } catch (err) {
    return res.status(500).json({
      error: err.message
    });
  }
}