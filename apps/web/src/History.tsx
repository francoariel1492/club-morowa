import { useEffect, useState } from "react";
import { api, cash, View } from "./api";
import type { HistoryRow } from "../../api/src/history";

type Result = {
  rows: HistoryRow[];
  total: number;
  actors: { id: string; name: string }[];
};
const types = [
  ["compra", "Compras"],
  ["anulacion", "Anulaciones"],
  ["voucher", "Vouchers"],
  ["puntos", "Puntos"],
  ["registro", "Registros"],
  ["cuenta", "Cuenta corriente"],
  ["mensaje", "Mensajes"],
  ["datos", "Datos de clientas"],
];
const statuses = [
  "Registrada",
  "Registrado",
  "Pendiente",
  "Aprobada",
  "Aprobado",
  "Rechazada",
  "Rechazado",
  "Anulado",
  "Cancelada",
  "Vencido",
  "Vencida",
  "Emitido",
  "Solicitado",
  "Canjeado",
  "Actualizado",
  "Actualizada",
  "Actualizados",
  "Histórica",
  "Falta información",
];

export function History({
  data,
  customerId,
}: {
  data: View;
  customerId?: string;
}) {
  const [search, setSearch] = useState("");
  const [customer, setCustomer] = useState(customerId || "");
  const [type, setType] = useState("");
  const [actor, setActor] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({
    customerId: customer,
    search,
    type,
    actorId: actor,
    status,
    from,
    to,
  }))
    if (value) params.set(key, value);
  const query = params.toString();
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api<Result>(`history?${query}${query ? "&" : ""}page=${page}`)
      .then(
        (value) => {
          if (active) setResult(value);
        },
        (reason: unknown) => {
          if (active) {
            setResult(null);
            setError(
              reason instanceof Error
                ? reason.message
                : "No se pudo cargar el historial.",
            );
          }
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, page, retry]);
  const change = (fn: (value: string) => void, value: string) => {
    fn(value);
    setPage(1);
  };
  return (
    <section className="card">
      <div className="row between">
        <h2>Historial de movimientos</h2>
        <a className="button" href={`/api/history/excel?${query}`}>
          Exportar Excel
        </a>
      </div>
      <div className="form-grid">
        <label className="field">
          Buscar
          <input
            value={search}
            onChange={(e) => change(setSearch, e.target.value)}
            placeholder="Clienta, movimiento o responsable"
          />
        </label>
        {!customerId && (
          <label className="field">
            Clienta
            <select
              value={customer}
              onChange={(e) => change(setCustomer, e.target.value)}
            >
              <option value="">Todas</option>
              {data.customers.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          Tipo
          <select
            value={type}
            onChange={(e) => change(setType, e.target.value)}
          >
            <option value="">Todos</option>
            {types.map(([key, title]) => (
              <option value={key} key={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Quién
          <select
            value={actor}
            onChange={(e) => change(setActor, e.target.value)}
          >
            <option value="">Todas las personas</option>
            {result?.actors.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Estado
          <select
            value={status}
            onChange={(e) => change(setStatus, e.target.value)}
          >
            <option value="">Todos</option>
            {statuses.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Desde
          <input
            type="date"
            value={from}
            onChange={(e) => change(setFrom, e.target.value)}
          />
        </label>
        <label className="field">
          Hasta
          <input
            type="date"
            value={to}
            onChange={(e) => change(setTo, e.target.value)}
          />
        </label>
      </div>
      <p className="muted">
        Los movimientos anteriores sin auditoría muestran solo los datos
        disponibles.
      </p>
      {error && (
        <p className="note warn">
          {error}{" "}
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Reintentar
          </button>
        </p>
      )}
      {loading && <p>Cargando historial…</p>}
      {result && !loading && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Movimiento</th>
                  {!customerId && <th>Clienta</th>}
                  <th>Quién</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      {new Date(row.at).toLocaleString("es-AR", {
                        timeZone: "America/Argentina/Mendoza",
                      })}
                    </td>
                    <td>{row.label}</td>
                    {!customerId && <td>{row.customer}</td>}
                    <td>{row.actor}</td>
                    <td>{row.status}</td>
                    <td>
                      {row.detail}
                      {row.amount !== undefined && <> · {cash(row.amount)}</>}
                      {row.points !== undefined && <> · {row.points} puntos</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!result.total && <p>No hay movimientos para estos filtros.</p>}
          <div className="row">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Anterior
            </button>
            <span>
              Página {page} · {result.total} movimientos
            </span>
            <button
              type="button"
              disabled={page * 50 >= result.total}
              onClick={() => setPage((value) => value + 1)}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </section>
  );
}
