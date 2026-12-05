import { State, days, balance, pendingPoints, ensure } from "./domain";

function periodMetrics(s: State, from: string, to: string) {
  const inPeriod = (at?: string) => !!at && at >= from && at <= to;
  const purchases = s.purchases.filter(
    (p) => p.status === "active" && inPeriod(p.createdAt),
  );
  const redeemed = s.vouchers.filter(
    (v) => v.status === "redeemed" && inPeriod(v.redeemedAt),
  );
  let voucherCost = 0;
  let unknownCosts = 0;
  for (const voucher of redeemed) {
    if (voucher.percent) {
      const purchase = s.purchases.find((p) => p.id === voucher.purchaseId);
      if (!purchase) {
        unknownCosts++;
        continue;
      }
      voucherCost += purchase.amount - purchase.paid;
    } else {
      voucherCost += voucher.amount;
    }
  }
  const sales = purchases.reduce((sum, purchase) => sum + purchase.paid, 0);
  const withVoucher = purchases.filter((purchase) => purchase.voucherId);
  const withoutVoucher = purchases.filter((purchase) => !purchase.voucherId);
  const total = (list: typeof purchases) =>
    list.reduce((sum, p) => sum + p.paid, 0);
  const average = (list: typeof purchases) =>
    list.length ? total(list) / list.length : 0;
  return {
    purchases,
    redeemed,
    sales,
    voucherCost: Math.round(voucherCost * 100) / 100,
    unknownCosts,
    withVoucher,
    withoutVoucher,
    total,
    average,
  };
}
function monthBounds(year: number, month: number) {
  const start = new Date(Date.UTC(year, month, 1, 3));
  const end = new Date(Date.UTC(year, month + 1, 1, 3) - 1);
  return { from: start.toISOString(), to: end.toISOString() };
}
function localYearMonth(value: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date(value));
  return {
    year: Number(parts.find((part) => part.type === "year")!.value),
    month: Number(parts.find((part) => part.type === "month")!.value) - 1,
  };
}
function comparisonDifference(current: number, previous: number) {
  return {
    pesos: Math.round((current - previous) * 100) / 100,
    percent: previous
      ? Math.round(((current - previous) / previous) * 10000) / 100
      : "Sin base",
  };
}
export function reportRows(
  s: State,
  type: string,
  from: string,
  to: string,
  now: string,
  order = "amount",
) {
  ensure(
    Number.isFinite(Date.parse(from)) &&
      Number.isFinite(Date.parse(to)) &&
      Date.parse(from) <= Date.parse(to),
    "Revisá el período del reporte.",
  );
  from = new Date(from).toISOString();
  to = new Date(to).toISOString();
  const inPeriod = (at?: string) => !!at && at >= from && at <= to;
  const purchases = s.purchases.filter(
    (p) => p.status === "active" && p.createdAt >= from && p.createdAt <= to,
  );
  const customers = s.customers.filter(
    (c) => type === "best" || type === "voucherusers" || c.status === "active",
  );
  if (type === "investment") {
    const metrics = periodMetrics(s, from, to);
    const categories = [
      { label: "regalos", kinds: ["welcome", "birthday"] },
      { label: "por puntos", kinds: ["points"] },
      { label: "de campañas", kinds: ["campaign"] },
    ];
    const voucherBreakdown = categories.flatMap(({ label, kinds }) => {
      const vouchers = s.vouchers.filter((voucher) => kinds.includes(voucher.kind));
      return [
        { Concepto: `Vouchers ${label} emitidos`, Valor: vouchers.filter((v) => inPeriod(v.createdAt)).length },
        { Concepto: `Vouchers ${label} canjeados`, Valor: vouchers.filter((v) => v.status === "redeemed" && inPeriod(v.redeemedAt)).length },
        { Concepto: `Vouchers ${label} vencidos sin usar`, Valor: vouchers.filter((v) => v.status === "expired" && inPeriod(v.expires)).length },
      ];
    });
    const unspent = s.customers.reduce(
      (sum, customer) =>
        sum + balance(s, customer.id, now) + pendingPoints(s, customer.id),
      0,
    );
    const rates = s.config.catalog
      .filter((entry) => entry.enabled !== false && entry.points > 0)
      .map((entry) => entry.amount / entry.points);
    const rate =
      rates.length && rates.every((value) => Math.abs(value - rates[0]) < 1e-9)
        ? rates[0]
        : undefined;
    const lotById = new Map(s.lots.map((lot) => [lot.id, lot]));
    const expired = s.audit
      .filter((entry) => entry.action === "points.expired")
      .reduce((sum, entry) => {
        const detail = entry.detail as { lotId?: string; points?: number };
        const expiry = detail.lotId
          ? lotById.get(detail.lotId)?.expires
          : undefined;
        return inPeriod(expiry) && typeof detail.points === "number"
          ? sum + detail.points
          : sum;
      }, 0);
    return [
      { Concepto: "Vouchers canjeados", Valor: metrics.redeemed.length },
      ...voucherBreakdown,
      {
        Concepto: "Costo de vouchers canjeados",
        Valor: metrics.unknownCosts
          ? "Pendiente de compras vinculadas"
          : metrics.voucherCost,
      },
      {
        Concepto: "Vouchers porcentuales sin compra vinculada",
        Valor: metrics.unknownCosts,
      },
      { Concepto: "Compras pagadas en el Club", Valor: metrics.sales },
      {
        Concepto: "Vouchers sobre compras (%)",
        Valor:
          metrics.unknownCosts || !metrics.sales
            ? "No disponible"
            : Math.round((metrics.voucherCost / metrics.sales) * 10000) / 100,
      },
      { Concepto: "Compras con voucher", Valor: metrics.withVoucher.length },
      {
        Concepto: "Total pagado con voucher",
        Valor: metrics.total(metrics.withVoucher),
      },
      {
        Concepto: "Ticket promedio con voucher",
        Valor: metrics.average(metrics.withVoucher),
      },
      { Concepto: "Compras sin voucher", Valor: metrics.withoutVoucher.length },
      {
        Concepto: "Total pagado sin voucher",
        Valor: metrics.total(metrics.withoutVoucher),
      },
      {
        Concepto: "Ticket promedio sin voucher",
        Valor: metrics.average(metrics.withoutVoucher),
      },
      { Concepto: "Puntos en circulación actuales", Valor: unspent },
      {
        Concepto: "Equivalente actual en vouchers",
        Valor:
          rate === undefined
            ? "No disponible: catálogo sin equivalencia única"
            : unspent * rate,
      },
      { Concepto: "Puntos vencidos en el período registrados", Valor: expired },
    ];
  }
  if (type === "annual" || type === "comparison") {
    const { year, month } = localYearMonth(from);
    const periods =
      type === "annual"
        ? Array.from({ length: 12 }, (_, index) => ({ year, month: index }))
        : [
            { year, month },
            { year: month === 0 ? year - 1 : year, month: (month + 11) % 12 },
            { year: year - 1, month },
          ];
    const values = periods.map((period) => {
      const bounds = monthBounds(period.year, period.month);
      const metrics = periodMetrics(s, bounds.from, bounds.to);
      return { period, metrics };
    });
    if (type === "annual") {
      const rows = values.map(({ period, metrics }) => ({
        Mes: `${period.year}-${String(period.month + 1).padStart(2, "0")}`,
        "Compras pagadas": metrics.sales,
        "Vouchers canjeados": metrics.redeemed.length,
        "Costo de vouchers": metrics.unknownCosts
          ? "Pendiente"
          : metrics.voucherCost,
        "Vouchers sobre compras %":
          metrics.unknownCosts || !metrics.sales
            ? "No disponible"
            : Math.round((metrics.voucherCost / metrics.sales) * 10000) / 100,
      }));
      const sales = values.reduce((sum, value) => sum + value.metrics.sales, 0);
      const cost = values.reduce(
        (sum, value) => sum + value.metrics.voucherCost,
        0,
      );
      const incomplete = values.some((value) => value.metrics.unknownCosts > 0);
      rows.push({
        Mes: "Total",
        "Compras pagadas": sales,
        "Vouchers canjeados": values.reduce(
          (sum, value) => sum + value.metrics.redeemed.length,
          0,
        ),
        "Costo de vouchers": incomplete ? "Pendiente" : cost,
        "Vouchers sobre compras %":
          incomplete || !sales
            ? "No disponible"
            : Math.round((cost / sales) * 10000) / 100,
      });
      return rows;
    }
    const current = values[0].metrics;
    return values.map(({ period, metrics }, index) => {
      const salesDiff = comparisonDifference(current.sales, metrics.sales);
      const costDiff = comparisonDifference(
        current.voucherCost,
        metrics.voucherCost,
      );
      const comparable = !current.unknownCosts && !metrics.unknownCosts;
      return {
        Período:
          index === 0
            ? "Mes elegido"
            : index === 1
              ? "Mes anterior"
              : "Mismo mes del año anterior",
        Mes: `${period.year}-${String(period.month + 1).padStart(2, "0")}`,
        "Compras pagadas": metrics.sales,
        "Diferencia compras $": index === 0 ? "—" : salesDiff.pesos,
        "Diferencia compras %": index === 0 ? "—" : salesDiff.percent,
        "Vouchers canjeados": metrics.redeemed.length,
        "Costo de vouchers": metrics.unknownCosts
          ? "Pendiente"
          : metrics.voucherCost,
        "Diferencia vouchers $":
          index === 0 ? "—" : comparable ? costDiff.pesos : "No disponible",
        "Diferencia vouchers %":
          index === 0 ? "—" : comparable ? costDiff.percent : "No disponible",
      };
    });
  }
  if (type === "summary")
    return [
      {
        Concepto: "Ventas del período",
        Valor: purchases.reduce((n, p) => n + p.paid, 0),
      },
      { Concepto: "Compras", Valor: purchases.length },
      {
        Concepto: "Clientas que compraron",
        Valor: new Set(purchases.map((p) => p.customerId)).size,
      },
      {
        Concepto: "Puntos acreditados",
        Valor: purchases.reduce((n, p) => n + p.points, 0),
      },
    ];
  if (type === "vouchers") {
    return ["points", "welcome", "birthday", "campaign"].map((kind) => {
      const all = s.vouchers.filter((v) => v.kind === kind);
      const issued = all.filter((v) => inPeriod(v.createdAt));
      return {
        Tipo: kind,
        Emitidos: issued.length,
        "Usados en el período": all.filter(
          (v) => v.status === "redeemed" && inPeriod(v.redeemedAt),
        ).length,
        "Vencidos en el período": all.filter(
          (v) =>
            v.status === "expired" && inPeriod(v.requestExpires || v.expires),
        ).length,
        "Uso de emitidos %": issued.length
          ? Math.round(
              (100 * issued.filter((v) => v.status === "redeemed").length) /
                issued.length,
            )
          : 0,
        "Históricos sin fecha de emisión": all.filter((v) => !v.createdAt)
          .length,
      };
    });
  }
  if (type === "liability")
    return s.customers.map((c) => ({
      Nombre: c.name,
      Email: c.email,
      "Puntos disponibles": balance(s, c.id, now),
      "Puntos reservados": s.vouchers
        .filter((v) => v.customerId === c.id && v.status === "requested")
        .reduce((n, v) => n + v.cost, 0),
      "Regalos vigentes $": s.vouchers
        .filter(
          (v) =>
            v.customerId === c.id &&
            v.cost === 0 &&
            v.status === "available" &&
            v.expires > now,
        )
        .reduce((n, v) => n + v.amount, 0),
    }));
  if (type === "campaigns")
    return s.campaigns
      .filter((c) => c.from <= to && c.to >= from)
      .map((c) => ({
        Campaña: c.name,
        Desde: c.from,
        Hasta: c.to,
        Destinatarias: c.multiplier > 1 ? "No aplica" : c.recipients?.length || 0,
        "Compras con multiplicador registradas": purchases.filter(
          (p) => p.multiplierCampaigns?.some((campaign) => campaign.id === c.id),
        ).length,
        "Puntos extra registrados": purchases
          .filter((p) => p.multiplierCampaigns?.some((campaign) => campaign.id === c.id))
          .reduce((n, p) => n + p.points - (p.basePoints ?? p.points), 0),
        "Importe vendido con multiplicador registrado": purchases
          .filter((p) => p.multiplierCampaigns?.some((campaign) => campaign.id === c.id))
          .reduce((n, p) => n + p.paid, 0),
        "Compras en vigencia sin detalle de campaña": purchases.filter(
          (p) => !p.multiplierCampaigns && p.createdAt >= c.from && p.createdAt <= (c.finishedAt || c.to),
        ).length,
        "Beneficios emitidos": s.vouchers.filter((v) => v.campaignId === c.id)
          .length,
        "Beneficios usados": s.vouchers.filter(
          (v) => v.campaignId === c.id && v.status === "redeemed",
        ).length,
        Estado: c.finishedAt || c.to < now
            ? "Finalizada"
            : c.paused
              ? "Pausada"
            : c.from > now
              ? "Programada"
              : "Activa",
      }));
  if (type === "retention") {
    const buyers = new Set(purchases.map((p) => p.customerId));
    const repeat = [...buyers].filter((id) =>
      s.purchases.some(
        (p) =>
          p.customerId === id && p.status === "active" && p.createdAt < from,
      ),
    );
    const firstPurchases = new Map<string, typeof s.purchases>();
    for (const purchase of s.purchases) {
      if (purchase.status !== "active" || purchase.createdAt > now) continue;
      const list = firstPurchases.get(purchase.customerId) || [];
      list.push(purchase);
      firstPurchases.set(purchase.customerId, list);
    }
    const cohort = [...firstPurchases.values()]
      .map((list) => list.sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
      .filter((list) => inPeriod(list[0].createdAt));
    const returnedWithin60 = cohort.filter((list) =>
      list.length > 1 && list[1].createdAt <= days(list[0].createdAt, 60),
    ).length;
    const pending = cohort.filter((list) =>
      (list.length < 2 || list[1].createdAt > days(list[0].createdAt, 60)) &&
      days(list[0].createdAt, 60) > now,
    ).length;
    const completed = cohort.filter((list) => days(list[0].createdAt, 60) <= now);
    const completedReturns = completed.filter((list) =>
      list.length > 1 && list[1].createdAt <= days(list[0].createdAt, 60),
    ).length;
    return [
      {
        "Clientas compradoras": buyers.size,
        "Clientas con compras anteriores": repeat.length,
        "Recompra %": buyers.size
          ? Math.round((repeat.length / buyers.size) * 100)
          : 0,
        "Nuevas con primera compra en el período": cohort.length,
        "Nuevas que volvieron en 60 días": returnedWithin60,
        "Nuevas aún en seguimiento": pending,
        "Nuevas con 60 días cumplidos": completed.length,
        "Recompra en 60 días (cohorte completa) %": completed.length
          ? Math.round((completedReturns / completed.length) * 100)
          : "Sin datos",
      },
    ];
  }
  if (type === "funnel")
    return ["approval", "pending", "active", "blocked", "rejected"].map(
      (status) => ({
        Estado: status,
        Cantidad: s.customers.filter((c) => c.status === status).length,
      }),
    );
  if (type === "control")
    return s.audit
      .filter((e) => e.at >= from && e.at <= to)
      .map((e) => ({
        Fecha: e.at,
        Usuario: s.users.find((u) => u.id === e.actorId)?.name || e.actorId,
        Acción: e.action,
        Referencia: e.target,
      }));
  ensure(
    type !== "best" || ["amount", "purchases", "vouchers"].includes(order),
    "Orden del reporte inválido.",
  );
  const rows = customers
    .map((c) => {
      const ps = purchases.filter((p) => p.customerId === c.id);
      const last = s.purchases
        .filter((p) => p.customerId === c.id && p.status === "active")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return {
        Nombre: c.name,
        Email: c.email,
        Importe: ps.reduce((n, p) => n + p.paid, 0),
        Compras: ps.length,
        "Ticket promedio": ps.length
          ? Math.round(ps.reduce((n, p) => n + p.paid, 0) / ps.length)
          : 0,
        "Última compra": last?.createdAt || "",
        "Vouchers canjeados": s.vouchers.filter(
          (v) =>
            v.customerId === c.id &&
            v.status === "redeemed" &&
            inPeriod(v.redeemedAt),
        ).length,
        Puntos: balance(s, c.id, now),
        "Puntos por vencer": s.lots
          .filter(
            (l) =>
              l.customerId === c.id &&
              !l.expired &&
              l.expires > now &&
              l.expires <= days(now, type === "expiry60" ? 60 : 30),
          )
          .reduce((n, l) => n + l.remaining, 0),
        Cumpleaños: c.birthday,
        "Cuenta corriente": c.hasAccount ? "Sí" : "No",
        Saldo: c.hasAccount ? c.account.bands.reduce((a, b) => a + b, 0) : 0,
      };
    })
    .filter((r) => {
      if (type === "active") return r.Compras > 0;
      if (type === "best") return r.Compras > 0;
      if (type === "voucherusers") return r["Vouchers canjeados"] > 0;
      if (type === "inactive60" || type === "inactive90")
        return (
          !r["Última compra"] ||
          r["Última compra"] < days(now, type === "inactive60" ? -60 : -90)
        );
      if (type === "expiry" || type === "expiry60")
        return r["Puntos por vencer"] > 0;
      if (type === "birthday") return r.Cumpleaños.slice(3) === now.slice(5, 7);
      if (type === "account") return r["Cuenta corriente"] === "Sí";
      return true;
    })
    .sort((a, b) =>
      type === "voucherusers"
        ? b["Vouchers canjeados"] - a["Vouchers canjeados"] ||
          b.Importe - a.Importe
        : type === "best" && order === "purchases"
          ? b.Compras - a.Compras || b.Importe - a.Importe
          : type === "best" && order === "vouchers"
            ? b["Vouchers canjeados"] - a["Vouchers canjeados"] ||
              b.Importe - a.Importe
            : b.Importe - a.Importe,
    );
  return type === "best" || type === "voucherusers" ? rows.slice(0, 10) : rows;
}
