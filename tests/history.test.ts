import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Actor,
  audit,
  days,
  emptyState,
  execute,
  newCustomer,
  publicView,
} from "../apps/api/src/domain";
import { historyRows } from "../apps/api/src/history";

const now = "2026-11-03T15:00:00.000Z";
const admin: Actor = { id: "admin", role: "admin" };
const seller: Actor = { id: "seller", role: "seller" };
function setup() {
  const s = emptyState();
  s.users.push({
    id: "admin",
    login: "admin@example.invalid",
    name: "Administradora",
    role: "admin",
    passwordHash: "",
    mustChange: false,
    createdAt: now,
    failures: 0,
  });
  const c = newCustomer(
    s,
    { name: "Ana Ejemplo", email: "ana@example.invalid" },
    days(now, -10),
    "active",
  );
  const other = newCustomer(
    s,
    { name: "Bea Ejemplo", email: "bea@example.invalid" },
    now,
    "active",
  );
  return { s, c, other };
}
test("historial limita acceso a administración o ficha individual de vendedora", () => {
  const { s, c, other } = setup();
  execute(
    s,
    admin,
    "purchase.create",
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  execute(
    s,
    admin,
    "purchase.create",
    { customerId: other.id, pdv: "0001", number: "2", amount: 5000 },
    now,
  );
  assert.throws(() => historyRows(s, seller), /permiso/);
  assert.throws(
    () =>
      historyRows(
        s,
        { id: "c", role: "customer", customerId: c.id },
        { customerId: c.id },
      ),
    /permiso/,
  );
  const scoped = historyRows(s, seller, { customerId: c.id });
  assert.ok(scoped.rows.length);
  assert.ok(scoped.rows.every((row) => row.customerId === c.id));
  assert.equal(scoped.rows.filter((row) => row.type === "compra").length, 1);
  assert.equal(scoped.rows.find((row) => row.type === "compra")?.points, 10);
  assert.equal(
    scoped.rows.find((row) => row.type === "compra")?.actor,
    "Administradora",
  );
});
test("historial conserva las compras y anulaciones con motivo y filtros", () => {
  const { s, c } = setup();
  const p = execute(
    s,
    admin,
    "purchase.create",
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  execute(
    s,
    admin,
    "purchase.annul",
    { id: p.id, reason: "Ticket equivocado" },
    days(now, 1),
  );
  const rows = historyRows(s, admin, {
    type: "anulacion",
    search: "equivocado",
  }).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerId, c.id);
  assert.match(rows[0].detail, /0001-00000001/);
  assert.match(rows[0].detail, /equivocado/);
  assert.equal(rows[0].status, "Registrada");
});
test("fecha argentina es inclusiva y acceso no depende de últimos 500 eventos", () => {
  const { s, c } = setup();
  audit(
    s,
    admin,
    "points.adjust",
    c.id,
    { points: 2 },
    "2026-11-04T02:30:00.000Z",
  );
  for (let i = 0; i < 510; i++) audit(s, admin, "irrelevant", "", {}, now);
  assert.equal(
    historyRows(s, admin, {
      from: "2026-11-03",
      to: "2026-11-03",
      type: "puntos",
    }).rows.length,
    1,
  );
  assert.throws(
    () => historyRows(s, admin, { from: "2026-02-31" }),
    /Fecha inválida/,
  );
});
test("historial no expone datos privados ni presenta histórico como auditoría", () => {
  const { s, c } = setup();
  const token = "a".repeat(64);
  s.messages.push({
    id: "m",
    customerId: c.id,
    title: `/#activar/${token}`,
    body: "privado",
    tag: "service",
    createdAt: now,
  });
  audit(s, admin, "profile.save", c.id, { secret: "dato privado" }, now);
  const text = JSON.stringify(historyRows(s, seller, { customerId: c.id }));
  assert.ok(!text.includes(token));
  assert.ok(!text.includes("dato privado"));
  assert.ok(!text.includes('"body"'));
});
test("una clienta no puede falsificar la ficha de destino del historial", () => {
  const { s, c, other } = setup();
  execute(
    s,
    { id: "c", role: "customer", customerId: c.id },
    "profile.save",
    {
      customerId: other.id,
      history: { customerId: other.id },
      emailConsent: false,
    },
    now,
  );
  assert.equal(
    historyRows(s, admin, { customerId: c.id }).rows.filter(
      (row) => row.label === "Perfil actualizado",
    ).length,
    1,
  );
  assert.equal(
    historyRows(s, admin, { customerId: other.id }).rows.filter(
      (row) => row.label === "Perfil actualizado",
    ).length,
    0,
  );
});
test("los mensajes manuales nuevos conservan la persona responsable sin exponerla en el portal", () => {
  const { s, c } = setup();
  c.emailConsent = true;
  execute(
    s,
    admin,
    "message.send",
    { customerId: c.id, title: "Hola", body: "Mensaje" },
    now,
  );
  const row = historyRows(s, admin, {
    customerId: c.id,
    type: "mensaje",
  }).rows.find((item) => item.detail === "Hola");
  assert.equal(row?.actor, "Administradora");
  assert.equal(row?.actorId, admin.id);
  const portal = publicView(
    s,
    { id: "c", role: "customer", customerId: c.id },
    now,
  );
  assert.equal(portal.messages[0].actorId, undefined);
});
test("el historial muestra campos modificados y saldos importados sin datos ajenos", () => {
  const { s, c } = setup();
  c.firstName = "Ana";
  c.lastName = "Ejemplo";
  execute(
    s,
    seller,
    "customer.details",
    {
      customerId: c.id,
      firstName: "Ana",
      lastName: "Ejemplo",
      ninox: "Ana Ejemplo en Ninox",
    },
    now,
  );
  audit(
    s,
    admin,
    "account.balance_imported",
    c.id,
    {
      previous: { bands: [1000, 0] },
      current: { bands: [2000, 500] },
      fileDate: "2026-11-03",
    },
    now,
  );
  const rows = historyRows(s, admin, { customerId: c.id }).rows;
  assert.match(
    rows.find((row) => row.type === "datos")!.detail,
    /Campos: Nombre en Ninox/,
  );
  assert.match(
    rows.find((row) => row.label === "Saldos importados")!.detail,
    /Saldo 1\.000 → 2\.500/,
  );
});
