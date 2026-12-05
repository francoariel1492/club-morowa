import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  newCustomer,
  purchase,
  gift,
  accountStatus,
  execute,
} from "../apps/api/src/domain";
import { reportRows } from "../apps/api/src/reports";
const now = "2026-11-15T15:00:00.000Z";
test("recompra cuenta nuevas que vuelven dentro de 60 días y distingue las que siguen en seguimiento", () => {
  const s = emptyState();
  const admin = { id: "a", role: "admin" } as const;
  const dates = [
    ["2026-09-01T15:00:00.000Z", "2026-10-31T15:00:00.000Z"],
    ["2026-09-02T15:00:00.000Z", "2026-11-02T15:00:00.000Z"],
    ["2026-09-30T15:00:00.000Z"],
    ["2026-08-01T15:00:00.000Z", "2026-09-10T15:00:00.000Z"],
  ];
  dates.forEach((list, i) => {
    const c = newCustomer(s, { name: `Clienta ${i}`, email: `${i}@example.invalid` }, list[0], "active");
    list.forEach((at, j) => purchase(s, admin, { customerId: c.id, pdv: "0001", number: String(i * 2 + j + 1), amount: 10000 }, at));
  });
  const row = reportRows(s, "retention", "2026-09-01T00:00:00.000Z", "2026-09-30T23:59:59.999Z", now)[0];
  assert.equal(row["Nuevas con primera compra en el período"], 3);
  assert.equal(row["Nuevas que volvieron en 60 días"], 1);
  assert.equal(row["Nuevas aún en seguimiento"], 1);
  assert.equal(row["Nuevas con 60 días cumplidos"], 2);
  assert.equal(row["Recompra en 60 días (cohorte completa) %"], 50);
});
test("reporte de campañas cuenta solo compras con multiplicador registrado y advierte detalle faltante", () => {
  const s = emptyState();
  const admin = { id: "a", role: "admin" } as const;
  const c = newCustomer(s, { name: "Ana", email: "ana@example.invalid" }, now, "active");
  purchase(s, admin, { customerId: c.id, pdv: "0001", number: "1", amount: 10000 }, now);
  execute(s, admin, "campaign.save", {
    name: "Doble", body: "Promoción", type: "multiplier", multiplier: 2,
    segment: "all", from: "2026-11-01T00:00:00Z", to: "2026-11-30T23:59:59Z",
  }, now);
  purchase(s, admin, { customerId: c.id, pdv: "0001", number: "2", amount: 10000 }, now);
  execute(s, admin, "campaign.finish", { id: s.campaigns[0].id }, now);
  const row = reportRows(s, "campaigns", "2026-11-01T00:00:00Z", "2026-11-30T23:59:59Z", now)[0];
  assert.equal(row.Estado, "Finalizada");
  assert.equal(row.Destinatarias, "No aplica");
  assert.equal(row["Compras con multiplicador registradas"], 1);
  assert.equal(row["Puntos extra registrados"], 10);
  assert.equal(row["Importe vendido con multiplicador registrado"], 10000);
  assert.equal(row["Compras en vigencia sin detalle de campaña"], 1);
});
test("período argentino incluye compras de la madrugada UTC del día siguiente", () => {
  const s = emptyState(),
    c = newCustomer(
      s,
      { name: "Ana", email: "ana@example.invalid" },
      now,
      "active",
    );
  purchase(
    s,
    { id: "a", role: "admin" },
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    "2026-11-16T01:00:00.000Z",
  );
  const rows = reportRows(
    s,
    "summary",
    "2026-11-15T00:00:00-03:00",
    "2026-11-15T23:59:59-03:00",
    now,
  );
  assert.equal(rows[0].Valor, 10000);
  assert.throws(() => reportRows(s, "summary", "invalid", now, now));
});
test("vouchers se cuentan por emisión y uso reales", () => {
  const s = emptyState(),
    c = newCustomer(
      s,
      { name: "Ana", email: "ana@example.invalid" },
      now,
      "active",
    );
  gift(s, c, "welcome", now);
  s.vouchers[0].status = "redeemed";
  s.vouchers[0].redeemedAt = "2026-12-01T15:00:00.000Z";
  const r = reportRows(
    s,
    "vouchers",
    "2026-11-01T00:00:00Z",
    "2026-11-30T23:59:59Z",
    now,
  ).find((r: any) => r.Tipo === "welcome")!;
  assert.equal(r.Emitidos, 1);
  assert.equal(r["Usados en el período"], 0);
});
test("inversión separa regalos, puntos y campañas por fecha de emisión, canje y vencimiento", () => {
  const s = emptyState();
  const c = newCustomer(s, { name: "Ana", email: "ana@example.invalid" }, now, "active");
  const redeemed = gift(s, c, "welcome", now);
  redeemed.status = "redeemed";
  redeemed.redeemedAt = "2026-12-01T04:00:00Z";
  const expired = gift(s, c, "birthday", now);
  expired.status = "expired";
  expired.expires = "2026-11-25T12:00:00Z";
  const points = { ...gift(s, c, "welcome", now), kind: "points" as const, status: "redeemed" as const, redeemedAt: now };
  s.vouchers[s.vouchers.length - 1] = points;
  const rows = reportRows(s, "investment", "2026-11-01T03:00:00Z", "2026-12-01T02:59:59Z", now);
  const value = (name: string) => rows.find((row: any) => row.Concepto === name)?.Valor;
  assert.equal(value("Vouchers regalos emitidos"), 2);
  assert.equal(value("Vouchers regalos canjeados"), 0);
  assert.equal(value("Vouchers regalos vencidos sin usar"), 1);
  assert.equal(value("Vouchers por puntos canjeados"), 1);
});
test("bloqueo de club no altera estado de cuenta corriente", () => {
  const s = emptyState(),
    c = newCustomer(
      s,
      { name: "Ana", email: "ana@example.invalid" },
      now,
      "active",
    );
  c.hasAccount = true;
  c.status = "blocked";
  assert.equal(accountStatus(c), "Activa");
  c.account.bands[4] = 100;
  assert.equal(accountStatus(c), "Vencida");
});
test("mejores clientas y uso de vouchers muestran solo las diez con actividad", () => {
  const s = emptyState();
  for (let i = 1; i <= 12; i++) {
    const c = newCustomer(
      s,
      { name: `Clienta ${i}`, email: `${i}@example.invalid` },
      now,
      "active",
    );
    purchase(
      s,
      { id: "a", role: "admin" },
      { customerId: c.id, pdv: "0001", number: String(i), amount: i * 1000 },
      now,
    );
    if (i === 12) {
      gift(s, c, "welcome", now);
      s.vouchers.at(-1)!.status = "redeemed";
      s.vouchers.at(-1)!.redeemedAt = now;
      c.status = "blocked";
    }
  }
  newCustomer(
    s,
    { name: "Sin compra", email: "sin@example.invalid" },
    now,
    "active",
  );
  const best = reportRows(
    s,
    "best",
    "2026-11-01T00:00:00Z",
    "2026-11-30T23:59:59Z",
    now,
  );
  assert.equal(best.length, 10);
  assert.equal(best[0].Nombre, "Clienta 12");
  assert.equal(best[0]["Vouchers canjeados"], 1);
  const vouchers = reportRows(
    s,
    "voucherusers",
    "2026-11-01T00:00:00Z",
    "2026-11-30T23:59:59Z",
    now,
  );
  assert.equal(vouchers.length, 1);
  assert.equal(vouchers[0].Nombre, "Clienta 12");
});
test("inversión y vista anual calculan descuentos reales y evitan estimar valores faltantes", () => {
  const s = emptyState();
  const c = newCustomer(
    s,
    { name: "Ana", email: "ana@example.invalid" },
    now,
    "active",
  );
  const voucher = gift(s, c, "welcome", now);
  voucher.amount = 0;
  voucher.percent = 10;
  voucher.min = 0;
  purchase(
    s,
    { id: "a", role: "admin" },
    {
      customerId: c.id,
      pdv: "0001",
      number: "1",
      amount: 9000,
      voucherId: voucher.id,
    },
    now,
  );
  const from = "2026-11-01T03:00:00.000Z";
  const to = "2026-12-01T02:59:59.999Z";
  const metrics = reportRows(s, "investment", from, to, now);
  const value = (name: string) =>
    metrics.find((row: any) => row.Concepto === name)?.Valor;
  assert.equal(value("Costo de vouchers canjeados"), 1000);
  assert.equal(value("Compras pagadas en el Club"), 9000);
  assert.equal(value("Vouchers sobre compras (%)"), 11.11);
  assert.equal(value("Compras con voucher"), 1);
  const annual = reportRows(s, "annual", from, to, now);
  const november = annual.find((row: any) => row.Mes === "2026-11")!;
  assert.equal(november["Compras pagadas"], 9000);
  assert.equal(november["Costo de vouchers"], 1000);
  assert.equal(annual.length, 13);
  const other = newCustomer(
    s,
    { name: "Bea", email: "bea@example.invalid" },
    now,
    "active",
  );
  const unlinked = gift(s, other, "welcome", now);
  unlinked.percent = 20;
  unlinked.amount = 0;
  unlinked.status = "redeemed";
  unlinked.redeemedAt = now;
  const incomplete = reportRows(s, "investment", from, to, now);
  assert.equal(
    incomplete.find(
      (row: any) => row.Concepto === "Costo de vouchers canjeados",
    )?.Valor,
    "Pendiente de compras vinculadas",
  );
  assert.equal(
    incomplete.find((row: any) => row.Concepto === "Vouchers sobre compras (%)")
      ?.Valor,
    "No disponible",
  );
});
test("comparativa mensual calcula diferencias y maneja períodos sin base", () => {
  const s = emptyState();
  const c = newCustomer(
    s,
    { name: "Ana", email: "ana@example.invalid" },
    now,
    "active",
  );
  purchase(
    s,
    { id: "a", role: "admin" },
    { customerId: c.id, pdv: "0001", number: "1", amount: 2000 },
    "2026-10-10T12:00:00Z",
  );
  purchase(
    s,
    { id: "a", role: "admin" },
    { customerId: c.id, pdv: "0001", number: "2", amount: 3000 },
    now,
  );
  const rows = reportRows(
    s,
    "comparison",
    "2026-11-01T03:00:00Z",
    "2026-12-01T02:59:59Z",
    now,
  );
  assert.equal(rows[1]["Diferencia compras $"], 1000);
  assert.equal(rows[1]["Diferencia compras %"], 50);
  assert.equal(rows[2]["Diferencia compras %"], "Sin base");
});
