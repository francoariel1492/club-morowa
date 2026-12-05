import { test } from "node:test";
import assert from "node:assert/strict";
import { argentinaDateInput } from "../apps/web/src/api";
import {
  emptyState,
  newCustomer,
  pointsFor,
  purchase,
  request,
  cancel,
  balance,
  pendingPoints,
  days,
  months,
  daily,
  execute,
  publicView,
  annul,
  gift,
  activateCustomer,
  normalized,
  Actor,
  State,
} from "../apps/api/src/domain";
const now = "2026-11-03T15:00:00.000Z";
const admin: Actor = { id: "a", role: "admin" },
  seller: Actor = { id: "s", role: "seller" };
function setup(points = 450) {
  const s = emptyState();
  const c = newCustomer(
    s,
    {
      name: "Florencia Prueba",
      dni: "30412887",
      phone: "2615550142",
      email: "flor@example.invalid",
    },
    days(now, -5),
    "active",
  );
  if (points)
    purchase(
      s,
      admin,
      { customerId: c.id, pdv: "0001", number: "1", amount: points * 1000 },
      days(now, -1),
    );
  return { s, c, a: { id: "c", role: "customer", customerId: c.id } as Actor };
}
function sale(
  s: State,
  cid: string,
  amount: number,
  number = "2",
  voucherId?: string,
) {
  return purchase(
    s,
    admin,
    { customerId: cid, pdv: "0001", number, amount, voucherId },
    now,
  );
}
function atomic(s: State, fn: (draft: State) => unknown) {
  const draft = structuredClone(s);
  const result = fn(draft);
  Object.assign(s, draft);
  return result;
}
test("el equipo edita datos de clienta con validación y sin cambiar su email", () => {
  const { s, c, a } = setup(0);
  const input = {
    customerId: c.id, firstName: "MARÍA", lastName: "PÉREZ",
    phone: "+54 9 261 555-1234", birthday: "29/02", ninox: "Perez Maria",
    email: "otra@example.invalid",
  };
  assert.throws(() => execute(s, a, "customer.details", input, now), /permiso/);
  execute(s, seller, "customer.details", input, now);
  assert.equal(c.name, "Pérez, María");
  assert.equal(c.phone, "5492615551234");
  assert.equal(c.birthday, "29/02");
  assert.equal(c.ninox, "Perez Maria");
  assert.equal(c.email, "flor@example.invalid");
  assert.ok(s.audit.some((entry) => entry.action === "customer.details" && entry.target === c.id));
  assert.throws(() => execute(s, seller, "customer.details", { ...input, phone: "123" }, now));
  assert.equal(c.name, "Pérez, María");
});
test("cambio de email solicitado por vendedora requiere aprobación y revoca accesos", () => {
  const { s, c, a } = setup(0);
  s.users.push({
    id: "client-user", login: c.email, name: c.name, role: "customer",
    customerId: c.id, passwordHash: "", mustChange: false, createdAt: now,
    failures: 0, tokenHash: "old-token", tokenExpires: days(now, 1),
  });
  s.sessions.push({ id: "session", userId: "client-user", expires: days(now, 1) });
  assert.throws(() => execute(s, a, "customer.email.request", { email: "nuevo@example.invalid" }, now), /permiso/);
  execute(s, seller, "customer.email.request", { customerId: c.id, email: "NUEVO@example.invalid" }, now);
  assert.equal(c.email, "flor@example.invalid");
  assert.equal(s.users[0].login, c.email);
  assert.equal(publicView(s, a, now).customers[0].pendingEmailChange, undefined);
  assert.throws(() => execute(s, seller, "customer.email.approve", { customerId: c.id }, now), /administradora/);
  assert.throws(() => execute(s, seller, "customer.email.request", { customerId: c.id, email: "otro@example.invalid" }, now), /pendiente/);
  execute(s, admin, "customer.email.approve", { customerId: c.id }, now);
  assert.equal(c.email, "nuevo@example.invalid");
  assert.equal(s.users[0].login, c.email);
  assert.equal(s.users[0].tokenHash, undefined);
  assert.equal(s.sessions.length, 0);
  assert.equal(c.pendingEmailChange, undefined);
});
test("aprobar email rechaza solicitudes obsoletas o duplicadas y permite rechazarlas", () => {
  const { s, c } = setup(0);
  execute(s, seller, "customer.email.request", { customerId: c.id, email: "nuevo@example.invalid" }, now);
  newCustomer(s, { name: "Otra Persona", email: "nuevo@example.invalid" }, now, "active");
  assert.throws(() => execute(s, admin, "customer.email.approve", { customerId: c.id }, now), /uso/);
  assert.equal(c.email, "flor@example.invalid");
  execute(s, admin, "customer.email.reject", { customerId: c.id }, now);
  assert.equal(c.pendingEmailChange, undefined);
  execute(s, seller, "customer.email.request", { customerId: c.id, email: "otro@example.invalid" }, now);
  c.email = "cambio@example.invalid";
  assert.throws(() => execute(s, admin, "customer.email.approve", { customerId: c.id }, now), /cambió/);
});
test("campañas multiplicadoras aplican solo al segmento y guardan el resultado real", () => {
  const { s, c, a } = setup();
  const campaign = {
    name: "Doble", body: "Promoción", type: "multiplier", multiplier: 2,
    segment: "all", from: days(now, -1), to: days(now, 1),
  };
  execute(s, admin, "campaign.save", campaign, now);
  execute(s, admin, "campaign.save", { ...campaign, name: "Triple inactiva", multiplier: 3, segment: "inactive" }, now);
  const p = sale(s, c.id, 10000);
  assert.equal(p.points, 20);
  assert.equal(p.basePoints, 10);
  assert.deepEqual(p.multiplierCampaigns?.map((item) => item.name), ["Doble"]);
  assert.deepEqual(publicView(s, a, now).activeCampaign.map((item) => item.name), ["Doble"]);
  assert.equal(publicView(s, a, now).campaigns.length, 0);
  s.campaigns[0].name = "Nuevo nombre";
  assert.equal(p.multiplierCampaigns?.[0].name, "Doble");
});
test("al editar campañas se conserva el último día en horario argentino", () => {
  assert.equal(argentinaDateInput("2026-11-21T02:59:59.000Z"), "2026-11-20");
  assert.equal(argentinaDateInput("2026-11-20T03:00:00.000Z"), "2026-11-20");
});
test("finalizar campaña es irreversible y evita nuevas compras, avisos y beneficios", () => {
  const { s, c, a } = setup(0);
  const input = {
    name: "Doble", body: "Promoción", type: "multiplier", multiplier: 2,
    segment: "all", from: days(now, -1), to: days(now, 1),
  };
  execute(s, admin, "campaign.save", input, now);
  const campaign = s.campaigns[0];
  assert.throws(() => execute(s, seller, "campaign.finish", { id: campaign.id }, now));
  execute(s, admin, "campaign.finish", { id: campaign.id }, now);
  assert.throws(() => execute(s, admin, "campaign.save", { ...input, id: campaign.id, paused: false }, now));
  assert.throws(() => execute(s, admin, "campaign.finish", { id: campaign.id }, now));
  daily(s, now);
  assert.equal(campaign.sent, undefined);
  assert.equal(campaign.benefitsIssued, undefined);
  assert.equal(s.messages.filter((message) => message.tag === "campaign").length, 0);
  assert.equal(sale(s, c.id, 10000).points, 10);
  assert.equal(publicView(s, a, now).activeCampaign.length, 0);
  assert.ok(s.audit.some((entry) => entry.action === "campaign.finish" && entry.target === campaign.id));
});
test("redondeo: 24.500→25; 500→1; 499→0; 1.499→1; 1.500→2", () => {
  const s = emptyState();
  [24500, 500, 499, 1499, 1500].forEach((a, i) =>
    assert.equal(pointsFor(a, s.config), [25, 1, 0, 1, 2][i]),
  );
});
test("cambio de mes mantiene fin de mes", () =>
  assert.equal(
    months("2026-08-31T15:00:00.000Z", 6),
    "2027-02-28T15:00:00.000Z",
  ));
