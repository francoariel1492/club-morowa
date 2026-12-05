import type { publicView } from "../../api/src/domain";
export type View = ReturnType<typeof publicView> & {
  shopWhatsapp: string;
  demo: boolean;
  mailReady?: boolean;
  mailTestRecipient?: string;
  currentUser?: { name?: string; email: string; customerStatus?: string };
};
export class ApiError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
  }
}
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const response = await fetch("/api/" + path, {
    credentials: "include",
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let result: any;
  try {
    result = await response.json();
  } catch {
    throw new Error(
      "No se pudo conectar con el servidor. Verificá que la API y MySQL estén iniciados.",
    );
  }
  if (!response.ok)
    throw new ApiError(result.message || "No se pudo completar la operación.", result.code);
  return result;
}
export const cash = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n);
export const date = (s?: string) =>
  s
    ? new Date(s).toLocaleDateString("es-AR", {
        timeZone: "America/Argentina/Mendoza",
      })
    : "—";
export const argentinaDateInput = (value: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Mendoza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
};
export const labels: Record<string, string> = {
  more: "Falta información",
  approved: "Aprobada",
  delivered: "Entregado",
  bounced: "Rebotó",
  active: "Activa",
  pending: "Invitación pendiente de activar",
  approval: "Registro por revisar",
  blocked: "Bloqueada",
  rejected: "Rechazada",
  available: "Disponible",
  requested: "Solicitado",
  redeemed: "Canjeado",
  cancelled: "Cancelado",
  expired: "Vencido",
  annul_pending: "Anulación pendiente",
  annulled: "Anulada",
  points: "Puntos",
  birthday: "Cumpleaños",
  welcome: "Bienvenida",
  campaign: "Campaña",
  notice: "Aviso",
  expiry: "Vencimiento",
  sent: "Enviado",
  failed: "Error",
  admin: "Administradora",
  seller: "Vendedora",
  customer: "Clienta",
};
