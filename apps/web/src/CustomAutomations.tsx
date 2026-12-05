import { useState } from "react";
import { api, date, View } from "./api";
import type { Automation, AutomationDraft } from "../../api/src/automations";

type Draft = AutomationDraft & { id?: string; enabled: boolean };
type Command = (action: string, input?: unknown) => Promise<boolean>;

const blank = (): Draft => ({
  name: "",
  title: "",
  body: "",
  trigger: "first_purchase",
  value: 30,
  audience: "all",
  channel: "both",
  frequencyDays: 30,
  enabled: false,
});
const triggers: Record<AutomationDraft["trigger"], string> = {
  first_purchase: "Días después de la primera compra",
  inactive: "Días sin comprar",
  anniversary: "Días antes o después del aniversario de ingreso",
  points: "Al alcanzar puntos disponibles",
  voucher: "Al canjear un voucher",
  account: "Al pasar la cuenta a Vencida o Bloqueada",
  purchase: "Días después de una compra",
};
const sample = (value: string) =>
  value
    .replaceAll("{nombre}", "Ana")
    .replaceAll("{puntos}", "200")
    .replaceAll("{vence}", "31/12/2026");

export function CustomAutomations({
  data,
  cmd,
  onEditing,
}: {
  data: View;
  cmd: Command;
  onEditing: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [testId, setTestId] = useState("");
  const change = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => current && { ...current, [key]: value });
  const edit = (rule: Automation) => {
    setNotice("");
    setDraft({ ...rule });
    onEditing(true);
  };
  if (!draft)
    return (
      <div>
        <div className="row">
          <h3>Mensajes personalizados</h3>
          <button
            type="button"
            onClick={() => {
              setNotice("");
              setDraft(blank());
              onEditing(true);
            }}
          >
            + Nuevo mensaje automático
          </button>
        </div>
        <p>
          Son promocionales: requieren consentimiento y cuentan dentro del
          límite mensual.
        </p>
        {data.automations.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Cuándo</th>
                  <th>Canal</th>
                  <th>Estado</th>
                  <th>Último envío</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.automations.map((rule) => {
                  const events = [
                    ...data.messages
                      .filter(
                        (entry) => entry.templateKey === `custom:${rule.id}`,
                      )
                      .map((entry) => entry.createdAt),
                    ...data.outbox
                      .filter(
                        (entry) =>
                          entry.templateKey === `custom:${rule.id}` &&
                          !entry.messageId,
                      )
                      .map((entry) => entry.createdAt),
                  ];
                  return (
                    <tr key={rule.id}>
                      <td>
                        <button type="button" onClick={() => edit(rule)}>
                          {rule.name}
                        </button>
                      </td>
                      <td>{triggers[rule.trigger]}</td>
                      <td>
                        {rule.channel === "both"
                          ? "Portal y email"
                          : rule.channel === "email"
                            ? "Email"
                            : "Portal"}
                      </td>
                      <td>{rule.enabled ? "Activo" : "Apagado"}</td>
                      <td>{date(events.sort().at(-1))}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => {
                            setNotice("");
                            setDraft({
                              ...rule,
                              id: undefined,
                              name: rule.name + " (copia)",
                              enabled: false,
                            });
                            onEditing(true);
                          }}
                        >
                          Duplicar
                        </button>{" "}
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm(
                                "¿Borrar este automático? Los envíos permanecen en el historial.",
                              )
                            )
                              void cmd("automation.delete", { id: rule.id });
                          }}
                        >
                          Borrar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Todavía no hay mensajes personalizados.</p>
        )}
        {notice && <p className="note">{notice}</p>}
      </div>
    );
  return (
    <section className="card">
      <button
        type="button"
        onClick={() => {
          if (
            confirm("¿Salir del editor? Los cambios no guardados se perderán.")
          ) {
            setDraft(null);
            setNotice("");
            onEditing(false);
          }
        }}
      >
        ← Volver a mensajes personalizados
      </button>
      <h3>
        {draft.id
          ? "Editar mensaje personalizado"
          : "Nuevo mensaje personalizado"}
      </h3>
      <div className="stack">
        <label className="field">
          Nombre interno
          <input
            value={draft.name}
            onChange={(e) => change("name", e.target.value)}
            maxLength={120}
          />
        </label>
        <label className="field">
          Cuándo
          <select
            value={draft.trigger}
            onChange={(e) => {
              const trigger = e.target.value as AutomationDraft["trigger"];
              setDraft({
                ...draft,
                trigger,
                value:
                  trigger === "points"
                    ? 200
                    : trigger === "anniversary"
                      ? 0
                      : 30,
                channel:
                  trigger === "account" && draft.channel === "portal"
                    ? "both"
                    : draft.channel,
              });
            }}
          >
            {Object.entries(triggers).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {!["voucher", "account"].includes(draft.trigger) && (
          <label className="field">
            {draft.trigger === "points"
              ? "Puntos"
              : draft.trigger === "anniversary"
                ? "Días (negativo: antes; positivo: después)"
                : "Días"}
            <input
              type="number"
              value={draft.value}
              onChange={(e) => change("value", Number(e.target.value))}
            />
          </label>
        )}
        <label className="field">
          Destinatarias
          <select
            value={draft.audience}
            onChange={(e) =>
              change("audience", e.target.value as Draft["audience"])
            }
          >
            <option value="all">Todas</option>
            <option value="with_account">Con cuenta corriente</option>
            <option value="without_account">Sin cuenta corriente</option>
          </select>
        </label>
        <label className="field">
          Horario de envío (Argentina, opcional)
          <input
            type="time"
            value={draft.sendTime || ""}
            onChange={(e) => change("sendTime", e.target.value || undefined)}
          />
        </label>
        <label className="field">
          Por dónde
          <select
            value={draft.channel}
            onChange={(e) =>
              change("channel", e.target.value as Draft["channel"])
            }
          >
            <option value="both">Portal y email</option>
            <option value="email">Email</option>
            {draft.trigger !== "account" && (
              <option value="portal">Portal</option>
            )}
          </select>
        </label>
        <label className="field">
          No repetir a la misma clienta antes de (días)
          <input
            type="number"
            min="1"
            max="3650"
            value={draft.frequencyDays}
            onChange={(e) => change("frequencyDays", Number(e.target.value))}
          />
        </label>
        <label className="field">
          Título
          <input
            value={draft.title}
            maxLength={200}
            onChange={(e) => change("title", e.target.value)}
          />
        </label>
        <label className="field">
          Texto
          <textarea
            rows={4}
            value={draft.body}
            onChange={(e) => change("body", e.target.value)}
          />
        </label>
        <div className="row">
          {["nombre", "puntos", "vence"].map((variable) => (
            <button
              type="button"
              key={variable}
              onClick={() => change("body", draft.body + ` {${variable}}`)}
            >
              {variable}
            </button>
          ))}
        </div>
        <details>
          <summary>Vista previa con datos de ejemplo</summary>
          <strong>{sample(draft.title)}</strong>
          <p>{sample(draft.body)}</p>
          <p>
            Si no querés recibir más mensajes del Club, desactivalos en Mi
            perfil &gt; Mensajes o respondé BAJA.
          </p>
        </details>
        <label>
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => change("enabled", e.target.checked)}
          />{" "}
          Activo
        </label>
        <p>
          Para activar o modificar un mensaje activo, enviá una prueba de esta
          versión y esperá que figure como enviada.
        </p>
        {notice && <p className="note">{notice}</p>}
        <div className="row">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await api<{ id: string; message: string }>(
                  "automations/test",
                  draft,
                );
                setTestId(result.id);
                setNotice(result.message);
              } catch (error) {
                setNotice(
                  error instanceof Error
                    ? error.message
                    : "No se pudo enviar la prueba.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Enviarme una prueba
          </button>
          {data.demo && testId && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api("test/email-event", { id: testId, status: "sent" });
                  setNotice(
                    "Envío de prueba simulado. No se envió un email real.",
                  );
                  setTestId("");
                } catch (error) {
                  setNotice(
                    error instanceof Error
                      ? error.message
                      : "No se pudo simular el envío.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Simular envío de prueba
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                if (await cmd("automation.save", draft)) {
                  setDraft(null);
                  setNotice("Mensaje guardado.");
                  onEditing(false);
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            Guardar mensaje
          </button>
        </div>
      </div>
    </section>
  );
}
