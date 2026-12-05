import { createHash } from "node:crypto";
import { Actor, audit, Customer, days, ensure, id, InvitationBatch, State, User } from "./domain";

const localDay = (at: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));

export function invitationsSentToday(s: State, now: string) {
  const today = localDay(now);
  return s.audit.filter(
    (event) =>
      event.action === "invitation.batch_item" && localDay(event.at) === today,
  ).length;
}

function eligibilityIndex(s: State) {
  const customers = new Map<string, Customer>();
  const emailCounts = new Map<string, number>();
  const users = new Map<string, User[]>();
  for (const customer of s.customers) {
    customers.set(customer.id, customer);
    const email = customer.email.trim().toLowerCase();
    emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  }
  for (const user of s.users) {
    if (!user.customerId) continue;
    const matches = users.get(user.customerId) || [];
    matches.push(user);
    users.set(user.customerId, matches);
  }
  return { customers, emailCounts, users };
}
function eligible(s: State, index: ReturnType<typeof eligibilityIndex>, customerId: string, now: string) {
  const customer = index.customers.get(customerId);
  if (!customer || customer.status !== "pending") return false;
  const email = customer.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  if (index.emailCounts.get(email) !== 1) return false;
  const users = index.users.get(customerId) || [];
  if (users.length > 1 || users[0]?.disabled) return false;
  return !users[0]?.lastInvite || days(users[0].lastInvite, s.config.reinviteDays) <= now;
}
function candidates(s: State, now: string) {
  const index = eligibilityIndex(s);
  return s.customers
    .filter((customer) => eligible(s, index, customer.id, now))
    .sort((a, b) => a.joined.localeCompare(b.joined) || a.id.localeCompare(b.id));
}

export function invitationPlan(s: State, now: string) {
  const pending = s.customers.filter((customer) => customer.status === "pending");
  const available = candidates(s, now);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({
      candidates: available.map((customer) => [customer.id, customer.email]),
      dailyLimit: s.config.dailyInviteLimit ?? 50,
    }))
    .digest("hex");
  const batch = s.invitationBatches.find((item) => item.status === "running");
  return {
    count: available.length,
    excluded: pending.length - available.length,
    dailyLimit: s.config.dailyInviteLimit ?? 50,
    todayQueued: invitationsSentToday(s, now),
    fingerprint,
    batch: batch && {
      id: batch.id,
      total: batch.total,
      remaining: batch.pendingIds.length,
      queued: batch.queued,
      skipped: batch.skipped,
      error: batch.error,
    },
  };
}

export function startInvitationBatch(s: State, actor: Actor, fingerprint: string, now: string) {
  ensure(actor.role === "admin", "Solo administradora.");
  ensure(!s.invitationBatches.some((item) => item.status === "running"), "Ya hay una tanda en curso.");
  const plan = invitationPlan(s, now);
  ensure(plan.fingerprint === fingerprint, "La lista cambió. Revisá nuevamente antes de confirmar.");
  ensure(plan.count > 0, "No hay clientas pendientes disponibles para invitar.");
  ensure(s.config.templates.invite?.enabled, "El mensaje de invitación está deshabilitado.");
  const pendingIds = candidates(s, now).map((customer) => customer.id);
  const batch: InvitationBatch = {
    id: id(), actorId: actor.id, createdAt: now, pendingIds,
    total: pendingIds.length, queued: 0, skipped: 0, status: "running" as const,
  };
  s.invitationBatches.push(batch);
  audit(s, actor, "invitation.batch_scheduled", batch.id, { count: batch.total }, now);
  return batch;
}

export function cancelInvitationBatch(s: State, actor: Actor, batchId: string, now: string) {
  ensure(actor.role === "admin", "Solo administradora.");
  const batch = s.invitationBatches.find((item) => item.id === batchId && item.status === "running");
  ensure(batch, "No hay una tanda activa para cancelar.");
  batch.status = "cancelled";
  audit(s, actor, "invitation.batch_cancelled", batch.id, { remaining: batch.pendingIds.length }, now);
}

export async function processInvitationBatch(
  s: State,
  now: string,
  mailAvailable: boolean,
  enqueue: (customerId: string) => Promise<void>,
) {
  const batch = s.invitationBatches.find((item) => item.status === "running");
  if (!batch) return false;
  const reason = !mailAvailable
    ? "El envío de email no está configurado."
    : !s.config.templates.invite?.enabled
      ? "El mensaje de invitación está deshabilitado."
      : undefined;
  if (reason) {
    batch.error = reason;
    return false;
  }
  batch.error = undefined;
  if (invitationsSentToday(s, now) >= (s.config.dailyInviteLimit ?? 50)) return false;
  const actor: Actor = { id: batch.actorId, role: "admin" };
  const index = eligibilityIndex(s);
  while (batch.pendingIds.length) {
    const customerId = batch.pendingIds[0];
    if (!eligible(s, index, customerId, now)) {
      batch.pendingIds.shift();
      batch.skipped++;
      audit(s, actor, "invitation.batch_skipped", customerId, { batchId: batch.id }, now);
      continue;
    }
    await enqueue(customerId);
    batch.pendingIds.shift();
    batch.queued++;
    audit(s, actor, "invitation.batch_item", customerId, { batchId: batch.id }, now);
    break;
  }
  if (!batch.pendingIds.length) {
    batch.status = "completed";
    audit(s, actor, "invitation.batch_completed", batch.id, {
      queued: batch.queued, skipped: batch.skipped,
    }, now);
  }
  return batch.status === "running";
}
