import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { accountStatus, emptyState, newCustomer } from "../apps/api/src/domain";
import {
  parseWorkbook,
  applyImport,
  planBalanceImport,
  balanceImportWarnings,
  undoLastImport,
  importHistory,
  clientImportTemplate,
} from "../apps/api/src/imports";
const now = "2026-11-12T15:00:00.000Z";
async function file(rows: unknown[][]) {
  const w = new ExcelJS.Workbook();
  w.addWorksheet("Datos").addRows(rows);
  return Buffer.from(await w.xlsx.writeBuffer()).toString("base64");
}
const headers = [
  "Cliente",
  "Saldo",
  "15 dias",
  "30 dias",
  "60 dias",
  "90 dias",
  "+90 dias",
];
test("plantilla Excel de clientas no importa la hoja de ejemplos", async () => {
  const template = clientImportTemplate();
  assert.deepEqual(template.worksheets.map((sheet) => sheet.name), ["Clientas", "Ejemplo"]);
  template.getWorksheet("Clientas")!.addRow(["Pérez", "Ana", "ana@example.invalid", "0261 15 555 1234", "27/10"]);
  const base64 = Buffer.from(await template.xlsx.writeBuffer()).toString("base64");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(base64, "base64") as any);
  assert.equal(workbook.getWorksheet("Clientas")!.getColumn(4).numFmt, "@");
  assert.equal(workbook.getWorksheet("Clientas")!.getColumn(5).numFmt, "@");
  const rows = await parseWorkbook(base64, "master", emptyState());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "ready");
  assert.equal(rows[0].data.phone, "5492615551234");
});
test("importación reconoce celulares completos y deja números ambiguos para revisar", async () => {
  const b = await file([
    ["Apellido", "Nombre", "Email", "Celular"],
    ["Uno", "Ana", "uno@example.invalid", "261 555 1234"],
    ["Dos", "Ana", "dos@example.invalid", "2635551234"],
    ["Tres", "Ana", "tres@example.invalid", "011 15 5555 1234"],
    ["Cuatro", "Ana", "cuatro@example.invalid", "5551234"],
    ["Cinco", "Ana", "cinco@example.invalid", "1234567890"],
  ]);
  const rows = await parseWorkbook(b, "master", emptyState());
  assert.deepEqual(rows.slice(0, 3).map((row) => row.data.phone), ["5492615551234", "5492635551234", "5491155551234"]);
  assert.deepEqual(rows.map((row) => row.status), ["ready", "ready", "ready", "review", "review"]);
});
test("avisa si un archivo de saldos es anterior o ya se importó", async () => {
  const s = emptyState();
  newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const rows = await parseWorkbook(
    await file([headers, ["Ana Perez", 10, 10, 0, 0, 0, 0]]),
    "balances",
    s,
  );
  applyImport(
    s,
    { id: "a", role: "admin" },
    rows,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
    [],
    "first-file-hash",
  );
  assert.deepEqual(balanceImportWarnings(s, "first-file-hash", "2026-11-11"), {
    duplicate: true,
    older: true,
    previousFileDate: "2026-11-12",
  });
  assert.equal(
    balanceImportWarnings(s, "new-file-hash", "2026-11-12").duplicate,
    false,
  );
  assert.equal(
    balanceImportWarnings(s, "new-file-hash", "2026-11-13").older,
    false,
  );
  assert.throws(
    () =>
      applyImport(
        s,
        { id: "a", role: "admin" },
        rows,
        "balances",
        [{ row: 2 }],
        "2026-02-31",
        false,
        now,
      ),
    /Fecha del archivo inválida/,
  );
});
test("deshacer saldos restaura las cuentas y la identificación previa", async () => {
  const s = emptyState();
  const a = newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const b = newCustomer(
    s,
    { name: "Bea Lopez", email: "bea@example.invalid", hasAccount: true },
    now,
    "active",
  );
  b.account = { bands: [0, 0, 0, 0, 70], updatedAt: now, state: "Vencida" };
  const before = [
    structuredClone(a.account),
    structuredClone(b.account),
    a.ninox,
  ];
  const rows = await parseWorkbook(
    await file([headers, ["Perez Ana", 100, 0, 0, 0, 0, 100]]),
    "balances",
    s,
  );
  const actor = { id: "a", role: "admin" as const };
  applyImport(
    s,
    actor,
    rows,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    true,
    now,
    [],
    "hash",
  );
  assert.equal(accountStatus(a), "Vencida");
  assert.equal(accountStatus(b), "Activa");
  assert.equal(importHistory(s)[0].canUndo, true);
  assert.equal(undoLastImport(s, actor, now).count, 2);
  assert.equal(importHistory(s)[0].undone, true);
  assert.equal(importHistory(s)[0].canUndo, false);
  assert.deepEqual(a.account, before[0]);
  assert.deepEqual(b.account, before[1]);
  assert.equal(a.ninox, before[2]);
  assert.equal(
    s.audit.filter((entry) => entry.action === "account.balance_import_undone")
      .length,
    2,
  );
  assert.equal(balanceImportWarnings(s, "hash", "2026-11-11").duplicate, false);
  assert.throws(() => undoLastImport(s, actor, now), /No hay importación/);
});
test("importación solo habilita y bloquea cuentas con elección explícita y permite deshacer", async () => {
  const s = emptyState();
  const customer = newCustomer(s, { name: "Ana Perez", email: "ana@example.invalid" }, now, "active");
  const rows = await parseWorkbook(await file([headers, ["Perez Ana BLOQUEADA", 100, 0, 0, 0, 0, 100]]), "balances", s);
  const actor = { id: "a", role: "admin" as const };
  assert.throws(() => planBalanceImport(s, actor, rows, [{ row: 2, customerId: customer.id }], "2026-11-12", false, now), /habilitada/);
  const selection = [{ row: 2, customerId: customer.id, enableAccount: true, blockAccount: true }];
  const plan = planBalanceImport(s, actor, rows, selection, "2026-11-12", false, now);
  assert.equal(plan.changes[0].to, "Bloqueada");
  assert.equal(customer.hasAccount, false);
  applyImport(s, actor, rows, "balances", selection, "2026-11-12", false, now);
  assert.equal(customer.hasAccount, true);
  assert.equal(accountStatus(customer), "Bloqueada");
  undoLastImport(s, actor, now);
  assert.equal(customer.hasAccount, false);
  assert.equal(accountStatus(customer), "Sin cuenta corriente");
  rows[0].blocked = false;
  assert.throws(() => planBalanceImport(s, actor, rows, selection, "2026-11-12", false, now), /marcada BLOQUEADA/);
});
test("deshacer rechaza cambios posteriores sin modificar ninguna cuenta", async () => {
  const s = emptyState();
  const a = newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const b = newCustomer(
    s,
    { name: "Bea Lopez", email: "bea@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const rows = await parseWorkbook(
    await file([
      headers,
      ["Ana Perez", 10, 10, 0, 0, 0, 0],
      ["Bea Lopez", 20, 20, 0, 0, 0, 0],
    ]),
    "balances",
    s,
  );
  const actor = { id: "a", role: "admin" as const };
  applyImport(
    s,
    actor,
    rows,
    "balances",
    [{ row: 2 }, { row: 3 }],
    "2026-11-12",
    false,
    now,
  );
  b.account.state = "Bloqueada";
  const before = structuredClone(s);
  assert.throws(() => undoLastImport(s, actor, now), /cambió después/);
  assert.deepEqual(s, before);
  assert.equal(a.account.bands[0], 10);
});
test("deshacer siempre apunta a la última importación, incluso si es de clientas", async () => {
  const s = emptyState();
  newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const actor = { id: "a", role: "admin" as const };
  const balances = await parseWorkbook(
    await file([headers, ["Ana Perez", 10, 10, 0, 0, 0, 0]]),
    "balances",
    s,
  );
  applyImport(
    s,
    actor,
    balances,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  const master = await parseWorkbook(
    await file([
      ["Apellido", "Nombre", "Email"],
      ["Lopez", "Bea", "bea@example.invalid"],
    ]),
    "master",
    s,
  );
  applyImport(
    s,
    actor,
    master,
    "master",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  assert.equal(undoLastImport(s, actor, now).kind, "master");
  assert.equal(s.customers.length, 1);
  assert.equal(s.customers[0].account.bands[0], 10);
});
test("importación distingue 90 días de +90 y cruza nombre sin orden", async () => {
  const s = emptyState();
  const c = newCustomer(
    s,
    {
      name: "Laura Gómez",
      dni: "30412887",
      phone: "2615550142",
      email: "laura@example.invalid",
      hasAccount: true,
    },
    now,
    "active",
  );
  const b = await file([
    headers,
    ["GOMEZ LAURA", 100, 0, 0, 0, 30, 70],
    ["TOTALES", 100, 0, 0, 0, 30, 70],
  ]);
  const r = await parseWorkbook(b, "balances", s);
  assert.equal(r.length, 1);
  assert.equal(r[0].customerId, c.id);
  assert.deepEqual(r[0].data.bands, [0, 0, 0, 30, 70]);
  assert.deepEqual(c.account.bands, [0, 0, 0, 0, 0]);
  applyImport(
    s,
    { id: "a", role: "admin" },
    r,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  assert.deepEqual(c.account.bands, [0, 0, 0, 30, 70]);
});
test("TOTALES incorrectos rechazan importación", async () => {
  const b = await file([
    headers,
    ["Laura", 100, 0, 0, 0, 0, 100],
    ["TOTALES", 200, 0, 0, 0, 0, 100],
  ]);
  await assert.rejects(parseWorkbook(b, "balances", emptyState()));
});
test("maestro detecta duplicados normalizados y email inválido", async () => {
  const b = await file([
    ["Apellido", "Nombre", "Email"],
    ["Pérez", "Ana", "ana@example.com"],
    ["Pérez", "Ana", "ana@example"],
    ["Sin email", "Ana", ""],
  ]);
  const r = await parseWorkbook(b, "master", emptyState());
  assert.equal(r[0].status, "ready");
  assert.match(r[1].error!, /repetidos/);
  assert.match(r[1].error!, /Email/);
  assert.match(r[2].error!, /Email/);
});
test("importación de cumpleaños acepta fechas de Excel o texto con año", async () => {
  const b = await file([
    ["Apellido", "Nombre", "Email", "Cumpleaños"],
    ["Pérez", "Ana", "ana@example.invalid", new Date("2026-10-27T00:00:00Z")],
    ["Gómez", "Bea", "bea@example.invalid", "2/4/2026"],
    ["Ruiz", "Clara", "clara@example.invalid", "31/02/2026"],
  ]);
  const rows = await parseWorkbook(b, "master", emptyState());
  assert.equal(rows[0].data.birthday, "27/10");
  assert.equal(rows[1].data.birthday, "02/04");
  assert.equal(rows[0].status, "ready");
  assert.equal(rows[1].status, "ready");
  assert.equal(rows[2].status, "review");
});
test("importe argentino como texto no cambia estado de Club", async () => {
  const s = emptyState();
  const c = newCustomer(
    s,
    {
      name: "Laura Gómez",
      dni: "30412887",
      phone: "2615550142",
      email: "laura@example.invalid",
      hasAccount: true,
    },
    now,
    "active",
  );
  const b = await file([
    headers,
    ["GOMEZ LAURA BLOQUEADA", "1.000", 0, 0, 0, 0, "1.000"],
  ]);
  const r = await parseWorkbook(b, "balances", s);
  assert.equal(r[0].data.total, 1000);
  applyImport(
    s,
    { id: "a", role: "admin" },
    r,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  assert.equal(c.status, "active");
  const r2 = await parseWorkbook(
    await file([headers, ["Laura Gómez", 0, 0, 0, 0, 0, 0]]),
    "balances",
    s,
  );
  applyImport(
    s,
    { id: "a", role: "admin" },
    r2,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  assert.equal(c.status, "active");
});
test("no acepta dos filas asignadas a la misma clienta", async () => {
  const s = emptyState();
  const c = newCustomer(
    s,
    {
      name: "Laura Gómez",
      dni: "30412887",
      phone: "2615550142",
      email: "laura@example.invalid",
      hasAccount: true,
    },
    now,
    "active",
  );
  const rows = await parseWorkbook(
    await file([
      headers,
      ["Laura Gómez", 1, 1, 0, 0, 0, 0],
      ["Gómez Laura", 2, 2, 0, 0, 0, 0],
    ]),
    "balances",
    s,
  );
  assert.throws(() =>
    applyImport(
      s,
      { id: "a", role: "admin" },
      rows,
      "balances",
      [
        { row: 2, customerId: c.id },
        { row: 3, customerId: c.id },
      ],
      "2026-11-12",
      false,
      now,
    ),
  );
});
test("importación cambia estados por umbral y no modifica cuentas bloqueadas", async () => {
  const s = emptyState();
  s.config.accountOverdueMinimum = 100;
  const a = newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const b = newCustomer(
    s,
    { name: "Bea Lopez", email: "bea@example.invalid", hasAccount: true },
    now,
    "active",
  );
  b.account.state = "Bloqueada";
  const rows = await parseWorkbook(
    await file([
      headers,
      ["Ana Perez", 101, 0, 0, 0, 0, 101],
      ["Bea Lopez", 200, 0, 0, 0, 0, 200],
    ]),
    "balances",
    s,
  );
  const actor = { id: "a", role: "admin" as const };
  const result = applyImport(
    s,
    actor,
    rows,
    "balances",
    [{ row: 2 }, { row: 3 }],
    "2026-11-12",
    false,
    now,
  );
  assert.equal(accountStatus(a), "Vencida");
  assert.equal(accountStatus(b), "Bloqueada");
  assert.deepEqual(b.account.bands, [0, 0, 0, 0, 0]);
  assert.deepEqual(
    result.changes.map((x) => x.name),
    ["Ana Perez"],
  );
  const next = await parseWorkbook(
    await file([headers, ["Ana Perez", 100, 0, 0, 0, 0, 100]]),
    "balances",
    s,
  );
  applyImport(
    s,
    actor,
    next,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    false,
    now,
  );
  assert.equal(accountStatus(a), "Activa");
  assert.equal(
    s.audit.filter((x) => x.action === "account.state_imported").length,
    2,
  );
});
test("resumen de saldos no modifica datos y exige confirmación por cambios masivos", async () => {
  const s = emptyState();
  const a = newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const b = newCustomer(
    s,
    { name: "Bea Lopez", email: "bea@example.invalid", hasAccount: true },
    now,
    "active",
  );
  b.account.state = "Vencida";
  b.account.bands[4] = 50;
  const rows = await parseWorkbook(
    await file([headers, ["Ana Perez", 100, 0, 0, 0, 0, 100]]),
    "balances",
    s,
  );
  const actor = { id: "a", role: "admin" as const };
  const before = structuredClone(s);
  const plan = planBalanceImport(
    s,
    actor,
    rows,
    [{ row: 2 }],
    "2026-11-12",
    true,
    now,
  );
  assert.deepEqual(s, before);
  assert.deepEqual(
    plan.changes.map((c) => [c.name, c.from, c.to]),
    [
      ["Ana Perez", "Activa", "Vencida"],
      ["Bea Lopez", "Vencida", "Activa"],
    ],
  );
  assert.equal(plan.requiresExtraConfirmation, true);
  s.config.accountChangeConfirmPercent = 100;
  assert.equal(
    planBalanceImport(s, actor, rows, [{ row: 2 }], "2026-11-12", true, now)
      .requiresExtraConfirmation,
    false,
  );
  applyImport(
    s,
    actor,
    rows,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    true,
    now,
  );
  const history = s.audit.filter(
    (entry) => entry.action === "account.balance_imported",
  );
  assert.equal(history.length, 2);
  assert.deepEqual(
    (
      history.find((entry) => entry.target === b.id)?.detail as {
        previous: { bands: number[] };
      }
    ).previous.bands,
    [0, 0, 0, 0, 50],
  );
  assert.equal(accountStatus(a), "Vencida");
});
test("poner saldos en cero protege filas omitidas que figuran en el archivo", async () => {
  const s = emptyState();
  const a = newCustomer(
    s,
    { name: "Ana Perez", email: "ana@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const b = newCustomer(
    s,
    { name: "Bea Lopez", email: "bea@example.invalid", hasAccount: true },
    now,
    "active",
  );
  const c = newCustomer(
    s,
    { name: "Caro Lara", email: "caro@example.invalid", hasAccount: true },
    now,
    "active",
  );
  b.account.state = "Vencida";
  b.account.bands[4] = 50;
  c.account.state = "Vencida";
  c.account.bands[4] = 100;
  const rows = await parseWorkbook(
    await file([
      headers,
      ["Ana Perez", 10, 10, 0, 0, 0, 0],
      ["Bea Lopez", 50, 0, 0, 0, 0, 50],
      ["Persona desconocida", 30, 30, 0, 0, 0, 0],
    ]),
    "balances",
    s,
  );
  const actor = { id: "a", role: "admin" as const };
  assert.throws(
    () =>
      planBalanceImport(s, actor, rows, [{ row: 2 }], "2026-11-12", true, now),
    /sin coincidencia/i,
  );
  const plan = planBalanceImport(
    s,
    actor,
    rows,
    [{ row: 2 }],
    "2026-11-12",
    true,
    now,
    [4],
  );
  assert.deepEqual(
    plan.changes.map((item) => item.name),
    ["Caro Lara"],
  );
  applyImport(
    s,
    actor,
    rows,
    "balances",
    [{ row: 2 }],
    "2026-11-12",
    true,
    now,
    [4],
  );
  assert.equal(accountStatus(b), "Vencida");
  assert.equal(b.account.bands[4], 50);
  assert.equal(accountStatus(c), "Activa");
  assert.equal(a.account.bands[0], 10);
});