test("199 puntos no alcanzan; 200 sí", () => {
  const a = setup(199);
  assert.throws(() =>
    request(a.s, a.c, { catalogIndex: 0, accepted: true }, now),
  );
  const b = setup(200);
  request(b.s, b.c, { catalogIndex: 0, accepted: true }, now);
  assert.equal(balance(b.s, b.c.id, now), 0);
});
test("rechaza canje sin aceptar condiciones", () => {
  const { s, c } = setup();
  assert.throws(() => request(s, c, { catalogIndex: 0, accepted: false }, now));
});
test("reserva puntos y cancelar devuelve a lotes originales", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.equal(balance(s, c.id, now), 250);
  assert.equal(pendingPoints(s, c.id), 200);
  cancel(s, v, now);
  assert.equal(balance(s, c.id, now), 450);
});
test("solo una solicitud al reemplazar", () => {
  const { s, c } = setup();
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  request(s, c, { catalogIndex: 1, accepted: true }, now);
  assert.equal(s.vouchers.filter((v) => v.status === "requested").length, 1);
  assert.equal(balance(s, c.id, now), 50);
});
test("reemplazo imposible mantiene solicitud original", () => {
  const { s, c } = setup(250);
  const old = request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.throws(() => request(s, c, { catalogIndex: 1, accepted: true }, now));
  assert.equal(old.status, "requested");
  assert.equal(balance(s, c.id, now), 50);
});
test("regalo reemplaza solicitud de puntos sin pérdida", () => {
  const { s, c } = setup();
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  const g = gift(s, c, "birthday", now);
  request(s, c, { voucherId: g.id, accepted: true }, now);
  assert.equal(balance(s, c.id, now), 450);
  assert.equal(g.status, "requested");
});
test("puntos reemplazan regalo y lo dejan disponible", () => {
  const { s, c } = setup();
  const g = gift(s, c, "birthday", now);
  request(s, c, { voucherId: g.id, accepted: true }, now);
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.equal(g.status, "available");
});
test("mínimo antes del voucher y puntos sobre lo pagado", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.throws(() => sale(s, c.id, 44999, "2", v.id));
  const p = sale(s, c.id, 45000, "2", v.id);
  assert.equal(p.amount, 50000);
  assert.equal(p.paid, 45000);
  assert.equal(p.points, 45);
});
test("voucher porcentual calcula mínimo sobre el importe previo y puntos sobre el ticket", () => {
  const { s, c } = setup();
  const v = gift(s, c, "birthday", now);
  v.percent = 20;
  v.min = 100000;
  assert.throws(() => sale(s, c.id, 79999, "2", v.id));
  const p = sale(s, c.id, 80000, "2", v.id);
  assert.equal(p.amount, 100000);
  assert.equal(p.paid, 80000);
  assert.equal(p.points, 80);
});
test("voucher menor al importe y nunca reutilizable", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  sale(s, c.id, 50000, "2", v.id);
  assert.throws(() => sale(s, c.id, 100000, "3", v.id));
});
test("usar cumpleaños en caja conserva pedido por puntos", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  const g = gift(s, c, "birthday", now);
  sale(s, c.id, 150000, "2", g.id);
  assert.equal(v.status, "requested");
  assert.equal(pendingPoints(s, c.id), 200);
});
test("solicitud vence sin extender regalo", () => {
  const { s, c } = setup();
  const g = gift(s, c, "birthday", now);
  request(s, c, { voucherId: g.id, accepted: true }, days(now, 14));
  assert.equal(g.requestExpires, g.expires);
  daily(s, days(now, 16));
  assert.equal(g.status, "expired");
});
test("vencimiento devuelve puntos solamente si lote sigue vigente", () => {
  const { s, c } = setup();
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  daily(s, days(now, 16));
  assert.equal(balance(s, c.id, days(now, 16)), 450);
});
test("puntos que vencen retenidos no reaparecen", () => {
  const { s, c } = setup();
  s.lots[0].expires = days(now, 5);
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  daily(s, days(now, 16));
  assert.equal(balance(s, c.id, days(now, 16)), 0);
});
test("FIFO por fecha de vencimiento", () => {
  const { s, c } = setup(150);
  sale(s, c.id, 150000);
  s.lots[0].expires = days(now, 2);
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.equal(s.lots[0].remaining, 0);
  assert.equal(s.lots[1].remaining, 100);
});
test("aviso de vencimiento no se duplica", () => {
  const { s, c } = setup();
  c.emailConsent = true;
  s.lots[0].expires = days(now, 20);
  daily(s, now);
  daily(s, days(now, 1));
  assert.equal(s.messages.filter((m) => m.tag === "expiry").length, 1);
});
test("cumpleaños se genera una vez al año", () => {
  const { s, c } = setup();
  c.birthday = "03/11";
  daily(s, now);
  daily(s, now);
  assert.equal(s.vouchers.filter((v) => v.kind === "birthday").length, 1);
});
test("regalos desactivados no se emiten y los ya existentes conservan sus condiciones", () => {
  const { s, c } = setup(0);
  const existing = gift(s, c, "birthday", days(now, -1));
  const original = { amount: existing.amount, min: existing.min, expires: existing.expires };
  s.config.welcome.enabled = false;
  s.config.birthday.enabled = false;
  c.birthday = "03/11";
  c.status = "pending";
  activateCustomer(s, c, now);
  daily(s, now);
  assert.equal(s.vouchers.filter((v) => v.kind === "welcome").length, 0);
  assert.equal(s.vouchers.filter((v) => v.kind === "birthday").length, 1);
  s.config.welcome.enabled = true;
  activateCustomer(s, c, now);
  assert.equal(s.vouchers.filter((v) => v.kind === "welcome").length, 0);
  s.config.birthday.amount = 5000;
  assert.deepEqual({ amount: existing.amount, min: existing.min, expires: existing.expires }, original);
  s.config.birthday.enabled = true;
  daily(s, now);
  assert.equal(s.vouchers.filter((v) => v.kind === "birthday").length, 2);
});
test("el catálogo aplica la vigencia configurada solo a vouchers nuevos y rechaza opciones inactivas", () => {
  const { s, c } = setup();
  s.config.catalog[0].days = 10;
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.equal(voucher.expires, days(now, 10));
  assert.equal(voucher.requestExpires, days(now, 10));
  s.config.catalog[0].days = 20;
  s.config.catalog[0].enabled = false;
  assert.equal(voucher.expires, days(now, 10));
  assert.throws(() => request(s, c, { catalogIndex: 0, accepted: true }, now), /inválido/);
  assert.equal(voucher.status, "requested");
});
test("quitar un voucher conserva los existentes y las posiciones del catálogo", () => {
  const { s, c } = setup(1000);
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  const cfg = structuredClone(s.config);
  cfg.catalog[0] = { ...cfg.catalog[0], enabled: false, removed: true };
  execute(s, admin, "config.save", cfg, now);
  assert.equal(voucher.status, "requested");
  assert.equal(s.config.catalog[1].amount, cfg.catalog[1].amount);
  assert.throws(() => request(s, c, { catalogIndex: 0, accepted: true }, now), /inválido/);
  const next = request(s, c, { catalogIndex: 1, accepted: true }, now);
  assert.equal(next.amount, cfg.catalog[1].amount);
});
test("pendientes y bloqueadas no reciben cumpleaños", () => {
  for (const status of ["pending", "blocked"] as const) {
    const { s, c } = setup();
    c.status = status;
    c.birthday = "03/11";
    daily(s, now);
    assert.equal(s.vouchers.length, 0);
  }
});
test("bloqueada no suma ni solicita ni canjea", () => {
  const { s, c } = setup();
  const v = gift(s, c, "birthday", now);
  c.status = "blocked";
  assert.equal(sale(s, c.id, 100000).points, 0);
  assert.throws(() => request(s, c, { voucherId: v.id, accepted: true }, now));
  assert.throws(() => sale(s, c.id, 150000, "3", v.id));
});
test("penalización también elimina puntos retenidos", () => {
  const { s, c } = setup();
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  execute(
    s,
    admin,
    "customer.block",
    { customerId: c.id, blocked: true, penalty: true, reason: "Revisión" },
    now,
  );
  assert.equal(balance(s, c.id, now), 0);
  assert.equal(pendingPoints(s, c.id), 0);
  assert.equal(s.vouchers[0].status, "cancelled");
});
test("bloqueo sin penalización conserva puntos", () => {
  const { s, c } = setup();
  execute(
    s,
    admin,
    "customer.block",
    { customerId: c.id, blocked: true, penalty: false, reason: "Revisión" },
    now,
  );
  assert.equal(balance(s, c.id, now), 450);
});
test("vendedora no puede bloquear ni editar configuración", () => {
  const { s, c } = setup();
  assert.throws(() =>
    execute(
      s,
      seller,
      "customer.block",
      { customerId: c.id, blocked: true, reason: "test" },
      now,
    ),
  );
  assert.throws(() => execute(s, seller, "config.save", s.config, now));
});
test("clienta no puede registrar compras", () => {
  const { s, c, a } = setup();
  assert.throws(() =>
    execute(
      s,
      a,
      "purchase.create",
      { customerId: c.id, pdv: "0001", number: "3", amount: 100000 },
      now,
    ),
  );
});
test("anulación de vendedora con voucher requiere aprobación", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  const p = sale(s, c.id, 50000, "2", v.id);
  annul(s, seller, p, "Error de carga", now);
  assert.equal(p.status, "annul_pending");
  annul(s, admin, p, "Error de carga", now, true);
  assert.equal(p.status, "annulled");
  assert.equal(v.status, "available");
});
test("anulación libera solicitudes retenidas antes de quitar puntos", () => {
  const { s, c } = setup(200);
  request(s, c, { catalogIndex: 0, accepted: true }, now);
  annul(s, admin, s.purchases[0], "Ticket erróneo", now);
  assert.equal(balance(s, c.id, now), 0);
  assert.equal(s.purchases[0].deficit, 0);
});
test("anulación fuera de plazo rechazada", () => {
  const { s } = setup();
  assert.throws(() =>
    annul(s, admin, s.purchases[0], "Error de carga", days(now, 8)),
  );
});
test("ticket duplicado rechazado; anulado se reutiliza", () => {
  const { s, c } = setup();
  assert.throws(() => sale(s, c.id, 50000, "1"));
  annul(s, admin, s.purchases[0], "Error de carga", now);
  sale(s, c.id, 50000, "1");
  assert.equal(s.purchases.length, 2);
});
test("mismo número en otro punto de venta es válido", () => {
  const { s, c } = setup();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0005", number: "1", amount: 50000 },
    now,
  );
  assert.equal(s.purchases.length, 2);
});
test("rechaza ticket con letras, largo y montos inválidos", () => {
  for (const number of ["abc", "123456789", ""]) {
    const { s, c } = setup();
    assert.throws(() => sale(s, c.id, 10000, number));
  }
  for (const amount of [0, -1, NaN, Infinity]) {
    const { s, c } = setup();
    assert.throws(() => sale(s, c.id, amount));
  }
});
test("campañas coincidentes usan el mayor multiplicador", () => {
  const { s, c } = setup();
  s.campaigns.push(
    ...[2, 3].map((multiplier) => ({
      id: String(multiplier),
      name: "Campaña",
      from: days(now, -1),
      to: days(now, 1),
      multiplier,
      paused: false,
      body: "Test",
    })),
  );
  assert.equal(sale(s, c.id, 10000).points, 30);
});
test("DNI normalizado evita duplicados", () => {
  const { s } = setup();
  assert.throws(() =>
    newCustomer(
      s,
      { name: "Duplicada", dni: "30.412.887", phone: "2615550142" },
      now,
    ),
  );
});
test("catálogo con cero puntos no se solicita", () => {
  const { s, c } = setup();
  s.config.catalog[0].points = 0;
  assert.throws(() => request(s, c, { catalogIndex: 0, accepted: true }, now));
});
test("portal no expone DNI, deuda, notas, auditoría ni otras clientas", () => {
  const { s, c, a } = setup();
  newCustomer(
    s,
    {
      name: "Otra Clienta",
      dni: "35220145",
      phone: "2615550198",
      email: "otra@example.invalid",
    },
    now,
  );
  c.account.bands = [10000, 0, 0, 0, 0];
  const v = publicView(s, a, now);
  assert.equal(v.customers.length, 1);
  assert.equal("dni" in v.customers[0], false);
  assert.equal("bands" in v.customers[0].account, false);
  assert.equal("notes" in v.customers[0], false);
  assert.deepEqual(v.audit, []);
});
test("lectura es explícita e idempotente", () => {
  const { s, c, a } = setup();
  gift(s, c, "welcome", now);
  const m = s.messages[0];
  assert.equal(m.readAt, undefined);
  execute(s, a, "message.read", { id: m.id }, now);
  execute(s, a, "message.read", { id: m.id }, days(now, 1));
  assert.equal(m.readAt, now);
});
test("una clienta no cancela vouchers ajenos", () => {
  const { s, c } = setup();
  const v = request(s, c, { catalogIndex: 0, accepted: true }, now);
  assert.throws(() =>
    execute(
      s,
      { id: "other", role: "customer", customerId: "other" },
      "portal.cancel",
      { id: v.id },
      now,
    ),
  );
});
test("fallo de compra con canje directo revierte toda la transacción", () => {
  const { s, c } = setup();
  assert.throws(() =>
    atomic(s, (draft) =>
      purchase(
        draft,
        admin,
        {
          customerId: c.id,
          pdv: "0001",
          number: "2",
          amount: 100,
          catalogIndex: 0,
          accepted: true,
        },
        now,
      ),
    ),
  );
  assert.equal(balance(s, c.id, now), 450);
  assert.equal(s.vouchers.length, 0);
});
test("cruce de nombres ignora orden, tildes y marca BLOQUEADA", () =>
  assert.equal(normalized("GOMEZ LAURA BLOQUEADA"), normalized("Laura Gómez")));
