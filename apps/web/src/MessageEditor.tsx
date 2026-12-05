import React from "react";
import { footer } from "../../api/src/message-text";

type Props = {
  title: string;
  body: string;
  onTitleChange?: (value: string) => void;
  onBodyChange: (value: string) => void;
  variables?: { key: string; label: string }[];
  examples?: Record<string, string>;
  promotional?: boolean;
  channel?: "portal" | "email" | "both";
  required?: boolean;
};

export function MessageEditor({
  title, body, onTitleChange, onBodyChange, variables = [], examples = {},
  promotional = true, channel = "both", required = false,
}: Props) {
  const content = body.replace(footer, "");
  const values: Record<string, string> = {
    nombre: "Ana", puntos: "200", fecha: "31/12/2026", vence: "31/12/2026",
    monto: "$5.000", regalo: "$5.000", minima: "$50.000", dias: "30",
    codigo: "MOR-EJEMPLO", ticket: "0001-12345678", motivo: "Motivo de ejemplo",
    link: "[enlace de ejemplo]", desde: "01/12/2026", hasta: "31/12/2026",
    ...examples,
  };
  const sample = (text: string) =>
    text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
  return <>
    {onTitleChange && <label className="field">
      Título
      <input required={required} maxLength={200} value={title} onChange={(e) => onTitleChange(e.target.value)} />
    </label>}
    <label className="field">
      Mensaje
      <textarea required={required} rows={4} value={content} onChange={(e) => onBodyChange(e.target.value)} />
    </label>
    {variables.length > 0 && <div className="row">
      {variables.map(({ key, label }) => <button type="button" key={key} onClick={() => onBodyChange(content + ` {${key}}`)}>{label}</button>)}
    </div>}
    {promotional && <small>La leyenda para darse de baja se agrega automáticamente al email.</small>}
    <details open>
      <summary>Así lo ve la clienta (datos de ejemplo)</summary>
      {channel !== "portal" && <>
        <strong>Email · Asunto: {sample(title)}</strong>
        <p className="pre">{sample(content)}{promotional && footer}</p>
      </>}
      {channel !== "email" && <>
        <strong>Portal · {sample(title)}</strong>
        <p className="pre">{sample(content)}</p>
      </>}
    </details>
  </>;
}
