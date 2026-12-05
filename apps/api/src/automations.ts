import { createHash } from "node:crypto";
import {
  Actor,
  State,
  Customer,
  ensure,
  id,
  days,
  audit,
  notify,
  footer,
  accountStatus,
} from "./domain";
import { promotionCounts } from "./extensions";

export type AutomationTrigger =
  | "first_purchase"
  | "inactive"
  | "anniversary"
  | "points"
  | "voucher"
  | "account"
  | "purchase";
export interface AutomationDraft {
  name: string;
  title: string;
  body: string;
  trigger: AutomationTrigger;
  value: number;
  audience: "all" | "with_account" | "without_account";
  channel: "portal" | "email" | "both";
  frequencyDays: number;
  sendTime?: string;
}
export interface Automation extends AutomationDraft {
  id: string;
  enabled: boolean;
  enabledAt?: string;
}
export interface AutomationPosition {
  id: string;
  automationId: string;
  customerId: string;
  above: boolean;
  generation: number;
}

export function automationDraft(input: unknown): AutomationDraft {
  ensure(input && typeof input === "object", "Mensaje automático inválido.");
  const b = input as Record<string, unknown>;
  ensure(
    typeof b.name === "string" &&
      b.name.trim().length > 0 &&
      b.name.length <= 120,
    "Ingresá un nombre válido.",
  );
  ensure(
    typeof b.title === "string" &&
      b.title.trim().length > 0 &&
      b.title.length <= 200,
    "Ingresá un título válido.",
  );
  ensure(
    typeof b.body === "string" &&
      b.body.trim().length > 0 &&
      b.body.length <= 10000,
    "Ingresá un texto válido.",
  );
  ensure(
    [
      "first_purchase",
      "inactive",
      "anniversary",
      "points",
      "voucher",
      "account",
      "purchase",
    ].includes(String(b.trigger)),
    "Disparador inválido.",
  );
  ensure(
    ["all", "with_account", "without_account"].includes(String(b.audience)),
    "Destinatarias inválidas.",
  );
  ensure(
    ["portal", "email", "both"].includes(String(b.channel)),
    "Canal inválido.",
  );
  ensure(
    Number.isInteger(b.value) &&
      Number(b.value) >= (b.trigger === "anniversary" ? -365 : 0) &&
      Number(b.value) <= 1000000,
    "Ingresá un valor válido.",
  );
  ensure(
    (b.trigger !== "inactive" && b.trigger !== "points") || Number(b.value) > 0,
    "El valor debe ser mayor que cero.",
  );
  ensure(
    b.trigger !== "anniversary" || Number(b.value) <= 365,
    "El aniversario admite hasta 365 días.",
  );
  ensure(
    Number.isInteger(b.frequencyDays) &&
      Number(b.frequencyDays) >= 1 &&
      Number(b.frequencyDays) <= 3650,
    "Ingresá una frecuencia entre 1 y 3650 días.",
  );
  ensure(
    b.trigger !== "account" || b.channel !== "portal",
    "Los cambios de cuenta requieren aviso por email.",
  );
  ensure(
    b.sendTime === undefined ||
      b.sendTime === "" ||
      (typeof b.sendTime === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(b.sendTime)),
    "Ingresá un horario válido.",
  );
  return {
    name: b.name.trim(),
    title: b.title.trim(),
    body: b.body.trim(),
    trigger: b.trigger as AutomationTrigger,
    value: Number(b.value),
    audience: b.audience as AutomationDraft["audience"],
    channel: b.channel as AutomationDraft["channel"],
    frequencyDays: Number(b.frequencyDays),
    sendTime: b.sendTime ? String(b.sendTime) : undefined,
  };
}
export function automationFingerprint(draft: AutomationDraft) {
  const {
    name,
    title,
    body,
    trigger,
    value,
    audience,
    channel,
    frequencyDays,
    sendTime,
  } = draft;
  return createHash("sha256")
    .update(
      JSON.stringify({
        name,
        title,
        body,
        trigger,
        value,
        audience,
        channel,
        frequencyDays,
        sendTime,
      }),
    )
    .digest("hex");
}
function scheduledAt(due: string, sendTime: string) {
  const [hour, minute] = sendTime.split(":").map(Number);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(due));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  let time = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour + 3,
    minute,
  );
  if (time < Date.parse(due)) time += 86400000;
  return new Date(time).toISOString();
}
export function queueAutomationTest(
  s: State,
  a: Actor,
  input: unknown,
  now: string,
) {
  ensure(a.role === "admin", "Solo administradora.");
  const draft = automationDraft(input);
  const user = s.users.find((item) => item.id === a.id);
  ensure(
    user && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.login),
    "La administradora necesita un email válido para recibir la prueba.",
  );
  const sample = (value: string) =>
    value
      .replaceAll("{nombre}", "Ana")
      .replaceAll("{puntos}", "200")
      .replaceAll("{vence}", "31/12/2026");
  const emailId = id();
  s.outbox.push({
    id: emailId,
    to: user.login,
    subject: "[PRUEBA] " + sample(draft.title),
    text: sample(draft.body) + footer,
    status: "pending",
    attempts: 0,
    createdAt: now,
    automationTest: {
      fingerprint: automationFingerprint(draft),
      actorId: a.id,
    },
  });
  audit(s, a, "automation.test_queued", emailId, { name: draft.name }, now);
  return emailId;
}
export function saveAutomation(
  s: State,
  a: Actor,
  input: unknown,
  now: string,
) {
  ensure(a.role === "admin", "Solo administradora.");
  ensure(input && typeof input === "object", "Mensaje automático inválido.");
  const b = input as Record<string, unknown>;
  const draft = automationDraft(b);
  const old = b.id ? s.automations.find((item) => item.id === b.id) : undefined;
  ensure(!b.id || old, "Mensaje automático inexistente.");
  const enabled = b.enabled === true;
  const changed =
    !old || automationFingerprint(old) !== automationFingerprint(draft);
  if (enabled && (!old?.enabled || changed))
    ensure(
      s.outbox.some(
        (email) =>
          email.automationTest?.actorId === a.id &&
          email.automationTest.fingerprint === automationFingerprint(draft) &&
          ["sent", "delivered"].includes(email.status),
      ),
      "Enviá la prueba y esperá su envío antes de activar este mensaje.",
    );
  const rule: Automation = {
    ...draft,
    id: old?.id || id(),
    enabled,
    enabledAt: enabled
      ? old?.enabled && !changed
        ? old.enabledAt
        : now
      : undefined,
  };
  if (old) Object.assign(old, rule);
  else s.automations.push(rule);
  if (changed || !enabled)
    s.automationPositions = s.automationPositions.filter(
      (item) => item.automationId !== rule.id,
    );
  return rule;
}

