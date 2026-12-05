import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  newCustomer,
  execute,
  activateCustomer,
  purchase,
  days,
  balance,
  daily,
  id,
  request,
  annul,
  publicView,
  notify,
  template,
} from "../apps/api/src/domain";
import { footer } from "../apps/api/src/message-text";
import {
  argentinaPhone,
  birthdayInput,
  acceptTerms,
  acceptUpdatedTerms,
  needsLegalAcceptance,
  currentLegalVersion,
} from "../apps/api/src/identity";
import {
  extensionCommand,
  promotionAudience,
  promotionCount,
} from "../apps/api/src/extensions";
import { messageHistory } from "../apps/web/src/message-history";
import { defaultPointOfSale } from "../apps/api/src/purchase-totals";
const now = "2026-11-15T15:00:00.000Z",
  admin = { id: "admin", role: "admin" as const },
  seller = { id: "seller", role: "seller" as const };
function fixture(status: "pending" | "active" = "active") {
  const s = emptyState(),
    c = newCustomer(
      s,
      { name: "Gómez, Ana", email: "ana@example.invalid" },
      now,
      status,
    );
  return { s, c };
}
test("normaliza teléfono argentino y cumpleaños real", () => {
  assert.equal(argentinaPhone("0261", "155551234"), "5492615551234");
  assert.equal(birthdayInput("2/4"), "02/04");
  assert.equal(birthdayInput("2902"), "29/02");
  assert.throws(() => birthdayInput("31/02"));
  assert.throws(() => argentinaPhone("261", "123"));
});
test("una nueva versión legal exige aceptación sin alterar las preferencias promocionales", () => {
  const { s, c } = fixture();
  acceptTerms(s, c, { accepted: true, emailConsent: true, whatsappConsent: false }, now);
  assert.equal(needsLegalAcceptance(s, c), false);
  s.config.privacyVersion = days(now, 1);
  assert.equal(needsLegalAcceptance(s, c), true);
  const version = currentLegalVersion(s);
  assert.throws(() => acceptUpdatedTerms(s, c, { ...version, accepted: false }, days(now, 2)), /Aceptá/);
  assert.throws(() => acceptUpdatedTerms(s, c, { ...version, privacyVersion: "antigua", accepted: true }, days(now, 2)), /cambiaron/);
  acceptUpdatedTerms(s, c, { ...version, accepted: true }, days(now, 2));
  assert.equal(needsLegalAcceptance(s, c), false);
  assert.equal(c.emailConsent, true);
  assert.equal(c.whatsappConsent, false);
  assert.equal(c.acceptedAt, days(now, 2));
});
test("los textos guardan su versión anterior y no cambian de versión si no se editan", () => {
  const { s } = fixture();
  const original = s.config.terms;
  const next = structuredClone(s.config);
  next.terms = "Bases nuevas de prueba";
  execute(s, admin, "config.save", next, days(now, 1));
  assert.equal(s.config.termsVersion, days(now, 1));
  const event = s.audit.find((item) => item.action === "legal.updated" && item.target === "terms");
  assert.deepEqual(event?.detail, {
    previous: { version: "prueba-2026-11-15", text: original },
    current: { version: days(now, 1), text: next.terms },
  });
  const same = structuredClone(s.config);
  same.termsVersion = "no-autorizada";
  execute(s, admin, "config.save", same, days(now, 2));
  assert.equal(s.config.termsVersion, days(now, 1));
  assert.equal(s.audit.filter((item) => item.action === "legal.updated").length, 1);
});
test("una vendedora vinculada no registra sus propias compras ni canjes", () => {
  const { s, c } = fixture();
  const linkedSeller = { ...seller, customerId: c.id };
  assert.throws(
    () => execute(s, linkedSeller, "purchase.create", { customerId: c.id, pdv: "0001", number: "14", amount: 10000 }, now),
    /Otra persona/,
  );
  const voucher = { ...s.config.catalog[0], customerId: c.id };
  assert.throws(
    () => execute(s, linkedSeller, "voucher.request", { customerId: c.id, catalogIndex: 0, accepted: true }, now),
    /Otra persona/,
  );
  const giftVoucher = { id: "own-voucher", customerId: c.id, kind: "welcome" as const, amount: voucher.amount, cost: 0, min: 0, status: "available" as const, code: "MOR-TEST", expires: days(now, 10), allocations: [] };
  s.vouchers.push(giftVoucher);
  assert.throws(() => execute(s, linkedSeller, "voucher.redeem", { id: giftVoucher.id }, now), /Otra persona/);
  assert.throws(
    () => extensionCommand(s, linkedSeller, "ticket.submitStaff", { customerId: c.id }, now),
    /Otra persona/,
  );
});
test("una campaña envía el recordatorio una sola vez en el horario y respeta el consentimiento", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  execute(s, admin, "campaign.save", {
    name: "Campaña", body: "Hasta {hasta}", type: "notice",
    from: "2026-11-15T03:00:00.000Z", to: "2026-11-20T02:59:59.000Z",
    sendAt: now, reminderDays: 2, reminderTime: "09:00",
  }, now);
  daily(s, now);
  assert.equal(s.messages.length, 1);
  daily(s, "2026-11-17T11:59:00.000Z");
  assert.equal(s.messages.length, 1);
  daily(s, "2026-11-17T12:00:00.000Z");
  daily(s, "2026-11-17T13:00:00.000Z");
  assert.equal(s.messages.length, 2);
  assert.equal(s.campaigns[0].reminderSent, true);
  assert.deepEqual(s.campaigns[0].recipients, [c.id]);
});
test("una campaña solo con recordatorio no envía al inicio y descarta avisos vencidos", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  execute(s, admin, "campaign.save", {
    name: "Campaña", body: "Aviso", type: "notice", sendInitial: false,
    from: "2026-11-15T03:00:00.000Z", to: "2026-11-20T02:59:59.000Z",
    reminderDays: 2, reminderTime: "09:00",
  }, now);
  daily(s, now);
  assert.equal(s.messages.length, 0);
  c.emailConsent = false;
  daily(s, "2026-11-17T12:00:00.000Z");
  assert.equal(s.messages.length, 0);
  c.emailConsent = true;
  daily(s, "2026-11-18T12:00:00.000Z");
  assert.equal(s.messages.length, 0);
  assert.throws(() => execute(s, admin, "campaign.save", {
    name: "Inválida", body: "Aviso", type: "notice", sendInitial: false,
    from: "2026-11-15T03:00:00.000Z", to: "2026-11-20T02:59:59.000Z",
  }, now), /al menos un aviso/);
});
test("una campaña reanudada cuando ambos avisos vencieron envía solo el más reciente", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  execute(s, admin, "campaign.save", {
    name: "Campaña", body: "Aviso", type: "notice",
    from: "2026-11-15T03:00:00.000Z", to: "2026-11-20T02:59:59.000Z",
    sendAt: now, reminderDays: 2, reminderTime: "09:00",
  }, now);
  daily(s, "2026-11-18T12:00:00.000Z");
  daily(s, "2026-11-18T13:00:00.000Z");
  assert.equal(s.messages.length, 1);
  assert.equal(s.campaigns[0].sent, true);
  assert.equal(s.campaigns[0].reminderSent, true);
});
test("los avisos de vencimiento esperan el horario configurado y no se duplican", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  s.config.warnDays = 1;
  s.config.voucherWarnDays = 1;
  s.config.expiryTime = "09:00";
  s.config.voucherExpiryTime = "09:00";
  const expires = "2026-11-16T15:00:00.000Z";
  s.lots.push({ id: "lot", customerId: c.id, issued: 10, remaining: 10, createdAt: now, expires });
  s.vouchers.push({ id: "voucher", customerId: c.id, kind: "welcome", amount: 100, cost: 0, min: 0, status: "available", code: "MOR-TEST", expires, allocations: [] });
  daily(s, "2026-11-15T11:59:00.000Z");
  assert.equal(s.messages.length, 0);
  daily(s, "2026-11-15T12:00:00.000Z");
  daily(s, "2026-11-15T13:00:00.000Z");
  assert.equal(s.messages.length, 2);
  assert.throws(() => execute(s, admin, "config.save", { ...s.config, expiryTime: "25:00" }, now), /Horario de puntos/);
});
test("las plantillas promocionales agregan la baja al email sin mostrarla en el portal", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  s.config.templates.expiry.body = "Tus puntos vencen pronto.";
  template(s, c, "expiry", {}, now);
  assert.equal(s.messages[0].body, "Tus puntos vencen pronto.");
  assert.equal(s.outbox[0].text, "Tus puntos vencen pronto." + footer);
});
test("el regalo de cumpleaños se programa antes o el lunes de su semana sin duplicarse", () => {
  for (const timing of ["before", "week"] as const) {
    const { s, c } = fixture();
    c.birthday = "20/11";
    s.config.birthdayTiming = timing;
    s.config.birthdayDaysBefore = 5;
    s.config.birthdayHour = 9;
    const scheduled = timing === "before" ? "2026-11-15T12:00:00.000Z" : "2026-11-16T12:00:00.000Z";
    daily(s, new Date(Date.parse(scheduled) - 60000).toISOString());
    assert.equal(s.vouchers.length, 0);
    daily(s, scheduled);
    daily(s, "2026-11-20T15:00:00.000Z");
    assert.equal(s.vouchers.filter((v) => v.kind === "birthday").length, 1);
  }
});
test("punto de venta predeterminado configurable y compatible con datos anteriores", () => {
  assert.equal(defaultPointOfSale(["0001", "0005"]), "0005");
  assert.equal(defaultPointOfSale(["0001", "0005"], "0001"), "0001");
  assert.equal(defaultPointOfSale(["0001"], "0005"), "0001");
  const { s } = fixture();
  assert.throws(() =>
    execute(s, admin, "config.save", { ...s.config, defaultPdv: "9999" }, now),
  );
});
test("plantillas de acceso exigen enlace privado en el cuerpo y nunca en el título", () => {
  const { s } = fixture();
  for (const key of ["invite", "recovery", "teamActivation"]) {
    const config = structuredClone(s.config);
    config.templates[key].body = "Mensaje sin enlace";
    assert.throws(() => execute(s, admin, "config.save", config, now), /contener \{link\}/);
    config.templates[key].body = "Ingresá en {link}";
    config.templates[key].title = "Enlace {link}";
    assert.throws(() => execute(s, admin, "config.save", config, now), /no puede ir en el título/);
  }
});
test("email único sin distinguir mayúsculas y DNI opcional", () => {
  const { s, c } = fixture();
  assert.equal(c.dni, "");
  assert.throws(() =>
    newCustomer(s, { name: "Otra", email: "ANA@example.invalid" }, now),
  );
  assert.throws(
    () =>
      execute(
        s,
        seller,
        "customer.create",
        { name: "Otra", email: "ANA@example.invalid" },
        now,
      ),
    /Gómez, Ana/,
  );
});
test("aprobación de autoregistro activa y emite una sola bienvenida", () => {
  const { s, c } = fixture();
  c.status = "approval";
  c.registrationKind = "self";
  acceptTerms(s, c, { accepted: true }, now);
  assert.throws(() =>
    execute(s, seller, "registration.approve", { customerId: c.id }, now),
  );
  execute(s, admin, "registration.approve", { customerId: c.id }, now);
  assert.equal(c.status, "active");
  assert.equal(s.vouchers.length, 1);
  assert.equal(c.emailConsent, false);
  assert.equal(s.outbox.length, 1);
  assert.match(s.outbox[0].subject, /Bienvenida/);
  assert.doesNotMatch(s.outbox[0].text, /baja|promociones/i);
  activateCustomer(s, c, now);
  assert.equal(s.vouchers.length, 1);
  assert.equal(s.outbox.length, 1);
});
test("puntos de precargada se acreditan al activar dentro de 30 días", () => {
  const { s, c } = fixture("pending");
  const p = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "572", amount: 100000 },
    now,
  );
  assert.equal(balance(s, c.id, now), 0);
  activateCustomer(s, c, days(now, 5));
  assert.equal(balance(s, c.id, days(now, 5)), 100);
  assert.equal(s.lots[0].createdAt, p.createdAt);
});
test("precarga pierde puntos pendientes al superar 30 días", () => {
  const { s, c } = fixture("pending");
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 100000 },
    now,
  );
  activateCustomer(s, c, days(now, 31));
  assert.equal(balance(s, c.id, days(now, 31)), 0);
});
test("cuenta corriente solo admin y no se habilita por defecto", () => {
  const { s, c } = fixture();
  assert.equal(c.hasAccount, false);
  assert.throws(() =>
    execute(
      s,
      seller,
      "account.toggle",
      { customerId: c.id, enabled: true },
      now,
    ),
  );
  execute(s, admin, "account.toggle", { customerId: c.id, enabled: true }, now);
  assert.equal(c.hasAccount, true);
});
test("cuenta vencida bloquea portal y vendedora; solo admin autoriza y queda auditado", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 300000 },
    now,
  );
  c.hasAccount = true;
  c.account.state = "Vencida";
  const customer = {
    id: "customer",
    role: "customer" as const,
    customerId: c.id,
  };
  const voucher = { customerId: c.id, catalogIndex: 0, accepted: true };
  const sale = { customerId: c.id, pdv: "0001", number: "2", amount: 50000 };
  assert.throws(
    () => execute(s, customer, "voucher.request", voucher, now),
    /cuenta corriente/i,
  );
  assert.throws(
    () =>
      execute(
        s,
        seller,
        "voucher.request",
        { ...voucher, authorizeAccount: true },
        now,
      ),
    /administradora/i,
  );
  assert.throws(
    () =>
      execute(
        s,
        seller,
        "purchase.create",
        { ...sale, authorizeAccount: true },
        now,
      ),
    /administradora/i,
  );
  assert.throws(
    () => execute(s, admin, "purchase.create", sale, now),
    /administradora/i,
  );
  assert.throws(
    () => extensionCommand(s, customer, "ticket.submit", {}, now),
    /cuenta corriente/i,
  );
  execute(
    s,
    admin,
    "purchase.create",
    { ...sale, authorizeAccount: true },
    now,
  );
  assert.equal(s.audit.at(-1)?.actorId, admin.id);
  assert.equal(
    (s.audit.at(-1)?.detail as { authorizeAccount: boolean }).authorizeAccount,
    true,
  );
  execute(
    s,
    admin,
    "voucher.request",
    { ...voucher, authorizeAccount: true },
    now,
  );
  assert.equal(s.vouchers.at(-1)?.status, "requested");
});
test("estado de cuenta corriente solo lo cambia administración y se conserva al editar saldos", () => {
  const { s, c } = fixture();
  c.hasAccount = true;
  assert.throws(() =>
    execute(
      s,
      seller,
      "account.state",
      { customerId: c.id, state: "Bloqueada" },
      now,
    ),
  );
  execute(
    s,
    admin,
    "account.state",
    { customerId: c.id, state: "Bloqueada" },
    now,
  );
  execute(
    s,
    admin,
    "account.update",
    { customerId: c.id, bands: [0, 0, 0, 0, 500] },
    now,
  );
  assert.equal(c.account.state, "Bloqueada");
  assert.equal(c.status, "active");
});
test("perfil actualiza celular y consentimientos sin permitir cambiar cumpleaños", () => {
  const { s, c } = fixture();
  c.birthday = "12/05";
  c.phone = "5492615551234";
  const customer = {
    id: "customer",
    role: "customer" as const,
    customerId: c.id,
  };
  assert.throws(
    () => execute(s, customer, "profile.save", { area: "261", phone: "" }, now),
    /código de área/i,
  );
  assert.equal(c.phone, "5492615551234");
  execute(
    s,
    customer,
    "profile.save",
    {
      area: "0261",
      phone: "155559999",
      birthday: "01/01",
      preferences: "ignorar",
      emailConsent: true,
      whatsappConsent: false,
    },
    now,
  );
  assert.equal(c.phone, "5492615559999");
  assert.equal(c.birthday, "12/05");
  assert.equal(c.emailConsent, true);
  assert.equal(c.whatsappConsent, false);
  assert.throws(
    () => execute(s, seller, "profile.save", { customerId: c.id }, now),
    /solo la clienta/i,
  );
});
test("duplicado informa clienta y conserva puntos de venta distintos", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "572", amount: 1000 },
    now,
  );
  assert.throws(
    () =>
      purchase(
        s,
        admin,
        { customerId: c.id, pdv: "0001", number: "00000572", amount: 1000 },
        now,
      ),
    /Gómez, Ana/,
  );
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0005", number: "572", amount: 1000 },
    now,
  );
  assert.equal(s.purchases.length, 2);
});
test("ticket pendiente reserva número y no acredita puntos hasta aprobar", () => {
  const { s, c } = fixture();
  const a = { id: "u", role: "customer" as const, customerId: c.id };
  const photo =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]).toString(
      "base64",
    );
  extensionCommand(
    s,
    a,
    "ticket.submit",
    { pdv: "0001", number: "10", amount: 50000, date: "2026-11-14", photo },
    now,
  );
  assert.equal(balance(s, c.id, now), 0);
  assert.throws(
    () =>
      purchase(
        s,
        admin,
        { customerId: c.id, pdv: "0001", number: "10", amount: 50000 },
        now,
      ),
    /reservado/,
  );
  extensionCommand(
    s,
    seller,
    "ticket.resolve",
    { id: s.submissions[0].id, resolution: "approved" },
    now,
  );
  assert.equal(balance(s, c.id, now), 50);
  assert.equal(s.lots[0].createdAt, "2026-11-14T15:00:00.000Z");
  assert.throws(() =>
    extensionCommand(
      s,
      seller,
      "ticket.resolve",
      { id: s.submissions[0].id, resolution: "approved" },
      now,
    ),
  );
});
test("el límite de solicitudes impide cargas de la clienta, no del equipo", () => {
  const { s, c } = fixture();
  const customer = { id: "u", role: "customer" as const, customerId: c.id };
  const photo =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]).toString(
      "base64",
    );
  const ticket = { pdv: "0001", amount: 50000, date: "2026-11-14", photo };
  for (let number = 1; number <= 3; number++) {
    extensionCommand(s, customer, "ticket.submit", { ...ticket, number }, now);
  }
  assert.throws(
    () =>
      extensionCommand(
        s,
        customer,
        "ticket.submit",
        { ...ticket, number: 4 },
        now,
      ),
    /Máximo 3 solicitudes pendientes/,
  );
  extensionCommand(
    s,
    seller,
    "ticket.submitStaff",
    { ...ticket, number: 4, photo: "", customerId: c.id },
    now,
  );
  assert.equal(s.submissions.length, 4);
  assert.equal(s.submissions[3].source, "staff");
});
test("aprobar un ticket de cuenta vencida requiere autorización explícita de administración", () => {
  const { s, c } = fixture();
  const customer = { id: "u", role: "customer" as const, customerId: c.id };
  const photo =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]).toString(
      "base64",
    );
  extensionCommand(
    s,
    customer,
    "ticket.submit",
    { pdv: "0001", number: "11", amount: 50000, date: "2026-11-14", photo },
    now,
  );
  c.hasAccount = true;
  c.account.state = "Vencida";
  const approval = { id: s.submissions[0].id, resolution: "approved" };
  assert.throws(
    () =>
      extensionCommand(
        s,
        seller,
        "ticket.resolve",
        { ...approval, authorizeAccount: true },
        now,
      ),
    /administradora/i,
  );
  assert.throws(
    () => extensionCommand(s, admin, "ticket.resolve", approval, now),
    /administradora/i,
  );
  assert.equal(s.submissions[0].status, "pending");
  assert.equal(s.purchases.length, 0);
  extensionCommand(
    s,
    admin,
    "ticket.resolve",
    { ...approval, authorizeAccount: true },
    now,
  );
  assert.equal(s.submissions[0].status, "approved");
  assert.equal(balance(s, c.id, now), 50);
  assert.equal(s.audit.at(-1)?.action, "ticket.resolve");
  assert.equal(s.audit.at(-1)?.actorId, admin.id);
  assert.equal(
    (s.audit.at(-1)?.detail as { authorizeAccount: boolean }).authorizeAccount,
    true,
  );
});
test("canje en caja deja compra pendiente y permite completar sin volver a canjear", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 250000 },
    now,
  );
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  execute(s, seller, "voucher.redeem", { id: voucher.id }, now);
  assert.equal(voucher.status, "redeemed");
  assert.equal(voucher.purchaseId, undefined);
  assert.throws(() =>
    execute(s, seller, "voucher.redeem", { id: voucher.id }, now),
  );
  assert.throws(
    () =>
      execute(
        s,
        admin,
        "purchase.create",
        {
          customerId: c.id,
          pdv: "0001",
          number: "2",
          amount: 44999,
          voucherId: voucher.id,
        },
        now,
      ),
    /mínimo/i,
  );
  const purchaseResult = execute(
    s,
    admin,
    "purchase.create",
    {
      customerId: c.id,
      pdv: "0001",
      number: "2",
      amount: 45000,
      voucherId: voucher.id,
    },
    now,
  );
  assert.equal(purchaseResult.paid, 45000);
  assert.equal(purchaseResult.points, 45);
  assert.equal(voucher.purchaseId, purchaseResult.id);
  assert.equal(voucher.redeemedBy, seller.id);
  assert.throws(() =>
    execute(
      s,
      admin,
      "purchase.create",
      {
        customerId: c.id,
        pdv: "0001",
        number: "3",
        amount: 45000,
        voucherId: voucher.id,
      },
      now,
    ),
  );
});
test("compra posterior inferior al mínimo requiere revisión de administración", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 250000 },
    now,
  );
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  execute(s, seller, "voucher.redeem", { id: voucher.id }, now);
  extensionCommand(
    s,
    seller,
    "ticket.submitStaff",
    {
      customerId: c.id,
      pdv: "0001",
      number: "2",
      amount: 30000,
      date: "2026-11-15",
      voucherId: voucher.id,
    },
    now,
  );
  const submission = s.submissions[0];
  assert.equal(submission.status, "pending");
  assert.throws(
    () =>
      extensionCommand(
        s,
        seller,
        "ticket.resolve",
        { id: submission.id, resolution: "approved" },
        now,
      ),
    /administradora/i,
  );
  assert.throws(
    () =>
      execute(s, admin, "voucher.redemption_cancel", { id: voucher.id }, now),
    /ticket pendiente/i,
  );
  extensionCommand(
    s,
    admin,
    "ticket.resolve",
    { id: submission.id, resolution: "approved" },
    now,
  );
  assert.equal(submission.status, "approved");
  assert.equal(s.purchases.at(-1)?.paid, 30000);
  assert.equal(s.purchases.at(-1)?.voucherId, voucher.id);
});
test("canje pendiente solo se anula desde administración dentro del plazo", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 250000 },
    now,
  );
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  execute(s, seller, "voucher.redeem", { id: voucher.id }, now);
  const customer = { id: "c", role: "customer" as const, customerId: c.id };
  assert.throws(() =>
    execute(s, customer, "voucher.redeem", { id: voucher.id }, now),
  );
  assert.throws(
    () =>
      execute(s, seller, "voucher.redemption_cancel", { id: voucher.id }, now),
    /administradora/i,
  );
  assert.throws(
    () =>
      execute(
        s,
        admin,
        "voucher.redemption_cancel",
        { id: voucher.id },
        days(now, s.config.annulDays + 1),
      ),
    /plazo/i,
  );
  execute(s, admin, "voucher.redemption_cancel", { id: voucher.id }, now);
  assert.equal(voucher.status, "available");
  assert.equal(voucher.redeemedAt, undefined);
  assert.equal(
    voucher.allocations.reduce((sum, item) => sum + item.points, 0),
    200,
  );
});
test("al anular un canje vencido se reintegran los puntos aún vigentes", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 250000 },
    now,
  );
  const voucher = request(s, c, { catalogIndex: 0, accepted: true }, now);
  voucher.expires = days(now, 1);
  execute(s, seller, "voucher.redeem", { id: voucher.id }, now);
  execute(
    s,
    admin,
    "voucher.redemption_cancel",
    { id: voucher.id },
    days(now, 2),
  );
  assert.equal(voucher.status, "expired");
  assert.equal(balance(s, c.id, days(now, 2)), 250);
});
test("códigos de barras solo se entregan al equipo y no quedan en auditoría", () => {
  const { s, c } = fixture();
  const image =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]).toString(
      "base64",
    );
  execute(
    s,
    admin,
    "config.save",
    { ...s.config, barcodeImages: { "5000": image } },
    now,
  );
  const customer = { id: "c", role: "customer" as const, customerId: c.id };
  assert.equal(
    JSON.stringify(publicView(s, customer, now)).includes(image),
    false,
  );
  assert.equal(
    JSON.stringify(publicView(s, seller, now)).includes(image),
    true,
  );
  assert.equal(JSON.stringify(s.audit).includes(image), false);
  assert.throws(() =>
    execute(
      s,
      admin,
      "config.save",
      {
        ...s.config,
        barcodeImages: { "5000": "data:image/svg+xml;base64,AAAA" },
      },
      now,
    ),
  );
});
test("promociones respetan consentimiento y servicio no lo requiere", () => {
  const { s, c } = fixture();
  execute(
    s,
    seller,
    "message.send",
    { customerId: c.id, title: "Hola", body: "Mensaje", email: true },
    now,
  );
  assert.equal(s.messages.length, 0);
  assert.equal(s.outbox.length, 0);
  c.emailConsent = true;
  execute(
    s,
    seller,
    "message.send",
    { customerId: c.id, title: "Hola", body: "Mensaje", email: true },
    now,
  );
  assert.equal(s.messages.length, 1);
  assert.equal(s.outbox[0].messageId, s.messages[0].id);
  c.emailConsent = false;
  c.status = "approval";
  execute(s, admin, "registration.reject", { customerId: c.id }, now);
  assert.equal(s.outbox.length, 2);
});
test("campaña bonus es idempotente y respeta límite mensual", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  execute(
    s,
    admin,
    "campaign.save",
    {
      name: "Bono",
      body: "Hola {nombre}",
      type: "bonus",
      bonus: 100,
      from: days(now, -1),
      to: days(now, 2),
    },
    now,
  );
  daily(s, now);
  daily(s, now);
  assert.equal(balance(s, c.id, now), 100);
  assert.equal(s.messages.filter((m) => m.tag === "campaign").length, 1);
  for (let i = 0; i < 6; i++)
    execute(
      s,
      seller,
      "message.send",
      { title: "Promo", body: "Hola", email: true },
      now,
    );
  assert.equal(
    s.messages.filter((m) => ["campaign", "notice"].includes(m.tag)).length,
    4,
  );
});
test("audiencia promocional excluye falta de consentimiento y límite mensual", () => {
  const { s, c } = fixture();
  const capped = newCustomer(
    s,
    { name: "Bea", email: "bea@example.invalid" },
    now,
    "active",
  );
  const optedOut = newCustomer(
    s,
    { name: "Caro", email: "caro@example.invalid" },
    now,
    "active",
  );
  c.emailConsent = true;
  capped.emailConsent = true;
  for (let i = 0; i < 4; i++)
    notify(s, capped, "Promo", "Texto", "notice", now);
  const audience = promotionAudience(s, "all", now);
  assert.deepEqual(
    audience.recipients.map((item) => item.id),
    [c.id],
  );
  assert.equal(audience.noConsent, 1);
  assert.equal(audience.atLimit, 1);
  assert.equal(optedOut.emailConsent, false);
  extensionCommand(
    s,
    seller,
    "message.schedule",
    { title: "Hola", body: "Texto", segment: "all" },
    now,
  );
  daily(s, now);
  assert.equal(s.messages.filter((m) => m.title === "Hola").length, 1);
});
test("mensaje programado para una clienta se recupera tras una interrupción", () => {
  const { s, c } = fixture();
  const other = newCustomer(
    s,
    { name: "Otra", email: "otra@example.invalid" },
    now,
    "active",
  );
  c.emailConsent = true;
  other.emailConsent = true;
  extensionCommand(
    s,
    seller,
    "message.schedule",
    {
      title: "Individual",
      body: "Texto",
      segment: "all",
      customerId: c.id,
      sendAt: days(now, 1),
    },
    now,
  );
  daily(s, days(now, 4));
  assert.deepEqual(
    s.messages.filter((m) => m.title === "Individual").map((m) => m.customerId),
    [c.id],
  );
  assert.throws(
    () =>
      extensionCommand(
        s,
        seller,
        "message.schedule",
        { title: "Pasado", body: "Texto", sendAt: days(now, -1) },
        now,
      ),
    /fecha programada debe ser futura/i,
  );
});
test("aviso automático respeta consentimiento, canal y límite promocional", () => {
  const { s, c } = fixture();
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  s.lots[0].expires = days(now, 10);
  s.config.templates.expiry.channel = "email";
  daily(s, now);
  assert.equal(s.messages.length, 0);
  assert.equal(s.outbox.length, 0);
  assert.equal(s.lots[0].warned, undefined);
  c.emailConsent = true;
  daily(s, now);
  assert.equal(s.messages.length, 0);
  assert.equal(s.outbox.length, 1);
  assert.equal(s.outbox[0].templateKey, "expiry");
  assert.equal(s.outbox[0].messageId, undefined);
  assert.match(s.outbox[0].text, /BAJA/);
  assert.equal(promotionCount(s, c.id, now), 1);
  for (let i = 0; i < 3; i++)
    notify(s, c, "Promo", "Texto", "notice", now, false, "manual");
  assert.equal(promotionAudience(s, "all", now).atLimit, 1);
  daily(s, days(now, 1));
  assert.equal(s.outbox.length, 1);
});
test("el límite promocional usa el mes de Argentina", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  for (let i = 0; i < 4; i++)
    notify(s, c, "Promo", "Texto", "notice", "2026-11-30T23:00:00Z", false);
  assert.equal(promotionCount(s, c.id, "2026-12-01T01:00:00Z"), 4);
  assert.equal(promotionCount(s, c.id, "2026-12-01T03:01:00Z"), 0);
});
test("resolución de ticket usa la plantilla de servicio configurada", () => {
  const { s, c } = fixture();
  const customer = { id: "u", role: "customer" as const, customerId: c.id };
  const photo =
    "data:image/png;base64," +
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]).toString(
      "base64",
    );
  s.config.templates.purchaseApproved.title = "Ticket aprobado personalizado";
  s.config.templates.purchaseApproved.body = "Recibimos {ticket}";
  extensionCommand(
    s,
    customer,
    "ticket.submit",
    { pdv: "0001", number: "9", amount: 10000, date: "2026-11-14", photo },
    now,
  );
  extensionCommand(
    s,
    seller,
    "ticket.resolve",
    { id: s.submissions[0].id, resolution: "approved" },
    now,
  );
  assert.equal(s.messages[0].title, "Ticket aprobado personalizado");
  assert.match(s.messages[0].body, /0001-00000009/);
  assert.equal(s.outbox[0].templateKey, "purchaseApproved");
});
test("historial vincula correo y portal sin adivinar asociaciones ambiguas", () => {
  const { s, c } = fixture();
  c.emailConsent = true;
  notify(s, c, "Nuevo", "Texto", "notice", now, true, "manual");
  let history = messageHistory(publicView(s, admin, now));
  assert.equal(history.length, 1);
  assert.equal(history[0].message?.body, "Texto");
  assert.equal(history[0].outbox?.messageId, history[0].message?.id);
  delete s.outbox[0].messageId;
  history = messageHistory(publicView(s, admin, now));
  assert.equal(history.length, 1);
  notify(s, c, "Nuevo", "Otro", "notice", now);
  delete s.outbox[1].messageId;
  history = messageHistory(publicView(s, admin, now));
  assert.equal(history.length, 4);
});

test("unificación conserva movimientos y rechaza saldos sin conciliar", () => {
  const { s, c } = fixture();
  const source = newCustomer(
    s,
    { name: c.name, email: "duplicate@example.invalid" },
    now,
  );
  const p = purchase(
    s,
    admin,
    { customerId: source.id, pdv: "0001", number: "88", amount: 50000 },
    now,
  );
  source.account.bands[0] = 100;
  assert.throws(
    () =>
      extensionCommand(
        s,
        admin,
        "customer.merge",
        { source: source.id, target: c.id },
        now,
      ),
    /conciliación/,
  );
  source.account.bands[0] = 0;
  extensionCommand(
    s,
    admin,
    "customer.merge",
    { source: source.id, target: c.id },
    now,
  );
  assert.equal(s.customers.length, 1);
  assert.equal(p.customerId, c.id);
  assert.equal(balance(s, c.id, now), 50);
});
