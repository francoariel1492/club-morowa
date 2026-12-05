import { Actor, State, ensure } from "./domain";

export interface HistoryRow {
  id: string;
  at: string;
  type: string;
  label: string;
  customerId: string;
  customer: string;
  actorId: string;
  actor: string;
  status: string;
  detail: string;
  amount?: number;
  points?: number;
}
export interface HistoryQuery {
  customerId?: string;
  search?: string;
  type?: string;
  actorId?: string;
  status?: string;
  from?: string;
  to?: string;
}
const actions: Record<string, [string, string, string]> = {
  "purchase.create": ["compra", "Compra registrada", "Registrada"],
  "purchase.annul": ["anulacion", "Anulación de compra", "Registrada"],
  "annul.approve": ["anulacion", "Anulación aprobada", "Aprobada"],
  "annul.reject": ["anulacion", "Anulación rechazada", "Rechazada"],
  "ticket.submit": ["compra", "Ticket enviado", "Pendiente"],
  "ticket.submitStaff": ["compra", "Ticket enviado por el equipo", "Pendiente"],
  "ticket.resolve": ["compra", "Ticket revisado", "Revisado"],
  "voucher.request": ["voucher", "Voucher solicitado", "Solicitado"],
  "voucher.cancel": ["voucher", "Solicitud de voucher cancelada", "Cancelada"],
  "portal.cancel": ["voucher", "Solicitud de voucher cancelada", "Cancelada"],
  "voucher.redeem": ["voucher", "Voucher canjeado", "Canjeado"],
  "voucher.redemption_cancel": ["anulacion", "Canje anulado", "Anulado"],
  "voucher.request_expired": [
    "voucher",
    "Solicitud de voucher vencida",
    "Vencida",
  ],
  "voucher.expired": ["voucher", "Voucher vencido", "Vencido"],
  "registration.approve": ["registro", "Registro aprobado", "Aprobado"],
  "registration.reject": ["registro", "Registro rechazado", "Rechazado"],
  "customer.create": ["registro", "Clienta creada", "Registrada"],
  "account.toggle": ["cuenta", "Cuenta corriente modificada", "Actualizada"],
  "account.state_changed": [
    "cuenta",
    "Estado de cuenta cambiado",
    "Actualizado",
  ],
  "account.state_imported": [
    "cuenta",
    "Estado de cuenta importado",
    "Actualizado",
  ],
  "account.balance_imported": ["cuenta", "Saldos importados", "Actualizados"],
  "account.update": ["cuenta", "Saldos actualizados", "Actualizados"],
  "account.requested": [
    "cuenta",
    "Solicitud de cuenta corriente",
    "Registrada",
  ],
  "customer.email": ["datos", "Email actualizado", "Actualizado"],
  "customer.email.request": ["datos", "Cambio de email solicitado", "Pendiente"],
  "customer.email.approve": ["datos", "Cambio de email aprobado", "Aprobado"],
  "customer.email.reject": ["datos", "Cambio de email rechazado", "Rechazado"],
  "customer.details": ["datos", "Datos de clienta actualizados", "Actualizado"],
  "terms.accepted": ["datos", "Bases y privacidad aceptadas", "Aceptadas"],
  "profile.save": ["datos", "Perfil actualizado", "Actualizado"],
  "customer.block": ["datos", "Estado del Club modificado", "Actualizado"],
  "points.adjust": ["puntos", "Ajuste de puntos", "Registrado"],
  "points.expired": ["puntos", "Puntos vencidos", "Vencidos"],
  "invitation.queued": ["mensaje", "Invitación en cola", "Pendiente"],
  "invitation.batch_item": ["mensaje", "Invitación en cola", "Pendiente"],
};
type Detail = {
  customerId?: string;
  id?: string;
  history?: {
    customerId?: string;
    purchaseId?: string;
    ticket?: string;
    paid?: number;
    points?: number;
    status?: string;
    multiplierCampaigns?: { name: string; multiplier: number }[];
    fields?: string[];
  };
  pdv?: string;
  number?: string;
  amount?: number;
  points?: number;
  reason?: string;
  resolution?: string;
  state?: string;
  from?: string;
  to?: string;
  enabled?: boolean;
  voucherId?: string;
  fileDate?: string;
  previous?: { bands?: number[] };
  current?: { bands?: number[] };
};
export function historyRows(s: State, a: Actor, q: HistoryQuery = {}) {
  ensure(
    a.role === "admin" || (a.role === "seller" && !!q.customerId),
    "Sin permiso para consultar este historial.",
  );
  if (q.customerId)
    ensure(
      s.customers.some((c) => c.id === q.customerId),
      "Clienta inexistente.",
    );
  const dateValue = (value?: string, end = false) => {
    if (!value) return undefined;
    ensure(/^\d{4}-\d{2}-\d{2}$/.test(value), "Fecha inválida.");
    const instant = new Date(
      `${value}T${end ? "23:59:59.999" : "00:00:00.000"}-03:00`,
    );
    ensure(
      Number.isFinite(instant.getTime()) &&
        new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value,
      "Fecha inválida.",
    );
    return instant.toISOString();
  };
  const from = dateValue(q.from),
    to = dateValue(q.to, true);
  ensure(!from || !to || from <= to, "Período inválido.");
  const customers = new Map(s.customers.map((c) => [c.id, c]));
  const users = new Map(s.users.map((u) => [u.id, u]));
  const purchases = new Map(s.purchases.map((p) => [p.id, p]));
  const purchaseTickets = new Map<string, typeof s.purchases>();
  for (const purchase of s.purchases) {
    const key = `${purchase.customerId}:${purchase.ticket}`;
    const list = purchaseTickets.get(key) || [];
    list.push(purchase);
    purchaseTickets.set(key, list);
  }
  const tickets = new Map(s.submissions.map((t) => [t.id, t]));
  const vouchers = new Map(s.vouchers.map((v) => [v.id, v]));
  const actorName = (id: string) => {
    if (id === "system") return "Sistema";
    if (id === "public") return "Clienta";
    const user = users.get(id);
    return user
      ? customers.get(user.customerId || "")?.name || user.name || user.login
      : "No registrado";
  };
  const rows: HistoryRow[] = [];
  const recordedPurchases = new Set<string>();
  const adjustments = new Set(
    s.audit
      .filter((entry) => entry.action === "points.adjust")
      .map((entry) =>
        JSON.stringify([
          entry.target,
          entry.at,
          (entry.detail as Detail)?.points,
        ]),
      ),
  );
  for (const entry of s.audit) {
    const definition = actions[entry.action];
    if (!definition) continue;
    const detail = (
      entry.detail && typeof entry.detail === "object" ? entry.detail : {}
    ) as Detail;
    const purchase = purchases.get(
      detail.history?.purchaseId || detail.id || entry.target,
    );
    const ticket = tickets.get(detail.id || entry.target);
    const voucher = vouchers.get(detail.voucherId || detail.id || entry.target);
    const customerId =
      detail.history?.customerId ||
      purchase?.customerId ||
      ticket?.customerId ||
      voucher?.customerId ||
      (customers.has(entry.target) ? entry.target : undefined) ||
      detail.customerId;
    const customer = customerId && customers.get(customerId);
    if (!customer || (q.customerId && customerId !== q.customerId)) continue;
    if (detail.history?.purchaseId)
      recordedPurchases.add(detail.history.purchaseId);
    if (
      entry.action === "purchase.create" &&
      !detail.history?.purchaseId &&
      detail.pdv &&
      detail.number
    ) {
      const code = `${detail.pdv}-${String(detail.number).padStart(8, "0")}`;
      const matches = purchaseTickets.get(`${customerId}:${code}`) || [];
      if (matches.length === 1) recordedPurchases.add(matches[0].id);
    }
    let [type, label, status] = definition;
    if (entry.action === "ticket.resolve") {
      status =
        detail.resolution === "approved"
          ? "Aprobado"
          : detail.resolution === "rejected"
            ? "Rechazado"
            : "Falta información";
      label = `Ticket ${status.toLowerCase()}`;
    }
    if (
      entry.action === "purchase.annul" &&
      detail.history?.status === "annul_pending"
    )
      status = "Pendiente";
    if (entry.action === "account.toggle")
      label = detail.enabled
        ? "Cuenta corriente habilitada"
        : "Cuenta corriente quitada";
    const balanceChange =
      entry.action === "account.balance_imported" &&
      Array.isArray(detail.previous?.bands) &&
      detail.previous.bands.every(Number.isFinite) &&
      Array.isArray(detail.current?.bands) &&
      detail.current.bands.every(Number.isFinite)
        ? `Saldo ${detail.previous.bands.reduce((a, b) => a + b, 0).toLocaleString("es-AR")} → ${detail.current.bands.reduce((a, b) => a + b, 0).toLocaleString("es-AR")}`
        : "";
    const pieces = [
      detail.history?.ticket ||
        (detail.pdv && detail.number
          ? `${detail.pdv}-${String(detail.number).padStart(8, "0")}`
          : ticket
            ? `${ticket.pdv}-${ticket.number}`
            : voucher?.code || ""),
      detail.history?.multiplierCampaigns
        ?.map((c) => `Puntos x${c.multiplier}: ${c.name}`)
        .join(", "),
      detail.from && detail.to ? `${detail.from} → ${detail.to}` : detail.state,
      Array.isArray(detail.history?.fields) && detail.history.fields.length
        ? `Campos: ${detail.history.fields.join(", ")}`
        : "",
      balanceChange,
      detail.fileDate ? `Archivo: ${detail.fileDate}` : "",
      detail.reason,
    ].filter(Boolean);
    rows.push({
      id: `audit:${entry.id}`,
      at: entry.at,
      type,
      label,
      customerId: customer.id,
      customer: customer.name,
      actorId: entry.actorId,
      actor: actorName(entry.actorId),
      status,
      detail: pieces.join(" · "),
      amount:
        typeof detail.history?.paid === "number"
          ? detail.history.paid
          : typeof detail.amount === "number"
            ? detail.amount
            : voucher?.amount,
      points:
        typeof detail.history?.points === "number"
          ? detail.history.points
          : typeof detail.points === "number"
            ? detail.points
            : voucher?.cost || undefined,
    });
  }
  for (const purchase of s.purchases) {
    if (
      recordedPurchases.has(purchase.id) ||
      (q.customerId && purchase.customerId !== q.customerId)
    )
      continue;
    const customer = customers.get(purchase.customerId);
    if (!customer) continue;
    rows.push({
      id: `purchase:${purchase.id}`,
      at: purchase.createdAt,
      type: "compra",
      label: "Compra (fecha registrada)",
      customerId: customer.id,
      customer: customer.name,
      actorId: purchase.actorId,
      actor: actorName(purchase.actorId),
      status: "Histórica",
      detail: purchase.ticket,
      amount: purchase.paid,
      points: purchase.points,
    });
  }
  for (const voucher of s.vouchers) {
    if (
      !voucher.createdAt ||
      (q.customerId && voucher.customerId !== q.customerId)
    )
      continue;
    const customer = customers.get(voucher.customerId);
    if (!customer) continue;
    rows.push({
      id: `voucher:${voucher.id}`,
      at: voucher.createdAt,
      type: "voucher",
      label: "Voucher emitido",
      customerId: customer.id,
      customer: customer.name,
      actorId: "unknown",
      actor: "No registrado",
      status: "Emitido",
      detail: voucher.code,
      amount: voucher.amount,
      points: voucher.cost || undefined,
    });
  }
  for (const lot of s.lots) {
    if (
      lot.purchaseId ||
      lot.issued <= 0 ||
      (q.customerId && lot.customerId !== q.customerId)
    )
      continue;
    const customer = customers.get(lot.customerId);
    if (!customer) continue;
    const adjustment = adjustments.has(
      JSON.stringify([lot.customerId, lot.createdAt, lot.issued]),
    );
    if (adjustment) continue;
    rows.push({
      id: `lot:${lot.id}`,
      at: lot.createdAt,
      type: "puntos",
      label: "Puntos emitidos",
      customerId: customer.id,
      customer: customer.name,
      actorId: "unknown",
      actor: "No registrado",
      status: "Emitido",
      detail: "",
      points: lot.issued,
    });
  }
  for (const message of s.messages) {
    if (q.customerId && message.customerId !== q.customerId) continue;
    const customer = customers.get(message.customerId);
    if (!customer) continue;
    const messageActor =
      message.actorId ||
      (message.source === "automatic" ? "system" : "unknown");
    rows.push({
      id: `message:${message.id}`,
      at: message.createdAt,
      type: "mensaje",
      label: "Mensaje en el portal",
      customerId: customer.id,
      customer: customer.name,
      actorId: messageActor,
      actor: actorName(messageActor),
      status: "Registrado",
      detail: message.title.replace(
        /\/#activar\/[a-f0-9]{64}/gi,
        "/#activar/[enlace privado]",
      ),
    });
  }
  for (const email of s.outbox) {
    if (
      email.messageId ||
      !email.customerId ||
      (q.customerId && email.customerId !== q.customerId)
    )
      continue;
    const customer = customers.get(email.customerId);
    if (!customer) continue;
    rows.push({
      id: `email:${email.id}`,
      at: email.createdAt,
      type: "mensaje",
      label: "Email en cola",
      customerId: customer.id,
      customer: customer.name,
      actorId: email.actorId || "unknown",
      actor: actorName(email.actorId || "unknown"),
      status: "Registrado",
      detail: email.subject.replace(
        /\/#activar\/[a-f0-9]{64}/gi,
        "/#activar/[enlace privado]",
      ),
    });
  }
  const actors = [
    ...new Map(rows.map((row) => [row.actorId, row.actor])).entries(),
  ].map(([id, name]) => ({ id, name }));
  const search = (q.search || "").trim().toLocaleLowerCase("es");
  return {
    actors,
    rows: rows
      .filter(
        (row) =>
          (!from || row.at >= from) &&
          (!to || row.at <= to) &&
          (!q.type || row.type === q.type) &&
          (!q.actorId || row.actorId === q.actorId) &&
          (!q.status || row.status === q.status) &&
          (!search ||
            [row.customer, row.label, row.detail, row.actor].some((value) =>
              value.toLocaleLowerCase("es").includes(search),
            )),
      )
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)),
  };
}
