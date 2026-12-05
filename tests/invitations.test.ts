import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, newCustomer } from "../apps/api/src/domain";
import {
  cancelInvitationBatch,
  invitationPlan,
  invitationsSentToday,
  processInvitationBatch,
  startInvitationBatch,
} from "../apps/api/src/invitations";

const admin = { id: "admin", role: "admin" as const };
const now = "2026-11-16T02:59:00.000Z";
function fixture(count: number) {
  const state = emptyState();
  for (let i = 0; i < count; i++)
    newCustomer(state, { name: `Clienta ${i}`, email: `${i}@example.invalid` }, now);
  return state;
}

test("tanda respeta límite diario argentino y retoma sin duplicar después de reiniciar", async () => {
  const state = fixture(3);
  state.config.dailyInviteLimit = 2;
  startInvitationBatch(state, admin, invitationPlan(state, now).fingerprint, now);
  const queued: string[] = [];
  const enqueue = async (customerId: string) => { queued.push(customerId); };
  assert.equal(await processInvitationBatch(state, now, true, enqueue), true);
  assert.equal(await processInvitationBatch(state, now, true, enqueue), true);
  assert.equal(await processInvitationBatch(state, now, true, enqueue), false);
  assert.equal(invitationsSentToday(state, now), 2);
  const restarted = structuredClone(state);
  const tomorrow = "2026-11-16T03:01:00.000Z";
  assert.equal(invitationsSentToday(restarted, tomorrow), 0);
  assert.equal(await processInvitationBatch(restarted, tomorrow, true, enqueue), false);
  assert.equal(new Set(queued).size, 3);
  assert.equal(restarted.invitationBatches[0].status, "completed");
  assert.equal(restarted.invitationBatches[0].queued, 3);
  assert.equal(await processInvitationBatch(restarted, tomorrow, true, enqueue), false);
});

test("plan exige confirmar la lista actual y excluye correos ambiguos o cuentas inhabilitadas", () => {
  const state = fixture(2);
  const stale = invitationPlan(state, now);
  state.customers[0].email = "changed@example.invalid";
  assert.throws(() => startInvitationBatch(state, admin, stale.fingerprint, now), /lista cambió/);
  state.customers[1].email = state.customers[0].email;
  assert.equal(invitationPlan(state, now).count, 0);
  state.customers[1].email = "other@example.invalid";
  state.users.push({
    id: "disabled", login: state.customers[1].email, customerId: state.customers[1].id,
    role: "customer", passwordHash: "", mustChange: true, createdAt: now,
    failures: 0, disabled: true,
  });
  assert.equal(invitationPlan(state, now).count, 1);
});
test("plan admite 10.000 clientas sin duplicar destinatarias", () => {
  const state = fixture(1);
  const template = state.customers[0];
  state.customers = Array.from({ length: 10000 }, (_, index) => ({
    ...structuredClone(template),
    id: `customer-${index}`,
    email: `customer-${index}@example.invalid`,
  }));
  const plan = invitationPlan(state, now);
  assert.equal(plan.count, 10000);
  const batch = startInvitationBatch(state, admin, plan.fingerprint, now);
  assert.equal(new Set(batch.pendingIds).size, 10000);
});

test("tanda se pausa si no hay correo y omite clientas que ya activaron", async () => {
  const state = fixture(2);
  const batch = startInvitationBatch(state, admin, invitationPlan(state, now).fingerprint, now);
  let calls = 0;
  const enqueue = async () => { calls++; };
  assert.equal(await processInvitationBatch(state, now, false, enqueue), false);
  assert.match(batch.error!, /no está configurado/);
  state.customers.find((customer) => customer.id === batch.pendingIds[0])!.status = "active";
  assert.equal(await processInvitationBatch(state, now, true, enqueue), false);
  assert.equal(calls, 1);
  assert.equal(batch.skipped, 1);
  assert.equal(batch.queued, 1);
  assert.equal(batch.error, undefined);
});

test("cancelar conserva lo ya procesado e impide nuevas invitaciones", async () => {
  const state = fixture(2);
  const batch = startInvitationBatch(state, admin, invitationPlan(state, now).fingerprint, now);
  let calls = 0;
  const enqueue = async () => { calls++; };
  await processInvitationBatch(state, now, true, enqueue);
  cancelInvitationBatch(state, admin, batch.id, now);
  assert.equal(await processInvitationBatch(state, now, true, enqueue), false);
  assert.equal(calls, 1);
  assert.equal(batch.pendingIds.length, 1);
  assert.equal(batch.status, "cancelled");
});