function anniversary(joined: string, year: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(joined));
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(
    Date.UTC(year, month - 1, Math.min(day, last), 15),
  ).toISOString();
}
function fill(value: string, c: Customer, points: number, nextExpiry?: string) {
  return value.replace(
    /\{(nombre|puntos|vence)\}/g,
    (_, key: string) =>
      ({
        nombre: c.firstName || c.name.split(" ")[0],
        puntos: String(points),
        vence: nextExpiry
          ? new Date(nextExpiry).toLocaleDateString("es-AR", {
              timeZone: "America/Argentina/Mendoza",
            })
          : "sin vencimientos próximos",
      })[key] || "",
  );
}
export function processAutomations(s: State, now: string) {
  const active = s.automations.filter((rule) => rule.enabled && rule.enabledAt);
  if (!active.length) return;
  const localTime = active.some((rule) => rule.sendTime)
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Argentina/Mendoza",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(now))
    : "";
  const purchases = new Map<string, typeof s.purchases>();
  const vouchers = new Map<string, typeof s.vouchers>();
  const balances = new Map<string, number>();
  const expiries = new Map<string, string>();
  for (const lot of s.lots) {
    if (lot.expired || lot.expires <= now) continue;
    balances.set(
      lot.customerId,
      (balances.get(lot.customerId) || 0) + lot.remaining,
    );
    if (
      lot.remaining > 0 &&
      (!expiries.has(lot.customerId) ||
        lot.expires < expiries.get(lot.customerId)!)
    )
      expiries.set(lot.customerId, lot.expires);
  }
  for (const purchase of s.purchases.filter(
    (item) => item.status === "active",
  )) {
    const list = purchases.get(purchase.customerId) || [];
    list.push(purchase);
    purchases.set(purchase.customerId, list);
  }
  for (const voucher of s.vouchers.filter(
    (item) => item.status === "redeemed" && item.redeemedAt,
  )) {
    const list = vouchers.get(voucher.customerId) || [];
    list.push(voucher);
    vouchers.set(voucher.customerId, list);
  }
  const sent = new Map<string, typeof s.audit>();
  const accountEvents = new Map<string, typeof s.audit>();
  for (const entry of s.audit) {
    if (entry.action === "automation.sent") {
      const automationId = (entry.detail as { automationId?: string })
        ?.automationId;
      if (automationId) {
        const key = `${automationId}:${entry.target}`;
        const list = sent.get(key) || [];
        list.push(entry);
        sent.set(key, list);
      }
    } else if (
      ["account.state_changed", "account.state_imported"].includes(entry.action)
    ) {
      const list = accountEvents.get(entry.target) || [];
      list.push(entry);
      accountEvents.set(entry.target, list);
    }
  }
  const counts = promotionCounts(s, now);
  const positions = new Map(
    s.automationPositions.map((item) => [
      `${item.automationId}:${item.customerId}`,
      item,
    ]),
  );
  for (const rule of active)
    for (const c of s.customers) {
      if (
        c.status !== "active" ||
        (rule.audience === "with_account" && !c.hasAccount) ||
        (rule.audience === "without_account" && c.hasAccount)
      )
        continue;
      const ps = (purchases.get(c.id) || [])
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      let occurrence = "";
      let due = "";
      if (
        rule.trigger === "first_purchase" &&
        ps[0] &&
        ps[0].createdAt >= rule.enabledAt!
      ) {
        occurrence = `purchase:${ps[0].id}`;
        due = days(ps[0].createdAt, rule.value);
      } else if (rule.trigger === "purchase" && ps.length) {
        const p = ps
          .filter(
            (item) =>
              item.createdAt >= rule.enabledAt! && item.createdAt <= now,
          )
          .at(-1);
        if (p) {
          occurrence = `purchase:${p.id}`;
          due = days(p.createdAt, rule.value);
        }
      } else if (rule.trigger === "inactive") {
        const p = ps.at(-1);
        occurrence = p ? `inactive:${p.id}` : "inactive:joined";
        due = days(p?.createdAt || c.activatedAt || c.joined, rule.value);
        if (due < rule.enabledAt!) due = rule.enabledAt!;
      } else if (rule.trigger === "anniversary") {
        const year = Number(
          new Intl.DateTimeFormat("en-CA", {
            year: "numeric",
            timeZone: "America/Argentina/Mendoza",
          }).format(new Date(now)),
        );
        const candidates = [year - 1, year, year + 1]
          .map((y) => ({
            year: y,
            at: days(anniversary(c.activatedAt || c.joined, y), rule.value),
          }))
          .filter((item) => item.at <= now);
        const last = candidates.at(-1);
        if (last) {
          occurrence = `anniversary:${last.year}`;
          due = last.at;
        }
      } else if (rule.trigger === "voucher") {
        const v = (vouchers.get(c.id) || [])
          .slice()
          .sort((a, b) => a.redeemedAt!.localeCompare(b.redeemedAt!))
          .at(-1);
        if (v) {
          occurrence = `voucher:${v.id}:${v.redeemedAt}`;
          due = v.redeemedAt!;
        }
      } else if (rule.trigger === "account") {
        const entry = (accountEvents.get(c.id) || [])
          .filter(
            (event) =>
              ["Vencida", "Bloqueada"].includes(
                String((event.detail as { to?: string })?.to),
              ) && (event.detail as { to?: string })?.to === accountStatus(c),
          )
          .sort((a, b) => a.at.localeCompare(b.at))
          .at(-1);
        if (entry) {
          occurrence = `account:${entry.id}`;
          due = entry.at;
        }
      } else if (rule.trigger === "points") {
        const key = `${rule.id}:${c.id}`;
        const above = (balances.get(c.id) || 0) >= rule.value;
        let position = positions.get(key);
        if (!position) {
          position = {
            id: id(),
            automationId: rule.id,
            customerId: c.id,
            above,
            generation: above ? 1 : 0,
          };
          s.automationPositions.push(position);
          positions.set(key, position);
        } else if (above !== position.above) {
          position.above = above;
          if (above) position.generation++;
        }
        if (above) {
          occurrence = `points:${rule.enabledAt}:${position.generation}`;
          due = rule.enabledAt!;
        }
      }
      if (!occurrence || !due || due < rule.enabledAt!) continue;
      const sentKey = `${rule.id}:${c.id}`;
      const prior = sent.get(sentKey) || [];
      if (
        prior.some(
          (entry) =>
            (entry.detail as { occurrence?: string }).occurrence === occurrence,
        )
      )
        continue;
      const lastSent = prior.reduce(
        (latest, entry) => (entry.at > latest ? entry.at : latest),
        "",
      );
      if (lastSent) {
        const nextAllowed = days(lastSent, rule.frequencyDays);
        if (nextAllowed > due) due = nextAllowed;
      }
      if (rule.sendTime) {
        due = scheduledAt(due, rule.sendTime);
        if (localTime < rule.sendTime) continue;
      }
      if (due > now) continue;
      if (!c.emailConsent || (counts.get(c.id) || 0) >= 4) continue;
      if (
        rule.trigger === "account" &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)
      )
        continue;
      const body = fill(
        rule.body,
        c,
        balances.get(c.id) || 0,
        expiries.get(c.id),
      );
      if (
        !notify(
          s,
          c,
          fill(rule.title, c, balances.get(c.id) || 0, expiries.get(c.id)),
          body.replace(footer, ""),
          "notice",
          now,
          rule.channel !== "portal",
          "automatic",
          {
            portal: rule.channel !== "email",
            emailBody: body.replace(footer, "") + footer,
            templateKey: `custom:${rule.id}`,
            automationName: rule.name,
          },
        )
      )
        continue;
      audit(
        s,
        { id: "system", role: "admin" },
        "automation.sent",
        c.id,
        { automationId: rule.id, occurrence },
        now,
      );
      prior.push(s.audit[s.audit.length - 1]);
      sent.set(sentKey, prior);
      counts.set(c.id, (counts.get(c.id) || 0) + 1);
    }
}
