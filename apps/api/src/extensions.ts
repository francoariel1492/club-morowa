import {
  State,
  Actor,
  Customer,
  ensure,
  id,
  days,
  months,
  audit,
  purchase,
  notify,
  balance,
  normalized,
  activateCustomer,
  ensureAccountAllowed,
  template,
} from "./domain";
import { purchaseTotals } from "./purchase-totals";
export interface Submission {
  id: string;
  customerId: string;
  pdv: string;
  number: string;
  amount: number;
  date: string;
  photo: string;
  status: "pending" | "more" | "approved" | "rejected";
  createdAt: string;
  reason?: string;
  voucherId?: string;
  source?: "customer" | "staff";
}
export function segment(s: State, key: string, now: string): Customer[] {
  const active = s.customers.filter((c) => c.status === "active");
  return active.filter((c) => {
    const ps = s.purchases
      .filter((p) => p.customerId === c.id && p.status === "active")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (key === "inactive") return !ps[0] || ps[0].createdAt < days(now, -90);
    if (key === "birthday")
      return (
        c.birthday.slice(3) ===
        new Intl.DateTimeFormat("en-GB", {
          month: "2-digit",
          timeZone: "America/Argentina/Mendoza",
        }).format(new Date(now))
      );
    if (key === "expiry")
      return s.lots.some(
        (l) =>
          l.customerId === c.id &&
          !l.expired &&
          l.remaining > 0 &&
          l.expires > now &&
          l.expires <= days(now, 30),
      );
    if (key === "best")
      return active
        .slice()
        .sort(
          (a, b) =>
            s.purchases
              .filter((p) => p.customerId === b.id && p.status === "active")
              .reduce((n, p) => n + p.paid, 0) -
            s.purchases
              .filter((p) => p.customerId === a.id && p.status === "active")
              .reduce((n, p) => n + p.paid, 0),
        )
        .slice(0, 10)
        .some((x) => x.id === c.id);
    return true;
  });
}
const promotionalTags = new Set([
  "notice",
  "campaign",
  "birthday",
  "expiry",
  "voucherExpiry",
]);
function promotionMonth(at: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date(at));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}
export function promotionCounts(s: State, now: string) {
  const month = promotionMonth(now);
  const counts = new Map<string, number>();
  const add = (customerId: string) => counts.set(customerId, (counts.get(customerId) || 0) + 1);
  for (const message of s.messages)
    if (promotionalTags.has(message.tag) && promotionMonth(message.createdAt) === month) add(message.customerId);
  for (const email of s.outbox)
    if (!email.messageId && email.customerId && email.tag && promotionalTags.has(email.tag) && promotionMonth(email.createdAt) === month) add(email.customerId);
  return counts;
}
export function promotionCount(s: State, customerId: string, now: string) {
  const month = promotionMonth(now);
  return (
    s.messages.filter(
      (m) =>
        m.customerId === customerId &&
        promotionalTags.has(m.tag) &&
        promotionMonth(m.createdAt) === month,
    ).length +
    s.outbox.filter(
      (o) =>
        !o.messageId &&
        o.customerId === customerId &&
        !!o.tag &&
        promotionalTags.has(o.tag) &&
        promotionMonth(o.createdAt) === month,
    ).length
  );
}
export function promotionAudience(
  s: State,
  key: string,
  now: string,
  customerId?: string,
) {
  const candidates = segment(s, key, now).filter(
    (customer) => !customerId || customer.id === customerId,
  );
  const consented = candidates.filter((c) => c.emailConsent);
  const recipients = consented.filter((c) => promotionCount(s, c.id, now) < 4);
  return {
    recipients,
    noConsent: candidates.length - consented.length,
    atLimit: consented.length - recipients.length,
  };
}
export function extensionCommand(
  s: State,
  a: Actor,
  action: string,
  b: any,
  now: string,
) {
  const subs = s.submissions;
  let history: { customerId: string; ticket?: string; paid?: number; points?: number; purchaseId?: string; multiplierCampaigns?: { id: string; name: string; multiplier: number }[] } | undefined;
  switch (action) {
    case "message.schedule": {
      ensure(a.role !== "customer", "Solo equipo.");
      ensure(
        String(b.title || "").trim() && String(b.body || "").trim(),
        "Completá título y mensaje.",
      );
      const at = String(b.sendAt || now);
      ensure(Number.isFinite(Date.parse(at)), "Fecha de envío inválida.");
      ensure(
        !b.sendAt || Date.parse(at) > Date.parse(now),
        "La fecha programada debe ser futura.",
      );
      ensure(
        ["all", "inactive", "birthday", "expiry", "best"].includes(
          b.segment || "all",
        ),
        "Grupo de destinatarias inválido.",
      );
      ensure(
        !b.customerId ||
          s.customers.some(
            (c) => c.id === b.customerId && c.status === "active",
          ),
        "La clienta seleccionada no está activa.",
      );
      s.campaigns.push({
        id: id(),
        name: String(b.title),
        body: String(b.body),
        type: "notice",
        manual: true,
        segment: b.segment || "all",
        customerId: b.customerId || undefined,
        from: at,
        to: days(at, 1),
        sendAt: at,
        multiplier: 1,
        paused: false,
        actorId: a.id,
      });
      break;
    }
    case "ticket.submit":
    case "ticket.submitStaff": {
      const staffSubmission = action === "ticket.submitStaff";
      ensure(
        staffSubmission ? a.role !== "customer" : a.role === "customer",
        "Sin permiso para cargar este ticket.",
      );
      const c = s.customers.find(
        (c) => c.id === (staffSubmission ? b.customerId : a.customerId),
      );
      ensure(c?.status === "active", "Cuenta no habilitada.");
      ensure(
        !staffSubmission || a.role !== "seller" || !a.customerId || c.id !== a.customerId,
        "Otra persona del equipo debe registrar tus compras y canjes.",
      );
      ensureAccountAllowed(c, a, staffSubmission && b.authorizeAccount);
      ensure(
        staffSubmission ||
          subs.filter(
            (t) =>
              t.customerId === c.id && ["pending", "more"].includes(t.status),
          ).length < 3,
        "Máximo 3 solicitudes pendientes.",
      );
      ensure(
        s.config.pdv.includes(b.pdv) && /^\d{1,8}$/.test(String(b.number)),
        "Punto de venta o ticket inválido.",
      );
      ensure(
        Number.isFinite(Number(b.amount)) &&
          Number(b.amount) > 0 &&
          Number(b.amount) <= 1e10 &&
          Math.abs(
            Math.round(Number(b.amount) * 100) - Number(b.amount) * 100,
          ) < 1e-6,
        "Importe inválido.",
      );
      const date = String(b.date) + "T12:00:00-03:00";
      ensure(
        Number.isFinite(Date.parse(date)) &&
          b.date <= now.slice(0, 10) &&
          date >= days(now, -30),
        "La compra debe ser de los últimos 30 días.",
      );
      const ticket = b.pdv + "-" + String(b.number).padStart(8, "0");
      ensure(
        !s.purchases.some(
          (p) => p.ticket === ticket && p.status !== "annulled",
        ) &&
          !subs.some(
            (t) => t.pdv + "-" + t.number === ticket && t.status !== "rejected",
          ),
        "Este ticket ya está cargado o reservado para revisión.",
      );
      const photo = String(b.photo || "");
      ensure(
        (staffSubmission && !photo) ||
          (photo.length < 1500000 &&
            /^data:image\/(jpeg|png|webp);base64,/.test(photo)),
        "Adjuntá una foto JPG, PNG o WebP de hasta 1 MB.",
      );
      if (photo) {
        const content = Buffer.from(photo.split(",")[1], "base64");
        ensure(
          content.length > 12 &&
            ((content[0] === 0xff && content[1] === 0xd8) ||
              content
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
              (content.toString("ascii", 0, 4) === "RIFF" &&
                content.toString("ascii", 8, 12) === "WEBP")),
          "La foto no es una imagen válida.",
        );
      }
      if (b.voucherId) {
        const voucher = s.vouchers.find(
          (v) => v.id === b.voucherId && v.customerId === c.id,
        );
        ensure(
          voucher?.status === "redeemed" && !voucher.purchaseId,
          "El voucher no está pendiente de compra.",
        );
        ensure(
          !subs.some(
            (t) =>
              t.voucherId === voucher.id &&
              ["pending", "more"].includes(t.status),
          ),
          "El voucher ya tiene un ticket en revisión.",
        );
      }
      subs.push({
        id: id(),
        customerId: c.id,
        pdv: b.pdv,
        number: String(b.number).padStart(8, "0"),
        amount: Number(b.amount),
        date,
        photo,
        voucherId: b.voucherId || undefined,
        source: staffSubmission ? "staff" : "customer",
        status: "pending",
        createdAt: now,
      });
      history = { customerId: c.id, ticket, paid: Number(b.amount) };
      break;
    }
    case "ticket.resolve": {
      ensure(a.role !== "customer", "Solo equipo.");
      const t = subs.find((t) => t.id === b.id);
      ensure(
        t && ["pending", "more"].includes(t.status),
        "Solicitud ya resuelta.",
      );
      const c = s.customers.find((c) => c.id === t.customerId)!;
      ensure(
        a.role !== "seller" || !a.customerId || c.id !== a.customerId,
        "Otra persona del equipo debe revisar tu compra.",
      );
      if (b.resolution === "approved") {
        ensureAccountAllowed(c, a, b.authorizeAccount);
        const voucher =
          t.voucherId &&
          s.vouchers.find((v) => v.id === t.voucherId && v.customerId === c.id);
        const belowMinimum =
          !!voucher && purchaseTotals(t.amount, voucher).amount < voucher.min;
        ensure(
          !belowMinimum || a.role === "admin",
          "Solo la administradora puede aprobar una compra inferior al mínimo del voucher.",
        );
        t.status = "approved";
        const p = purchase(
          s,
          a,
          {
            customerId: c.id,
            pdv: t.pdv,
            number: t.number,
            amount: t.amount,
            voucherId: t.voucherId,
          },
          now,
          { allowBelowMinimum: belowMinimum },
        );
        p.createdAt = new Date(t.date).toISOString();
        history = { customerId: c.id, ticket: p.ticket, paid: p.paid, points: p.points, purchaseId: p.id, multiplierCampaigns: p.multiplierCampaigns };
        const lot = s.lots.find((l) => l.purchaseId === p.id);
        if (lot) {
          lot.createdAt = p.createdAt;
          lot.expires = months(p.createdAt, s.config.expiryMonths);
        }
      } else {
        ensure(
          ["rejected", "more"].includes(b.resolution) &&
            String(b.reason || "").trim().length > 2,
          "Ingresá un motivo o la información que falta.",
        );
        t.status = b.resolution;
        t.reason = String(b.reason);
        history = { customerId: c.id, ticket: `${t.pdv}-${t.number}`, paid: t.amount };
      }
      if (b.resolution === "more") {
        notify(
          s,
          c,
          "Necesitamos más información",
          `Ticket ${t.pdv}-${t.number}. ${b.reason}`,
          "service",
          now,
        );
      } else {
        template(
          s,
          c,
          b.resolution === "approved" ? "purchaseApproved" : "purchaseRejected",
          {
            ticket: `${t.pdv}-${t.number}`,
            motivo: String(b.reason || ""),
          },
          now,
        );
      }
      break;
    }
    case "outbox.retry": {
      ensure(a.role === "admin", "Solo administradora.");
      const o = s.outbox.find((o) => o.id === b.id);
      ensure(
        o && ["failed", "bounced", "pending"].includes(o.status),
        "No se puede reintentar este envío.",
      );
      o.status = "pending";
      o.attempts = 0;
      o.nextAttempt = now;
      break;
    }
    case "customer.merge": {
      ensure(a.role === "admin", "Solo administradora.");
      const source = s.customers.find((c) => c.id === b.source),
        target = s.customers.find((c) => c.id === b.target);
      ensure(
        source && target && source.id !== target.id,
        "Elegí dos cuentas distintas.",
      );
      ensure(
        source.status !== "active" && !source.acceptedAt,
        "Solo se unifican duplicados sin activar; las cuentas activas requieren revisión.",
      );
      ensure(
        !s.vouchers.some((v) => v.customerId === source.id),
        "La cuenta tiene vouchers: requiere revisión.",
      );
      ensure(
        !source.hasAccount && source.account.bands.every((n) => n === 0),
        "La cuenta origen tiene cuenta corriente o saldos: requiere conciliación manual.",
      );
      for (const list of [s.purchases, s.lots, s.messages, s.submissions])
        for (const item of list)
          if (item.customerId === source.id) item.customerId = target.id;
      const removed = s.users
        .filter((u) => u.customerId === source.id)
        .map((u) => u.id);
      s.users = s.users.filter((u) => u.customerId !== source.id);
      s.sessions = s.sessions.filter((t) => !removed.includes(t.userId));
      s.customers = s.customers.filter((c) => c.id !== source.id);
      if (target.status === "active") activateCustomer(s, target, now);
      break;
    }
    default:
      return false;
  }
  const auditInput = { ...b };
  delete auditInput.history;
  audit(
    s,
    a,
    action,
    b.id || b.source || a.customerId || "",
    { ...auditInput, photo: b.photo ? "[imagen privada]" : undefined, ...(history ? { history } : {}) },
    now,
  );
  return true;
}
