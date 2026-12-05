import React, { useState, useEffect, FormEvent } from "react";
import { api, View, cash, date, argentinaDateInput, labels } from "./api";
import { MessageEditor } from "./MessageEditor";
import {
  defaultPointOfSale,
  purchaseTotals,
} from "../../api/src/purchase-totals";
type Command = (action: string, input?: any) => Promise<boolean>;
export function Team() {
  const [users, setUsers] = useState<any[]>([]),
    [notice, setNotice] = useState(""),
    [open, setOpen] = useState(false),
    [login, setLogin] = useState(""),
    [changePassword, setChangePassword] = useState("");
  const load = () =>
    api("team")
      .then(setUsers)
      .catch((e) => setNotice(e.message));
  useEffect(() => {
    void load();
  }, []);
  async function save(b: any) {
    try {
      let r = await api("team", b);
      if (r.needsConfirmation) {
        if (!confirm(`${r.customerName} ya es clienta. ¿Vincular su cuenta existente al equipo? Mantendrá su contraseña.`)) return false;
        r = await api("team", { ...b, linkCustomer: true });
      }
      if (r.link) {
        await navigator.clipboard.writeText(r.link);
        setNotice("Enlace de acceso copiado.");
      } else setNotice(r.linked ? "Cuenta vinculada. La persona ingresa con su contraseña actual." : "Usuario guardado.");
      await load();
      return true;
    } catch (e) {
      setNotice((e as Error).message);
      return false;
    }
  }
  return (
    <section className="card">
      <h1>Usuarios del equipo</h1>
      {notice && <p className="note">{notice}</p>}
      <button
        onClick={() => {
          setNotice("");
          setLogin("");
          setOpen(true);
        }}
      >
        + Nuevo usuario
      </button>
      {open && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Nuevo usuario"
          >
            <header>
              <h2>Nuevo usuario</h2>
              <button type="button" onClick={() => setOpen(false)}>
                Cerrar
              </button>
            </header>
            {notice && (
              <p className="note" role="alert">
                {notice}
              </p>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const input = Object.fromEntries(new FormData(e.currentTarget));
                if (
                  await save({
                    ...input,
                    invite: login.trim().toLowerCase() !== "ventas",
                  })
                )
                  setOpen(false);
              }}
            >
              <div className="form-grid">
                <label className="field">
                  Nombre
                  <input name="name" required />
                </label>
                <label className="field">
                  Email o usuario
                  <input
                    name="email"
                    type="text"
                    required
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                  />
                </label>
                <label className="field">
                  Rol
                  <select name="role">
                    <option value="seller">Vendedora</option>
                    <option
                      value="admin"
                      disabled={login.trim().toLowerCase() === "ventas"}
                    >
                      Administradora
                    </option>
                  </select>
                </label>
              </div>
              {login.trim().toLowerCase() === "ventas" && (
                <label className="field">
                  Contraseña
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    maxLength={72}
                    required
                    autoComplete="new-password"
                  />
                </label>
              )}
              <button className="primary">Crear usuario</button>
            </form>
          </section>
        </div>
      )}
      {users.map((u) => (
        <div className="line-item" key={u.id}>
          <span>
            {u.name || u.login}
            <small>
              {u.login} · {u.disabled ? "Desactivado" : u.mustChange ? `Invitación ${u.lastInvite ? `enviada el ${date(u.lastInvite)}` : "pendiente"}` : "Activo"} · Último ingreso: {u.lastLogin ? new Date(u.lastLogin).toLocaleString("es-AR", { timeZone: "America/Argentina/Mendoza" }) : "—"}
            </small>
          </span>
          <select
            value={u.role}
            onChange={(e) => {
              if (confirm("¿Cambiar el rol de este usuario?"))
                void save({ id: u.id, role: e.target.value });
            }}
          >
            <option value="seller">Vendedora</option>
            <option value="admin" disabled={u.login === "ventas"}>
              Administradora
            </option>
          </select>
          <button
            onClick={() => {
              if (!u.disabled && u.linkedCustomer && !confirm("Se quitará el acceso al panel, pero conservará su portal de clienta. ¿Continuar?")) return;
              void save({ id: u.id, disabled: !u.disabled });
            }}
          >
            {u.disabled ? "Activar" : "Desactivar"}
          </button>
          {u.login === "ventas" ? (
            <button
              disabled={u.disabled}
              onClick={() => {
                setNotice("");
                setChangePassword(u.id);
              }}
            >
              Cambiar contraseña
            </button>
          ) : (
            <button
              disabled={u.disabled}
              onClick={() => void save({ id: u.id, copyOnly: true })}
            >
              Copiar enlace de acceso
            </button>
          )}
        </div>
      ))}
      {changePassword && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Cambiar contraseña"
          >
            <header>
              <h2>Cambiar contraseña</h2>
              <button type="button" onClick={() => setChangePassword("")}>
                Cerrar
              </button>
            </header>
            {notice && (
              <p className="note" role="alert">
                {notice}
              </p>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const password = new FormData(e.currentTarget).get("password");
                if (await save({ id: changePassword, password }))
                  setChangePassword("");
              }}
            >
              <label className="field">
                Nueva contraseña
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  maxLength={72}
                  required
                  autoComplete="new-password"
                />
              </label>
              <button className="primary">Guardar contraseña</button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
async function compress(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const result = canvas.toDataURL("image/jpeg", 0.75);
  if (result.length > 1500000)
    throw Error(
      "La foto es demasiado grande. Probá con una imagen de menor tamaño.",
    );
  return result;
}
export function TicketRequests({
  data,
  cmd,
  ticketId,
  reviewedOnly = false,
  formOnly = false,
  onSubmitted,
  voucherId,
}: {
  data: View;
  cmd: Command;
  ticketId?: string;
  reviewedOnly?: boolean;
  formOnly?: boolean;
  onSubmitted?: () => void;
  voucherId?: string;
}) {
  const [photo, setPhoto] = useState(""),
    [notice, setNotice] = useState(""),
    [viewPhoto, setViewPhoto] = useState(""),
    [authorizedTickets, setAuthorizedTickets] = useState<string[]>([]),
    [busy, setBusy] = useState(false);
  const staff = data.actor.role !== "customer";
  const accountRestricted =
    !staff &&
    ["Vencida", "Bloqueada"].includes(data.customers[0]?.accountStatus);
  const tickets = data.submissions
    .filter((t) =>
      ticketId
        ? t.id === ticketId
        : !staff ||
          (reviewedOnly
            ? !["pending", "more"].includes(t.status)
            : ["pending", "more"].includes(t.status)),
    )
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <section className="card">
      {!formOnly && (
        <h2>{staff ? "Compras por aprobar" : "Cargá tu ticket"}</h2>
      )}
      <p>
        {staff
          ? "Revisá la imagen y los datos antes de acreditar puntos."
          : "Hasta 30 días desde tu compra y 3 solicitudes pendientes. Los puntos se suman cuando el equipo aprueba."}
      </p>
      {notice && <p className="note">{notice}</p>}
      {!staff && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!photo) {
              setNotice("Adjuntá una foto del ticket.");
              return;
            }
            const f = e.currentTarget;
            if (
              await cmd("ticket.submit", {
                ...Object.fromEntries(new FormData(f)),
                photo,
                voucherId,
              })
            ) {
              setPhoto("");
              f.reset();
              setNotice("Ticket enviado para revisión.");
              onSubmitted?.();
            }
          }}
        >
          {accountRestricted && (
            <p className="note warn">
              Tu cuenta corriente está vencida o bloqueada. Contactate con el
              equipo para poder cargar compras.
            </p>
          )}
          {voucherId && (
            <p className="note">
              La compra se vinculará al voucher que ya usaste en el local.
            </p>
          )}
          <div className="form-grid">
            <label className="field">
              Punto de venta
              <select
                name="pdv"
                defaultValue={defaultPointOfSale(
                  data.config.pdv,
                  data.config.defaultPdv,
                )}
              >
                {data.config.pdv.map((p: string) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Número de ticket
              <input
                name="number"
                inputMode="numeric"
                required
                pattern="[0-9]{1,8}"
                onBlur={(e) =>
                  (e.target.value = e.target.value.padStart(8, "0"))
                }
              />
            </label>
            <label className="field">
              Importe
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </label>
            <label className="field">
              Fecha
              <input name="date" type="date" required />
            </label>
            <label className="field">
              Foto del ticket (obligatoria)
              <input
                type="file"
                accept="image/*"
                required
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  setPhoto("");
                  if (!f) return;
                  setBusy(true);
                  try {
                    setPhoto(await compress(f));
                    setNotice("Foto lista.");
                  } catch (e) {
                    setNotice((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          </div>
          <button
            className="primary"
            disabled={busy || !photo || accountRestricted}
          >
            Enviar ticket
          </button>
        </form>
      )}
      {!formOnly &&
        tickets.map((t) => (
          <article key={t.id} className="line-item">
            <div>
              <strong>
                {t.pdv}-{t.number} · {cash(t.amount)}
              </strong>
              <small>
                {staff
                  ? data.customers.find((c) => c.id === t.customerId)?.name
                  : ""}{" "}
                · {date(t.date)} · {labels[t.status] || t.status}
              </small>
              <p>{t.reason}</p>
            </div>
            {staff && (
              <>
                {t.voucherId &&
                  (() => {
                    const voucher = data.vouchers.find(
                      (v) => v.id === t.voucherId,
                    );
                    return voucher &&
                      purchaseTotals(t.amount, voucher).amount < voucher.min ? (
                      <div className="note warn">
                        La compra no alcanza el mínimo del voucher; requiere
                        aprobación de la administradora.
                      </div>
                    ) : null;
                  })()}
                {["Vencida", "Bloqueada"].includes(
                  data.customers.find((c) => c.id === t.customerId)
                    ?.accountStatus || "",
                ) &&
                  ["pending", "more"].includes(t.status) && (
                    <div className="note warn">
                      La cuenta corriente está vencida o bloqueada.
                      {data.actor.role === "admin" && (
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={authorizedTickets.includes(t.id)}
                            onChange={(e) =>
                              setAuthorizedTickets((ids) =>
                                e.target.checked
                                  ? [...ids, t.id]
                                  : ids.filter((id) => id !== t.id),
                              )
                            }
                          />
                          Ya regularizó su cuenta: autorizo aprobar la compra.
                        </label>
                      )}
                    </div>
                  )}
                <button
                  disabled={t.source === "staff"}
                  onClick={async () => {
                    try {
                      setViewPhoto(
                        (await api("ticket/photo?id=" + t.id)).photo,
                      );
                    } catch (e) {
                      setNotice((e as Error).message);
                    }
                  }}
                >
                  Ver foto
                </button>
                {["pending", "more"].includes(t.status) && (
                  <>
                    <button
                      disabled={
                        (!!t.voucherId &&
                          data.actor.role !== "admin" &&
                          data.vouchers.some(
                            (v) =>
                              v.id === t.voucherId &&
                              purchaseTotals(t.amount, v).amount < v.min,
                          )) ||
                        (["Vencida", "Bloqueada"].includes(
                          data.customers.find((c) => c.id === t.customerId)
                            ?.accountStatus || "",
                        ) &&
                          (data.actor.role !== "admin" ||
                            !authorizedTickets.includes(t.id)))
                      }
                      onClick={() =>
                        void cmd("ticket.resolve", {
                          id: t.id,
                          resolution: "approved",
                          authorizeAccount: authorizedTickets.includes(t.id),
                        })
                      }
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={() => {
                        const reason = prompt("Motivo del rechazo");
                        if (reason)
                          void cmd("ticket.resolve", {
                            id: t.id,
                            resolution: "rejected",
                            reason,
                          });
                      }}
                    >
                      Rechazar
                    </button>
                    <button
                      onClick={() => {
                        const reason = prompt("¿Qué información falta?");
                        if (reason)
                          void cmd("ticket.resolve", {
                            id: t.id,
                            resolution: "more",
                            reason,
                          });
                      }}
                    >
                      Pedir información
                    </button>
                  </>
                )}
              </>
            )}
          </article>
        ))}
      {viewPhoto && (
        <div className="overlay">
          <section className="modal">
            <button onClick={() => setViewPhoto("")}>Cerrar foto</button>
            <img
              alt="Ticket privado"
              src={viewPhoto}
              style={{ maxWidth: "100%" }}
            />
          </section>
        </div>
      )}
    </section>
  );
}

export function ReportCenter({ initialType = "summary" }: { initialType?: string }) {
  const localToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [type, setType] = useState(initialType),
    [period, setPeriod] = useState(initialType === "investment" ? "month" : "custom"),
    [order, setOrder] = useState("amount"),
    [from, setFrom] = useState(
      initialType === "investment"
        ? localToday.slice(0, 7) + "-01"
        : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    ),
    [to, setTo] = useState(initialType === "investment" ? localToday : new Date().toISOString().slice(0, 10)),
    [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const query = new URLSearchParams({
    type,
    from: from + "T00:00:00-03:00",
    to: to + "T23:59:59.999-03:00",
    order,
  }).toString();
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRows([]);
    api("reports?" + query)
      .then((r) => {
        if (active) setRows(r.rows);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);
  return (
    <section className="card report-print">
      <h1>Reportes</h1>
      <div className="row no-print">
        <select
          aria-label="Tipo de reporte"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {Object.entries({
            summary: "Resumen",
            investment: "Inversión en vouchers",
            comparison: "Comparativa mensual",
            annual: "Vista anual",
            best: "Mejores clientas",
            voucherusers: "Clientas que más usan vouchers",
            active: "Clientas que compraron",
            inactive60: "Reactivar · 60 días",
            inactive90: "Reactivar · 90 días",
            expiry: "Puntos por vencer · 30 días",
            expiry60: "Puntos por vencer · 60 días",
            birthday: "Cumpleaños del mes",
            vouchers: "Vouchers",
            funnel: "Embudo de activación",
            account: "Cuenta corriente",
            control: "Control interno",
            liability: "Puntos y regalos pendientes",
            campaigns: "Resultados de campañas",
            retention: "Recompra",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Período"
          value={period}
          onChange={(e) => {
            const selected = e.target.value;
            setPeriod(selected);
            if (selected === "custom") return;
            const parts = new Intl.DateTimeFormat("en-US", {
              timeZone: "America/Argentina/Mendoza",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).formatToParts(new Date());
            const get = (name: Intl.DateTimeFormatPartTypes) =>
              Number(parts.find((part) => part.type === name)?.value);
            const year = get("year"),
              month = get("month"),
              day = get("day");
            const dateString = (y: number, m: number, d: number) =>
              `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            setTo(dateString(year, month, day));
            if (selected === "90")
              setFrom(
                new Date(Date.UTC(year, month - 1, day - 90))
                  .toISOString()
                  .slice(0, 10),
              );
            if (selected === "month") setFrom(dateString(year, month, 1));
            if (selected === "quarter")
              setFrom(dateString(year, Math.floor((month - 1) / 3) * 3 + 1, 1));
            if (selected === "year") setFrom(dateString(year, 1, 1));
            if (selected === "all") setFrom("0001-01-01");
            if (selected === "last") {
              const start = new Date(Date.UTC(year, month - 2, 1));
              const end = new Date(Date.UTC(year, month - 1, 0));
              setFrom(start.toISOString().slice(0, 10));
              setTo(end.toISOString().slice(0, 10));
            }
          }}
        >
          <option value="custom">Personalizado</option>
          <option value="month">Este mes</option>
          <option value="last">Mes pasado</option>
          <option value="90">Últimos 90 días</option>
          <option value="quarter">Este trimestre</option>
          <option value="year">Este año</option>
          <option value="all">Desde el comienzo</option>
        </select>
        {type === "best" && (
          <select
            aria-label="Ordenar mejores clientas"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option value="amount">Importe comprado</option>
            <option value="purchases">Cantidad de compras</option>
            <option value="vouchers">Vouchers canjeados</option>
          </select>
        )}
        <input
          aria-label="Desde"
          type="date"
          value={from}
          onChange={(e) => {
            setPeriod("custom");
            setFrom(e.target.value);
          }}
        />
        <input
          aria-label="Hasta"
          type="date"
          value={to}
          onChange={(e) => {
            setPeriod("custom");
            setTo(e.target.value);
          }}
        />
        <a className="button" href={"/api/reports/excel?" + query}>
          Exportar Excel
        </a>
        <button onClick={() => window.print()}>
          Imprimir / guardar PDF A4
        </button>
      </div>
      <p>
        {from} — {to}. {rows.length} resultados.{" "}
        {type.startsWith("inactive")
          ? "Revisá estas clientas para una campaña de reactivación."
          : type.startsWith("expiry")
            ? "Recordá a estas clientas que aprovechen sus puntos antes del vencimiento."
            : "Compará los resultados con el período anterior antes de planificar nuevas promociones."}
      </p>
      <p className="muted">
        Solo se incluyen compras cargadas en el Club, no las ventas totales del
        local.
        {(type === "annual" || type === "comparison") &&
          " Se usa el año y mes de la fecha desde."}
        {type === "retention" &&
          " La cohorte incluye primeras compras registradas en el período; se cuenta si hubo otra compra dentro de los 60 días siguientes. El porcentaje usa solo las clientas cuyo plazo de 60 días ya terminó. Sin historial anterior no puede saberse si la primera compra registrada fue realmente la primera."}
      </p>
      {error && <p role="alert">{error}</p>}
      {loading && <p>Cargando reporte…</p>}
      {!loading && !error && rows.length === 0 && (
        <p>Todavía no hay datos para este período.</p>
      )}
      {!loading && !error && type === "annual" && rows.length > 0 && (
        <figure>
          <figcaption>Costo de vouchers por mes</figcaption>
          {rows
            .filter((row) => row.Mes !== "Total")
            .map((row) => {
              const value = row["Costo de vouchers"];
              const max = Math.max(
                0,
                ...rows.map((entry) =>
                  typeof entry["Costo de vouchers"] === "number" &&
                  entry.Mes !== "Total"
                    ? entry["Costo de vouchers"]
                    : 0,
                ),
              );
              return (
                <div className="line-item" key={row.Mes}>
                  <span>{row.Mes}</span>
                  {typeof value === "number" ? (
                    <span
                      style={{
                        display: "inline-block",
                        background: "#ad766c",
                        height: 10,
                        width: max ? `${(value / max) * 50}%` : 0,
                      }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <strong>
                    {typeof value === "number" ? cash(value) : value}
                  </strong>
                </div>
              );
            })}
        </figure>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {Object.keys(rows[0] || {}).map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {Object.entries(r).map(([k, v]: any, j) => (
                  <td key={j}>
                    {typeof v === "number"
                      ? /Importe|Saldo|promedio|\$|Compras pagadas|Costo de vouchers/.test(
                          k,
                        ) ||
                        (k === "Valor" &&
                          /Ventas del período|Costo de vouchers|Compras pagadas|Total pagado|Ticket promedio|Equivalente actual/.test(
                            r.Concepto,
                          ))
                        ? cash(v)
                        : v.toLocaleString("es-AR")
                      : /^\d{4}-\d{2}-\d{2}T/.test(String(v))
                        ? date(v)
                        : String(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function CampaignCenter({ data, cmd }: { data: View; cmd: Command }) {
  const empty = {
    name: "",
    body: "",
    type: "multiplier",
    multiplier: 2,
    segment: "all",
    from: "",
    to: "",
    sendAt: "",
    sendInitial: true,
    reminderDays: "",
    reminderTime: "09:00",
    amount: 5000,
    min: 50000,
    bonus: 100,
    percent: 0,
  };
  const [draft, setDraft] = useState<any>(() => {
      try {
        return (
          JSON.parse(localStorage.getItem("morowa-campaign-draft") || "null") ||
          empty
        );
      } catch {
        return empty;
      }
    }),
    [open, setOpen] = useState(false),
    [testNotice, setTestNotice] = useState("");
  useEffect(() => {
    localStorage.setItem("morowa-campaign-draft", JSON.stringify(draft));
  }, [draft]);
  const admin = data.actor.role === "admin",
    set = (key: string, value: any) =>
      setDraft((d: any) => ({ ...d, [key]: value }));
  const status = (c: any) =>
    c.finishedAt || c.to < data.now
      ? "Finalizada"
      : c.paused
        ? "Pausada"
        : c.from > data.now
          ? "Programada"
          : "Activa";
  const dateOnly = argentinaDateInput;
  const renderCampaign = (c: View["campaigns"][number]) => {
    const final = status(c) === "Finalizada";
    const multiplier = c.multiplier > 1;
    const recorded = data.purchases.filter(
      (p) => p.status === "active" && p.multiplierCampaigns?.some((item) => item.id === c.id),
    );
    const hasOlderPurchases = data.purchases.some(
      (p) => p.status === "active" && p.createdAt >= c.from && p.createdAt <= (c.finishedAt || c.to) && !p.multiplierCampaigns,
    );
    const bought = new Set(
      data.purchases.filter(
        (p) => p.status === "active" && p.createdAt >= c.from && p.createdAt <= (c.finishedAt || c.to) && c.recipients?.includes(p.customerId),
      ).map((p) => p.customerId),
    ).size;
    return (
      <section className="card" key={c.id}>
        <h2>
          {c.name} <span className="pill">{multiplier ? `Puntos x${c.multiplier}` : c.type === "voucher" ? "Voucher de regalo" : c.type === "bonus" ? "Bono de puntos" : "Solo aviso"}</span>{" "}
          <span className={"pill " + (status(c) === "Activa" ? "good" : "warn")}>{status(c)}</span>
        </h2>
        <p style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{c.body}</p>
        <details><summary>Ver mensaje completo</summary><p>{c.body}</p></details>
        <p>
          {date(c.from)} — {date(c.finishedAt || c.to)}
          {!final && <> · {c.from > data.now ? "Empieza" : "Termina"} en {Math.max(0, Math.ceil((Date.parse(c.from > data.now ? c.from : c.to) - Date.parse(data.now)) / 86400000))} días</>}
        </p>
        {multiplier ? (
          <>
            <p>{recorded.length} compras registradas con multiplicador · {recorded.reduce((n, p) => n + p.points - (p.basePoints ?? p.points), 0)} puntos extra · {cash(recorded.reduce((n, p) => n + p.paid, 0))} vendidos.</p>
            {hasOlderPurchases && <p className="muted">Hay compras sin detalle de campaña; no se pueden atribuir con certeza.</p>}
            {!!c.recipients?.length && <p>{c.recipients.length} destinatarias del aviso.</p>}
          </>
        ) : <p>{c.recipients?.length || 0} recibieron el aviso en el portal · {bought} compraron durante el período.</p>}
        {admin && (
          <div className="row">
            {!final && <button onClick={() => {
              setDraft({ ...c, from: dateOnly(c.from), to: dateOnly(c.to), sendAt: dateOnly(c.sendAt || c.from) });
              setOpen(true);
            }}>Editar</button>}
            {!final && <button onClick={() => void cmd("campaign.save", { ...c, paused: !c.paused })}>{c.paused ? "Reanudar" : "Pausar"}</button>}
            <details>
              <summary>Más</summary>
              <button onClick={() => {
                setDraft({ ...c, id: undefined, finishedAt: undefined, paused: false, name: c.name + " (copia)", from: dateOnly(c.from), to: dateOnly(c.to), sendAt: dateOnly(c.sendAt || c.from) });
                setOpen(true);
              }}>Duplicar</button>
              {!final && <button onClick={() => {
                if (confirm("Al finalizar, la campaña deja de aplicarse. No se puede volver a activar; se puede duplicar.")) void cmd("campaign.finish", { id: c.id });
              }}>Finalizar</button>}
            </details>
          </div>
        )}
      </section>
    );
  };
  const campaigns = data.campaigns.slice().sort(
    (a, b) => ["Activa", "Programada", "Pausada", "Finalizada"].indexOf(status(a)) -
      ["Activa", "Programada", "Pausada", "Finalizada"].indexOf(status(b)),
  );
  const finished = campaigns.filter((campaign) => status(campaign) === "Finalizada");
  return (
    <>
      {admin && (
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button onClick={() => {
              if ((draft.name || draft.body) && !confirm("Crear una campaña nueva reemplazará el borrador guardado. ¿Continuar?")) return;
              setDraft(empty);
              setOpen(true);
            }}>Nueva campaña</button>
            {(draft.name || draft.body) && <button onClick={() => setOpen(true)}>Continuar borrador</button>}
          </div>
      )}
      {campaigns.filter((campaign) => status(campaign) !== "Finalizada").map(renderCampaign)}
      {!!finished.length && <details><summary>Finalizadas ({finished.length})</summary>{finished.map(renderCampaign)}</details>}
      {open && admin && (
        <div className="overlay">
          <section className="modal">
            <button
              onClick={() => {
                if (
                  confirm(
                    "¿Cerrar? El borrador queda guardado para seguir editando.",
                  )
                )
                  setOpen(false);
              }}
            >
              Cerrar
            </button>
            <h2>Campaña</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await cmd("campaign.save", {
                    ...draft,
                    from: draft.from + "T00:00:00-03:00",
                    to: draft.to + "T23:59:59-03:00",
                    sendAt: draft.sendInitial === false ? undefined : draft.sendAt + "T00:00:00-03:00",
                  })
                ) {
                  setOpen(false);
                  setDraft(empty);
                }
              }}
            >
              <label className="field">
                Nombre
                <input
                  required
                  value={draft.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </label>
              <label className="field">
                Tipo
                <select
                  value={draft.type}
                  onChange={(e) => set("type", e.target.value)}
                >
                  <option value="multiplier">Puntos multiplicados</option>
                  <option value="notice">Solo aviso</option>
                  <option value="voucher">Voucher de regalo</option>
                  <option value="bonus">Bono de puntos</option>
                </select>
              </label>
              {draft.type === "multiplier" && (
                <select
                  value={draft.multiplier}
                  onChange={(e) => set("multiplier", Number(e.target.value))}
                >
                  <option value={2}>x2</option>
                  <option value={3}>x3</option>
                </select>
              )}
              {draft.type === "voucher" && (
                <div className="form-grid">
                  {[
                    ["amount", "Monto ($)"],
                    ["percent", "Porcentaje (0 para monto fijo)"],
                    ["min", "Compra mínima ($)"],
                  ].map(([k, l]) => (
                    <label className="field" key={k}>
                      {l}
                      <input
                        type="number"
                        min="0"
                        value={draft[k]}
                        onChange={(e) => set(k, Number(e.target.value))}
                      />
                    </label>
                  ))}
                </div>
              )}
              {draft.type === "bonus" && (
                <label className="field">
                  Puntos
                  <input
                    type="number"
                    min="1"
                    value={draft.bonus}
                    onChange={(e) => set("bonus", Number(e.target.value))}
                  />
                </label>
              )}
              <label className="field">
                Destinatarias
                <select
                  value={draft.segment}
                  onChange={(e) => set("segment", e.target.value)}
                >
                  {Object.entries({
                    all: "Todas las activas",
                    inactive: "Sin compras hace 90 días",
                    birthday: "Cumpleaños del mes",
                    expiry: "Puntos por vencer",
                    best: "Mejores clientas",
                  }).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <div className="form-grid">
                {[
                  ["from", "Desde"],
                  ["to", "Hasta"],
                ].map(([k, l]) => (
                  <label key={k} className="field">
                    {l}
                    <input
                      type="date"
                      required
                      value={draft[k]}
                      onChange={(e) => set(k, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" checked={draft.sendInitial !== false} onChange={(e) => set("sendInitial", e.target.checked)} />
                Enviar aviso inicial
              </label>
              {draft.sendInitial !== false && (
                <label className="field">
                  Fecha del aviso inicial
                  <input type="date" required value={draft.sendAt} onChange={(e) => set("sendAt", e.target.value)} />
                </label>
              )}
              <label className="field">
                Recordatorio antes del final (días; opcional)
                <input type="number" min="1" max="365" value={draft.reminderDays ?? ""} onChange={(e) => set("reminderDays", e.target.value)} />
              </label>
              {draft.reminderDays !== "" && draft.reminderDays !== undefined && (
                <label className="field">
                  Hora del recordatorio (Argentina)
                  <input type="time" required value={draft.reminderTime || "09:00"} onChange={(e) => set("reminderTime", e.target.value)} />
                </label>
              )}
              <MessageEditor title={draft.name} body={draft.body} required onBodyChange={(value) => set("body", value)}
                examples={{ desde: draft.from || "01/12/2026", hasta: draft.to || "31/12/2026" }}
                variables={[{ key: "nombre", label: "Nombre" }, { key: "desde", label: "Desde" }, { key: "hasta", label: "Hasta" }]} />
              <p>Máximo 4 promociones por clienta al mes.</p>
              {admin && <button type="button" onClick={async () => {
                try {
                  const result = await api<{ message: string }>("templates/test", {
                    key: "campaign", draft: { title: draft.name, body: draft.body.replaceAll("{desde}", draft.from).replaceAll("{hasta}", draft.to) },
                  });
                  setTestNotice(result.message);
                } catch (e) {
                  setTestNotice((e as Error).message);
                }
              }}>Enviarme una prueba</button>}
              {testNotice && <p className="note" role="status">{testNotice}</p>}
              <button className="primary">Guardar campaña</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function MessageComposer({
  cmd,
  onSent,
  customers,
}: {
  cmd: Command;
  onSent: () => void;
  customers: View["customers"];
}) {
  const [d, setD] = useState<any>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("morowa-message-draft") || "null") || {
          title: "",
          body: "",
          segment: "all",
          sendAt: "",
        }
      );
    } catch {
      return { title: "", body: "", segment: "all", sendAt: "" };
    }
  });
  useEffect(() => {
    localStorage.setItem("morowa-message-draft", JSON.stringify(d));
  }, [d]);
  const [audience, setAudience] = useState<{
    count: number;
    noConsent: number;
    atLimit: number;
  } | null>(null);
  const [audienceError, setAudienceError] = useState("");
  const audienceInput = () =>
    d.segment.startsWith("customer:")
      ? { segment: "all", customerId: d.segment.slice("customer:".length) }
      : { segment: d.segment };
  useEffect(() => {
    let active = true;
    setAudience(null);
    setAudienceError("");
    api<{ count: number; noConsent: number; atLimit: number }>(
      "message/audience",
      audienceInput(),
    )
      .then((result) => {
        if (active) setAudience(result);
      })
      .catch((error: Error) => {
        if (active) setAudienceError(error.message);
      });
    return () => {
      active = false;
    };
  }, [d.segment]);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        let current: { count: number; noConsent: number; atLimit: number };
        try {
          current = await api("message/audience", audienceInput());
          setAudience(current);
          setAudienceError("");
        } catch (error) {
          setAudienceError((error as Error).message);
          return;
        }
        if (!current.count && !d.sendAt) return;
        if (
          !confirm(
            d.sendAt
              ? `Hoy ${current.count} clientas cumplen las condiciones. La lista se volverá a calcular al enviar. ¿Programar el mensaje?`
              : `Vas a enviar este mensaje a ${current.count} clientas. ¿Confirmar?`,
          )
        )
          return;
        if (
          await cmd("message.schedule", {
            ...d,
            ...audienceInput(),
            sendAt: d.sendAt ? d.sendAt + "T09:00:00-03:00" : undefined,
          })
        ) {
          localStorage.removeItem("morowa-message-draft");
          onSent();
        }
      }}
    >
      <label className="field">
        Título
        <input
          required
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
        />
      </label>
      <label className="field">
        Destinatarias
        <select
          value={d.segment}
          onChange={(e) => setD({ ...d, segment: e.target.value })}
        >
          {Object.entries({
            all: "Todas las activas",
            inactive: "Sin compras hace 90 días",
            birthday: "Cumpleaños del mes",
            expiry: "Puntos por vencer",
            best: "Mejores clientas",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
          <optgroup label="Una clienta">
            {customers
              .filter((c) => c.status === "active")
              .map((customer) => (
                <option key={customer.id} value={`customer:${customer.id}`}>
                  {customer.name}
                </option>
              ))}
          </optgroup>
        </select>
      </label>
      {audience && (
        <p>
          Hoy recibirían el mensaje {audience.count} clientas.{" "}
          {audience.noConsent} no aceptaron promociones y {audience.atLimit} ya
          recibieron 4 este mes.
        </p>
      )}
      {audienceError && (
        <p className="note warn" role="alert">
          {audienceError}
        </p>
      )}
      <MessageEditor title={d.title} body={d.body} required onBodyChange={(value) => setD({ ...d, body: value })}
        variables={[{ key: "nombre", label: "Nombre" }]} />
      <label className="field">
        Programar (opcional, 09:00 de Argentina)
        <input
          type="date"
          value={d.sendAt}
          onChange={(e) => setD({ ...d, sendAt: e.target.value })}
        />
      </label>
      <button
        className="primary"
        disabled={!audience || (!audience.count && !d.sendAt)}
      >
        {d.sendAt ? "Programar envío" : "Enviar ahora"}
      </button>
    </form>
  );
}
