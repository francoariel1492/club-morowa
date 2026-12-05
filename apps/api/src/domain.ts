import { promotionAudience, promotionCount, segment } from "./extensions";
import type { Submission } from "./extensions";
import { randomUUID } from "node:crypto";
import { purchaseTotals } from "./purchase-totals";
import { argentinaPhone, birthdayInput, fullArgentinaPhone, personName } from "./identity";
import { processAutomations, saveAutomation } from "./automations";
import { footer, promotionalTemplate } from "./message-text";
export { footer } from "./message-text";
import type { Automation, AutomationPosition } from "./automations";
export type Role = "admin" | "seller" | "customer";
export interface Actor {
  id: string;
  role: Role;
  customerId?: string;
}
export interface Customer {
  id: string;
  name: string;
  dni: string;
  firstName?: string;
  lastName?: string;
  hasAccount?: boolean;
  accountRequested?: boolean;
  registrationKind?: "self" | "preloaded";
  termsVersion?: string;
  privacyVersion?: string;
  importId?: string;
  phone: string;
  email: string;
  pendingEmailChange?: {
    email: string;
    previousEmail: string;
    requestedAt: string;
    requestedBy: string;
  };
  birthday: string;
  ninox: string;
  status: "approval" | "pending" | "active" | "blocked" | "rejected";
  joined: string;
  activatedAt?: string;
  acceptedAt?: string;
  emailConsent: boolean;
  whatsappConsent: boolean;
  preferences: string;
  notes: string;
  account: {
    bands: number[];
    updatedAt: string;
    state?: "Activa" | "Vencida" | "Bloqueada";
  };
}
export interface Lot {
  id: string;
  customerId: string;
  purchaseId?: string;
  issued: number;
  remaining: number;
  expires: string;
  createdAt: string;
  warned?: boolean;
  warned7?: boolean;
  expired?: boolean;
}
export interface Voucher {
  id: string;
  customerId: string;
  kind: "points" | "birthday" | "welcome" | "campaign";
  amount: number;
  cost: number;
  min: number;
  status: "available" | "requested" | "redeemed" | "cancelled" | "expired";
  code: string;
  expires: string;
  createdAt?: string;
  requestedAt?: string;
  requestExpires?: string;
  acceptedAt?: string;
  allocations: { lotId: string; points: number }[];
  purchaseId?: string;
  redeemedBy?: string;
  redeemedAt?: string;
  direct?: boolean;
  percent?: number;
  campaignId?: string;
  warned?: boolean;
}
export interface Purchase {
  id: string;
  customerId: string;
  ticket: string;
  amount: number;
  paid: number;
  points: number;
  voucherId?: string;
  createdAt: string;
  status: "active" | "annul_pending" | "annulled";
  actorId: string;
  reason?: string;
  pendingPoints?: number;
  deficit?: number;
  multiplierCampaigns?: { id: string; name: string; multiplier: number }[];
  basePoints?: number;
}
export interface Message {
  id: string;
  customerId: string;
  title: string;
  body: string;
  tag: string;
  createdAt: string;
  readAt?: string;
  source?: "automatic" | "manual" | "campaign";
  templateKey?: string;
  automationName?: string;
  actorId?: string;
}
export interface Campaign {
  id: string;
  name: string;
  from: string;
  to: string;
  multiplier: number;
  type?: "multiplier" | "notice" | "voucher" | "bonus";
  segment?: string;
  customerId?: string;
  sendAt?: string;
  sendInitial?: boolean;
  reminderDays?: number;
  reminderTime?: string;
  reminderSent?: boolean;
  amount?: number;
  percent?: number;
  min?: number;
  bonus?: number;
  recipients?: string[];
  manual?: boolean;
  benefitsIssued?: boolean;
  paused: boolean;
  body: string;
  sent?: boolean;
  finishedAt?: string;
  actorId?: string;
}
export interface Audit {
  id: string;
  actorId: string;
  action: string;
  target: string;
  at: string;
  detail: unknown;
}
export interface Outbox {
  id: string;
  to: string;
  subject: string;
  text: string;
  status: "pending" | "sent" | "delivered" | "bounced" | "failed";
  attempts: number;
  createdAt: string;
  providerId?: string;
  providerStatusAt?: string;
  error?: string;
  nextAttempt?: string;
  messageId?: string;
  customerId?: string;
  tag?: string;
  templateKey?: string;
  automationName?: string;
  actorId?: string;
  automationTest?: { fingerprint: string; actorId: string };
}
export interface User {
  id: string;
  login: string;
  name?: string;
  disabled?: boolean;
  teamDisabled?: boolean;
  passwordHash: string;
  role: Role;
  customerId?: string;
  mustChange: boolean;
  createdAt: string;
  lastLogin?: string;
  failures: number;
  lockedUntil?: string;
  tokenHash?: string;
  tokenExpires?: string;
  lastInvite?: string;
  inviteCount?: number;
}
export interface InvitationBatch {
  id: string;
  actorId: string;
  createdAt: string;
  pendingIds: string[];
  total: number;
  queued: number;
  skipped: number;
  status: "running" | "completed" | "cancelled";
  error?: string;
}
export interface Config {
  barcodeImages?: Record<string, string>;
  accountOverdueMinimum?: number;
  accountChangeConfirmPercent?: number;
  shopWhatsapp?: string;
  whatsappActive?: string;
  whatsappOverdue?: string;
  whatsappBlocked?: string;
  privacy?: string;
  termsVersion?: string;
  privacyVersion?: string;
  conditionsVersion?: string;
  dailyVoucherLimit?: number;
  voucherWarnDays?: number;
  secondExpiryReminder?: boolean;
  secondExpiryDays?: number;
  expiryTime?: string;
  voucherExpiryTime?: string;
  birthdayHour?: number;
  birthdayTiming?: "day" | "before" | "week";
  birthdayDaysBefore?: number;
  per1000: number;
  rounding: "near" | "down" | "up";
  expiryMonths: number;
  warnDays: number;
  requestDays: number;
  annulDays: number;
  staleDays: number;
  teamUrgentDays?: number;
  reinviteDays: number;
  dailyInviteLimit?: number;
  catalog: { amount: number; points: number; min: number; days?: number; enabled?: boolean; removed?: boolean }[];
  welcome: { amount: number; min: number; days: number; enabled?: boolean };
  birthday: { amount: number; min: number; days: number; enabled?: boolean };
  pdv: string[];
  defaultPdv?: string;
  conditions: string;
  terms: string;
  templates: Record<
    string,
    {
      title: string;
      body: string;
      enabled: boolean;
      channel?: "portal" | "email" | "both";
    }
  >;
}
export interface State {
  submissions: Submission[];
  customers: Customer[];
  lots: Lot[];
  vouchers: Voucher[];
  purchases: Purchase[];
  messages: Message[];
  campaigns: Campaign[];
  audit: Audit[];
  outbox: Outbox[];
  invitationBatches: InvitationBatch[];
  automations: Automation[];
  automationPositions: AutomationPosition[];
  users: User[];
  sessions: {
    id: string;
    userId: string;
    expires: string;
    lastActive?: string;
    view?: "portal" | "panel";
  }[];
  config: Config;
}
export const id = () => randomUUID();
export const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
export const normalized = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/bloqueada/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
export const days = (now: string, n: number) =>
  new Date(Date.parse(now) + n * 86400000).toISOString();
