import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  newCustomer,
  purchase,
  days,
  execute,
  gift,
  audit,
  publicView,
  activateCustomer,
  Actor,
} from "../apps/api/src/domain";
import {
  AutomationDraft,
  processAutomations,
  queueAutomationTest,
  saveAutomation,
} from "../apps/api/src/automations";

const now = "2026-11-03T15:00:00.000Z";
const admin: Actor = { id: "admin", role: "admin" };
function setup() {
  const s = emptyState();
  s.users.push({
    id: admin.id,
    login: "admin@example.invalid",
    passwordHash: "",
    role: "admin",
    mustChange: false,
    createdAt: now,
    failures: 0,
  });
  const c = newCustomer(
    s,
    { name: "Ana Ejemplo", email: "ana@example.invalid" },
    days(now, -400),
    "active",
  );
  c.emailConsent = true;
  const draft: AutomationDraft = {
    name: "Gracias",
    title: "Hola {nombre}",
    body: "Tenés {puntos} puntos",
    trigger: "purchase",
    value: 1,
    audience: "all",
    channel: "both",
    frequencyDays: 30,
  };
  return { s, c, draft };
}
function activate(s: ReturnType<typeof emptyState>, draft: AutomationDraft) {
  const emailId = queueAutomationTest(s, admin, draft, now);
  s.outbox.find((item) => item.id === emailId)!.status = "sent";
  return saveAutomation(s, admin, { ...draft, enabled: true }, now);
}
test("activación exige prueba enviada de la versión exacta y de la administradora", () => {
  const { s, draft } = setup();
  const rule = saveAutomation(s, admin, { ...draft, enabled: false }, now);
  assert.throws(
    () =>
      saveAutomation(s, admin, { ...draft, id: rule.id, enabled: true }, now),
    /prueba/,
  );
  const testId = queueAutomationTest(s, admin, draft, now);
  assert.throws(
    () =>
      saveAutomation(s, admin, { ...draft, id: rule.id, enabled: true }, now),
    /prueba/,
  );
  s.outbox.find((item) => item.id === testId)!.status = "sent";
  assert.throws(
    () =>
      saveAutomation(
        s,
        admin,
        { ...draft, body: "Otro", id: rule.id, enabled: true },
        now,
      ),
    /prueba/,
  );
  saveAutomation(s, admin, { ...draft, id: rule.id, enabled: true }, now);
  assert.equal(rule.enabled, true);
  assert.throws(
    () => saveAutomation(s, { id: "v", role: "seller" }, draft, now),
    /administradora/,
  );
});
test("compra posterior respeta consentimiento, frecuencia, límite y reanudación", () => {
  const { s, c, draft } = setup();
  const rule = activate(s, draft);
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    days(now, 0.1),
  );
  c.emailConsent = false;
  processAutomations(s, days(now, 2));
  assert.equal(s.messages.length, 0);
  c.emailConsent = true;
  let restored = structuredClone(s);
  processAutomations(restored, days(now, 2));
  assert.equal(restored.messages.length, 1);
  const portal = publicView(
    restored,
    { id: "customer", role: "customer", customerId: c.id },
    days(now, 2),
  );
  assert.equal(portal.messages[0].automationName, undefined);
  assert.deepEqual(portal.automations, []);
  assert.doesNotMatch(restored.messages[0].body, /respondé BAJA/);
  assert.match(restored.outbox.find((item) => item.templateKey === `custom:${rule.id}`)!.text, /respondé BAJA/);
  processAutomations(restored, days(now, 3));
  assert.equal(restored.messages.length, 1);
  purchase(
    restored,
    admin,
    { customerId: c.id, pdv: "0001", number: "2", amount: 10000 },
    days(now, 4),
  );
  processAutomations(restored, days(now, 6));
  assert.equal(restored.messages.length, 1);
  processAutomations(restored, days(now, 33));
  assert.equal(restored.messages.length, 2);
  assert.equal(
    restored.audit.filter((entry) => entry.action === "automation.sent").length,
    2,
  );
  assert.equal(rule.enabled, true);
});
test("el horario argentino espera al siguiente horario y exige probar la versión exacta", () => {
  const { s, c, draft } = setup();
  const scheduled = { ...draft, sendTime: "09:00" };
  const testId = queueAutomationTest(s, admin, scheduled, now);
  s.outbox.find((item) => item.id === testId)!.status = "sent";
  assert.throws(
    () =>
      saveAutomation(
        s,
        admin,
        { ...scheduled, sendTime: "10:00", enabled: true },
        now,
      ),
    /prueba/,
  );
  const rule = saveAutomation(s, admin, { ...scheduled, enabled: true }, now);
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    "2026-11-03T16:00:00.000Z",
  );
  processAutomations(s, "2026-11-05T11:59:00.000Z");
  assert.equal(s.messages.length, 0);
  processAutomations(s, "2026-11-05T12:00:00.000Z");
  assert.equal(s.messages.length, 1);
  processAutomations(s, "2026-11-06T12:00:00.000Z");
  assert.equal(s.messages.length, 1);
  saveAutomation(
    s,
    admin,
    { ...scheduled, id: rule.id, sendTime: "", enabled: false },
    now,
  );
  assert.equal(rule.sendTime, undefined);
});
test("eventos acumulados envían solo el más reciente y respetan la frecuencia", () => {
  const { s, c, draft } = setup();
  activate(s, { ...draft, trigger: "purchase", value: 0, frequencyDays: 2 });
  const first = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    days(now, 0.1),
  );
  const second = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "2", amount: 10000 },
    days(now, 0.2),
  );
  processAutomations(s, days(now, 0.3));
  let sent = s.audit.filter((entry) => entry.action === "automation.sent");
  assert.equal(sent.length, 1);
  assert.equal(
    (sent[0].detail as { occurrence: string }).occurrence,
    `purchase:${second.id}`,
  );
  const third = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "3", amount: 10000 },
    days(now, 0.4),
  );
  const fourth = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "4", amount: 10000 },
    days(now, 0.5),
  );
  processAutomations(s, days(now, 2.2));
  assert.equal(s.messages.length, 1);
  processAutomations(s, days(now, 2.3));
  sent = s.audit.filter((entry) => entry.action === "automation.sent");
  assert.equal(sent.length, 2);
  assert.equal(
    (sent[1].detail as { occurrence: string }).occurrence,
    `purchase:${fourth.id}`,
  );
  processAutomations(s, days(now, 5));
  assert.equal(s.messages.length, 2);
  assert.ok(
    !sent.some((entry) =>
      [first.id, third.id].includes(
        (entry.detail as { occurrence: string }).occurrence.slice(9),
      ),
    ),
  );
});
test("una compra más reciente reemplaza la pendiente aunque todavía no venza su demora", () => {
  const { s, c, draft } = setup();
  activate(s, { ...draft, trigger: "purchase", value: 1 });
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    days(now, 0.1),
  );
  const latest = purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "2", amount: 10000 },
    days(now, 1),
  );
  processAutomations(s, days(now, 1.2));
  assert.equal(s.messages.length, 0);
  processAutomations(s, days(now, 2));
  const sent = s.audit.find((entry) => entry.action === "automation.sent");
  assert.equal(
    (sent?.detail as { occurrence: string }).occurrence,
    `purchase:${latest.id}`,
  );
});
test("no se envían compras anteriores a la activación aunque la demora venza después", () => {
  for (const trigger of ["purchase", "first_purchase"] as const) {
    const { s, c, draft } = setup();
    purchase(
      s,
      admin,
      { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
      days(now, -0.5),
    );
    activate(s, { ...draft, trigger, value: 1 });
    processAutomations(s, days(now, 1));
    assert.equal(s.messages.length, 0, trigger);
  }
});
test("la frecuencia aplazada vuelve a esperar el horario configurado", () => {
  const { s, c, draft } = setup();
  activate(s, {
    ...draft,
    trigger: "purchase",
    value: 0,
    frequencyDays: 1,
    sendTime: "09:00",
  });
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    "2026-11-03T16:00:00.000Z",
  );
  processAutomations(s, "2026-11-04T14:00:00.000Z");
  assert.equal(s.messages.length, 1);
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "2", amount: 10000 },
    "2026-11-04T15:00:00.000Z",
  );
  processAutomations(s, "2026-11-05T14:01:00.000Z");
  assert.equal(s.messages.length, 1);
  processAutomations(s, "2026-11-06T11:59:00.000Z");
  assert.equal(s.messages.length, 1);
  processAutomations(s, "2026-11-06T12:00:00.000Z");
  assert.equal(s.messages.length, 2);
});
test("al comenzar otro mes el límite promocional no adelanta el horario", () => {
  const { s, c, draft } = setup();
  activate(s, { ...draft, trigger: "purchase", value: 0, sendTime: "09:00" });
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    days(now, 0.1),
  );
  for (let i = 0; i < 4; i++)
    s.messages.push({
      id: String(i),
      customerId: c.id,
      title: "Aviso",
      body: "",
      tag: "notice",
      createdAt: now,
    });
  processAutomations(s, "2026-11-30T12:00:00.000Z");
  assert.equal(s.messages.length, 4);
  processAutomations(s, "2026-12-01T04:00:00.000Z");
  assert.equal(s.messages.length, 4);
  processAutomations(s, "2026-12-01T12:00:00.000Z");
  assert.equal(s.messages.length, 5);
});
test("disparadores de puntos, canje y cuenta registran una sola vez cada evento", () => {
  for (const trigger of ["points", "voucher", "account"] as const) {
    const { s, c, draft } = setup();
    c.hasAccount = true;
    activate(s, { ...draft, trigger, value: 5, channel: "both" });
    processAutomations(s, now);
    if (trigger === "points")
      purchase(
        s,
        admin,
        { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
        days(now, 1),
      );
    if (trigger === "voucher") {
      const voucher = gift(s, c, "welcome", now);
      voucher.status = "redeemed";
      voucher.redeemedAt = days(now, 1);
    }
    if (trigger === "account") {
      c.account.state = "Vencida";
      audit(
        s,
        admin,
        "account.state_imported",
        c.id,
        { from: "Activa", to: "Vencida" },
        days(now, 1),
      );
    }
    processAutomations(s, days(now, 1));
    processAutomations(s, days(now, 2));
    assert.equal(
      s.audit.filter((entry) => entry.action === "automation.sent").length,
      1,
      trigger,
    );
  }
});
test("las promociones personalizadas respetan el tope y el borrado conserva historial", () => {
  const { s, c, draft } = setup();
  const rule = activate(s, { ...draft, trigger: "points", value: 1 });
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  for (let i = 0; i < 4; i++)
    s.messages.push({
      id: String(i),
      customerId: c.id,
      title: "Aviso",
      body: "",
      tag: "notice",
      createdAt: now,
    });
  processAutomations(s, now);
  assert.equal(s.messages.length, 4);
  processAutomations(s, "2026-12-03T15:00:00.000Z");
  assert.equal(s.messages.length, 5);
  execute(
    s,
    admin,
    "automation.delete",
    { id: rule.id },
    "2026-12-03T15:00:00.000Z",
  );
  assert.equal(s.automations.length, 0);
  assert.ok(s.audit.some((entry) => entry.action === "automation.sent"));
});
test("disparadores de primera compra, inactividad y aniversario esperan la fecha correcta", () => {
  for (const trigger of [
    "first_purchase",
    "inactive",
    "anniversary",
  ] as const) {
    const { s, c, draft } = setup();
    c.joined = "2025-11-05T15:00:00.000Z";
    const value = trigger === "anniversary" ? -1 : 2;
    activate(s, { ...draft, trigger, value });
    if (trigger !== "anniversary")
      purchase(
        s,
        admin,
        { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
        now,
      );
    processAutomations(s, now);
    assert.equal(s.messages.length, 0, trigger);
    processAutomations(s, days(now, trigger === "anniversary" ? 1 : 2));
    assert.equal(s.messages.length, 1, trigger);
    processAutomations(s, days(now, 10));
    assert.equal(s.messages.length, 1, trigger);
  }
});
test("inactividad incluye a clientas sin compras desde su ingreso", () => {
  const { s, draft } = setup();
  activate(s, { ...draft, trigger: "inactive", value: 30 });
  processAutomations(s, now);
  assert.equal(s.messages.length, 1);
  processAutomations(s, days(now, 60));
  assert.equal(s.messages.length, 1);
});
test("inactividad de una precarga empieza al activarse, no al importarse", () => {
  const { s, c, draft } = setup();
  c.status = "pending";
  s.config.welcome.enabled = false;
  activateCustomer(s, c, now);
  activate(s, { ...draft, trigger: "inactive", value: 1 });
  processAutomations(s, days(now, 0.1));
  assert.equal(s.messages.length, 0);
  processAutomations(s, days(now, 1));
  assert.equal(s.messages.length, 1);
});
test("canal solo email respeta el filtro de cuenta y cuenta una promoción", () => {
  const { s, c, draft } = setup();
  activate(s, {
    ...draft,
    trigger: "points",
    value: 1,
    audience: "with_account",
    channel: "email",
  });
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  processAutomations(s, now);
  assert.equal(s.outbox.filter((item) => item.customerId === c.id).length, 0);
  c.hasAccount = true;
  processAutomations(s, now);
  assert.equal(s.messages.length, 0);
  assert.equal(
    s.outbox.filter(
      (item) => item.customerId === c.id && item.automationName === "Gracias",
    ).length,
    1,
  );
});
test("puntos vuelven a dispararse tras bajar y volver a superar el umbral", () => {
  const { s, c, draft } = setup();
  activate(s, { ...draft, trigger: "points", value: 5, frequencyDays: 1 });
  processAutomations(s, now);
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    days(now, 1),
  );
  processAutomations(s, days(now, 1));
  s.lots[0].remaining = 0;
  processAutomations(s, days(now, 2));
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "2", amount: 10000 },
    days(now, 3),
  );
  processAutomations(s, days(now, 3));
  assert.equal(s.messages.length, 2);
});
test("al reactivar un disparador de puntos no reutiliza la identidad del evento anterior", () => {
  const { s, c, draft } = setup();
  const input = {
    ...draft,
    trigger: "points" as const,
    value: 5,
    frequencyDays: 1,
  };
  const rule = activate(s, input);
  purchase(
    s,
    admin,
    { customerId: c.id, pdv: "0001", number: "1", amount: 10000 },
    now,
  );
  processAutomations(s, now);
  saveAutomation(
    s,
    admin,
    { ...input, id: rule.id, enabled: false },
    days(now, 1),
  );
  saveAutomation(
    s,
    admin,
    { ...input, id: rule.id, enabled: true },
    days(now, 2),
  );
  processAutomations(s, days(now, 2));
  assert.equal(s.messages.length, 2);
});
