import assert from "node:assert/strict";
const root = process.env.TEST_API_URL || "http://127.0.0.1:4010/api/";
async function call(path, body, cookie) {
  const r = await fetch(root + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: process.env.TEST_API_URL
        ? new URL(root).origin
        : "http://localhost:4010",
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
const admin = await call("login", {
  login: "admin@morowa.local",
  password: "MorowaDemo2026!",
});
assert.equal(admin.status, 201);
assert.equal(
  (await call("state", undefined, admin.cookie)).data.demo,
  true,
  "Solo ejecutar en demo",
);
const seller = await call("login", {
  login: "vendedora@morowa.local",
  password: "MorowaDemo2026!",
});
assert.equal(seller.status, 201);
const n = Date.now(),
  email = `test${n}@example.invalid`,
  password = "DemoNuevaClave123!";
const registered = await call("register", {
  firstName: "ana",
  lastName: "pérez " + n,
  email,
  area: "0261",
  phone: "155551234",
  birthday: "2/4",
  password,
  accepted: true,
});
assert.equal(registered.status, 201, JSON.stringify(registered.data));
assert.equal(registered.data.registrationCreated, true);
const pending = await call("login", { login: email, password });
assert.match(pending.data.message, /revisión/);
const c = (await call("state", undefined, admin.cookie)).data.customers.find(
  (c) => c.email === email,
);
const registrationOutbox = (await call("state", undefined, admin.cookie)).data
  .outbox;
assert.equal(
  registrationOutbox.filter(
    (o) =>
      o.to === email && o.subject === "Recibimos tu solicitud al Club Morowa",
  ).length,
  1,
);
assert.equal(c.phone, "5492615551234");
assert.equal(c.birthday, "02/04");
assert.equal(c.hasAccount, false);
assert.equal(
  (
    await call(
      "command",
      { action: "registration.approve", input: { customerId: c.id } },
      seller.cookie,
    )
  ).status,
  400,
);
assert.equal(
  (
    await call(
      "command",
      {
        action: "registration.approve",
        input: { customerId: c.id, hasAccount: true },
      },
      admin.cookie,
    )
  ).status,
  201,
);
const login = await call("login", { login: email, password });
assert.equal(login.status, 201);
assert.equal(login.data.mustChange, false);
const view = (await call("state", undefined, login.cookie)).data;
assert.equal(view.customers[0].status, "active");
assert.equal(view.vouchers.filter((v) => v.kind === "welcome").length, 1);
const approvedState = (await call("state", undefined, admin.cookie)).data;
assert.equal(
  approvedState.outbox.filter(
    (o) => o.to === email && /Bienvenida/i.test(o.subject),
  ).length,
  1,
);
assert.equal(
  (await call("login", { login: "30412887", password: "MorowaDemo2026!" }))
    .status,
  401,
);
for (const e of [email, "missing@example.invalid"]) {
  const recovery = await call("recover", { email: e });
  assert.equal(recovery.status, 201);
  assert.match(
    recovery.data.message,
    /Modo demostración.*no se envían correos reales/,
  );
}
const recoveryState = (await call("state", undefined, admin.cookie)).data;
const recoveryMail = recoveryState.outbox.find(
  (o) => o.to === email && /Recuperá tu acceso/.test(o.subject),
);
assert.ok(
  recoveryMail,
  "La recuperación debe generar un correo para la clienta",
);
// Admin state deliberately hides email bodies/tokens. Exercise the same reset
// endpoint with a separate demo account and the authorized copy-link action.
const resetFixture = recoveryState.customers.find(
  (x) => x.status === "active" && x.email === "clienta0@example.invalid",
);
assert.ok(resetFixture);
const resetLink = await call(
  "invite",
  { customerId: resetFixture.id, reset: true, copyOnly: true },
  admin.cookie,
);
assert.equal(resetLink.status, 201);
const recoveryToken = resetLink.data.link.split("#activar/")[1];
assert.ok(recoveryToken);
const recoveryInfo = await call("activation-info", { token: recoveryToken });
assert.ok(Date.parse(recoveryInfo.data.expiresAt) - Date.now() > 3.9 * 3600000);
assert.ok(Date.parse(recoveryInfo.data.expiresAt) - Date.now() <= 4 * 3600000);
const newPassword = "ClaveRenovadaPrueba123!";
assert.equal(
  (await call("activate", { token: recoveryToken, password: newPassword }))
    .status,
  201,
);
assert.equal(
  (
    await call("login", {
      login: resetFixture.email,
      password: "MorowaDemo2026!",
    })
  ).status,
  401,
);
assert.equal(
  (await call("login", { login: resetFixture.email, password: newPassword }))
    .status,
  201,
);
assert.equal(
  (await call("activate", { token: recoveryToken, password: newPassword }))
    .status,
  400,
);
const preloaded = await call(
  "command",
  {
    action: "customer.create",
    input: { name: "Gómez, María " + n, email: `pre${n}@example.invalid` },
  },
  admin.cookie,
);
assert.equal(preloaded.status, 201, JSON.stringify(preloaded.data));
// A copy-link intentionally rotates the previous token; create via import-like account without auto-invite for this check using a fixture pending account.
const fixture = (
  await call("state", undefined, admin.cookie)
).data.customers.find((c) => c.status === "pending" && !c.lastInvite);
assert.ok(fixture);
const link = await call(
  "invite",
  { customerId: fixture.id, copyOnly: true },
  admin.cookie,
);
assert.equal(link.status, 201);
const token = link.data.link.split("#activar/")[1];
const activationInfo = await call("activation-info", { token });
assert.equal(activationInfo.status, 201);
assert.ok(
  Date.parse(activationInfo.data.expiresAt) - Date.now() > 47.9 * 3600000,
);
assert.ok(
  Date.parse(activationInfo.data.expiresAt) - Date.now() <= 48 * 3600000,
);
assert.equal(
  (await call("activate", { token, password, accepted: false })).status,
  400,
);
const activated = await call("activate", { token, password, accepted: true });
assert.equal(activated.status, 201, JSON.stringify(activated.data));
assert.equal(activated.data.mustChange, false);
assert.equal(
  (await call("activate", { token, password, accepted: true })).status,
  400,
);
assert.equal((await call("team", undefined, seller.cookie)).status, 400);
const shared = await call(
  "team",
  {
    name: "Ventas",
    email: "ventas",
    role: "seller",
    password: "ClaveVentas123!",
  },
  admin.cookie,
);
assert.equal(shared.status, 201, JSON.stringify(shared.data));
const sharedLogin = await call("login", {
  login: "ventas",
  password: "ClaveVentas123!",
});
assert.equal(sharedLogin.status, 201);
const sharedUser = (await call("team", undefined, admin.cookie)).data.find(
  (u) => u.login === "ventas",
);
assert.equal(
  (await call("team", { id: sharedUser.id, role: "admin" }, admin.cookie))
    .status,
  400,
);
assert.equal(
  (
    await call(
      "team",
      { id: sharedUser.id, password: "OtraClaveVentas123!" },
      admin.cookie,
    )
  ).status,
  201,
);
assert.equal((await call("state", undefined, sharedLogin.cookie)).status, 401);
assert.equal(
  (await call("login", { login: "ventas", password: "OtraClaveVentas123!" }))
    .status,
  201,
);
const staffInvite = await call(
  "team",
  {
    name: "Equipo Demo",
    email: `equipo${n}@example.invalid`,
    role: "seller",
    copyOnly: true,
  },
  admin.cookie,
);
assert.equal(staffInvite.status, 201, JSON.stringify(staffInvite.data));
const staffInfo = await call("activation-info", {
  token: staffInvite.data.link.split("#activar/")[1],
});
assert.ok(Date.parse(staffInfo.data.expiresAt) - Date.now() > 47.9 * 3600000);
assert.ok(Date.parse(staffInfo.data.expiresAt) - Date.now() <= 48 * 3600000);
assert.equal(
  (await call("ticket/photo?id=missing", undefined, login.cookie)).status,
  400,
);
assert.equal((await call("reports", undefined, login.cookie)).status, 400);
const balanceName = `Saldo Demo ${n}`;
assert.equal(
  (
    await call(
      "command",
      {
        action: "customer.create",
        input: {
          name: balanceName,
          email: `saldo${n}@example.invalid`,
          hasAccount: true,
        },
      },
      admin.cookie,
    )
  ).status,
  201,
);
const balanceState = (await call("state", undefined, admin.cookie)).data;
balanceState.config.accountChangeConfirmPercent = 0;
assert.equal(
  (
    await call(
      "command",
      { action: "config.save", input: balanceState.config },
      admin.cookie,
    )
  ).status,
  201,
);
const balanceCustomer = balanceState.customers.find(
  (customer) => customer.name === balanceName,
);
const csv = `Cliente,Saldo,15 dias,30 dias,60 dias,90 dias,+90 dias\n${balanceName},100,0,0,0,0,100\n`;
const importBody = {
  base64: Buffer.from(csv).toString("base64"),
  kind: "balances",
  fileDate: balanceState.now.slice(0, 10),
  zeroMissing: false,
  selection: [{ row: 2 }],
};
const plan = await call("import/plan", importBody, admin.cookie);
assert.equal(plan.status, 201, JSON.stringify(plan.data));
assert.equal(plan.data.requiresExtraConfirmation, true);
assert.equal(
  (
    await call(
      "import/confirm",
      { ...importBody, fingerprint: plan.data.fingerprint },
      admin.cookie,
    )
  ).status,
  400,
);
assert.equal(
  (
    await call(
      "command",
      {
        action: "account.state",
        input: { customerId: balanceCustomer.id, state: "Bloqueada" },
      },
      admin.cookie,
    )
  ).status,
  201,
);
assert.equal(
  (
    await call(
      "import/confirm",
      {
        ...importBody,
        fingerprint: plan.data.fingerprint,
        confirmMassChange: true,
      },
      admin.cookie,
    )
  ).status,
  400,
);
assert.equal(
  (
    await call(
      "command",
      {
        action: "account.state",
        input: { customerId: balanceCustomer.id, state: "Activa" },
      },
      admin.cookie,
    )
  ).status,
  201,
);
const updatedPlan = await call("import/plan", importBody, admin.cookie);
assert.equal(
  (
    await call(
      "import/confirm",
      {
        ...importBody,
        fingerprint: updatedPlan.data.fingerprint,
        confirmMassChange: true,
      },
      admin.cookie,
    )
  ).status,
  201,
);
assert.equal(
  (await call("state", undefined, admin.cookie)).data.customers.find(
    (customer) => customer.id === balanceCustomer.id,
  ).accountStatus,
  "Vencida",
);
const teamInput = { name: "Clienta de prueba", email: resetFixture.email, role: "seller", invite: true };
const linkPreview = await call("team", teamInput, admin.cookie);
assert.equal(linkPreview.data.needsConfirmation, true);
assert.equal((await call("team", { ...teamInput, linkCustomer: true }, admin.cookie)).data.linked, true);
const linkedLogin = await call("login", { login: resetFixture.email, password: newPassword });
assert.equal(linkedLogin.status, 201);
assert.equal(linkedLogin.data.actor.role, "seller");
assert.equal(linkedLogin.data.canSwitchView, true);
assert.equal(
  (await call("command", { action: "purchase.create", input: { customerId: resetFixture.id, pdv: "0001", number: "87654321", amount: 10000 } }, linkedLogin.cookie)).status,
  400,
);
const portalSession = await call("session/view", { view: "portal" }, linkedLogin.cookie);
assert.equal(portalSession.data.actor.role, "customer");
const portalState = await call("state", undefined, linkedLogin.cookie);
assert.equal(portalState.data.customers.length, 1);
assert.equal(portalState.data.customers[0].id, resetFixture.id);
assert.equal((await call("team", undefined, linkedLogin.cookie)).status, 400);
assert.equal((await call("session/view", { view: "panel" }, linkedLogin.cookie)).data.actor.role, "seller");
assert.equal((await call("session/view", { view: "panel" }, login.cookie)).status, 400);
const linkedUser = (await call("team", undefined, admin.cookie)).data.find((u) => u.login === resetFixture.email);
assert.ok(linkedUser?.linkedCustomer);
assert.equal((await call("team", { id: linkedUser.id, disabled: true }, admin.cookie)).status, 201);
assert.equal((await call("state", undefined, linkedLogin.cookie)).status, 401);
const customerOnlyLogin = await call("login", { login: resetFixture.email, password: newPassword });
assert.equal(customerOnlyLogin.data.actor.role, "customer");
assert.equal(customerOnlyLogin.data.canSwitchView, false);
assert.equal((await call("state", undefined, customerOnlyLogin.cookie)).status, 200);
assert.equal((await call("session/view", { view: "panel" }, customerOnlyLogin.cookie)).status, 400);
assert.equal((await call("team", { id: linkedUser.id, disabled: false }, admin.cookie)).status, 201);
assert.equal((await call("state", undefined, customerOnlyLogin.cookie)).status, 401);
const reactivated = await call("login", { login: resetFixture.email, password: newPassword });
assert.equal(reactivated.data.actor.role, "seller");
assert.equal(reactivated.data.canSwitchView, true);
const audienceState = (await call("state", undefined, admin.cookie)).data;
const audienceConfig = structuredClone(audienceState.config);
audienceConfig.warnDays = 365;
const audience = await call("templates/audience", { key: "expiry", config: audienceConfig }, admin.cookie);
assert.equal(audience.status, 201);
assert.ok(audience.data.count > 0);
assert.equal((await call("templates/audience", { key: "expiry", config: audienceConfig }, seller.cookie)).status, 400);
const afterAudience = (await call("state", undefined, admin.cookie)).data;
assert.equal(afterAudience.messages.length, audienceState.messages.length);
assert.equal(afterAudience.outbox.length, audienceState.outbox.length);
const legalConfig = (await call("state", undefined, admin.cookie)).data.config;
const previousTerms = legalConfig.terms;
legalConfig.terms += "\nActualización de prueba.";
assert.equal((await call("command", { action: "config.save", input: legalConfig }, admin.cookie)).status, 201);
const legalHistory = await call("legal/history?field=terms", undefined, admin.cookie);
assert.equal(legalHistory.status, 200);
assert.equal(legalHistory.data[0].detail.previous.text, previousTerms);
assert.equal(legalHistory.data[0].detail.current.text, legalConfig.terms);
assert.equal((await call("legal/history?field=terms", undefined, seller.cookie)).status, 400);
const deniedBeforeAcceptance = await call("state", undefined, login.cookie);
assert.equal(deniedBeforeAcceptance.status, 403);
assert.equal(deniedBeforeAcceptance.data.code, "TERMS_REQUIRED");
const legalSession = await call("session", undefined, login.cookie);
assert.ok(legalSession.data.legal);
assert.equal((await call("legal/accept", { accepted: true, ...legalSession.data.legal, termsVersion: "antigua" }, login.cookie)).status, 400);
assert.equal((await call("legal/accept", { accepted: true, ...legalSession.data.legal }, login.cookie)).status, 201);
assert.equal((await call("state", undefined, login.cookie)).status, 200);
assert.equal((await call("legal/accept", { accepted: true, ...legalSession.data.legal }, seller.cookie)).status, 400);
const currentLegal = (await call("public-config")).data;
const selfRegistration = {
  firstName: "Vendedora", lastName: "Prueba", area: "261", phone: "5551234",
  birthday: "20/11", accepted: true, termsVersion: currentLegal.termsVersion,
  privacyVersion: currentLegal.privacyVersion, emailConsent: false,
};
assert.equal((await call("team/register-club", { ...selfRegistration, accepted: false }, seller.cookie)).status, 400);
assert.equal((await call("team/register-club", { ...selfRegistration, termsVersion: "antigua" }, seller.cookie)).status, 400);
assert.equal((await call("team/register-club", selfRegistration, seller.cookie)).status, 201);
assert.equal((await call("team/register-club", selfRegistration, seller.cookie)).status, 400);
assert.equal((await call("session/view", { view: "portal" }, seller.cookie)).status, 400);
const sellerDuringReview = await call("login", { login: "vendedora@morowa.local", password: "MorowaDemo2026!" });
assert.equal(sellerDuringReview.data.actor.role, "seller");
const teamCustomer = (await call("state", undefined, admin.cookie)).data.customers.find((item) => item.email === "vendedora@morowa.local");
assert.equal(teamCustomer.status, "approval");
assert.equal((await call("command", { action: "registration.approve", input: { customerId: teamCustomer.id } }, admin.cookie)).status, 201);
assert.equal((await call("session/view", { view: "portal" }, seller.cookie)).data.actor.role, "customer");
const ownPortal = (await call("state", undefined, seller.cookie)).data;
assert.equal(ownPortal.customers[0].id, teamCustomer.id);
assert.equal(ownPortal.vouchers.filter((voucher) => voucher.kind === "welcome").length, 1);
assert.equal((await call("session/view", { view: "panel" }, seller.cookie)).data.actor.role, "seller");
assert.equal((await call("command", { action: "purchase.create", input: { customerId: teamCustomer.id, pdv: "0001", number: "88888888", amount: 10000 } }, seller.cookie)).status, 400);
console.log(
  "Registro, aceptación legal, activación, permisos e importación: OK",
);