export function months(now: string, n: number) {
  const d = new Date(now),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export const money = (n: number) => "$" + n.toLocaleString("es-AR");
function scheduledDaysBefore(end: string, daysBefore: number, time: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(end));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day") - daysBefore, hour + 3, minute)).toISOString();
}
export const defaultConfig: Config = {
  accountOverdueMinimum: 0,
  privacy:
    "Política de privacidad de prueba. Pendiente de revisión y aprobación antes del lanzamiento.",
  termsVersion: "prueba-2026-11-15",
  privacyVersion: "prueba-2026-11-15",
  dailyVoucherLimit: 1,
  voucherWarnDays: 3,
  birthdayHour: 9,
  secondExpiryReminder: false,
  per1000: 1,
  rounding: "near",
  expiryMonths: 6,
  warnDays: 30,
  requestDays: 15,
  annulDays: 7,
  staleDays: 7,
  reinviteDays: 3,
  dailyInviteLimit: 50,
  catalog: [
    { amount: 5000, points: 200, min: 50000 },
    { amount: 10000, points: 400, min: 100000 },
    { amount: 20000, points: 800, min: 200000 },
  ],
  welcome: { amount: 2000, min: 50000, days: 30 },
  birthday: { amount: 10000, min: 100000, days: 15 },
  pdv: ["0001", "0005"],
  defaultPdv: "0005",
  conditions:
    "Un voucher por compra. Compra mínima: {min}. Tenés {dias} días para usarlo. Si cancelás o vence la solicitud, los puntos vuelven a sus lotes con su vencimiento original: los que ya vencieron no se recuperan. No se canjea por efectivo ni se descuenta de la cuenta corriente.",
  terms:
    "Bases de prueba — pendientes de aprobación por Morowa. Los puntos vencen a los 6 meses de cada compra. Los vouchers tienen compra mínima y vigencia. Un voucher por ticket. Consultá al local ante cualquier duda.",
  templates: {
    voucherExpiry: {
      enabled: true,
      title: "Tu voucher está por vencer",
      body: "Tu voucher {codigo} vence el {fecha}. Aprovechalo antes." + footer,
    },
    purchaseApproved: {
      enabled: true,
      title: "Compra aprobada",
      body: "Tu ticket {ticket} fue aprobado. Ya podés ver los puntos.",
    },
    purchaseRejected: {
      enabled: true,
      title: "Sobre tu ticket",
      body: "Tu ticket {ticket}: {motivo}",
    },
    recovery: {
      enabled: true,
      title: "Recuperá tu acceso",
      body: "Creá tu contraseña desde {link}. El enlace vence en 4 horas.",
    },
    welcome: {
      enabled: true,
      title: "¡Bienvenida al Club Morowa!",
      body: "Tu cuenta ya está activa. Ingresá con tu email y la contraseña que elegiste. Te regalamos un voucher de {monto} por sumarte (compra mínima {minima}). Lo ves en Vouchers y tenés {dias} días para usarlo.",
    },
    birthday: {
      enabled: true,
      title: "¡Feliz cumpleaños, {nombre}!",
      body:
        "Te regalamos {regalo} para tu próxima compra (compra mínima {minima}). Tenés {dias} días desde hoy para usarlo." +
        footer,
    },
    expiry: {
      enabled: true,
      title: "Tenés puntos por vencer",
      body:
        "{puntos} puntos vencen el {fecha}. Canjealos antes desde Vouchers." +
        footer,
    },
    invite: {
      enabled: true,
      title: "Sumate al Club Morowa",
      body: "Entrá con este link, creá tu contraseña y aceptá las bases: {link}. Revisá spam o promociones.",
    },
    teamActivation: {
      enabled: true,
      title: "Activá tu acceso al equipo de Club Morowa",
      body: "Hola, {nombre}. Creá tu contraseña para entrar al panel desde {link}.",
    },
  },
};
export const emptyState = (): State => ({
  submissions: [],
  customers: [],
  lots: [],
  vouchers: [],
  purchases: [],
  messages: [],
  campaigns: [],
  audit: [],
  outbox: [],
  invitationBatches: [],
  automations: [],
  automationPositions: [],
  users: [],
  sessions: [],
  config: structuredClone(defaultConfig),
});
export function audit(
  s: State,
  a: Actor,
  action: string,
  target: string,
  detail: unknown,
  now: string,
) {
  s.audit.push({ id: id(), actorId: a.id, action, target, detail, at: now });
}
export function balance(s: State, cid: string, now: string) {
  return s.lots
    .filter((l) => l.customerId === cid && l.expires > now && !l.expired)
    .reduce((n, l) => n + l.remaining, 0);
}
export function pendingPoints(s: State, cid: string) {
  return s.vouchers
    .filter((v) => v.customerId === cid && v.status === "requested")
    .reduce((n, v) => n + v.allocations.reduce((a, b) => a + b.points, 0), 0);
}
export function pointsFor(amount: number, cfg: Config, mult = 1) {
  const f =
    cfg.rounding === "down"
      ? Math.floor
      : cfg.rounding === "up"
        ? Math.ceil
        : Math.round;
  return f(amount / 1000) * cfg.per1000 * mult;
}
export function accountStatus(c: Customer) {
  if (!c.hasAccount) return "Sin cuenta corriente";
  if (c.account.state) return c.account.state;
  return c.account.bands[4] > 0 ? "Vencida" : "Activa";
}
export function ensureAccountAllowed(c: Customer, a: Actor, override: unknown) {
  if (!["Vencida", "Bloqueada"].includes(accountStatus(c))) return;
  ensure(
    a.role === "admin" && override === true,
    "La cuenta corriente está vencida o bloqueada. Solo la administradora puede autorizar esta operación.",
  );
}
export function notify(
  s: State,
  c: Customer,
  title: string,
  body: string,
  tag: string,
  now: string,
  email = true,
  source: Message["source"] = "automatic",
  options: { portal?: boolean; emailBody?: string; templateKey?: string; automationName?: string; actorId?: string } = {},
) {
  const messageId = options.portal === false ? undefined : id();
  if (messageId)
    s.messages.push({
      id: messageId,
      customerId: c.id,
      title,
      body,
      tag,
      createdAt: now,
      source,
      templateKey: options.templateKey,
      automationName: options.automationName,
      actorId: options.actorId,
    });
  const sendEmail = !!(
    email &&
    (c.emailConsent || tag === "service") &&
    c.email
  );
  if (sendEmail)
    s.outbox.push({
      id: id(),
      to: c.email,
      subject: title,
      text: options.emailBody ?? body,
      status: "pending",
      attempts: 0,
      createdAt: now,
      messageId,
      customerId: c.id,
      tag,
      templateKey: options.templateKey,
      automationName: options.automationName,
      actorId: options.actorId,
    });
  return !!messageId || sendEmail;
}
export function template(
  s: State,
  c: Customer,
  key: string,
  vars: Record<string, string>,
  now: string,
) {
  const t = s.config.templates[key];
  if (!t?.enabled) return false;
  const fill = (text: string) =>
    text.replace(
      /\{(\w+)\}/g,
      (m, k) =>
        (({ nombre: c.firstName || c.name.split(" ")[0], ...vars }) as Record<string, string>)[
          k
        ] ?? m,
    );
  const service = !promotionalTemplate(key);
  if (!service && (!c.emailConsent || promotionCount(s, c.id, now) >= 4))
    return false;
  const body = fill(t.body.replace(footer, ""));
  return notify(
    s,
    c,
    fill(t.title),
    body,
    service ? "service" : key,
    now,
    t.channel !== "portal",
    "automatic",
    { portal: t.channel !== "email", templateKey: key, emailBody: service ? body : body + footer },
  );
}
export function gift(
  s: State,
  c: Customer,
  kind: "welcome" | "birthday",
  now: string,
) {
  const cfg = s.config[kind];
  const v: Voucher = {
    id: id(),
    customerId: c.id,
    kind,
    amount: cfg.amount,
    min: cfg.min,
    cost: 0,
    status: "available",
    expires: days(now, cfg.days),
    createdAt: now,
    code: "MOR-" + id().slice(0, 8).toUpperCase(),
    allocations: [],
  };
  s.vouchers.push(v);
  template(
    s,
    c,
    kind,
    {
      monto: money(cfg.amount),
      regalo: money(cfg.amount),
      minima: money(cfg.min),
      dias: String(cfg.days),
    },
    now,
  );
  return v;
}
function take(s: State, cid: string, points: number, now: string) {
  ensure(balance(s, cid, now) >= points, "No tenés puntos suficientes.");
  let left = points;
  const allocations: { lotId: string; points: number }[] = [];
  for (const l of s.lots
    .filter(
      (l) =>
        l.customerId === cid &&
        l.expires > now &&
        !l.expired &&
        l.remaining > 0,
    )
    .sort((a, b) => a.expires.localeCompare(b.expires))) {
    const n = Math.min(left, l.remaining);
    if (n) {
      l.remaining -= n;
      allocations.push({ lotId: l.id, points: n });
      left -= n;
    }
    if (!left) break;
  }
  return allocations;
}
export function cancel(s: State, v: Voucher, now: string, penalty = false) {
  ensure(v.status === "requested", "La solicitud ya fue resuelta.");
  for (const a of v.allocations) {
    const l = s.lots.find((l) => l.id === a.lotId);
    if (l && l.expires > now && !l.expired && !penalty) l.remaining += a.points;
  }
  v.allocations = [];
  v.status =
    v.expires <= now
      ? "expired"
      : v.kind === "points"
        ? "cancelled"
        : "available";
  v.requestExpires = undefined;
}
export function request(
  s: State,
  c: Customer,
  input: { catalogIndex?: number; voucherId?: string; accepted: boolean },
  now: string,
) {
  ensure(c.status === "active", "La cuenta no está habilitada para canjear.");
  ensure(input.accepted === true, "Aceptá las condiciones del canje.");
  const old = s.vouchers.find(
    (v) => v.customerId === c.id && v.status === "requested",
  );
  let v: Voucher;
  let requestDays = s.config.requestDays;
  if (input.voucherId) {
    const found = s.vouchers.find(
      (v) => v.id === input.voucherId && v.customerId === c.id,
    );
    ensure(
      found &&
        found.expires > now &&
        ["available", "requested"].includes(found.status),
      "Voucher no disponible.",
    );
    if (found === old) return found;
    v = found;
  } else {
    ensure(Number.isInteger(input.catalogIndex), "Elegí un voucher.");
    const cat = s.config.catalog[input.catalogIndex!];
    ensure(
      cat && cat.enabled !== false && !cat.removed && cat.points > 0 && cat.amount > 0,
      "Voucher inválido.",
    );
    requestDays = cat.days ?? s.config.requestDays;
    const refundable =
      old?.allocations.reduce(
        (n, a) =>
          n +
          (s.lots.some((l) => l.id === a.lotId && l.expires > now && !l.expired)
            ? a.points
            : 0),
        0,
      ) || 0;
    ensure(
      balance(s, c.id, now) + refundable >= cat.points,
      "No tenés puntos suficientes.",
    );
    v = {
      id: id(),
      customerId: c.id,
      kind: "points",
      amount: cat.amount,
      min: cat.min,
      cost: cat.points,
      status: "available",
      expires: days(now, requestDays),
      createdAt: now,
      code: "MOR-" + id().slice(0, 8).toUpperCase(),
      allocations: [],
    };
    s.vouchers.push(v);
  }
  if (old) cancel(s, old, now);
  if (
    v.kind === "points" &&
    !v.allocations.length &&
    v.cost > 0 &&
    input.catalogIndex !== undefined
  )
    v.allocations = take(s, c.id, v.cost, now);
  v.status = "requested";
  v.requestedAt = now;
  v.acceptedAt = now;
  v.requestExpires = [v.expires, days(now, requestDays)].sort()[0];
  return v;
}
export function purchaseCampaigns(s: State, customerId: string, now: string) {
  const applicable = s.campaigns.filter(
    (campaign) =>
      !campaign.paused &&
      !campaign.finishedAt &&
      campaign.multiplier > 1 &&
      campaign.from <= now &&
      campaign.to >= now &&
      segment(s, campaign.segment || "all", now).some((c) => c.id === customerId),
  );
  const multiplier = Math.max(1, ...applicable.map((campaign) => campaign.multiplier));
  return applicable.filter((campaign) => campaign.multiplier === multiplier);
}
export function purchase(
  s: State,
  a: Actor,
  input: any,
  now: string,
  options: { allowBelowMinimum?: boolean } = {},
) {
  const c = s.customers.find((c) => c.id === input.customerId);
  ensure(c, "Clienta inexistente.");
  ensure(
    s.config.pdv.includes(input.pdv) && /^\d{1,8}$/.test(input.number),
    "Ticket inválido: elegí el punto de venta y hasta 8 dígitos.",
  );
  const ticket = input.pdv + "-" + input.number.padStart(8, "0");
  ensure(
    !s.submissions.some(
      (t) =>
        ["pending", "more"].includes(t.status) &&
        t.pdv + "-" + t.number === ticket,
    ),
    "Este ticket está reservado para revisión.",
  );
  const duplicate = s.purchases.find(
    (p) => p.ticket === ticket && p.status !== "annulled",
  );
  ensure(
    !duplicate,
    duplicate
      ? `Este ticket ya fue cargado el ${new Date(duplicate.createdAt).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Mendoza" })} para ${s.customers.find((x) => x.id === duplicate.customerId)?.name || "una clienta"}.`
      : "Ticket duplicado.",
  );
  const paid = Number(input.amount);
  ensure(
    Number.isFinite(paid) &&
      paid > 0 &&
      paid <= 1e10 &&
      Math.abs(Math.round(paid * 100) - paid * 100) < 1e-6,
    "Importe inválido (máximo dos decimales).",
  );
  let v: Voucher | undefined;
  let alreadyRedeemed = false;
  if (input.catalogIndex !== undefined) {
    ensure(
      input.accepted === true,
      "Confirmá la aceptación de condiciones para el canje directo.",
    );
    v = request(
      s,
      c,
      { catalogIndex: input.catalogIndex, accepted: true },
      now,
    );
    v.direct = true;
  } else if (input.voucherId) {
    v = s.vouchers.find(
      (v) => v.id === input.voucherId && v.customerId === c.id,
    );
    alreadyRedeemed = !!v && v.status === "redeemed" && !v.purchaseId;
    ensure(
      v &&
        (alreadyRedeemed ||
          (["available", "requested"].includes(v.status) &&
            v.expires > now &&
            (!v.requestExpires || v.requestExpires > now))),
      "Voucher no disponible.",
    );
    if (alreadyRedeemed)
      ensure(
        !s.submissions.some(
          (t) =>
            t.voucherId === v!.id && ["pending", "more"].includes(t.status),
        ),
        "El voucher está asociado a un ticket en revisión.",
      );
  }
  if (v) {
    ensure(c.status === "active", "Esta cuenta no puede canjear.");
    const day = (d: string) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Mendoza",
      }).format(new Date(d));
    ensure(
      alreadyRedeemed ||
        s.vouchers.filter(
          (x) =>
            x.customerId === c.id &&
            x.status === "redeemed" &&
            x.redeemedAt &&
            day(x.redeemedAt) === day(now),
        ).length < (s.config.dailyVoucherLimit ?? 1),
      "Ya se usó el máximo de vouchers permitido hoy.",
    );
    ensure(
      v.percent ? v.percent > 0 && v.percent < 100 : v.amount > 0,
      "El descuento del voucher es inválido.",
    );
    if (!alreadyRedeemed) v.direct = v.direct || v.status !== "requested";
  }
  const { amount } = purchaseTotals(paid, v);
  ensure(amount <= 1e10, "Importe inválido.");
  if (v)
    ensure(
      amount >= v.min ||
        (alreadyRedeemed &&
          options.allowBelowMinimum === true &&
          a.role === "admin"),
      "La compra no alcanza el mínimo del voucher.",
    );
  const campaigns = purchaseCampaigns(s, c.id, now);
  const mult = campaigns[0]?.multiplier || 1;
  const points = c.status === "active" ? pointsFor(paid, s.config, mult) : 0;
  const p: Purchase = {
    id: id(),
    customerId: c.id,
    ticket,
    amount,
    paid,
    points,
    ...(campaigns.length ? {
      multiplierCampaigns: campaigns.map(({ id, name, multiplier }) => ({ id, name, multiplier })),
      basePoints: c.status === "active" ? pointsFor(paid, s.config) : 0,
    } : {}),
    pendingPoints: ["pending", "approval"].includes(c.status)
      ? pointsFor(paid, s.config, mult)
      : undefined,
    voucherId: v?.id,
    createdAt: now,
    status: "active",
    actorId: a.id,
  };
  s.purchases.push(p);
  if (points)
    s.lots.push({
      id: id(),
      customerId: c.id,
      purchaseId: p.id,
      issued: points,
      remaining: points,
      createdAt: now,
      expires: months(now, s.config.expiryMonths),
    });
  if (v) {
    v.status = "redeemed";
    v.purchaseId = p.id;
    if (!alreadyRedeemed) {
      v.redeemedBy = a.id;
      v.redeemedAt = now;
    }
  }
  return p;
}
export function annul(
  s: State,
  a: Actor,
  p: Purchase,
  reason: string,
  now: string,
  approve = false,
) {
  ensure(reason.trim().length >= 3, "Ingresá el motivo.");
  ensure(p.status !== "annulled", "La compra ya está anulada.");
  ensure(
    approve ||
      Date.parse(now) - Date.parse(p.createdAt) <=
        s.config.annulDays * 86400000,
    "Fuera del plazo: corresponde un ajuste manual.",
  );
  const lot = s.lots.find((l) => l.purchaseId === p.id);
  p.reason = reason;
  if (
    a.role !== "admin" &&
    (p.voucherId || (lot && lot.remaining < lot.issued))
  ) {
    p.status = "annul_pending";
    return;
  }
  if (lot)
    for (const v of s.vouchers.filter(
      (v) =>
        v.status === "requested" &&
        v.allocations.some((a) => a.lotId === lot.id),
    ))
      cancel(s, v, now);
  if (lot) {
    let missing = Math.max(0, lot.issued - Math.max(0, lot.remaining));
    lot.remaining = 0;
    lot.issued = 0;
    for (const other of s.lots
      .filter(
        (x) =>
          x.customerId === p.customerId &&
          x.id !== lot.id &&
          !x.expired &&
          x.expires > now,
      )
      .sort((a, b) => a.expires.localeCompare(b.expires))) {
      const n = Math.min(missing, Math.max(0, other.remaining));
      other.remaining -= n;
      missing -= n;
    }
    p.deficit = missing;
    if (missing) audit(s, a, "annul.deficit", p.id, { points: missing }, now);
  }
  p.status = "annulled";
  const v = s.vouchers.find((v) => v.id === p.voucherId);
  if (v) {
    v.status = v.expires > now ? "available" : "expired";
    v.requestExpires = undefined;
    v.allocations = [];
  }
}
export function daily(s: State, now: string) {
  const warningDue = (expires: string, before: number, time?: string) => {
    return (time ? scheduledDaysBefore(expires, before, time) : days(expires, -before)) <= now;
  };
  for (const v of s.vouchers) {
    if (v.status === "requested" && (v.requestExpires || v.expires) <= now) {
      cancel(s, v, now);
      audit(s, { id: "system", role: "admin" }, "voucher.request_expired", v.customerId, { voucherId: v.id }, now);
    }
    if (v.expires <= now && v.status === "available") {
      v.status = "expired";
      audit(s, { id: "system", role: "admin" }, "voucher.expired", v.customerId, { voucherId: v.id }, now);
    }
  }
  for (const v of s.vouchers.filter(
    (v) =>
      !v.warned &&
      ["available", "requested"].includes(v.status) &&
      v.expires > now &&
      warningDue(v.expires, s.config.voucherWarnDays ?? 3, s.config.voucherExpiryTime),
  )) {
    const c = s.customers.find((c) => c.id === v.customerId);
    if (c?.status === "active") {
      if (
        template(
          s,
          c,
          "voucherExpiry",
          {
            codigo: v.code,
            fecha: new Date(v.expires).toLocaleDateString("es-AR", {
              timeZone: "America/Argentina/Mendoza",
            }),
          },
          now,
        )
      )
        v.warned = true;
    }
  }
  for (const l of s.lots) {
    if (
      s.config.secondExpiryReminder &&
      !l.warned7 &&
      l.warned &&
      l.remaining > 0 &&
      l.expires > now &&
      warningDue(l.expires, s.config.secondExpiryDays ?? 7, s.config.expiryTime)
    ) {
      const c = s.customers.find((c) => c.id === l.customerId);
      if (c?.status === "active") {
        if (
          template(
            s,
            c,
            "expiry",
            {
              puntos: String(l.remaining),
              fecha: new Date(l.expires).toLocaleDateString("es-AR", {
                timeZone: "America/Argentina/Mendoza",
              }),
            },
            now,
          )
        )
          l.warned7 = true;
      }
    }
    if (l.expires <= now && !l.expired) {
      audit(
        s,
        { id: "system", role: "admin" },
        "points.expired",
        l.customerId,
        { lotId: l.id, points: l.remaining },
        now,
      );
      l.expired = true;
    }
    if (
      !l.warned &&
      l.remaining > 0 &&
      l.expires > now &&
      warningDue(l.expires, s.config.warnDays, s.config.expiryTime)
    ) {
      const c = s.customers.find((c) => c.id === l.customerId);
      if (c?.status === "active") {
        if (
          template(
            s,
            c,
            "expiry",
            {
              puntos: String(l.remaining),
              fecha: new Date(l.expires).toLocaleDateString("es-AR", {
                timeZone: "America/Argentina/Mendoza",
              }),
            },
            now,
          )
        ) {
          l.warned = true;
          if (s.config.secondExpiryReminder &&
              warningDue(l.expires, s.config.secondExpiryDays ?? 7, s.config.expiryTime))
            l.warned7 = true;
        }
      }
    }
  }
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Mendoza",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date(now));
  const [date] = local.split(", ");
  const currentYear = Number(date.slice(-4));
  for (const c of s.customers.filter(
    (c) => c.status === "active" && !!c.birthday,
  )) {
    for (const birthdayYear of [currentYear, currentYear + 1]) {
      const [day, month] = c.birthday.split("/").map(Number);
      const birthday = new Date(Date.UTC(birthdayYear, month - 1, day));
      if (birthday.getUTCMonth() !== month - 1 || birthday.getUTCDate() !== day) continue;
      const offset = s.config.birthdayTiming === "before"
        ? s.config.birthdayDaysBefore ?? 1
        : s.config.birthdayTiming === "week"
          ? (birthday.getUTCDay() + 6) % 7
          : 0;
      const scheduled = new Date(Date.UTC(birthdayYear, month - 1, day - offset, (s.config.birthdayHour ?? 9) + 3)).toISOString();
      const end = new Date(Date.UTC(birthdayYear, month - 1, day + 1, 3)).toISOString();
      const year = String(birthdayYear);
      if (s.config.birthday.enabled === false || scheduled > now || now >= end ||
          s.audit.some((e) => e.action === "birthday.generated" && e.target === c.id && (e.detail as any)?.year === year)) continue;
      gift(s, c, "birthday", now);
      audit(
        s,
        { id: "system", role: "admin" },
        "birthday.generated",
        c.id,
        { year },
        now,
      );
    }
  }
  for (const campaign of s.campaigns) {
    const sendInitial = campaign.sendInitial !== false && !campaign.sent &&
      (campaign.sendAt || campaign.from) <= now;
    const sendReminder = !campaign.manual && campaign.reminderDays !== undefined &&
      !campaign.reminderSent && campaign.from <= now &&
      scheduledDaysBefore(campaign.to, campaign.reminderDays, campaign.reminderTime || "09:00") <= now;
    if (!campaign.paused && !campaign.finishedAt && (campaign.manual || campaign.to >= now) && (sendInitial || sendReminder)) {
      const send = () => {
        const recipients = new Set(campaign.recipients || []);
        for (const c of promotionAudience(
          s,
          campaign.segment || "all",
          now,
          campaign.customerId,
        ).recipients) {
          const body = campaign.body
            .replace(/\{nombre\}/g, c.firstName || c.name)
            .replace(
              /\{desde\}/g,
              new Date(campaign.from).toLocaleDateString("es-AR", {
                timeZone: "America/Argentina/Mendoza",
              }),
            )
            .replace(
              /\{hasta\}/g,
              new Date(campaign.to).toLocaleDateString("es-AR", {
                timeZone: "America/Argentina/Mendoza",
              }),
            );
          notify(
            s,
            c,
            campaign.name,
            body.replace(footer, ""),
            campaign.manual ? "notice" : "campaign",
            now,
            true,
            campaign.manual ? "manual" : "campaign",
            { actorId: campaign.actorId, emailBody: body.replace(footer, "") + footer },
          );
          recipients.add(c.id);
        }
        campaign.recipients = [...recipients];
      };
      if (sendInitial && sendReminder) {
        campaign.sent = true;
      } else if (sendInitial) {
        send();
        campaign.sent = true;
      }
      if (sendReminder) {
        send();
        campaign.reminderSent = true;
      }
    }
  }
  for (const campaign of s.campaigns.filter(
    (c) => !c.benefitsIssued && !c.paused && !c.finishedAt && c.from <= now && c.to >= now,
  )) {
    for (const c of segment(s, campaign.segment || "all", now)) {
      if (campaign.type === "voucher")
        s.vouchers.push({
          id: id(),
          customerId: c.id,
          kind: "campaign",
          campaignId: campaign.id,
          amount: campaign.amount || 0,
          percent: campaign.percent,
          cost: 0,
          min: campaign.min || 0,
          status: "available",
          code: "MOR-" + id().slice(0, 8).toUpperCase(),
          expires: campaign.to,
          createdAt: now,
          allocations: [],
        });
      if (campaign.type === "bonus")
        s.lots.push({
          id: id(),
          customerId: c.id,
          issued: campaign.bonus!,
          remaining: campaign.bonus!,
          createdAt: now,
          expires: months(now, s.config.expiryMonths),
        });
    }
    campaign.benefitsIssued = true;
  }
  processAutomations(s, now);
  s.sessions = s.sessions.filter((x) => x.expires > now);
}
export function newCustomer(
  s: State,
  input: any,
  now: string,
  status: Customer["status"] = "pending",
  existingUserId?: string,
) {
  const dni = digits(input.dni);
  ensure(
    !dni || /^\d{7,9}$/.test(dni),
    "El DNI opcional debe tener entre 7 y 9 dígitos.",
  );
  ensure(
    !dni || !s.customers.some((c) => c.dni === dni),
    "El DNI ya existe. Ingresá o recuperá tu acceso.",
  );
  ensure(
    typeof input.name === "string" && input.name.trim().length >= 3,
    "Completá nombre y apellido.",
  );
  ensure(!input.phone || digits(input.phone).length >= 7, "Revisá el celular.");
  const email = String(input.email || "")
    .trim()
    .toLowerCase();
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Ingresá un email válido.");
  ensure(
    !s.customers.some((c) => c.email.toLowerCase() === email) &&
      !s.users.some((u) => u.login.toLowerCase() === email && u.id !== existingUserId),
    "El email ya existe en el Club.",
  );
  const birthday = String(input.birthday || "");
  validateBirthday(birthday);
  const c: Customer = {
    id: id(),
    name: input.name.trim(),
    dni,
    phone: digits(input.phone),
    email,
    firstName: input.firstName,
    lastName: input.lastName,
    hasAccount: input.hasAccount === true || input.hasAccount === "true",
    registrationKind: status === "approval" ? "self" : "preloaded",
    birthday,
    ninox: input.ninox || "",
    status,
    joined: now,
    emailConsent: false,
    whatsappConsent: false,
    preferences: "",
    notes: "",
    account: { bands: [0, 0, 0, 0, 0], updatedAt: now },
  };
  s.customers.push(c);
  return c;
}
export function validateBirthday(value: string) {
  if (!value) return;
  ensure(/^\d{2}\/\d{2}$/.test(value), "Cumpleaños: usá DD/MM.");
  const [d, m] = value.split("/").map(Number);
  const test = new Date(Date.UTC(2000, m - 1, d));
  ensure(
    test.getUTCMonth() === m - 1 && test.getUTCDate() === d,
    "Fecha de cumpleaños inválida.",
  );
}
export function execute(
  s: State,
  a: Actor,
  action: string,
  input: any,
  now: string,
) {
  const admin = [
    "customer.block",
    "points.adjust",
    "config.save",
    "campaign.save",
    "campaign.finish",
    "automation.save",
    "automation.delete",
    "registration.approve",
    "registration.reject",
    "account.update",
    "account.state",
    "account.toggle",
    "customer.email",
    "customer.email.approve",
    "customer.email.reject",
    "annul.approve",
    "annul.reject",
  ];
  const staff = [
    "message.send",
    "account.requested",
    "purchase.create",
    "purchase.annul",
    "customer.create",
    "customer.details",
    "customer.email.request",
    "registration.approve",
    "registration.reject",
    "account.update",
    "voucher.cancel",
    "voucher.redeem",
    "voucher.redemption_cancel",
  ];
  ensure(
    a.role !== "customer" || ![...admin, ...staff].includes(action),
    "No tenés permiso para esta operación.",
  );
  ensure(
    !admin.includes(action) || a.role === "admin",
    "Solo la administradora puede hacer esto.",
  );
  const cid = a.role === "customer" ? a.customerId : input.customerId;
  const c = s.customers.find((c) => c.id === cid);
  if (a.role === "seller" && a.customerId) {
    const target = action === "voucher.redeem"
      ? s.vouchers.find((voucher) => voucher.id === input.id)?.customerId
      : action === "purchase.annul"
        ? s.purchases.find((purchase) => purchase.id === input.id)?.customerId
        : ["purchase.create", "voucher.request"].includes(action) ? cid : undefined;
    ensure(target !== a.customerId, "Otra persona del equipo debe registrar tus compras y canjes.");
  }
  let result: any = { ok: true };
  let detailFields: string[] | undefined;
  switch (action) {
    case "voucher.request":
      ensure(c, "Clienta inexistente.");
      ensureAccountAllowed(c, a, input.authorizeAccount);
      result = request(s, c, input, now);
      if (a.role !== "customer")
        notify(
          s,
          c,
          "Canje realizado en el local",
          `Se canjearon ${result.cost} puntos por un voucher de ${money(result.amount)} en el local.`,
          "service",
          now,
        );
      break;
    case "voucher.cancel":
    case "portal.cancel": {
      const v = s.vouchers.find(
        (v) =>
          v.id === input.id && (a.role !== "customer" || v.customerId === cid),
      );
      ensure(v, "Voucher inexistente.");
      cancel(s, v, now);
      break;
    }
    case "voucher.redeem": {
      const v = s.vouchers.find((voucher) => voucher.id === input.id);
      ensure(v, "Voucher inexistente.");
      const customer = s.customers.find((item) => item.id === v.customerId);
      ensure(customer?.status === "active", "La cuenta no puede canjear.");
      ensureAccountAllowed(customer, a, input.authorizeAccount);
      ensure(
        ["available", "requested"].includes(v.status) &&
          v.expires > now &&
          (!v.requestExpires || v.requestExpires > now),
        "Voucher vencido o no disponible.",
      );
      const day = (date: string) =>
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Argentina/Mendoza",
        }).format(new Date(date));
      ensure(
        s.vouchers.filter(
          (item) =>
            item.customerId === customer.id &&
            item.status === "redeemed" &&
            item.redeemedAt &&
            day(item.redeemedAt) === day(now),
        ).length < (s.config.dailyVoucherLimit ?? 1),
        "Ya se usó el máximo de vouchers permitido hoy.",
      );
      v.direct = v.status !== "requested";
      v.status = "redeemed";
      v.redeemedAt = now;
      v.redeemedBy = a.id;
      result = v;
      break;
    }
    case "voucher.redemption_cancel": {
      ensure(
        a.role === "admin",
        "Solo la administradora puede anular el canje.",
      );
      const v = s.vouchers.find((voucher) => voucher.id === input.id);
      ensure(
        v?.status === "redeemed" && !v.purchaseId && v.redeemedAt,
        "El canje no se puede anular.",
      );
      ensure(
        Date.parse(now) - Date.parse(v.redeemedAt) <=
          s.config.annulDays * 86400000,
        "Fuera del plazo para anular el canje.",
      );
      ensure(
        !s.submissions.some(
          (t) => t.voucherId === v.id && ["pending", "more"].includes(t.status),
        ),
        "Primero resolvé el ticket pendiente.",
      );
      if (v.expires > now) v.status = "available";
      else {
        v.status = "requested";
        cancel(s, v, now);
      }
      v.redeemedAt = undefined;
      v.redeemedBy = undefined;
      v.requestExpires = undefined;
      break;
    }
    case "purchase.create":
      ensure(c, "Clienta inexistente.");
      ensureAccountAllowed(c, a, input.authorizeAccount);
      result = purchase(s, a, input, now);
      break;
    case "purchase.annul":
    case "annul.approve": {
      const p = s.purchases.find((p) => p.id === input.id);
      ensure(p, "Compra inexistente.");
      if (action === "annul.approve")
        ensure(p.status === "annul_pending", "La solicitud ya se resolvió.");
      annul(
        s,
        a,
        p,
        String(input.reason || p.reason || ""),
        now,
        action === "annul.approve",
      );
      break;
    }
    case "annul.reject": {
      const p = s.purchases.find((p) => p.id === input.id);
      ensure(p?.status === "annul_pending", "La solicitud ya se resolvió.");
      p.status = "active";
      break;
    }
    case "customer.create": {
      const email = String(input.email || "")
        .trim()
        .toLowerCase();
      const existing = email
        ? s.customers.find((customer) => customer.email.toLowerCase() === email)
        : undefined;
      ensure(!existing, `El email ya pertenece a ${existing?.name}.`);
      result = newCustomer(s, input, now);
      break;
    }
    case "registration.approve":
      ensure(c?.status === "approval", "El registro ya se resolvió.");
      c.hasAccount = input.hasAccount === true;
      if (c.registrationKind === "self" && c.acceptedAt)
        activateCustomer(s, c, now);
      else c.status = "pending";
      break;
    case "registration.reject":
      ensure(c?.status === "approval", "El registro ya se resolvió.");
      c.status = "rejected";
      notify(
        s,
        c,
        "Sobre tu solicitud al Club",
        "Gracias por tu interés. Por el momento no pudimos aceptar tu solicitud. " +
          String(input.reason || "Podés consultar al local."),
        "service",
        now,
      );
      break;
    case "account.toggle":
      ensure(c, "Clienta inexistente.");
      c.hasAccount = input.enabled === true;
      break;
    case "account.state":
      ensure(c?.hasAccount, "La clienta no tiene cuenta corriente habilitada.");
      ensure(
        ["Activa", "Vencida", "Bloqueada"].includes(input.state),
        "Estado de cuenta corriente inválido.",
      );
      if (accountStatus(c) !== input.state)
        audit(s, a, "account.state_changed", c.id, { from: accountStatus(c), to: input.state }, now);
      c.account.state = input.state;
      break;
    case "account.requested":
      ensure(c, "Clienta inexistente.");
      c.accountRequested = input.enabled === true;
      break;
    case "customer.email": {
      ensure(c, "Clienta inexistente.");
      const email = String(input.email || "")
        .trim()
        .toLowerCase();
      ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Email inválido.");
      ensure(
        !s.customers.some(
          (x) => x.id !== c.id && x.email.toLowerCase() === email,
        ) && !s.users.some((u) => u.customerId !== c.id && u.login === email),
        "El email ya está en uso.",
      );
      c.email = email;
      const u = s.users.find((u) => u.customerId === c.id);
      if (u) {
        u.login = email;
        u.tokenHash = undefined;
        u.tokenExpires = undefined;
        s.sessions = s.sessions.filter((t) => t.userId !== u.id);
      }
      break;
    }
    case "customer.email.request": {
      ensure(c, "Clienta inexistente.");
      const email = String(input.email || "").trim().toLowerCase();
      ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Email inválido.");
      ensure(email !== c.email.toLowerCase(), "El email no cambió.");
      ensure(!c.pendingEmailChange, "Ya hay una solicitud de cambio de email pendiente.");
      ensure(
        !s.customers.some((x) => x.id !== c.id && x.email.toLowerCase() === email) &&
          !s.users.some((u) => u.customerId !== c.id && u.login.toLowerCase() === email),
        "El email ya está en uso.",
      );
      c.pendingEmailChange = { email, previousEmail: c.email, requestedAt: now, requestedBy: a.id };
      break;
    }
    case "customer.email.approve": {
      ensure(c?.pendingEmailChange, "No hay una solicitud pendiente.");
      const pending = c.pendingEmailChange;
      ensure(c.email === pending.previousEmail, "El email actual cambió; rechazá esta solicitud y pedí una nueva.");
      ensure(
        !s.customers.some((x) => x.id !== c.id && x.email.toLowerCase() === pending.email) &&
          !s.users.some((u) => u.customerId !== c.id && u.login.toLowerCase() === pending.email),
        "El email solicitado ya está en uso.",
      );
      c.email = pending.email;
      const u = s.users.find((user) => user.customerId === c.id);
      if (u) {
        u.login = pending.email;
        u.tokenHash = undefined;
        u.tokenExpires = undefined;
        s.sessions = s.sessions.filter((session) => session.userId !== u.id);
      }
      delete c.pendingEmailChange;
      break;
    }
    case "customer.email.reject":
      ensure(c?.pendingEmailChange, "No hay una solicitud pendiente.");
      delete c.pendingEmailChange;
      break;
    case "customer.details": {
      ensure(c, "Clienta inexistente.");
      const firstName = personName(input.firstName);
      const lastName = personName(input.lastName);
      ensure(firstName.length >= 2 && firstName.length <= 100 && lastName.length >= 2 && lastName.length <= 100, "Completá nombre y apellido.");
      const rawPhone = String(input.phone || "").trim();
      const phone = rawPhone === c.phone ? c.phone : rawPhone ? fullArgentinaPhone(rawPhone) : "";
      const birthday = input.birthday ? birthdayInput(input.birthday) : "";
      const ninox = String(input.ninox || "").trim();
      ensure(ninox.length <= 200, "El nombre en Ninox es demasiado largo.");
      detailFields = [
        ...(firstName !== c.firstName || lastName !== c.lastName ? ["Nombre y apellido"] : []),
        ...(phone !== (c.phone || "") ? ["Celular"] : []),
        ...(birthday !== (c.birthday || "") ? ["Cumpleaños"] : []),
        ...(ninox !== (c.ninox || "") ? ["Nombre en Ninox"] : []),
      ];
      Object.assign(c, { firstName, lastName, name: `${lastName}, ${firstName}`, phone, birthday, ninox });
      break;
    }
    case "account.update": {
      ensure(c, "Clienta inexistente.");
      ensure(c.hasAccount, "La clienta no tiene cuenta corriente habilitada.");
      const currentState = accountStatus(c);
      ensure(currentState !== "Sin cuenta corriente", "Cuenta inexistente.");
      ensure(
        Array.isArray(input.bands) &&
          input.bands.length === 5 &&
          input.bands.every((x: any) => Number.isFinite(x) && x >= 0),
        "Tramos inválidos.",
      );
      c.account = {
        bands: input.bands,
        updatedAt: now,
        state: currentState,
      };
      break;
    }
    case "customer.block":
      ensure(
        c && ["active", "blocked"].includes(c.status),
        "La clienta debe haber activado su cuenta.",
      );
      ensure(
        String(input.reason || "").trim().length >= 3,
        "Ingresá el motivo.",
      );
      c.status = input.blocked ? "blocked" : "active";
      if (input.blocked)
        for (const v of s.vouchers.filter(
          (v) => v.customerId === cid && v.status === "requested",
        ))
          cancel(s, v, now);
      if (input.blocked && input.penalty) {
        for (const v of s.vouchers.filter(
          (v) => v.customerId === cid && v.status === "requested",
        ))
          cancel(s, v, now, true);
        for (const l of s.lots.filter((l) => l.customerId === cid))
          l.remaining = Math.min(0, l.remaining);
      }
      break;
    case "points.adjust":
      ensure(c, "Clienta inexistente.");
      ensure(
        Number.isInteger(input.points) &&
          input.points !== 0 &&
          Math.abs(input.points) <= 1e7 &&
          String(input.reason || "").trim().length >= 3,
        "Ingresá puntos enteros y motivo.",
      );
      s.lots.push({
        id: id(),
        customerId: c.id,
        issued: input.points,
        remaining: input.points,
        createdAt: now,
        expires: months(now, s.config.expiryMonths),
      });
      break;
    case "profile.save":
      ensure(c, "Clienta inexistente.");
      ensure(a.role === "customer", "Solo la clienta puede editar su perfil.");
      if (input.area || input.phone)
        c.phone = argentinaPhone(input.area, input.phone);
      c.emailConsent = input.emailConsent === true;
      c.whatsappConsent = input.whatsappConsent === true;
      break;
    case "message.read": {
      const m = s.messages.find(
        (m) => m.id === input.id && m.customerId === cid,
      );
      ensure(m, "Mensaje inexistente.");
      m.readAt ??= now;
      break;
    }
    case "message.send":
      ensure(
        String(input.title || "").trim() && String(input.body || "").trim(),
        "Completá título y mensaje.",
      );
      for (const recipient of promotionAudience(
        s,
        "all",
        now,
      ).recipients.filter(
        (c) => !input.customerId || c.id === input.customerId,
      ))
        notify(
          s,
          recipient,
          input.title,
          String(input.body).replace(footer, ""),
          "notice",
          now,
          input.email === true,
          "manual",
          { actorId: a.id, emailBody: String(input.body).replace(footer, "") + footer },
        );
      break;
    case "campaign.save": {
      const type = input.type || "multiplier",
        old = s.campaigns.find((x) => x.id === input.id);
      ensure(!old?.finishedAt, "Una campaña finalizada no se puede modificar; duplicala.");
      ensure(
        ["multiplier", "notice", "voucher", "bonus"].includes(type),
        "Tipo de campaña inválido.",
      );
      ensure(
        input.name &&
          input.body &&
          Number.isFinite(Date.parse(input.from)) &&
          Number.isFinite(Date.parse(input.to)) &&
          input.from < input.to,
        "Revisá nombre, mensaje y fechas.",
      );
      ensure(
        !input.sendAt || Number.isFinite(Date.parse(input.sendAt)),
        "Fecha de envío inválida.",
      );
      const reminderDays = input.reminderDays === undefined || input.reminderDays === null || input.reminderDays === ""
        ? undefined : Number(input.reminderDays);
      ensure(
        reminderDays === undefined || (Number.isInteger(reminderDays) && reminderDays >= 1 && reminderDays <= 365),
        "Ingresá entre 1 y 365 días para el recordatorio.",
      );
      const reminderTime = reminderDays === undefined ? undefined : String(input.reminderTime || "09:00");
      ensure(!reminderTime || /^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime), "Ingresá un horario válido para el recordatorio.");
      ensure(
        reminderDays === undefined || scheduledDaysBefore(input.to, reminderDays, reminderTime!) >= new Date(input.from).toISOString(),
        "El recordatorio debe caer durante la campaña.",
      );
      ensure(input.sendInitial !== false || reminderDays !== undefined, "Elegí al menos un aviso.");
      if (type === "multiplier")
        ensure(
          [2, 3].includes(Number(input.multiplier)),
          "Elegí puntos x2 o x3.",
        );
      if (type === "voucher")
        ensure(
          (Number(input.amount) > 0 ||
            (Number(input.percent) > 0 && Number(input.percent) < 100)) &&
            Number(input.min) >= (Number(input.amount) || 0),
          "Revisá el valor y mínimo del voucher.",
        );
      if (type === "bonus")
        ensure(
          Number.isInteger(Number(input.bonus)) && Number(input.bonus) > 0,
          "Ingresá el bono de puntos.",
        );
      const patch = {
        name: String(input.name),
        body: String(input.body),
        type,
        segment: input.segment || "all",
        from: new Date(input.from).toISOString(),
        to: new Date(input.to).toISOString(),
        sendAt: input.sendAt ? new Date(input.sendAt).toISOString() : undefined,
        sendInitial: input.sendInitial !== false,
        reminderDays,
        reminderTime,
        multiplier: type === "multiplier" ? Number(input.multiplier) : 1,
        amount: Number(input.amount) || 0,
        percent: Number(input.percent) || undefined,
        min: Number(input.min) || 0,
        bonus: Number(input.bonus) || 0,
        paused: input.paused === true,
        manual: input.manual === true,
      };
      if (old) Object.assign(old, patch);
      else s.campaigns.push({ id: id(), ...patch, actorId: a.id } as Campaign);
      break;
    }
    case "campaign.finish": {
      const campaign = s.campaigns.find((item) => item.id === input.id);
      ensure(campaign && !campaign.finishedAt, "La campaña ya está finalizada o no existe.");
      campaign.finishedAt = now;
      break;
    }
    case "automation.save":
      result = saveAutomation(s, a, input, now);
      break;
    case "automation.delete": {
      const rule = s.automations.find((item) => item.id === input.id);
      ensure(rule, "Mensaje automático inexistente.");
      s.automations = s.automations.filter((item) => item.id !== rule.id);
      s.automationPositions = s.automationPositions.filter((item) => item.automationId !== rule.id);
      break;
    }
    case "config.save": {
      const cfg = input as Config;
      for (const k of [
        "per1000",
        "expiryMonths",
        "warnDays",
        "requestDays",
        "annulDays",
        "staleDays",
        "reinviteDays",
      ] as const)
        ensure(
          Number.isInteger(cfg[k]) && cfg[k] > 0 && cfg[k] < 10000,
          `Parámetro inválido: ${k}`,
        );
      ensure(
        ["near", "up", "down"].includes(cfg.rounding),
        "Redondeo inválido.",
      );
      ensure(
        Array.isArray(cfg.catalog) &&
          cfg.catalog.length > 0 &&
          cfg.catalog.every(
            (x) =>
              Number.isInteger(x.points) &&
              x.points > 0 &&
              Number.isFinite(x.amount) &&
              x.amount > 0 &&
              x.min > x.amount &&
              (x.days === undefined || (Number.isInteger(x.days) && x.days > 0 && x.days < 10000)) &&
              (x.enabled === undefined || typeof x.enabled === "boolean") &&
              (x.removed === undefined || typeof x.removed === "boolean") &&
              (!x.removed || x.enabled === false),
          ),
        "Catálogo inválido.",
      );
      ensure(
        Array.isArray(cfg.pdv) &&
          cfg.pdv.length > 0 &&
          cfg.pdv.every((x) => /^\d{4}$/.test(x)) &&
          new Set(cfg.pdv).size === cfg.pdv.length,
        "Puntos de venta inválidos.",
      );
      ensure(
        !cfg.defaultPdv || cfg.pdv.includes(cfg.defaultPdv),
        "El punto de venta predeterminado debe estar en la lista.",
      );
      for (const k of ["welcome", "birthday"] as const)
        ensure(
          cfg[k] &&
            Number.isFinite(cfg[k].amount) &&
            cfg[k].amount > 0 &&
            cfg[k].min > cfg[k].amount &&
            Number.isInteger(cfg[k].days) &&
            cfg[k].days > 0 &&
            (cfg[k].enabled === undefined || typeof cfg[k].enabled === "boolean"),
          "Regalo inválido.",
        );
      ensure(
        typeof cfg.conditions === "string" &&
          typeof cfg.terms === "string" &&
          cfg.conditions.length > 0 &&
          cfg.terms.length > 0,
        "Completá las condiciones.",
      );
      for (const k of [
        "welcome", "birthday", "expiry", "invite", "voucherExpiry",
        "purchaseApproved", "purchaseRejected", "recovery", "teamActivation",
      ])
        ensure(
          cfg.templates?.[k] &&
            typeof cfg.templates[k].title === "string" &&
            typeof cfg.templates[k].body === "string" &&
            typeof cfg.templates[k].enabled === "boolean",
          "Plantillas inválidas.",
        );
      for (const k of ["invite", "recovery", "teamActivation"])
        ensure(
          cfg.templates[k].body.includes("{link}"),
          "Las plantillas de acceso deben contener {link}.",
        );
      for (const k of ["invite", "recovery", "teamActivation"])
        ensure(
          !cfg.templates[k].title.includes("{link}"),
          "El enlace de acceso no puede ir en el título.",
        );
      ensure(
        Number.isInteger(cfg.dailyInviteLimit ?? 50) &&
          (cfg.dailyInviteLimit ?? 50) >= 1 &&
          (cfg.dailyInviteLimit ?? 50) <= 50,
        "La tanda diaria debe ser de 1 a 50 invitaciones.",
      );
      ensure(
        Number.isInteger(cfg.dailyVoucherLimit ?? 1) &&
          (cfg.dailyVoucherLimit ?? 1) > 0,
        "Límite diario inválido.",
      );
      ensure(
        Number.isInteger(cfg.teamUrgentDays ?? 7) && (cfg.teamUrgentDays ?? 7) > 0 && (cfg.teamUrgentDays ?? 7) < 10000,
        "El plazo de compras pendientes es inválido.",
      );
      for (const [label, value] of [
        ["Horario de puntos", cfg.expiryTime],
        ["Horario de vouchers", cfg.voucherExpiryTime],
      ] as const)
        ensure(!value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), `${label} inválido.`);
      ensure(
        Number.isInteger(cfg.secondExpiryDays ?? 7) && (cfg.secondExpiryDays ?? 7) > 0 && (cfg.secondExpiryDays ?? 7) < 10000,
        "Los días del segundo recordatorio son inválidos.",
      );
      ensure(
        !cfg.secondExpiryReminder || (cfg.secondExpiryDays ?? 7) < cfg.warnDays,
        "El segundo recordatorio debe ser más cercano al vencimiento que el primero.",
      );
      ensure(
        ["day", "before", "week"].includes(cfg.birthdayTiming ?? "day") &&
        Number.isInteger(cfg.birthdayDaysBefore ?? 1) &&
        (cfg.birthdayDaysBefore ?? 1) >= 1 && (cfg.birthdayDaysBefore ?? 1) <= 365 &&
        Number.isInteger(cfg.birthdayHour ?? 9) &&
        (cfg.birthdayHour ?? 9) >= 0 && (cfg.birthdayHour ?? 9) <= 23,
        "La programación de cumpleaños es inválida.",
      );
      ensure(
        Number.isFinite(cfg.accountOverdueMinimum ?? 0) &&
          (cfg.accountOverdueMinimum ?? 0) >= 0,
        "El mínimo para cuenta vencida debe ser un monto válido.",
      );
      ensure(
        Number.isFinite(cfg.accountChangeConfirmPercent ?? 100 / 3) &&
          (cfg.accountChangeConfirmPercent ?? 100 / 3) >= 0 &&
          (cfg.accountChangeConfirmPercent ?? 100 / 3) <= 100,
        "El porcentaje de confirmación debe estar entre 0 y 100.",
      );
      if (cfg.barcodeImages !== undefined) {
        ensure(
          cfg.barcodeImages &&
            typeof cfg.barcodeImages === "object" &&
            !Array.isArray(cfg.barcodeImages) &&
            Object.keys(cfg.barcodeImages).length <= 50 &&
            Object.values(cfg.barcodeImages).every(
              (image) => typeof image === "string",
            ) &&
            Object.values(cfg.barcodeImages).reduce(
              (total, image) => total + image.length,
              0,
            ) <= 3_000_000,
          "Imágenes de códigos inválidas.",
        );
        for (const [amount, image] of Object.entries(cfg.barcodeImages)) {
          ensure(
            /^\d+(?:\.\d{1,2})?$/.test(amount) &&
              typeof image === "string" &&
              image.length <= 700000 &&
              /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(
                image,
              ),
            "Imagen de código inválida.",
          );
          const bytes = Buffer.from(image.split(",")[1], "base64");
          ensure(
            bytes.length > 12 &&
              ((bytes[0] === 0xff && bytes[1] === 0xd8) ||
                bytes
                  .subarray(0, 8)
                  .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
                (bytes.toString("ascii", 0, 4) === "RIFF" &&
                  bytes.toString("ascii", 8, 12) === "WEBP")),
            "La imagen del código no es válida.",
          );
        }
      }
      ensure(
        cfg.shopWhatsapp === undefined ||
          cfg.shopWhatsapp === "" ||
          /^\d{10,15}$/.test(cfg.shopWhatsapp),
        "Ingresá el WhatsApp del local con código de país y solo números.",
      );
      for (const [field, versionKey] of [
        ["terms", "termsVersion"],
        ["privacy", "privacyVersion"],
        ["conditions", "conditionsVersion"],
      ] as const) {
        const previousVersion = s.config[versionKey] || "prueba-2026-11-15";
        if (cfg[field] !== s.config[field]) {
          cfg[versionKey] = now;
          audit(s, a, "legal.updated", field, {
            previous: { version: previousVersion, text: s.config[field] || "" },
            current: { version: now, text: cfg[field] || "" },
          }, now);
        } else {
          cfg[versionKey] = previousVersion;
        }
      }
      s.config = structuredClone(cfg);
      break;
    }
    default:
      throw new Error("Operación desconocida.");
  }
  const history =
    action === "purchase.create"
      ? { purchaseId: result.id, customerId: result.customerId, paid: result.paid, points: result.points, ticket: result.ticket, multiplierCampaigns: result.multiplierCampaigns }
      : action === "customer.create"
        ? { customerId: result.id }
        : action === "customer.details"
          ? { customerId: cid, fields: detailFields }
        : ["purchase.annul", "annul.approve", "annul.reject"].includes(action)
          ? (() => {
              const p = s.purchases.find((item) => item.id === input.id);
              return p ? { customerId: p.customerId, purchaseId: p.id, ticket: p.ticket, status: p.status, paid: p.paid, points: p.points } : undefined;
            })()
          : undefined;
  const auditInput = { ...input };
  delete auditInput.history;
  audit(
    s,
    a,
    action,
    action === "automation.save" || action === "customer.create" ? result.id : cid || input.id || "",
    action === "config.save" && input.barcodeImages
      ? { ...auditInput, barcodeImages: Object.keys(input.barcodeImages) }
      : history ? { ...auditInput, history } : auditInput,
    now,
  );
  return result;
}
export function publicView(s: State, a: Actor, now: string) {
  const staff = a.role !== "customer";
  const customers = s.customers
    .filter((c) => staff || c.id === a.customerId)
    .map((c) => {
      const { dni, account, notes, pendingEmailChange, ...rest } = c;
      return {
        ...rest,
        ...(staff ? { notes, pendingEmailChange } : {}),
        account: staff ? account : { updatedAt: account.updatedAt },
        accountStatus: accountStatus(c),
        points: balance(s, c.id, now),
        pendingPoints: pendingPoints(s, c.id),
        stale:
          !!c.hasAccount && days(account.updatedAt, s.config.staleDays) < now,
        lastInvite: staff
          ? s.users.find((u) => u.customerId === c.id)?.lastInvite
          : undefined,
        invitationStatus: staff
          ? s.outbox.filter((o) => o.to === c.email).slice(-1)[0]?.status
          : undefined,
        duplicate:
          staff &&
          s.customers.some(
            (x) =>
              x.id !== c.id &&
              ((c.phone && x.phone === c.phone) ||
                normalized(x.name) === normalized(c.name)),
          ),
      };
    });
  const mine = (x: { customerId: string }) =>
    staff || x.customerId === a.customerId;
  return {
    actor: a,
    customers,
    lots: s.lots.filter(mine),
    purchases: s.purchases.filter(mine),
    vouchers: s.vouchers.filter(mine),
    messages: s.messages.filter(mine).map(({ automationName, actorId, ...message }) => ({
      ...message,
      ...(staff ? { automationName, actorId } : {}),
      body: message.body.replace(
        /\/#activar\/[a-f0-9]{64}/gi,
        "/#activar/[enlace privado]",
      ),
    })),
    campaigns: staff ? s.campaigns : [],
    automations: a.role === "admin" ? s.automations : [],
    activeCampaign: !staff && a.customerId
      ? purchaseCampaigns(s, a.customerId, now).map(({ name, multiplier, to }) => ({ name, multiplier, to }))
      : [],
    config: staff
      ? s.config
      : {
          pdv: s.config.pdv,
          defaultPdv: s.config.defaultPdv,
          teamUrgentDays: s.config.teamUrgentDays,
          catalog: s.config.catalog,
          conditions: s.config.conditions,
          terms: s.config.terms,
          requestDays: s.config.requestDays,
          whatsappActive: s.config.whatsappActive,
          whatsappOverdue: s.config.whatsappOverdue,
          whatsappBlocked: s.config.whatsappBlocked,
        },
    audit: a.role === "admin" ? s.audit.slice(-500).reverse() : [],
    outbox:
      a.role === "admin"
        ? s.outbox.map(({ text, ...o }) => ({ ...o, text: o.subject }))
        : [],
    submissions: s.submissions
      .filter((t) => staff || t.customerId === a.customerId)
      .map(({ photo, ...t }) => t),
    now,
  };
}

export function activateCustomer(s: State, c: Customer, now: string) {
  const wasActive = c.status === "active";
  c.status = "active";
  if (!wasActive && !c.activatedAt) c.activatedAt = now;
  const u = s.users.find((u) => u.customerId === c.id);
  if (u) u.mustChange = false;
  if (!wasActive && s.config.welcome.enabled !== false && !s.vouchers.some((v) => v.customerId === c.id && v.kind === "welcome"))
    gift(s, c, "welcome", now);
  for (const p of s.purchases.filter(
    (p) => p.customerId === c.id && p.pendingPoints && p.status === "active",
  )) {
    if (days(p.createdAt, 30) >= now) {
      p.points = p.pendingPoints!;
      s.lots.push({
        id: id(),
        customerId: c.id,
        purchaseId: p.id,
        issued: p.points,
        remaining: p.points,
        createdAt: p.createdAt,
        expires: months(p.createdAt, s.config.expiryMonths),
      });
    }
    p.pendingPoints = 0;
  }
}
