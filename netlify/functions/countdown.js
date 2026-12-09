"use strict";
const crypto = require("node:crypto");

const NO_STORE = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private, max-age=0",
  "Pragma": "no-cache",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Countdown-Sync-Mode": "pluggy-connect"
};

function reply(statusCode, body) {
  return { statusCode, headers: NO_STORE, body: JSON.stringify(body) };
}
function matchesAccessKey(header, configured) {
  if (typeof configured !== "string" || configured.length < 20) return false;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  if (supplied.length > 512) return false;
  const hash = value => crypto.createHash("sha256").update(value, "utf8").digest();
  return crypto.timingSafeEqual(hash(supplied), hash(configured));
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null;
}
function amount(value) {
  if (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}
async function pluggy(endpoint, options) {
  const response = await fetch("https://api.pluggy.ai" + endpoint, {
    ...options,
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = new Error("Pluggy HTTP " + response.status);
    error.status = response.status;
    if (options && options.method === "PATCH") {
      const data = await response.json().catch(() => ({}));
      error.code = typeof data.codeDescription === "string" ? data.codeDescription :
        (data.error && typeof data.error.code === "string" ? data.error.code : null);
    }
    throw error;
  }
  return response.json();
}
async function getPluggyApiKey(env) {
  const auth = await pluggy("/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId: env.PLUGGY_CLIENT_ID, clientSecret: env.PLUGGY_CLIENT_SECRET })
  });
  if (!auth || !auth.apiKey) throw new Error("Pluggy authentication failed");
  return auth.apiKey;
}
function getItem(itemId, headers) {
  return pluggy("/items/" + encodeURIComponent(itemId), { headers });
}
function investmentSync(item, now = Date.now()) {
  const productUpdated = item.statusDetail?.investments?.isUpdated;
  const lastUpdated = typeof item.lastUpdatedAt === "string" ? Date.parse(item.lastUpdatedAt) : NaN;
  let syncState = "unverified";
  let message = "A Pluggy não confirmou a atualização dos investimentos.";
  if (["OUTDATED", "LOGIN_ERROR", "WAITING_USER_INPUT", "WAITING_USER_ACTION"].includes(item.status) ||
      item.executionStatus === "USER_AUTHORIZATION_PENDING") {
    syncState = "error";
    message = "A conexão precisa de atenção no Meu Pluggy. O saldo exibido pode estar desatualizado.";
  } else if (item.status === "UPDATING") {
    syncState = "pending";
    message = "O banco ainda está sincronizando. O saldo exibido pode estar desatualizado.";
  } else if (item.status === "UPDATED" && (productUpdated === false ||
      (item.executionStatus === "PARTIAL_SUCCESS" && productUpdated !== true))) {
    syncState = "partial";
    message = "A Pluggy não atualizou os investimentos nesta sincronização. O saldo exibido pode estar desatualizado.";
  } else if (item.status === "UPDATED" && (item.executionStatus === "SUCCESS" || productUpdated === true)) {
    const stale = Number.isFinite(lastUpdated) && now - lastUpdated > 48 * 60 * 60 * 1000;
    return {
      syncState: stale ? "stale" : "completed",
      investmentSyncedAt: Number.isFinite(lastUpdated) ? new Date(lastUpdated).toISOString() : null,
      ...(stale ? { message: "A última sincronização confirmada tem mais de 48 horas." } : {})
    };
  }
  return { syncState, investmentSyncedAt: null, message };
}
async function listInvestments(itemId, headers) {
  const investments = [];
  for (let page = 1; page <= 20; page++) {
    const query = new URLSearchParams({ itemId, page: String(page), pageSize: "500" });
    const result = await pluggy("/investments?" + query.toString(), { headers });
    if (!Array.isArray(result.results)) throw new Error("Unexpected investments response");
    investments.push(...result.results);
    if (!result.totalPages || page >= result.totalPages) break;
    if (page === 20) throw new Error("Investment pagination limit exceeded");
  }
  // Use active investment positions only. Pluggy's amount is gross and its
  // balance is net of taxes and fees.
  const active = investments.filter(position =>
    position && position.currencyCode === "BRL" &&
    (position.status == null || position.status === "ACTIVE")
  );
  const valued = active.filter(position => Number.isFinite(position.balance));
  const grossBalance = active.length && active.every(position => Number.isFinite(position.amount))
    ? Math.round(active.reduce((total, position) => total + position.amount, 0) * 100) / 100
    : null;
  const dates = valued.map(position => validDate(typeof position.date === "string" ? position.date.slice(0, 10) : null))
    .filter(Boolean).sort();
  const sum = Math.round(valued.reduce((total, position) => total + position.balance, 0) * 100) / 100;
  return {
    bankState: valued.length || grossBalance !== null ? "ok" : "empty",
    balance: valued.length ? sum : null,
    grossBalance,
    missingBalanceCount: active.length - valued.length,
    oldestValuationDate: dates[0] || null,
    newestValuationDate: dates.at(-1) || null
  };
}
async function getInvestments(env) {
  const headers = { "X-API-KEY": await getPluggyApiKey(env) };
  const [investments, sync] = await Promise.all([
    listInvestments(env.PLUGGY_ITEM_ID, headers),
    getItem(env.PLUGGY_ITEM_ID, headers).then(item => investmentSync(item)).catch(() => ({
      syncState: "unverified", message: "Não foi possível verificar se o saldo está atualizado."
    }))
  ]);
  return { ...investments, ...sync };
}

const saoPauloDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

function transactionDates(query, now = new Date()) {
  const today = saoPauloDate.format(now);
  const to = query.to == null ? today : validDate(query.to);
  if (!to || to > today) return null;
  const end = new Date(to + "T00:00:00Z");
  const from = query.from == null
    ? new Date(end.getTime() - 29 * 86400000).toISOString().slice(0, 10)
    : validDate(query.from);
  if (!from || from > to || end.getTime() - Date.parse(from) >= 90 * 86400000) return null;
  return { from, to };
}

async function listAccountTransactions(accountId, dates, headers) {
  const query = new URLSearchParams({ accountId, dateFrom: dates.from, dateTo: dates.to });
  const transactions = new Map();
  const cursors = new Set();
  while (true) {
    const result = await pluggy("/v2/transactions?" + query, { headers });
    if (!Array.isArray(result.results)) throw new Error("Unexpected transactions response");
    for (const row of result.results) transactions.set(row.id, row);
    if (result.next === null) return [...transactions.values()];
    const cursor = typeof result.next === "string" && new URLSearchParams(result.next).get("after");
    if (!cursor || cursors.has(cursor) || cursors.size >= 19) {
      throw new Error("Invalid or excessive transaction pagination");
    }
    cursors.add(cursor);
    query.set("after", cursor);
  }
}

async function getTransactions(env, dates) {
  const headers = { "X-API-KEY": await getPluggyApiKey(env) };
  const itemIds = new Set([env.PLUGGY_ITEM_ID, ...(env.PLUGGY_TRANSACTION_ITEM_IDS || "").split(",")]
    .map(id => id.trim()).filter(Boolean));
  const connections = await Promise.all([...itemIds].map(async itemId => {
    const [item, accounts] = await Promise.all([
      getItem(itemId, headers),
      pluggy("/accounts?" + new URLSearchParams({ itemId }), { headers })
    ]);
    if (!Array.isArray(accounts.results) || accounts.totalPages > 1) throw new Error("Unexpected accounts response");
    return {
      institution: item.connector?.name || null,
      status: item.status || null,
      executionStatus: item.executionStatus || null,
      lastUpdatedAt: item.lastUpdatedAt || null,
      accounts: await Promise.all(accounts.results.map(async account => ({
        name: account.name || account.type,
        type: account.type,
        subtype: account.subtype,
        currency: account.currencyCode,
        transactions: (await listAccountTransactions(account.id, dates, headers)).map(row => ({
          date: row.date,
          description: row.description,
          merchant: row.merchant?.name || null,
          amount: row.amount,
          currency: row.currencyCode,
          amountInAccountCurrency: row.amountInAccountCurrency ?? null,
          category: row.category || null,
          type: row.type,
          status: row.status || null,
          paymentMethod: row.paymentData?.paymentMethod || null,
          installment: row.creditCardMetadata?.installmentNumber ?? null,
          installments: row.creditCardMetadata?.totalInstallments ?? null,
          purchaseDate: row.creditCardMetadata?.purchaseDate ?? null
        }))
      })))
    };
  }));
  return { ...dates, connections };
}

exports.handler = async function handler(event) {
  if (!["GET", "POST"].includes(event.httpMethod)) return reply(405, { message: "Método não permitido." });
  const env = process.env;
  const authorization = event.headers && (event.headers.authorization || event.headers.Authorization);
  if (!matchesAccessKey(authorization, env.COUNTDOWN_VIEW_KEY)) {
    return reply(401, { message: "Acesso não autorizado." });
  }
  const missing = [];
  const surgeryDate = validDate(env.RHINO_DATE);
  const goal = amount(env.RHINO_GOAL_BRL);
  const credit = amount(env.RHINO_CREDIT_BRL);
  const creditInterestRate = 0.15;
  const netCredit = credit === null ? 0 : Math.round(credit / (1 + creditInterestRate));
  if (!surgeryDate) missing.push("RHINO_DATE");
  if (goal === null) missing.push("RHINO_GOAL_BRL");
  for (const key of ["PLUGGY_CLIENT_ID", "PLUGGY_CLIENT_SECRET", "PLUGGY_ITEM_ID"]) {
    if (!env[key]) missing.push(key);
  }
  const result = { surgeryDate, goal, credit, netCredit, balance: null, bankState: "needs_setup", missing };
  const pluggyMissing = missing.some(key => key.startsWith("PLUGGY_"));
  if (event.queryStringParameters?.transactions === "1") {
    if (event.httpMethod !== "GET") return reply(405, { message: "Método não permitido." });
    if (pluggyMissing) return reply(503, { message: "Integração Pluggy não configurada." });
    const dates = transactionDates(event.queryStringParameters);
    if (!dates) return reply(400, { message: "Informe datas válidas (AAAA-MM-DD), em um período de até 90 dias." });
    try {
      return reply(200, await getTransactions(env, dates));
    } catch (error) {
      console.warn("Pluggy transactions request failed", { status: error.status || null });
      if (error.status === 429) return reply(429, { message: "A Pluggy está limitando solicitações. Tente novamente em instantes." });
      if (error.status === 401 || error.status === 403) {
        return reply(502, { message: "A Pluggy recusou o acesso a contas ou transações." });
      }
      return reply(502, { message: "Não foi possível consultar as transações do Pluggy." });
    }
  }
  if (event.httpMethod === "POST") {
    if (pluggyMissing) return reply(503, { message: "Integração Pluggy não configurada." });
    // Manual updates use Pluggy Connect. A direct PATCH /items/{id} can be
    // rejected with HTTP 400 (required bank parameters/MFA or plan limits).
    // A scoped Connect token lets the official widget update this same Item
    // without duplicating the bank connection.
    try {
      const apiKey = await getPluggyApiKey(env);
      const token = await pluggy("/connect_token", {
        method: "POST",
        headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: env.PLUGGY_ITEM_ID })
      });
      if (!token || typeof token.accessToken !== "string" || !token.accessToken) {
        throw new Error("Missing Connect accessToken");
      }
      return reply(200, {
        refreshState: "connect_required",
        connectToken: token.accessToken,
        itemId: env.PLUGGY_ITEM_ID
      });
    } catch (error) {
      console.warn("Pluggy Connect token request failed", { status: error.status || null, code: error.code || null });
      if (error.status === 401 || error.status === 403) {
        return reply(502, { message: "A Pluggy recusou a autenticação da integração." });
      }
      if (error.status === 404) {
        return reply(404, { message: "Conexão bancária não encontrada. Verifique o Item configurado." });
      }
      if (error.status === 429) {
        return reply(429, { message: "A Pluggy está limitando solicitações. Tente novamente em instantes." });
      }
      return reply(502, { message: "Não foi possível abrir a atualização do Pluggy. Tente novamente." });
    }
  }
  if (event.queryStringParameters && event.queryStringParameters.syncStatus === "1") {
    if (pluggyMissing) return reply(503, { message: "Integração Pluggy não configurada." });
    try {
      const apiKey = await getPluggyApiKey(env);
      const item = await getItem(env.PLUGGY_ITEM_ID, { "X-API-KEY": apiKey });
      return reply(200, investmentSync(item));
    } catch (_) {
      return reply(502, { message: "Não foi possível verificar a sincronização no Pluggy." });
    }
  }
  if (pluggyMissing) return reply(200, result);
  try {
    return reply(200, { ...result, ...(await getInvestments(env)) });
  } catch (_) {
    return reply(200, { ...result, bankState: "error",
      message: "Falha ao consultar investimentos. Confira o acesso do Meu Pluggy e a permissão de investimentos." });
  }
};

exports._test = { matchesAccessKey, validDate, amount, getInvestments };
