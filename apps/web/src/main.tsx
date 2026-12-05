import React, { useState, useEffect, FormEvent, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  Gift,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  Search,
  Settings,
  ShoppingBag,
  Ticket,
  Upload,
  Users,
  X,
  Calendar,
  BarChart3,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  UserRound,
  Monitor,
  Download,
} from "lucide-react";
import { api, ApiError, View, cash, date, labels } from "./api";
import { messageHistory, MessageHistoryItem } from "./message-history";
import { CustomAutomations } from "./CustomAutomations";
import { History } from "./History";
import type { Config, Customer } from "../../api/src/domain";
import { promotionalTemplate } from "../../api/src/message-text";
import { MessageEditor } from "./MessageEditor";
import {
  defaultPointOfSale,
  purchaseTotals,
} from "../../api/src/purchase-totals";
import "./styles.css";
import {
  Team,
  TicketRequests,
  ReportCenter,
  CampaignCenter,
  MessageComposer,
} from "./Changes";
type Command = (action: string, input?: any) => Promise<boolean>;
type Session = {
  actor: { id: string; role: "admin" | "seller" | "customer"; customerId?: string };
  mustChange: boolean;
  canSwitchView?: boolean;
  legal: { terms: string; privacy: string; termsVersion: string; privacyVersion: string } | null;
};
function Brand() {
  return (
    <div className="brand">
      <img src="/logo.png" alt="Morowa Indumentaria" />
    </div>
  );
}
function Pill({ value }: { value: string }) {
  return (
    <span
      className={
        "pill " +
        (["active", "available", "sent", "Activa"].includes(value)
          ? "good"
          : ["blocked", "expired", "rejected", "Bloqueada", "failed"].includes(
                value,
              )
            ? "bad"
            : [
                  "requested",
                  "pending",
                  "approval",
                  "Vencida",
                  "annul_pending",
                ].includes(value)
              ? "warn"
              : "")
      }
    >
      {labels[value] || value}
    </span>
  );
}
function EmailStatus({ value }: { value: string }) {
  const status: Record<string, [string, string]> = {
    pending: ["Pendiente", "warn"],
    sent: ["Enviado", "good"],
    delivered: ["Entregado", "good"],
    bounced: ["Rebotó", "bad"],
    failed: ["Falló", "bad"],
  };
  const [label, tone] = status[value] || [value, ""];
  return <span className={"pill " + tone}>{label}</span>;
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <CheckCircle2 size={28} />
      <p>{children}</p>
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const safeClose = () => {
    if (
      !dirty ||
      confirm("¿Descartar los cambios? Cancelar para seguir editando.")
    )
      close();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.stopPropagation();
    };
    document.addEventListener("keydown", key);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
    };
  }, [close]);
  return (
    <div
      className="overlay"
      onClick={(e) => {
        // Forms stay open until explicitly dismissed.
      }}
    >
      <section
        onChangeCapture={() => setDirty(true)}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={safeClose} aria-label="Cerrar">
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function CheckBox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}
function Auth({ onSession }: { onSession: (s: Session) => void }) {
  const token = location.hash.startsWith("#activar/")
    ? location.hash.slice(9)
    : "";
  const [mode, setMode] = useState(token ? "activate" : "login"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [registrationCreated, setRegistrationCreated] = useState(false),
    [show, setShow] = useState(false),
    [legal, setLegal] = useState<{ terms: string; privacy: string } | null>(
      null,
    ),
    [legalError, setLegalError] = useState(""),
    [legalDocument, setLegalDocument] = useState<"terms" | "privacy" | null>(
      null,
    ),
    [info, setInfo] = useState<any>(null);
  useEffect(() => {
    api<{ terms: string; privacy: string }>("public-config")
      .then(setLegal)
      .catch(() =>
        setLegalError(
          "No se pudieron cargar las bases y la política de privacidad. Recargá la página para intentarlo de nuevo.",
        ),
      );
    if (token)
      api("activation-info", { token })
        .then(setInfo)
        .catch((e) => setError(e.message));
  }, [token]);
  const consents = (
    <>
      <label className="check">
        <input name="accepted" type="checkbox" required disabled={!legal} />
        <span>
          Acepto las{" "}
          <button
            type="button"
            className="text legal-link"
            disabled={!legal}
            onClick={(e) => {
              e.preventDefault();
              setLegalDocument("terms");
            }}
          >
            Bases del Club
          </button>{" "}
          y la{" "}
          <button
            type="button"
            className="text legal-link"
            disabled={!legal}
            onClick={(e) => {
              e.preventDefault();
              setLegalDocument("privacy");
            }}
          >
            Política de privacidad
          </button>
          .
        </span>
      </label>
      <label className="check">
        <input name="emailConsent" type="checkbox" />
        Quiero recibir promociones por email.
      </label>
      <label className="check">
        <input name="whatsappConsent" type="checkbox" />
        Quiero recibir promociones por WhatsApp.
      </label>
      <small>Podés cambiarlo cuando quieras en Mi perfil.</small>
      {legalError && (
        <div className="note bad" role="alert">
          {legalError}
        </div>
      )}
    </>
  );
  const phone = (
    <div className="form-grid">
      <Field label="Código de área (+54 9)">
        <input
          name="area"
          inputMode="numeric"
          list="areas"
          required
          placeholder="261"
        />
        <datalist id="areas">
          <option value="261" />
          <option value="263" />
        </datalist>
      </Field>
      <Field label="Celular (sin 0 ni 15)">
        <input name="phone" type="tel" required placeholder="Número local" />
      </Field>
    </div>
  );
  const birthday = (
    <Field label="Cumpleaños (día/mes, para tu regalo)">
      <input
        name="birthday"
        inputMode="numeric"
        placeholder="DD/MM"
        required
        maxLength={5}
        onChange={(e) => {
          const v = e.target.value;
          if (!v.includes("/") && v.length === 4)
            e.target.value = v.slice(0, 2) + "/" + v.slice(2);
        }}
        onBlur={(e) => {
          const p = e.target.value.split("/");
          if (p.length === 2)
            e.target.value = p.map((x) => x.padStart(2, "0")).join("/");
        }}
      />
    </Field>
  );
  return (
    <div className="auth">
      <section className="auth-story">
        <Brand />
        <div>
          <h1>Club Morowa</h1>
        </div>
      </section>
      <section className="auth-form auth-card">
        <div className="auth-mobile">
          <Brand />
        </div>
        {mode === "login" && (
          <span className="eyebrow">BIENVENIDA AL CLUB</span>
        )}
        <h2>
          {registrationCreated
            ? "¡Solicitud enviada!"
            : mode === "login"
              ? "Ingresá a tu cuenta"
              : mode === "register"
                ? "Empezá a ser parte"
                : mode === "recover"
                  ? "Recuperá tu acceso"
                  : "Creá tu contraseña"}
        </h2>
        {mode === "recover" && (
          <p>
            Te enviamos un enlace a tu email para crear una nueva contraseña.
          </p>
        )}
        {notice ? (
          <div className="note good">{notice}</div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              setBusy(true);
              const f = Object.fromEntries(new FormData(e.currentTarget));
              try {
                const body = {
                  ...f,
                  accepted: f.accepted === "on",
                  emailConsent: f.emailConsent === "on",
                  whatsappConsent: f.whatsappConsent === "on",
                };
                if (mode === "login")
                  onSession(
                    await api("login", {
                      login: f.email,
                      password: f.password,
                    }),
                  );
                else if (mode === "activate") {
                  onSession(await api("activate", { ...body, token }));
                  history.replaceState(null, "", location.pathname);
                } else {
                  const r = await api(
                    mode === "recover" ? "recover" : "register",
                    body,
                  );
                  setRegistrationCreated(r.registrationCreated === true);
                  setNotice(r.message);
                }
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {mode === "register" && (
              <div className="form-grid">
                <Field label="Nombre">
                  <input name="firstName" required autoComplete="given-name" />
                </Field>
                <Field label="Apellido">
                  <input name="lastName" required autoComplete="family-name" />
                </Field>
              </div>
            )}
            {mode !== "activate" && (
              <Field label={mode === "login" ? "Email o usuario" : "Email"}>
                <input
                  name="email"
                  type={mode === "login" ? "text" : "email"}
                  required
                  autoComplete="email"
                />
              </Field>
            )}
            {mode === "register" && (
              <>
                {phone}
                {birthday}
              </>
            )}
            {mode !== "recover" && (
              <Field label="Contraseña">
                <div className="row">
                  <input
                    name="password"
                    type={show ? "text" : "password"}
                    minLength={mode === "login" ? undefined : 8}
                    maxLength={72}
                    required
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                  />
                  <button type="button" onClick={() => setShow(!show)}>
                    {show ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </Field>
            )}
            {mode === "activate" && info?.needsPhone && phone}
            {mode === "activate" && info?.needsBirthday && birthday}
            {(mode === "register" ||
              (mode === "activate" && info?.needsActivation)) &&
              consents}
            {error && (
              <div className="note bad" role="alert">
                {error}
              </div>
            )}
            <button
              className="primary"
              disabled={
                busy ||
                (mode === "activate" && !info) ||
                ((mode === "register" ||
                  (mode === "activate" && info?.needsActivation)) &&
                  !legal)
              }
            >
              {busy
                ? "Procesando…"
                : mode === "login"
                  ? "Ingresar"
                  : mode === "register"
                    ? "Solicitar registro"
                    : mode === "recover"
                      ? "Enviar enlace"
                      : "Crear contraseña y continuar"}
            </button>
          </form>
        )}
        {mode === "login" ? (
          <>
            <button
              className="text"
              onClick={() => {
                setMode("recover");
                setError("");
              }}
            >
              Olvidé mi contraseña
            </button>
            <p>
              ¿Todavía no sos parte?{" "}
              <button
                className="text"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
              >
                Sumate al Club
              </button>
            </p>
          </>
        ) : (
          <button
            className="text"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
              setRegistrationCreated(false);
            }}
          >
            Volver al ingreso
          </button>
        )}
        {legalDocument && legal && (
          <Modal
            title={
              legalDocument === "terms"
                ? "Bases del Club"
                : "Política de privacidad"
            }
            close={() => setLegalDocument(null)}
          >
            <p className="pre">{legal[legalDocument]}</p>
          </Modal>
        )}
      </section>
    </div>
  );
}
function ApproveRegistration({ cid, cmd }: { cid: string; cmd: Command }) {
  const [open, setOpen] = useState(false),
    [hasAccount, setHasAccount] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          setHasAccount(false);
          setOpen(true);
        }}
      >
        Aceptar registro
      </button>
      {open && (
        <Modal title="Aprobar registro" close={() => setOpen(false)}>
          <p>
            La clienta podrá ingresar con el email y la contraseña que eligió al
            registrarse.
          </p>
          <Field label="¿Tiene cuenta corriente?">
            <select
              value={hasAccount ? "yes" : "no"}
              onChange={(e) => setHasAccount(e.target.value === "yes")}
            >
              <option value="no">No</option>
              <option value="yes">Sí</option>
            </select>
          </Field>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                if (
                  await cmd("registration.approve", {
                    customerId: cid,
                    hasAccount,
                  })
                )
                  setOpen(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            Confirmar aprobación
          </button>
        </Modal>
      )}
    </>
  );
}
function UpdatedTerms({
  legal,
  onSession,
  logout,
  backToPanel,
}: {
  legal: NonNullable<Session["legal"]>;
  onSession: (session: Session) => void;
  logout: () => Promise<void>;
  backToPanel?: () => Promise<void>;
}) {
  const [document, setDocument] = useState<"terms" | "privacy" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="auth-shell">
      <section className="card">
        <Brand />
        <h1>Actualizamos las bases del Club</h1>
        <p>Revisá las bases y la política de privacidad para continuar.</p>
        <div className="row">
          <button type="button" onClick={() => setDocument("terms")}>Bases del Club</button>
          <button type="button" onClick={() => setDocument("privacy")}>Política de privacidad</button>
        </div>
        {error && <p className="note warn" role="alert">{error}</p>}
        <button className="primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            onSession(await api<Session>("legal/accept", {
              accepted: true,
              termsVersion: legal.termsVersion,
              privacyVersion: legal.privacyVersion,
            }));
          } catch (e) {
            setError((e as Error).message);
            try {
              onSession(await api<Session>("session"));
            } catch (refreshError) {
              setError((refreshError as Error).message);
            }
          } finally {
            setBusy(false);
          }
        }}>Acepto las bases y la política de privacidad</button>
        <button type="button" onClick={() => void logout()}>Salir</button>
        {backToPanel && <button type="button" onClick={() => void backToPanel()}>Ir al panel</button>}
        {document && (
          <Modal title={document === "terms" ? "Bases del Club" : "Política de privacidad"} close={() => setDocument(null)}>
            <p className="pre">{legal[document]}</p>
          </Modal>
        )}
      </section>
    </div>
  );
}
function App() {
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(true),
    [data, setData] = useState<View | null>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [working, setWorking] = useState(false);
  async function load() {
    try {
      setData(await api<View>("state"));
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.code === "TERMS_REQUIRED") {
        try {
          setData(null);
          setSession(await api<Session>("session"));
          setError("");
          return;
        } catch (refreshError) {
          setError((refreshError as Error).message);
          return;
        }
      }
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (!session) return;
    let last = Date.now(),
      sent = 0;
    const touch = () => {
      last = Date.now();
      if (last - sent > 60000) {
        sent = last;
        void api("activity", {}).catch(() => {
          setSession(null);
          setData(null);
        });
      }
    };
    const timer = setInterval(() => {
      if (Date.now() - last > 30 * 60000) {
        void api("logout", {});
        setSession(null);
        setData(null);
      }
    }, 15000);
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [session]);
  useEffect(() => {
    api<Session>("session")
      .then(setSession)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (session && !session.mustChange && !session.legal) {
      void load();
      const t = setInterval(() => void load(), 30000);
      return () => clearInterval(t);
    }
  }, [session]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const cmd: Command = async (action, input = {}) => {
    if (working) return false;
    setWorking(true);
    try {
      await api("command", { action, input });
      await load();
      setToast("Cambios guardados.");
      return true;
    } catch (e) {
      setToast((e as Error).message);
      return false;
    } finally {
      setWorking(false);
    }
  };
  const logout = async () => {
    await api("logout", {});
    setSession(null);
    setData(null);
  };
  const switchView = async (view: "portal" | "panel") => {
    try {
      const next = await api<Session>("session/view", { view });
      setData(null);
      setError("");
      setSession(next);
    } catch (e) {
      setToast((e as Error).message);
    }
  };
  if (loading) return <div className="loading">Preparando tu espacio…</div>;
  if (!session) return <Auth onSession={setSession} />;
  if (session.mustChange)
    return (
      <section className="card">
        <Brand />
        <h1>Activá tu cuenta desde el enlace</h1>
        <p>Pedí un nuevo enlace desde «Olvidé mi contraseña».</p>
        <button onClick={logout}>Volver al ingreso</button>
      </section>
    );
  if (session.legal)
    return <UpdatedTerms legal={session.legal} onSession={setSession} logout={logout} backToPanel={session.canSwitchView ? () => switchView("panel") : undefined} />;
  return (
    <>
      {data?.demo && (
        <div className="demo-banner">
          DEMOSTRACIÓN · Datos ficticios en memoria. Se reinician al apagar el
          servidor.
        </div>
      )}
      {data ? (
        session.actor.role === "customer" ? (
          <Portal data={data} cmd={cmd} logout={logout} backToPanel={session.canSwitchView ? () => switchView("panel") : undefined} />
        ) : (
          <Panel data={data} cmd={cmd} refresh={load} logout={logout} openPortal={session.canSwitchView || ["active", "blocked"].includes(data.currentUser?.customerStatus || "") ? () => switchView("portal") : undefined} />
        )
      ) : (
        <div className="loading">
          {error || "Cargando…"}
          <button onClick={() => void load()}>Reintentar</button>
          <button onClick={() => void logout()}>Salir</button>
        </div>
      )}
      {error && data && (
        <div className="connection" role="alert">
          {error}
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {working && (
        <div className="saving" role="status">
          Guardando…
        </div>
      )}
    </>
  );
}
function Portal({
  data,
  cmd,
  logout,
  backToPanel,
}: {
  data: View;
  cmd: Command;
  logout: () => void;
  backToPanel?: () => Promise<void>;
}) {
  const [tab, setTab] = useState("home"),
    [choice, setChoice] = useState<any>(null),
    [accepted, setAccepted] = useState(false),
    [uploadOpen, setUploadOpen] = useState(false),
    [uploadVoucher, setUploadVoucher] = useState(""),
    [busy, setBusy] = useState(false);
  const c = data.customers[0];
  if (!c) return <Empty>No encontramos tu cuenta.</Empty>;
  const accountRestricted = ["Vencida", "Bloqueada"].includes(c.accountStatus);
  const whatsappText =
    c.accountStatus === "Vencida"
      ? data.config.whatsappOverdue ||
        "Hola, soy [nombre]. Mi cuenta corriente figura vencida y quiero ponerme al día."
      : c.accountStatus === "Bloqueada"
        ? data.config.whatsappBlocked ||
          "Hola, soy [nombre]. Mi cuenta corriente figura bloqueada y quiero regularizarla."
        : data.config.whatsappActive ||
          "Hola, soy [nombre]. Quiero consultar el estado de mi cuenta corriente.";
  const whatsapp = data.shopWhatsapp ? (
    <a
      className="button primary"
      target="_blank"
      rel="noreferrer"
      href={`https://wa.me/${data.shopWhatsapp}?text=${encodeURIComponent(
        whatsappText.replaceAll("[nombre]", c.firstName || c.name),
      )}`}
    >
      Consultar por WhatsApp <ArrowUpRight size={16} />
    </a>
  ) : null;
  const accountNotice = accountRestricted && (
    <div className={"note " + (c.accountStatus === "Vencida" ? "warn" : "bad")}>
      <strong>Tu cuenta corriente está {c.accountStatus.toLowerCase()}.</strong>
      <p>
        Hasta que te pongas al día no podés cargar compras ni canjear vouchers.
        Tus puntos se mantienen.
      </p>
      {whatsapp}
    </div>
  );
  const vouchers = data.vouchers,
    requested = vouchers.find((v) => v.status === "requested"),
    unread = data.messages.filter((m) => !m.readAt).length;
  const activeCatalog = data.config.catalog.filter(
    (v) => v.enabled !== false && v.points > 0,
  );
  const next =
    activeCatalog.find((v) => v.points > c.points) || activeCatalog.at(-1);
  const upcoming = data.lots
    .filter((l) => l.remaining > 0 && !l.expired && l.expires > data.now)
    .sort((a, b) => a.expires.localeCompare(b.expires));
  const expiringSoon = upcoming.filter(
    (lot) => Date.parse(lot.expires) <= Date.parse(data.now) + 30 * 86400000,
  );
  const expiryGroups = Object.values(
    upcoming.reduce<
      Record<string, { key: string; total: number; lots: typeof upcoming }>
    >((groups, lot) => {
      const key = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        timeZone: "America/Argentina/Mendoza",
      }).format(new Date(lot.expires));
      groups[key] ??= { key, total: 0, lots: [] };
      groups[key].total += lot.remaining;
      groups[key].lots.push(lot);
      return groups;
    }, {}),
  );
  const maxExpiry = Math.max(1, ...expiryGroups.map((group) => group.total));
  const tabs = [
    ["home", "Mi inicio", Home],
    ["vouchers", "Mis vouchers", Ticket],
    ["account", "Mi cuenta", ShieldCheck],
    ["profile", "Mi perfil", UserRound],
  ] as const;
  const readyVouchers = vouchers
    .filter(
      (v) =>
        ["available", "requested"].includes(v.status) &&
        v.expires > data.now &&
        (!v.requestExpires || v.requestExpires > data.now),
    )
    .sort((a, b) =>
      (a.requestExpires || a.expires).localeCompare(
        b.requestExpires || b.expires,
      ),
    );
  const movements: {
    id: string;
    at: string;
    ticket: string;
    amount: number;
    description: string;
    voucherId?: string;
  }[] = [
    ...data.purchases.map((p) => ({
      id: p.id,
      at: p.createdAt,
      ticket: p.ticket,
      amount: p.paid,
      description:
        p.status === "active"
          ? `Aprobada · +${p.points} puntos${p.multiplierCampaigns?.length ? ` · x${p.multiplierCampaigns[0].multiplier}: ${p.multiplierCampaigns.map((campaign) => campaign.name).join(", ")}` : ""}`
          : labels[p.status] || p.status,
    })),
    ...data.submissions
      .filter((t) => t.status !== "approved")
      .map((t) => ({
        id: t.id,
        at: t.createdAt,
        ticket: `${t.pdv}-${t.number}`,
        amount: t.amount,
        description:
          t.status === "pending"
            ? "En revisión"
            : t.status === "more"
              ? "Falta información"
              : `Rechazada${t.reason ? `: ${t.reason}` : ""}`,
      })),
    ...vouchers
      .filter(
        (v) =>
          v.status === "redeemed" &&
          !v.purchaseId &&
          !data.submissions.some(
            (t) =>
              t.voucherId === v.id && ["pending", "more"].includes(t.status),
          ),
      )
      .map((v) => ({
        id: v.id,
        at: v.redeemedAt || v.createdAt || data.now,
        ticket: v.code,
        amount: v.amount,
        description: "Voucher usado: falta cargar la compra",
        voucherId: v.id,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const select = (v: any) => {
    setAccepted(false);
    setChoice(v);
  };
  return (
    <div className="portal-shell">
      <header className="portal-header">
        <Brand />
        <div className="row">
          {backToPanel && <button type="button" onClick={() => void backToPanel()}>Ir al panel</button>}
          <button
            className="icon mail"
            onClick={() => setTab("messages")}
            aria-label={`Mensajes, ${unread} sin leer`}
          >
            <Mail size={22} />
            {unread > 0 && <b>{unread}</b>}
          </button>
          <button className="icon" onClick={logout} aria-label="Cerrar sesión">
            <LogOut size={20} />
          </button>
        </div>
      </header>
      <nav className="portal-tabs">
        {tabs.map(([key, title, Icon]) => (
          <button
            key={key}
            className={tab === key ? "selected" : ""}
            onClick={() => setTab(key)}
          >
            <Icon size={18} />
            <span className="portal-tab-long">{title}</span>
            <span className="portal-tab-short">
              {title.replace("Mi ", "").replace("Mis ", "")}
            </span>
          </button>
        ))}
      </nav>
      <main className="portal-content">
        {tab === "home" && (
          <>
            {data.activeCampaign.map((campaign) => (
              <p className="note good" key={campaign.name}>
                Hasta el {date(campaign.to)} sumás puntos x{campaign.multiplier}: {campaign.name}.
              </p>
            ))}
            <div className="greeting">
              <div>
                <h1>
                  Hola, {c.firstName || c.name.split(" ")[0]}{" "}
                  <span className="hello">♡</span>
                </h1>
              </div>
              <button
                className="primary portal-upload-desktop"
                onClick={() => {
                  setUploadVoucher("");
                  setUploadOpen(true);
                }}
              >
                Cargar compra
              </button>
            </div>
            <div>
              <section className="points-card">
                <div className="row between">
                  <span>TUS PUNTOS DISPONIBLES</span>
                  <span className="point-star">✧</span>
                </div>
                <div className="points-number">
                  {c.points.toLocaleString("es-AR")}
                  <small>puntos</small>
                </div>
                <div className="progress">
                  <i
                    style={{
                      width:
                        Math.min(
                          100,
                          Math.max(
                            0,
                            next ? (c.points / next.points) * 100 : 0,
                          ),
                        ) + "%",
                    }}
                  />
                </div>
                <div className="row between">
                  <small>
                    {!next
                      ? "No hay vouchers disponibles por el momento."
                      : c.points >= next.points
                        ? "¡Ya podés disfrutar tu próximo beneficio!"
                        : `Te faltan ${next.points - c.points} puntos para ${cash(next.amount)}`}
                  </small>
                  <ArrowUpRight size={20} />
                </div>
                <button onClick={() => setTab("vouchers")}>
                  Ver mis beneficios <ArrowRight size={17} />
                </button>
                {upcoming.length > 0 && (
                  <div>
                    Próximo vencimiento: {upcoming[0].remaining} puntos vencen
                    el {date(upcoming[0].expires)}.{" "}
                    <button onClick={() => setTab("vouchers")}>
                      Ver vencimientos
                    </button>
                  </div>
                )}
              </section>
            </div>
            {c.status === "blocked" && (
              <div className="note bad">
                Tu cuenta está bloqueada. Podés consultar tu historial, pero no
                acumular ni canjear beneficios.
              </div>
            )}
            {accountNotice}
            {readyVouchers.length > 2 ? (
              <section className="request-banner">
                <h3>
                  Tenés {readyVouchers.length} vouchers esperando en el local.
                </h3>
                <button onClick={() => setTab("vouchers")}>Ver vouchers</button>
              </section>
            ) : (
              readyVouchers.map((v) => (
                <section className="request-banner" key={v.id}>
                  <div className="round-icon">
                    <Ticket />
                  </div>
                  <div>
                    <h3>
                      Tenés {v.percent ? `${v.percent}%` : cash(v.amount)}{" "}
                      esperando en el local.
                    </h3>
                    <p>
                      Mostrá el código <strong>{v.code}</strong> · Hasta el{" "}
                      {date(v.requestExpires || v.expires)}
                    </p>
                  </div>
                  <button onClick={() => setTab("vouchers")}>
                    Ver voucher <ArrowRight size={16} />
                  </button>
                </section>
              ))
            )}
            <button
              className="primary portal-upload-mobile"
              onClick={() => {
                setUploadVoucher("");
                setUploadOpen(true);
              }}
            >
              Cargar compra
            </button>
            <div>
              <section className="card">
                <header>
                  <h2>Tus últimos movimientos</h2>
                  <ShoppingBag size={20} />
                </header>
                {movements.length ? (
                  movements.slice(0, 4).map((p) => (
                    <div className="movement" key={p.id}>
                      <div className="round-icon">
                        <ShoppingBag size={18} />
                      </div>
                      <div>
                        <strong>Compra en Morowa</strong>
                        <small>
                          {date(p.at)} · {p.ticket}
                        </small>
                      </div>
                      <div className="right">
                        <b>{cash(p.amount)}</b>
                        <small>{p.description}</small>
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty>Todavía no tenés movimientos.</Empty>
                )}
                <button className="text" onClick={() => setTab("movements")}>
                  Ver todos <ArrowRight size={16} />
                </button>
              </section>
            </div>
          </>
        )}
        {tab === "movements" && (
          <section className="card">
            <header>
              <h2>Movimientos</h2>
              <button
                className="primary"
                onClick={() => {
                  setUploadVoucher("");
                  setUploadOpen(true);
                }}
              >
                Cargar compra
              </button>
            </header>
            {movements.map((m) => (
              <div className="line-item" key={m.id}>
                <span>
                  Compra · {m.ticket}
                  <small>
                    {date(m.at)} · {cash(m.amount)}
                  </small>
                </span>
                <strong>{m.description}</strong>
                {m.voucherId && (
                  <button
                    onClick={() => {
                      setUploadVoucher(m.voucherId || "");
                      setUploadOpen(true);
                    }}
                  >
                    Cargar compra
                  </button>
                )}
              </div>
            ))}
            {!movements.length && <Empty>Todavía no tenés movimientos.</Empty>}
          </section>
        )}
        {tab === "vouchers" && (
          <>
            {accountNotice}
            {expiringSoon.length > 0 && (
              <div className="note warn">
                Tenés{" "}
                {expiringSoon.reduce((sum, lot) => sum + lot.remaining, 0)}{" "}
                puntos que vencen en los próximos 30 días.
              </div>
            )}
            {expiryGroups.length > 0 && (
              <section className="card expiry-detail">
                <h2>Vencimiento de tus puntos</h2>
                {expiryGroups.map((group) => (
                  <div key={group.key}>
                    <strong>
                      {group.total} puntos · {group.key}
                    </strong>
                    <div className="progress">
                      <i
                        style={{ width: `${(group.total / maxExpiry) * 100}%` }}
                      />
                    </div>
                    {group.lots.map((lot) => (
                      <small key={lot.id}>
                        {lot.remaining} puntos · {date(lot.expires)} · en{" "}
                        {Math.max(
                          1,
                          Math.ceil(
                            (Date.parse(lot.expires) - Date.parse(data.now)) /
                              86400000,
                          ),
                        )}{" "}
                        días
                        <br />
                      </small>
                    ))}
                  </div>
                ))}
                <p>Al canjear se usan primero los puntos que vencen antes.</p>
              </section>
            )}
            <PageTitle
              kicker="TUS BENEFICIOS"
              title="Un mimo para tu próxima compra."
              subtitle="Elegí tu voucher y presentalo en el local. Solo uno por compra."
            />
            {requested && (
              <section className="card requested">
                <div className="row between">
                  <h2>Tu voucher solicitado</h2>
                  <Pill value="requested" />
                </div>
                <h1>{cash(requested.amount)}</h1>
                <div className="voucher-code">{requested.code}</div>
                <p>
                  Compra mínima {cash(requested.min)} · Hasta el{" "}
                  {date(requested.requestExpires)}
                </p>
                <p className="muted">
                  {c.pendingPoints} puntos pendientes de canje
                </p>
                <button onClick={() => select({ cancel: requested.id })}>
                  Cancelar solicitud
                </button>
              </section>
            )}
            <div className="voucher-grid">
              {vouchers
                .filter((v) => v.status === "available")
                .map((v) => (
                  <section className="voucher-card" key={v.id}>
                    <div className="row between">
                      <Gift />
                      <Pill value={v.kind} />
                    </div>
                    <h2>{cash(v.amount)}</h2>
                    <p>Compra mínima {cash(v.min)}</p>
                    <small>Vence el {date(v.expires)}</small>
                    <button
                      className="primary"
                      disabled={c.status !== "active" || accountRestricted}
                      onClick={() =>
                        select({
                          voucherId: v.id,
                          amount: v.amount,
                          min: v.min,
                        })
                      }
                    >
                      {requested ? "Usar este en su lugar" : "Solicitar regalo"}
                    </button>
                  </section>
                ))}
            </div>
            <h2>Convertí tus puntos en beneficios</h2>
            <div className="voucher-grid">
              {data.config.catalog.map((v, i) => v.enabled !== false && (
                <section className="voucher-card" key={i}>
                  <div className="row between">
                    <Ticket />
                    <span className="pill">{v.points} puntos</span>
                  </div>
                  <h2>{cash(v.amount)}</h2>
                  <p>Para tu próxima compra</p>
                  <div className="voucher-divider" />
                  <small>Compra mínima {cash(v.min)}</small>
                  <button
                    className="primary"
                    disabled={
                      c.status !== "active" ||
                      accountRestricted ||
                      c.points + c.pendingPoints < v.points
                    }
                    onClick={() =>
                      select({ catalogIndex: i, amount: v.amount, min: v.min })
                    }
                  >
                    {c.points + c.pendingPoints < v.points
                      ? `Te faltan ${v.points - c.points - c.pendingPoints} puntos`
                      : requested
                        ? "Usar este en su lugar"
                        : "Solicitar voucher"}
                  </button>
                </section>
              ))}
            </div>
            <section className="card">
              <h2>Historial de vouchers</h2>
              {vouchers.filter(
                (v) => !["available", "requested"].includes(v.status),
              ).length ? (
                vouchers
                  .filter((v) => !["available", "requested"].includes(v.status))
                  .map((v) => (
                    <div className="line-item" key={v.id}>
                      <span>
                        {labels[v.kind]} · {cash(v.amount)}
                      </span>
                      <Pill value={v.status} />
                    </div>
                  ))
              ) : (
                <p className="muted">
                  Tus vouchers usados o vencidos aparecerán acá.
                </p>
              )}
            </section>
          </>
        )}
        {tab === "messages" && (
          <>
            <PageTitle
              kicker="TU BUZÓN"
              title="Tenemos algo para contarte."
              subtitle={`${unread} mensajes sin leer`}
            />
            {data.messages
              .slice()
              .reverse()
              .map((m) => (
                <section
                  className={"card message " + (!m.readAt ? "unread" : "")}
                  key={m.id}
                >
                  <div className="row between">
                    <Pill value={m.tag} />
                    <small>{date(m.createdAt)}</small>
                  </div>
                  <h2>{m.title}</h2>
                  <p className="pre">{m.body}</p>
                  {m.readAt ? (
                    <small className="muted">Leído el {date(m.readAt)}</small>
                  ) : (
                    <button
                      className="text"
                      onClick={() => void cmd("message.read", { id: m.id })}
                    >
                      <Check size={17} />
                      Marcar como leído
                    </button>
                  )}
                </section>
              ))}
            {!data.messages.length && <Empty>Tu buzón está al día.</Empty>}
          </>
        )}
        {tab === "account" && (
          <>
            <section className="card">
              <div className="row between">
                <h2>Estado de tu cuenta</h2>
                <Pill value={c.accountStatus} />
              </div>
              {accountNotice || (
                <p>
                  {c.hasAccount
                    ? "Tu cuenta corriente está al día."
                    : "No tenés cuenta corriente."}
                </p>
              )}
              {c.hasAccount && !accountRestricted && whatsapp}
            </section>
          </>
        )}
        {tab === "profile" && <Profile c={c} cmd={cmd} />}
        {tab === "terms" && (
          <>
            <PageTitle kicker="CLUB MOROWA" title="Las reglas, bien claras." />
            <section className="card pre">{data.config.terms}</section>
          </>
        )}
      </main>
      <footer className="portal-footer">
        <button className="text" onClick={() => setTab("terms")}>
          Bases y condiciones
        </button>
      </footer>
      {uploadOpen && (
        <Modal title="Cargar compra" close={() => setUploadOpen(false)}>
          <TicketRequests
            data={data}
            cmd={cmd}
            formOnly
            voucherId={uploadVoucher || undefined}
            onSubmitted={() => setUploadOpen(false)}
          />
        </Modal>
      )}
      {choice && (
        <Modal
          title={choice.cancel ? "Cancelar solicitud" : "Tu próximo beneficio"}
          close={() => setChoice(null)}
        >
          {choice.cancel ? (
            <p>
              Los puntos vuelven a sus lotes originales. Si ya vencieron, no se
              recuperan.
            </p>
          ) : (
            <>
              <h1>{cash(choice.amount)}</h1>
              <p className="pre">
                {data.config.conditions
                  .replaceAll("{min}", cash(choice.min))
                  .replaceAll("{dias}", String(data.config.requestDays))
                  .replaceAll("{bmin}", cash(choice.min))}
              </p>
              {requested && (
                <div className="note warn">
                  Esta elección reemplaza tu solicitud actual. El cambio se
                  confirma completo o conserva tu solicitud anterior.
                </div>
              )}
              <CheckBox checked={accepted} onChange={setAccepted}>
                Leí las condiciones del canje.
              </CheckBox>
            </>
          )}
          <button
            className="primary"
            disabled={
              busy || (!choice.cancel && (!accepted || accountRestricted))
            }
            onClick={async () => {
              setBusy(true);
              if (
                await cmd(
                  choice.cancel ? "portal.cancel" : "voucher.request",
                  choice.cancel
                    ? { id: choice.cancel }
                    : { ...choice, accepted },
                )
              )
                setChoice(null);
              setBusy(false);
            }}
          >
            {busy
              ? "Guardando…"
              : choice.cancel
                ? "Confirmar cancelación"
                : "Confirmar solicitud"}
          </button>
        </Modal>
      )}
    </div>
  );
}
function Profile({ c, cmd }: { c: View["customers"][number]; cmd: Command }) {
  const [area, setArea] = useState(""),
    [phone, setPhone] = useState(""),
    [notice, setNotice] = useState(""),
    [sending, setSending] = useState(false);
  return (
    <>
      <section className="card">
        <h2>{c.name}</h2>
        <p className="muted">
          {c.email} · {c.phone}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setNotice("");
            const f = Object.fromEntries(new FormData(e.currentTarget));
            if (
              await cmd("profile.save", {
                ...f,
                emailConsent: f.emailConsent === "on",
                whatsappConsent: f.whatsappConsent === "on",
              })
            ) {
              setArea("");
              setPhone("");
              setNotice("Cambios guardados.");
            }
          }}
        >
          <strong>Cumpleaños</strong>
          <p>{c.birthday || "Sin completar"}</p>
          <p>Para cambiar tu celular, ingresá ambos campos.</p>
          <div className="form-grid">
            <Field label="Código de área (+54 9)">
              <input
                name="area"
                inputMode="numeric"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                required={!!phone}
                placeholder="261"
              />
            </Field>
            <Field label="Celular (sin 0 ni 15)">
              <input
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required={!!area}
                placeholder="Número local"
              />
            </Field>
          </div>
          <h3>Preferencias de mensajes</h3>
          <label className="check">
            <input
              name="emailConsent"
              type="checkbox"
              defaultChecked={c.emailConsent}
            />
            Quiero recibir novedades y promociones por email.
          </label>
          <label className="check">
            <input
              name="whatsappConsent"
              type="checkbox"
              defaultChecked={c.whatsappConsent}
            />
            Quiero recibir novedades y promociones por WhatsApp.
          </label>
          <button className="primary">Guardar</button>
        </form>
        <button
          type="button"
          className="text"
          disabled={sending}
          onClick={async () => {
            setSending(true);
            try {
              const r = await api<{ message: string }>("recover", {
                email: c.email,
              });
              setNotice(r.message);
            } catch (e) {
              setNotice((e as Error).message);
            } finally {
              setSending(false);
            }
          }}
        >
          Cambiar contraseña
        </button>
        {notice && (
          <p className="note" role="status">
            {notice}
          </p>
        )}
      </section>
    </>
  );
}
function PageTitle({
  kicker,
  title,
  subtitle,
  children,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <span className="eyebrow">{kicker}</span>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
function VoucherMonthSummary({ data, showReports }: { data: View; showReports: () => void }) {
  const [metrics, setMetrics] = useState<{ redeemed: number; cost: number | string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Argentina/Mendoza", year: "numeric", month: "2-digit",
    }).formatToParts(new Date(data.now));
    const year = parts.find((part) => part.type === "year")!.value;
    const month = parts.find((part) => part.type === "month")!.value;
    const from = `${year}-${month}-01T00:00:00-03:00`;
    const query = new URLSearchParams({ type: "investment", from, to: data.now });
    setMetrics(null);
    setError("");
    api<{ rows: { Concepto: string; Valor: number | string }[] }>(`reports?${query}`)
      .then(({ rows }) => {
        const redeemed = rows.find((row) => row.Concepto === "Vouchers canjeados")?.Valor;
        const cost = rows.find((row) => row.Concepto === "Costo de vouchers canjeados")?.Valor;
        if (typeof redeemed !== "number" || cost === undefined) throw new Error("No se pudo leer el resumen de vouchers.");
        if (active) setMetrics({ redeemed, cost });
      })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [data.now]);
  return (
    <section className="card">
      <h2>Este mes</h2>
      {error ? <p role="alert">{error}</p> : !metrics ? <p>Cargando resumen…</p> : (
        <div className="row">
          <span>{metrics.redeemed} vouchers canjeados</span>
          <span>Costo: {typeof metrics.cost === "number" ? cash(metrics.cost) : metrics.cost}</span>
          <span>{data.vouchers.filter((voucher) => voucher.status === "requested").length} solicitudes pendientes</span>
        </div>
      )}
      <button className="text" onClick={showReports}>Ver reportes de vouchers</button>
    </section>
  );
}
function VoucherCatalog({
  data,
  select,
  redeem,
  configure,
  showReports,
}: {
  data: View;
  select: (id: string) => void;
  redeem: (id: string) => void;
  configure: (target: string) => void;
  showReports: () => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
  const [teamError, setTeamError] = useState("");
  useEffect(() => {
    let active = true;
    api<{ id: string; name: string }[]>("team")
      .then((users) => { if (active) setTeam(users); })
      .catch((error: Error) => { if (active) setTeamError(error.message); });
    return () => { active = false; };
  }, []);
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const term = normalize(query.trim());
  const customers = new Map(data.customers.map((customer) => [customer.id, customer]));
  const rows = data.vouchers.filter((voucher) => {
    const customer = customers.get(voucher.customerId);
    return (!status || voucher.status === status) &&
      normalize(`${customer?.name || ""} ${voucher.code}`).includes(term);
  }).sort((a, b) =>
    Number(b.status === "requested") - Number(a.status === "requested") ||
    a.expires.localeCompare(b.expires) ||
    a.code.localeCompare(b.code),
  );
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / 50) - 1));
  const config = data.config as Config;
  return (
    <>
      <h2>Canje por puntos</h2>
      <div className="voucher-grid catalog-grid">
        {config.catalog.map((voucher, index) => !voucher.removed && (
          <section className="voucher-card" key={index}>
            <div className="row between"><strong>{cash(voucher.amount)}</strong><span className={"pill " + (voucher.enabled === false ? "" : "good")}>{voucher.enabled === false ? "Inactivo" : "Activo"}</span></div>
            <p>{voucher.points} puntos · Compra mínima {cash(voucher.min)} · {voucher.days ?? config.requestDays} días</p>
            <button type="button" onClick={() => configure(`voucher-point-${index}`)}>Configurar</button>
          </section>
        ))}
      </div>
      <h2>Regalos</h2>
      <div className="voucher-grid catalog-grid">
        {(["welcome", "birthday"] as const).map((kind) => {
          const voucher = config[kind];
          return (
            <section className="voucher-card" key={kind}>
              <div className="row between"><strong>{kind === "welcome" ? "Bienvenida" : "Cumpleaños"} · {cash(voucher.amount)}</strong><span className={"pill " + (voucher.enabled === false ? "" : "good")}>{voucher.enabled === false ? "Inactivo" : "Activo"}</span></div>
              <p>Compra mínima {cash(voucher.min)} · {voucher.days} días</p>
              <button type="button" onClick={() => configure(`voucher-${kind}`)}>Configurar</button>
            </section>
          );
        })}
      </div>
      <VoucherMonthSummary data={data} showReports={showReports} />
      <section className="card">
        <h2>Vouchers de las clientas</h2>
        <div className="toolbar">
          <Field label="Buscar por clienta o código">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
          </Field>
          <Field label="Estado">
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
              <option value="">Todos</option>
              {["requested", "available", "redeemed", "expired", "cancelled"].map((item) => <option key={item} value={item}>{item === "cancelled" ? "Anulado" : labels[item]}</option>)}
            </select>
          </Field>
        </div>
        {teamError && <p role="alert">No se pudo cargar el equipo: {teamError}</p>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Clienta</th><th>Voucher</th><th>Código</th><th>Vigencia</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {rows.slice(currentPage * 50, (currentPage + 1) * 50).map((voucher) => {
                const customer = customers.get(voucher.customerId);
                const purchase = data.purchases.find((item) => item.id === voucher.purchaseId);
                const actor = team.find((user) => user.id === voucher.redeemedBy);
                return (
                  <tr key={voucher.id}>
                    <td><button className="text" onClick={() => select(voucher.customerId)}>{customer?.lastName && customer.firstName ? `${customer.lastName}, ${customer.firstName}` : customer?.name || "Clienta no disponible"}</button></td>
                    <td>{voucher.percent ? `${voucher.percent}%` : cash(voucher.amount)}<small>{voucher.kind === "points" ? "Por puntos" : voucher.kind === "campaign" ? "Campaña" : `Regalo · ${labels[voucher.kind]}`}</small></td>
                    <td className="mono">{voucher.code}</td>
                    <td>{date(voucher.expires)}</td>
                    <td>{voucher.status === "cancelled" ? <span className="pill bad">Anulado</span> : voucher.status === "expired" ? <span className="pill">Vencido</span> : <Pill value={voucher.status} />}</td>
                    <td>
                      {["requested", "available"].includes(voucher.status) && <button onClick={() => redeem(voucher.id)}>Canjear en caja</button>}
                      {voucher.status === "redeemed" && <small>{purchase ? `Ticket ${purchase.ticket}` : "Sin compra vinculada"} · {teamError ? "No se pudo consultar responsable" : voucher.redeemedBy ? actor?.name || "Responsable no disponible" : "Responsable no registrado"}</small>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length ? <Empty>No hay vouchers con estos filtros.</Empty> : <div className="row">
          <span>Mostrando {currentPage * 50 + 1} a {Math.min((currentPage + 1) * 50, rows.length)} de {rows.length} vouchers</span>
          <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button>
          <button type="button" disabled={(currentPage + 1) * 50 >= rows.length} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
        </div>}
      </section>
    </>
  );
}
function TeamClubRegistration({ close, refresh }: { close: () => void; refresh: () => Promise<void> }) {
  const [legal, setLegal] = useState<{ terms: string; privacy: string; termsVersion?: string; privacyVersion?: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<typeof legal>("public-config").then(setLegal).catch((e) => setError((e as Error).message));
  }, []);
  return <Modal title="Sumarme al Club" close={close}>
    <p>Tu solicitud será revisada por administración. Usarás el mismo email y contraseña del equipo.</p>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!legal) return;
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      setBusy(true);
      setError("");
      try {
        await api("team/register-club", {
          ...fields, accepted: fields.accepted === "on",
          emailConsent: fields.emailConsent === "on", whatsappConsent: fields.whatsappConsent === "on",
          termsVersion: legal.termsVersion || "prueba-2026-11-15",
          privacyVersion: legal.privacyVersion || "prueba-2026-11-15",
        });
        await refresh();
        close();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    }}>
      <div className="form-grid">
        <Field label="Nombre"><input name="firstName" required /></Field>
        <Field label="Apellido"><input name="lastName" required /></Field>
        <Field label="Código de área (+54 9)"><input name="area" inputMode="numeric" required /></Field>
        <Field label="Celular (sin 0 ni 15)"><input name="phone" type="tel" required /></Field>
        <Field label="Cumpleaños (DD/MM)"><input name="birthday" placeholder="DD/MM" required /></Field>
      </div>
      {legal && <>
        <details><summary>Bases del Club</summary><p className="pre">{legal.terms}</p></details>
        <details><summary>Política de privacidad</summary><p className="pre">{legal.privacy}</p></details>
        <label className="check"><input name="accepted" type="checkbox" required /> Acepto las bases y la política de privacidad.</label>
        <label className="check"><input name="emailConsent" type="checkbox" /> Quiero recibir promociones por email.</label>
        <label className="check"><input name="whatsappConsent" type="checkbox" /> Quiero recibir promociones por WhatsApp.</label>
      </>}
      {error && <p className="note bad" role="alert">{error}</p>}
      <button className="primary" disabled={!legal || busy}>{busy ? "Enviando…" : "Enviar solicitud"}</button>
    </form>
  </Modal>;
}
function Panel({
  data,
  cmd,
  refresh,
  logout,
  openPortal,
}: {
  data: View;
  cmd: Command;
  refresh: () => Promise<void>;
  logout: () => void;
  openPortal?: () => Promise<void>;
}) {
  const [tab, setTab] = useState("pending"),
    [selected, setSelected] = useState(""),
    [saleClient, setSaleClient] = useState(""),
    [saleVoucher, setSaleVoucher] = useState(""),
    [redeemId, setRedeemId] = useState(""),
    [configDirty, setConfigDirty] = useState(false),
    [configTarget, setConfigTarget] = useState(""),
    [reportType, setReportType] = useState("summary"),
    [registerClub, setRegisterClub] = useState(false);
  const admin = data.actor.role === "admin";
  const pendingCount =
    data.customers.filter((c) => c.stale).length +
    (admin
      ? data.customers.filter((c) => c.accountStatus === "Vencida").length
      : 0) +
    data.vouchers.filter((v) => v.status === "requested").length +
    data.vouchers.filter(
      (v) =>
        v.status === "redeemed" &&
        !v.purchaseId &&
        !data.submissions.some(
          (t) => t.voucherId === v.id && ["pending", "more"].includes(t.status),
        ),
    ).length +
    data.customers.filter((c) => c.status === "approval").length +
    data.submissions.filter((t) => ["pending", "more"].includes(t.status))
      .length +
    (admin
      ? data.purchases.filter((p) => p.status === "annul_pending").length +
        data.customers.filter((c) => c.pendingEmailChange).length
      : 0);
  const nav = [
    ["pending", "Pendientes", Bell],
    ["sale", "Cargar compra", ShoppingBag],
    ["customers", "Clientas", Users],
    ...(admin ? [["catalog", "Vouchers", Ticket]] : []),
    ["campaigns", "Campañas", Gift],
    ["messages", "Mensajes", Mail],
    ...(admin
      ? [
          ["users", "Usuarios", Users],
          ["import", "Importar Excel", Upload],
          ["reports", "Reportes", BarChart3],
          ["history", "Historial", Clock],
          ["settings", "Configuración", Settings],
        ]
      : []),
  ] as [string, string, typeof Home][];
  const sell = (cid: string, voucherId = "") => {
    setSaleClient(cid);
    setSaleVoucher(voucherId);
    setSelected("");
    setTab("sale");
  };
  const navigate = (next: string, target = "") => {
    if (next === tab) return;
    if (
      tab === "settings" &&
      configDirty &&
      !confirm("Hay cambios sin guardar. ¿Salir de configuración?")
    )
      return;
    setConfigDirty(false);
    if (next === "settings") setConfigTarget(target);
    setTab(next);
  };
  return (
    <>
      <div className="desktop-only-note">
        <Monitor size={42} />
        <h1>El panel se usa en computadora.</h1>
        <p>
          Para trabajar con clientas, ventas e importaciones, abrí el panel en
          una pantalla de al menos 1024 px.
        </p>
        <button onClick={logout}>Cerrar sesión</button>
      </div>
      <div className="panel-shell">
        <aside className="sidebar">
          <Brand />
          <nav>
            {nav.map(([key, name, Icon]) => (
              <button
                className={tab === key ? "selected" : ""}
                key={key}
                onClick={() => {
                  if (key === "reports") setReportType("summary");
                  navigate(key);
                }}
              >
                <Icon size={19} />
                <span>{name}</span>
                {key === "pending" && pendingCount > 0 && <b>{pendingCount}</b>}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="avatar">M</div>
            <div>
              <strong>
                {data.currentUser?.name ||
                  data.currentUser?.email ||
                  "Mi cuenta"}
              </strong>
              <small>{labels[data.actor.role]}</small>
              {openPortal && <button type="button" onClick={() => {
                if (!configDirty || confirm("Hay cambios sin guardar. ¿Ir al portal?")) void openPortal();
              }}>Mi cuenta del Club</button>}
              {!data.actor.customerId && data.currentUser?.email !== "ventas" && <button type="button" onClick={() => setRegisterClub(true)}>Sumarme al Club</button>}
              {data.currentUser?.customerStatus === "approval" && <small>Solicitud al Club en revisión</small>}
              {data.currentUser?.customerStatus === "rejected" && <small>Solicitud al Club rechazada</small>}
            </div>
            <button
              className="icon"
              onClick={() => {
                if (
                  !configDirty ||
                  confirm("Hay cambios sin guardar. ¿Cerrar sesión?")
                )
                  logout();
              }}
              aria-label="Cerrar sesión"
            >
              <LogOut size={17} />
            </button>
          </div>
        </aside>
        <div className="panel-work">
          <main className="panel-main">
            {admin && data.mailTestRecipient && (
              <div className="note warn">
                Correo de prueba: los nuevos mensajes se entregan únicamente a{" "}
                {data.mailTestRecipient}. Las clientas no reciben emails en sus
                propias casillas.
              </div>
            )}
            {admin && !data.mailReady && (
              <div className="note warn">
                El envío de emails no está configurado. Para probar, copiá el
                enlace de activación desde la ficha.
              </div>
            )}
            {tab === "users" && admin && <Team />}
            {tab === "pending" && (
              <Pending
                data={data}
                cmd={cmd}
                select={setSelected}
                sell={sell}
                redeem={setRedeemId}
                refresh={refresh}
              />
            )}{" "}
            {tab === "sale" && (
              <Sale
                key={`${saleClient}:${saleVoucher}`}
                data={data}
                cmd={cmd}
                initial={saleClient}
                initialVoucher={saleVoucher}
              />
            )}{" "}
            {tab === "customers" && (
              <Customers data={data} cmd={cmd} select={setSelected} />
            )}{" "}
            {tab === "catalog" && (
              <VoucherCatalog
                data={data}
                select={setSelected}
                redeem={setRedeemId}
                configure={(target) => navigate("settings", target)}
                showReports={() => {
                  setReportType("investment");
                  navigate("reports");
                }}
              />
            )}{" "}
            {tab === "campaigns" && <CampaignCenter data={data} cmd={cmd} />}{" "}
            {tab === "messages" && <Messages data={data} cmd={cmd} />}{" "}
            {tab === "import" && <Import data={data} refresh={refresh} />}{" "}
            {tab === "reports" && <ReportCenter initialType={reportType} />}{" "}
            {tab === "history" && admin && <History data={data} />}{" "}
            {tab === "settings" && (
              <Configuration data={data} cmd={cmd} onDirty={setConfigDirty} initialTarget={configTarget} />
            )}
          </main>
        </div>
      </div>
      {registerClub && <TeamClubRegistration close={() => setRegisterClub(false)} refresh={refresh} />}
      {selected && (
        <CustomerDetail
          data={data}
          cid={selected}
          cmd={cmd}
          close={() => setSelected("")}
          sell={sell}
          redeem={setRedeemId}
        />
      )}
      {redeemId && (
        <RedeemVoucher
          data={data}
          cmd={cmd}
          id={redeemId}
          close={() => setRedeemId("")}
          sell={sell}
        />
      )}
    </>
  );
}
function InvitationBatches({ refresh }: { refresh: () => Promise<void> }) {
  type Plan = {
    count: number;
    excluded: number;
    dailyLimit: number;
    todayQueued: number;
    fingerprint: string;
    batch?: {
      id: string;
      total: number;
      remaining: number;
      queued: number;
      skipped: number;
      error?: string;
    };
  };
  const [plan, setPlan] = useState<Plan | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const result = await api<Plan>("invite/batch-plan");
    setPlan(result);
  }
  useEffect(() => {
    let active = true;
    const update = () => {
      api<Plan>("invite/batch-plan").then(
        (result) => { if (active) setPlan(result); },
        (error: Error) => { if (active) setNotice(error.message); },
      );
    };
    update();
    const timer = window.setInterval(update, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return (
    <div>
      {plan?.batch ? (
        <>
          <p>
            Invitaciones programadas: {plan.batch.queued} en cola, {plan.batch.remaining} pendientes
            {plan.batch.skipped ? `, ${plan.batch.skipped} omitidas por cambios en la cuenta` : ""}.
          </p>
          {plan.batch.error && <p role="alert">{plan.batch.error}</p>}
          <button type="button" disabled={busy} onClick={async () => {
            if (!confirm("¿Cancelar las invitaciones aún no procesadas? Las que ya están en cola no se cancelan.")) return;
            setBusy(true);
            try {
              await api("invite/batch-cancel", { id: plan.batch!.id });
              setNotice("Se cancelaron las invitaciones que aún no se habían puesto en cola.");
              await load();
              await refresh();
            } catch (error) {
              setNotice((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}>Cancelar tanda</button>
        </>
      ) : (
        <>
          <button type="button" disabled={busy || !plan || plan.count === 0} onClick={async () => {
            if (!plan || !confirm(`Vas a programar ${plan.count} invitaciones, en tandas de hasta ${plan.dailyLimit} por día. ¿Confirmar?`)) return;
            setBusy(true);
            try {
              const result = await api<{ count: number }>("invite/batch-schedule", { fingerprint: plan.fingerprint });
              setNotice(`${result.count} invitaciones programadas.`);
              await load();
              await refresh();
            } catch (error) {
              setNotice((error as Error).message);
              await load().catch((loadError: Error) => setNotice(loadError.message));
            } finally {
              setBusy(false);
            }
          }}>Invitar a todas las pendientes</button>
          {plan && <p>
            {plan.count} disponibles · {plan.todayQueued} de {plan.dailyLimit} puestas en cola hoy.
            {plan.excluded > 0 && ` ${plan.excluded} no disponibles por envío reciente, email o cuenta para revisar.`}
          </p>}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
function Pending({
  data,
  cmd,
  select,
  sell,
  redeem,
  refresh,
}: {
  data: View;
  cmd: Command;
  select: (id: string) => void;
  sell: (id: string, voucherId?: string) => void;
  redeem: (id: string) => void;
  refresh: () => Promise<void>;
}) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [notice, setNotice] = useState(""),
    [reviewTicket, setReviewTicket] = useState(""),
    [reviewed, setReviewed] = useState(false);
  const admin = data.actor.role === "admin";
  type PendingItem = {
    id: string;
    cid: string;
    type: string;
    title: string;
    detail: string;
    at: string;
    action: string;
    voucherId?: string;
  };
  const items: PendingItem[] = [
    ...data.submissions
      .filter((t) => ["pending", "more"].includes(t.status))
      .map((t) => ({
        id: t.id,
        cid: t.customerId,
        type: "purchase",
        title: t.status === "more" ? "Falta información" : "Compra por aprobar",
        detail: `${t.pdv}-${t.number} · ${cash(t.amount)} · cargada por la clienta`,
        at: t.createdAt,
        action: "Ver foto",
      })),
    ...data.vouchers
      .filter(
        (v) =>
          v.status === "redeemed" &&
          !v.purchaseId &&
          !data.submissions.some(
            (t) =>
              t.voucherId === v.id && ["pending", "more"].includes(t.status),
          ),
      )
      .map((v) => ({
        id: v.id,
        cid: v.customerId,
        type: "purchase",
        title: "Falta cargar la compra",
        detail: `${cash(v.amount)} · ${v.code}`,
        at: v.redeemedAt || v.createdAt || data.now,
        action: "Cargar compra",
        voucherId: v.id,
      })),
    ...data.vouchers
      .filter((v) => v.status === "requested")
      .map((v) => ({
        id: v.id,
        cid: v.customerId,
        type: "voucher",
        title: "Voucher solicitado",
        detail: `${cash(v.amount)} · ${v.code}`,
        at: v.requestedAt!,
        action: "Canjear en caja",
      })),
    ...data.customers
      .filter((c) => ["approval", "pending"].includes(c.status))
      .map((c) => ({
        id: c.id,
        cid: c.id,
        type: c.status,
        title:
          c.status === "approval"
            ? "Nueva solicitud de registro"
            : c.lastInvite ? "Enlace generado, sin activar" : "Sin invitar",
        detail:
          c.status === "approval"
            ? "Revisar datos y habilitar el acceso"
            : c.lastInvite
              ? "Pendiente de activar desde el enlace"
              : "Todavía no se generó una invitación",
        at: c.joined,
        action: c.status === "approval" ? "Revisar registro" : "Ver ficha",
      })),
    ...data.customers
      .filter((c) => c.stale)
      .map((c) => ({
        id: "stale-" + c.id,
        cid: c.id,
        type: "stale",
        title: "Cuenta sin actualizar",
        detail: `Última actualización: ${date(c.account.updatedAt)}`,
        at: c.account.updatedAt,
        action: "Actualizar cuenta",
      })),
    ...(admin
      ? data.customers
          .filter((c) => c.pendingEmailChange)
          .map((c) => ({
            id: "email-" + c.id,
            cid: c.id,
            type: "email",
            title: "Cambio de email por aprobar",
            detail: `${c.pendingEmailChange!.previousEmail} → ${c.pendingEmailChange!.email}`,
            at: c.pendingEmailChange!.requestedAt,
            action: "Revisar",
          }))
      : []),
    ...(admin
      ? data.purchases
          .filter((p) => p.status === "annul_pending")
          .map((p) => ({
            id: p.id,
            cid: p.customerId,
            type: "annul",
            title: "Anulación por aprobar",
            detail: `Ticket ${p.ticket} · ${p.reason}`,
            at: p.createdAt,
            action: "Revisar compra",
          }))
      : []),
    ...(admin
      ? data.customers
          .filter((c) => c.accountStatus === "Vencida")
          .map((c) => ({
            id: "overdue-" + c.id,
            cid: c.id,
            type: "overdue",
            title: "Saldo en más de 90 días",
            detail: "Revisar cuenta; el bloqueo es manual",
            at: c.account.updatedAt,
            action: "Ver ficha",
          }))
      : []),
  ];
  const age = (s: string) =>
    Math.max(0, Math.floor((Date.parse(data.now) - Date.parse(s)) / 864e5));
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const visible = items
    .filter(
      (i) =>
        (filter === "all" ? i.type !== "pending" : i.type === filter) &&
        norm(
          `${data.customers.find((c) => c.id === i.cid)?.name} ${i.title} ${i.detail}`,
        ).includes(norm(query)),
    )
    .sort((a, b) => a.at.localeCompare(b.at));
  const types = [
    ["all", "Todos"],
    ["purchase", "Compras"],
    ["voucher", "Vouchers"],
    ["approval", "Registros"],
    ["pending", "Sin activar"],
    ["stale", "Cuentas"],
    ...(admin
      ? [
          ["annul", "Anulaciones"],
          ["email", "Cambios de email"],
          ["overdue", "+90 días"],
        ]
      : []),
  ];
  return (
    <>
      <div className="row">
        <button onClick={() => void refresh()}>
          <Clock size={16} />
          Actualizar
        </button>
        <button onClick={() => setReviewed(true)}>Ver compras revisadas</button>
        {admin && filter === "pending" && <InvitationBatches refresh={refresh} />}
      </div>
      <section className="card pending-card">
        <div className="search">
          <Search size={18} />
          <input
            aria-label="Buscar pendientes"
            placeholder="Buscar por clienta, código de voucher o ticket…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              className="icon"
              onClick={() => setQuery("")}
              aria-label="Limpiar búsqueda"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className="filter-chips">
          {types.map(([key, name]) => (
            <button
              className={filter === key ? "selected" : ""}
              key={key}
              onClick={() => setFilter(key)}
            >
              {name}
              <span>
                {key === "all"
                  ? items.filter((i) => i.type !== "pending").length
                  : items.filter((i) => i.type === key).length}
              </span>
            </button>
          ))}
        </div>
        {notice && <div className="note">{notice}</div>}
        <div className="pending-list">
          {visible.map((i) => {
            const c = data.customers.find((c) => c.id === i.cid)!;
            return (
              <article
                key={i.id}
                className={"pending-item " + ((i.voucherId ? age(i.at) >= (data.config.teamUrgentDays ?? 7) : age(i.at) > 7) ? "old" : "")}
              >
                <div className={"round-icon " + i.type}>
                  {i.type === "voucher" ? (
                    <Ticket size={20} />
                  ) : i.type === "approval" ? (
                    <Users size={20} />
                  ) : (
                    <Clock size={20} />
                  )}
                </div>
                <div className="pending-info">
                  <div className="row">
                    <strong>{c.name}</strong>
                    <span className="tiny-label">{i.title}</span>
                  </div>
                  <p>{i.detail}</p>
                  <small className={(i.voucherId ? age(i.at) >= (data.config.teamUrgentDays ?? 7) : age(i.at) > 7) ? "red" : "muted"}>
                    {`Hace ${age(i.at)} días`}
                  </small>
                </div>
                <div className="pending-actions">
                  {i.type === "email" && admin ? (
                    <>
                      <button className="small" onClick={() => {
                        if (confirm(`¿Aprobar el cambio de email de ${c.name}? Se cerrarán sus sesiones activas.`))
                          void cmd("customer.email.approve", { customerId: c.id });
                      }}>Aprobar</button>
                      <button className="small" onClick={() => {
                        if (confirm(`¿Rechazar el cambio de email de ${c.name}?`))
                          void cmd("customer.email.reject", { customerId: c.id });
                      }}>Rechazar</button>
                    </>
                  ) : i.type === "approval" && data.actor.role === "admin" ? (
                    <>
                      <ApproveRegistration cid={i.cid} cmd={cmd} />
                      <button className="small" onClick={() => select(i.cid)}>
                        Revisar
                      </button>
                    </>
                  ) : (
                    <button
                      className="small"
                      onClick={() =>
                        i.type === "purchase"
                          ? i.voucherId
                            ? sell(i.cid, i.voucherId)
                            : setReviewTicket(i.id)
                          : i.type === "voucher"
                            ? redeem(i.id)
                            : select(i.cid)
                      }
                    >
                      {i.action}
                      <ArrowRight size={15} />
                    </button>
                  )}
                  {i.type === "pending" && (
                    <button
                      className="text small"
                      onClick={async () => {
                        try {
                          await api("invite", { customerId: i.cid });
                          setNotice("Invitación en la cola de email.");
                        } catch (e) {
                          setNotice((e as Error).message);
                        }
                      }}
                    >
                      {data.customers.find((customer) => customer.id === i.cid)?.lastInvite
                        ? "Reenviar invitación"
                        : "Enviar invitación"}
                    </button>
                  )}
                  {i.voucherId && admin && (
                    <button
                      className="text small"
                      onClick={() => {
                        if (
                          confirm(
                            "¿Anular este canje? El voucher volverá a estar disponible si todavía está vigente.",
                          )
                        )
                          void cmd("voucher.redemption_cancel", {
                            id: i.voucherId,
                          });
                      }}
                    >
                      Anular canje
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {!visible.length && (
            <Empty>
              {query || filter !== "all"
                ? "No hay pendientes con estos filtros."
                : "¡Todo al día! No hay pendientes para resolver."}
            </Empty>
          )}
        </div>
      </section>
      {reviewTicket && (
        <Modal title="Revisar compra" close={() => setReviewTicket("")}>
          <TicketRequests
            data={data}
            ticketId={reviewTicket}
            cmd={async (action, input) => {
              const ok = await cmd(action, input);
              if (ok && action === "ticket.resolve") setReviewTicket("");
              return ok;
            }}
          />
        </Modal>
      )}
      {reviewed && (
        <Modal title="Compras revisadas" close={() => setReviewed(false)}>
          <TicketRequests data={data} cmd={cmd} reviewedOnly />
        </Modal>
      )}
    </>
  );
}
function RedeemVoucher({
  data,
  cmd,
  id,
  close,
  sell,
}: {
  data: View;
  cmd: Command;
  id: string;
  close: () => void;
  sell: (customerId: string, voucherId: string) => void;
}) {
  const [showCode, setShowCode] = useState(false),
    [authorize, setAuthorize] = useState(false),
    [busy, setBusy] = useState(false);
  const voucher = data.vouchers.find((v) => v.id === id);
  const customer = data.customers.find((c) => c.id === voucher?.customerId);
  if (!voucher || !customer) return null;
  const restricted = ["Vencida", "Bloqueada"].includes(customer.accountStatus);
  const valid =
    customer.status === "active" &&
    ["available", "requested"].includes(voucher.status) &&
    voucher.expires > data.now &&
    (!voucher.requestExpires || voucher.requestExpires > data.now);
  const barcode = (data.config as Config).barcodeImages?.[
    String(voucher.amount)
  ];
  async function redeemNow(loadPurchase: boolean) {
    setBusy(true);
    if (
      await cmd("voucher.redeem", {
        id,
        authorizeAccount: restricted && authorize,
      })
    ) {
      close();
      if (loadPurchase) sell(customer!.id, id);
    }
    setBusy(false);
  }
  return (
    <Modal title="Canjear en caja" close={close}>
      <h2>{customer.name}</h2>
      <p>
        {voucher.percent ? `${voucher.percent}%` : cash(voucher.amount)} ·{" "}
        {voucher.code}
      </p>
      <p>
        Compra mínima {cash(voucher.min)} · Vence{" "}
        {date(voucher.requestExpires || voucher.expires)}
      </p>
      {!valid && <p className="note bad">Voucher vencido o no disponible.</p>}
      {restricted && (
        <div className="note warn">
          Cuenta corriente {customer.accountStatus.toLowerCase()}.
          {data.actor.role === "admin" && (
            <CheckBox checked={authorize} onChange={setAuthorize}>
              Ya regularizó su cuenta: autorizo el canje.
            </CheckBox>
          )}
        </div>
      )}
      <button type="button" onClick={() => setShowCode(true)}>
        Ver código
      </button>
      {showCode &&
        (barcode ? (
          <img
            src={barcode}
            alt={`Código de barras de ${cash(voucher.amount)}`}
            style={{ display: "block", maxWidth: "100%", margin: "16px auto" }}
          />
        ) : (
          <p className="note warn">
            Falta cargar el código de barras de este voucher.
          </p>
        ))}
      <div className="row">
        <button
          className="primary"
          type="button"
          disabled={
            busy ||
            !valid ||
            (restricted && (data.actor.role !== "admin" || !authorize))
          }
          onClick={() => void redeemNow(true)}
        >
          Ya lo escaneé, cargar la compra
        </button>
        <button
          type="button"
          disabled={
            busy ||
            !valid ||
            (restricted && (data.actor.role !== "admin" || !authorize))
          }
          onClick={() => void redeemNow(false)}
        >
          Dejar la compra para después
        </button>
      </div>
    </Modal>
  );
}
function Stat({
  title,
  value,
  icon,
}: {
  title: string;
  value: ReactNode;
  icon: ReactNode;
}) {
  return (
    <section className="stat">
      <div>
        <span>{title}</span>
        <b>{value}</b>
      </div>
      <div className="round-icon">{icon}</div>
    </section>
  );
}

function useCustomerSearch(data: View, q: string) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    let valid = true;
    if (q.trim().length < 2) {
      setIds([]);
      return;
    }
    const timer = setTimeout(() => {
      api<string[]>("customers/search?q=" + encodeURIComponent(q))
        .then((x) => {
          if (valid) setIds(x);
        })
        .catch(() => {
          if (valid) setIds([]);
        });
    }, 250);
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [q]);
  return data.customers.filter(
    (c) =>
      ids.includes(c.id) ||
      (c.name + " " + c.phone + " " + c.email)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .includes(
          q
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase(),
        ),
  );
}

function Customers({
  data,
  cmd,
  select,
}: {
  data: View;
  cmd: Command;
  select: (id: string) => void;
}) {
  const [q, setQ] = useState(""),
    [status, setStatus] = useState("all"),
    [accountFilter, setAccountFilter] = useState("all"),
    [expiringOnly, setExpiringOnly] = useState(false),
    [sort, setSort] = useState<"name" | "points" | "joined">("name"),
    [descending, setDescending] = useState(false),
    [page, setPage] = useState(0),
    [add, setAdd] = useState(false);
  const now = Date.now();
  const expiringCustomers = new Set(
    data.lots
      .filter(
        (lot) =>
          !lot.expired &&
          lot.remaining > 0 &&
          Date.parse(lot.expires) > now &&
          Date.parse(lot.expires) <= now + 30 * 24 * 60 * 60 * 1000,
      )
      .map((lot) => lot.customerId),
  );
  const rows = useCustomerSearch(data, q)
    .filter(
      (c) =>
        (status === "all" || c.status === status) &&
        (accountFilter === "all" ||
          (accountFilter === "with"
            ? !!c.hasAccount
            : c.accountStatus === accountFilter)) &&
        (!expiringOnly || expiringCustomers.has(c.id)),
    )
    .sort((a, b) => {
      const value =
        sort === "points"
          ? a.points - b.points
          : sort === "joined"
            ? a.joined.localeCompare(b.joined)
            : a.name.localeCompare(b.name, "es", { sensitivity: "base" });
      return (descending ? -1 : 1) * value;
    });
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / 50) - 1),
  );
  const pageRows = rows.slice(currentPage * 50, currentPage * 50 + 50);
  const sortBy = (key: typeof sort) => {
    setDescending(sort === key ? !descending : false);
    setSort(key);
    setPage(0);
  };
  useEffect(() => setPage(0), [q, status, accountFilter, expiringOnly]);
  return (
    <>
      <button className="primary" onClick={() => setAdd(true)}>
        <Plus size={17} />
        Nueva clienta
      </button>
      <section className="card">
        <div className="toolbar">
          <div className="search">
            <Search size={18} />
            <input
              aria-label="Buscar clientas"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por apellido, nombre, email o celular"
            />
          </div>
          <select
            aria-label="Estado del Club"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Club: todas</option>
            {["active", "pending", "approval", "blocked"].map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
          <select
            aria-label="Cuenta corriente"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
          >
            <option value="all">Cuenta corriente: todas</option>
            <option value="with">Con cuenta corriente</option>
            <option value="Activa">Activa</option>
            <option value="Vencida">Vencida</option>
            <option value="Bloqueada">Bloqueada</option>
            <option value="Sin cuenta corriente">Sin cuenta corriente</option>
          </select>
          <label className="check">
            <input
              type="checkbox"
              checked={expiringOnly}
              onChange={(e) => setExpiringOnly(e.target.checked)}
            />
            Puntos por vencer
          </label>
          <button
            type="button"
            className="text"
            onClick={() => {
              setQ("");
              setStatus("all");
              setAccountFilter("all");
              setExpiringOnly(false);
            }}
          >
            Limpiar filtros
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="text"
                    onClick={() => sortBy("name")}
                  >
                    Clienta
                  </button>
                </th>
                <th>Club</th>
                <th>
                  <button
                    type="button"
                    className="text"
                    onClick={() => sortBy("points")}
                  >
                    Puntos
                  </button>
                </th>
                <th>Cuenta corriente</th>
                <th>
                  <button
                    type="button"
                    className="text"
                    onClick={() => sortBy("joined")}
                  >
                    Alta
                  </button>
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pageRows.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => select(c.id)}
                  style={{ cursor: "pointer" }}
                >
                  <td>
                    <strong>{c.name}</strong>
                    <small>{c.email || "Sin email"}</small>
                  </td>
                  <td>
                    <Pill value={c.status} />
                  </td>
                  <td>
                    <b>{c.points}</b>
                    {c.pendingPoints > 0 && (
                      <small>{c.pendingPoints} pendientes</small>
                    )}
                  </td>
                  <td>
                    {c.hasAccount ? <Pill value={c.accountStatus} /> : "—"}
                  </td>
                  <td>{date(c.joined)}</td>
                  <td>
                    <button
                      className="text"
                      aria-label={`Ver ficha de ${c.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        select(c.id);
                      }}
                    >
                      <ArrowRight size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty>No hay clientas con estos filtros.</Empty>}
        {rows.length > 0 && (
          <div className="row">
            <span>
              Mostrando {currentPage * 50 + 1} a{" "}
              {Math.min((currentPage + 1) * 50, rows.length)} de {rows.length}{" "}
              clientas
            </span>
            <button
              type="button"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={(currentPage + 1) * 50 >= rows.length}
              onClick={() => setPage(currentPage + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
      {add && (
        <Modal title="Nueva clienta" close={() => setAdd(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await cmd(
                  "customer.create",
                  (() => {
                    const f = Object.fromEntries(new FormData(e.currentTarget));
                    return { ...f, name: `${f.lastName}, ${f.firstName}` };
                  })(),
                )
              )
                setAdd(false);
            }}
          >
            <Field label="Apellido">
              <input name="lastName" required />
            </Field>
            <Field label="Nombre">
              <input name="firstName" required />
            </Field>
            <Field label="DNI (opcional, uso interno)">
              <input name="dni" inputMode="numeric" />
            </Field>
            <Field label="Celular">
              <input name="phone" type="tel" />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required />
            </Field>
            <Field label="Cumpleaños (DD/MM)">
              <input name="birthday" placeholder="19/04" />
            </Field>
            {data.actor.role === "admin" && (
              <Field label="¿Tiene cuenta corriente?">
                <select name="hasAccount" defaultValue="false">
                  <option value="false">No</option>
                  <option value="true">Sí</option>
                </select>
              </Field>
            )}
            <Field label="Nombre en Ninox">
              <input name="ninox" />
            </Field>
            <p className="note">
              Recibirá una invitación para crear su contraseña y activar la
              cuenta. Las compras se registran y sus puntos se acreditan si
              activa dentro de 30 días.
            </p>
            <button className="primary">Crear clienta</button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Sale({
  data,
  cmd,
  initial,
  initialVoucher,
}: {
  data: View;
  cmd: Command;
  initial: string;
  initialVoucher: string;
}) {
  const cfg = data.config as Config;
  const [cid, setCid] = useState(initial),
    [q, setQ] = useState(""),
    [pdv, setPdv] = useState(defaultPointOfSale(cfg.pdv, cfg.defaultPdv)),
    [number, setNumber] = useState(""),
    [amount, setAmount] = useState(""),
    [voucher, setVoucher] = useState(initialVoucher),
    [done, setDone] = useState(false),
    [doneReview, setDoneReview] = useState(false),
    [confirm, setConfirm] = useState(false),
    [authorizeAccount, setAuthorizeAccount] = useState(false),
    [busy, setBusy] = useState(false);
  const [campaignPreview, setCampaignPreview] = useState<{
    customerId: string;
    campaigns: { name: string; multiplier: number }[];
    error?: string;
  } | null>(null);
  const [campaignRetry, setCampaignRetry] = useState(0);
  useEffect(() => {
    if (!cid) return;
    let active = true;
    setCampaignPreview(null);
    api<{ name: string; multiplier: number }[]>(
      `campaigns/eligible?customerId=${encodeURIComponent(cid)}`,
    ).then(
      (campaigns) => active && setCampaignPreview({ customerId: cid, campaigns }),
      (error: Error) => active && setCampaignPreview({ customerId: cid, campaigns: [], error: error.message }),
    );
    return () => { active = false; };
  }, [cid, data.now, campaignRetry]);
  const c = data.customers.find((c) => c.id === cid);
  const accountRestricted =
    !!c && ["Vencida", "Bloqueada"].includes(c.accountStatus);
  const matched = useCustomerSearch(data, q);
  const options = data.vouchers.filter(
    (v) =>
      v.customerId === cid &&
      ((["available", "requested"].includes(v.status) &&
        v.expires > data.now) ||
        (v.status === "redeemed" &&
          !v.purchaseId &&
          !data.submissions.some(
            (t) =>
              t.voucherId === v.id && ["pending", "more"].includes(t.status),
          ))),
  );
  const catalogIndex = voucher.startsWith("catalog:")
    ? Number(voucher.slice(8))
    : undefined;
  const cat =
    catalogIndex !== undefined ? cfg.catalog[catalogIndex] : undefined;
  const v = cat
    ? {
        amount: cat.amount,
        min: cat.min,
        cost: cat.points,
        percent: undefined,
        code: "canje de " + cat.points + " puntos",
      }
    : options.find((v) => v.id === voucher);
  const {
    paid,
    amount: equivalent,
    discount,
  } = purchaseTotals(Number(amount) || 0, v);
  const pendingVoucher = options.find(
    (item) => item.id === voucher && item.status === "redeemed",
  );
  const needsReview = !!pendingVoucher && equivalent < pendingVoucher.min;
  const previewReady = campaignPreview?.customerId === cid && !campaignPreview.error;
  const mult = previewReady ? campaignPreview.campaigns[0]?.multiplier || 1 : 1;
  const points =
    c?.status === "active"
      ? (cfg.rounding === "down"
          ? Math.floor
          : cfg.rounding === "up"
            ? Math.ceil
            : Math.round)(paid / 1000) *
        cfg.per1000 *
        mult
      : 0;
  const suggested = options
    .filter((v) => v.min <= purchaseTotals(Number(amount) || 0, v).amount)
    .sort((a, b) => b.amount - a.amount)[0];
  return (
    <>
      {done && (
        <div className="note good">
          <CheckCircle2 size={20} />
          {doneReview
            ? "Compra enviada para revisión de la administradora. Los puntos se acreditarán al aprobarla."
            : "Compra registrada. Los puntos y el voucher ya están actualizados."}
        </div>
      )}
      <div className="sale-grid">
        <section className="card">
          <h2>1. Elegí la clienta</h2>
          <div className="search">
            <Search size={18} />
            <input
              aria-label="Buscar clienta para compra"
              placeholder="Apellido, nombre, email o celular"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div
            className="client-search-results"
            role="listbox"
            aria-label="Resultados de clientas"
          >
            {matched.slice(0, 15).map((x) => (
              <button
                role="option"
                aria-selected={cid === x.id}
                key={x.id}
                className={cid === x.id ? "selected" : ""}
                onClick={() => {
                  setCid(x.id);
                  setQ(x.name);
                  setVoucher("");
                  setAuthorizeAccount(false);
                  setDone(false);
                }}
              >
                <strong>{x.name}</strong>
                <small>
                  {x.email} · {labels[x.status]}
                </small>
              </button>
            ))}
            {!matched.length && (
              <p>
                No hay coincidencias. Podés cargar una clienta desde Clientas →
                Nueva clienta.
              </p>
            )}
          </div>
          {c && (
            <div className="note subtle">
              <Pill value={c.status} />
              {c.points} puntos disponibles
            </div>
          )}
          {accountRestricted && (
            <div className="note warn">
              <p>Cuenta corriente {c?.accountStatus.toLowerCase()}.</p>
              {data.actor.role === "admin" ? (
                <CheckBox
                  checked={authorizeAccount}
                  onChange={setAuthorizeAccount}
                >
                  Ya regularizó su cuenta: autorizo cargar la compra.
                </CheckBox>
              ) : (
                <p>
                  Consultá a la administradora para autorizar esta operación.
                </p>
              )}
            </div>
          )}
          <div className="separator" />
          <h2>2. Datos de la compra</h2>
          <div className="two-col">
            <Field label="Punto de venta">
              <select value={pdv} onChange={(e) => setPdv(e.target.value)}>
                {cfg.pdv.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Número de ticket">
              <input
                inputMode="numeric"
                maxLength={8}
                value={number}
                onChange={(e) => {
                  setNumber(e.target.value.replace(/\D/g, "").slice(0, 8));
                  setDone(false);
                }}
                onBlur={() => {
                  if (number) setNumber(number.padStart(8, "0"));
                }}
                placeholder="572"
              />
            </Field>
          </div>
          <small className="muted mono">
            Ticket completo: {pdv}-{number.padStart(8, "0")}
          </small>
          <Field label="Total pagado (como figura en el ticket)">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setDone(false);
              }}
              placeholder="0"
            />
          </Field>
          <small className="muted">
            {c?.hasAccount
              ? "Ingresá el importe con el descuento de cuenta corriente ya aplicado,"
              : "Ingresá el importe efectivamente pagado,"}
            si corresponde.
          </small>
          <div className="separator" />
          <h2>3. Voucher (opcional)</h2>
          <Field label="Se puede usar uno solo por compra">
            <select
              value={voucher}
              onChange={(e) => setVoucher(e.target.value)}
              disabled={c?.status !== "active"}
            >
              <option value="">Sin voucher</option>
              {cfg.catalog.map((cat, i) =>
                cat.enabled !== false &&
                c &&
                cat.points <= c.points &&
                purchaseTotals(Number(amount) || 0, cat).amount >= cat.min ? (
                  <option key={"catalog:" + i} value={"catalog:" + i}>
                    {cat.points} puntos por {cash(cat.amount)} · mín.{" "}
                    {cash(cat.min)}
                  </option>
                ) : null,
              )}
              {options.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.percent ? `${v.percent}%` : cash(v.amount)} ·{" "}
                  {labels[v.kind]} · mín. {cash(v.min)} · {date(v.expires)}
                </option>
              ))}
            </select>
          </Field>
          {suggested && c?.status === "active" && (
            <button
              className="suggestion"
              onClick={() => setVoucher(suggested.id)}
            >
              <Gift size={18} />
              El que más descuenta: {cash(suggested.amount)}{" "}
              <ArrowRight size={16} />
            </button>
          )}
        </section>
        <section className="card summary-card">
          <h2>Resumen de la compra</h2>
          <div className="receipt-icon">
            <ShoppingBag size={38} strokeWidth={1.2} />
          </div>
          <div className="line-item">
            <span>Clienta</span>
            <strong>{c?.name || "Sin seleccionar"}</strong>
          </div>
          <div className="line-item">
            <span>Voucher usado</span>
            <strong>− {cash(discount)}</strong>
          </div>
          <div className="line-item total">
            <span>Total pagado</span>
            <strong>{cash(Math.max(0, paid) || 0)}</strong>
          </div>
          {v && equivalent >= v.min && (
            <p className="muted">Cumple la compra mínima de {cash(v.min)}.</p>
          )}
          <div className="earned">
            <Heart size={19} />
            {cid && !previewReady ? "Calculando puntos…" : <>Suma <b>{Math.max(0, points) || 0} puntos</b></>}
          </div>
          {campaignPreview?.error && <p className="note warn">No se pudo calcular la campaña: {campaignPreview.error}. <button onClick={() => setCampaignRetry((value) => value + 1)}>Reintentar</button></p>}
          {previewReady && campaignPreview.campaigns.length > 0 && (
            <p>Estimación con puntos x{mult}: {campaignPreview.campaigns.map((campaign) => campaign.name).join(", ")}.</p>
          )}
          {c && c.status !== "active" && (
            <p className="note warn">
              La compra se registra. Si activa su cuenta dentro de 30 días,
              recibirá los puntos con vencimiento desde la fecha del ticket. Por
              ahora no puede canjear.
            </p>
          )}
          {v && equivalent < v.min && (
            <p className="note warn">
              {needsReview
                ? "La compra quedará en revisión de la administradora."
                : `La compra mínima es ${cash(v.min)}.`}
            </p>
          )}
          <button
            className="primary full"
            disabled={
              !cid ||
              !previewReady ||
              !number ||
              !amount ||
              paid <= 0 ||
              (!!v && equivalent < v.min && !needsReview) ||
              (accountRestricted &&
                (data.actor.role !== "admin" || !authorizeAccount)) ||
              done
            }
            onClick={() => setConfirm(true)}
          >
            Revisar y registrar <ArrowRight size={17} />
          </button>
        </section>
      </div>
      {confirm && (
        <Modal title="Confirmar compra" close={() => setConfirm(false)}>
          <p>
            {c?.name} · Ticket{" "}
            <b>
              {pdv}-{number.padStart(8, "0")}
            </b>
          </p>
          <h1>{cash(paid)}</h1>
          <p>
            {needsReview
              ? "La compra requiere aprobación de la administradora. "
              : ""}
            Se acreditarán aproximadamente {points} puntos según las campañas vigentes al registrar la compra.
            {v && !pendingVoucher ? ` Se canjeará ${v.code}.` : ""}
            {cat ? ` Se descontarán ${cat.points} puntos.` : ""}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const input = {
                customerId: cid,
                pdv,
                number,
                amount: Number(amount),
                voucherId:
                  catalogIndex === undefined ? voucher || undefined : undefined,
                catalogIndex,
                accepted: true,
                authorizeAccount: accountRestricted && authorizeAccount,
              };
              if (
                await cmd(
                  needsReview ? "ticket.submitStaff" : "purchase.create",
                  needsReview
                    ? { ...input, date: data.now.slice(0, 10) }
                    : input,
                )
              ) {
                setDoneReview(needsReview);
                setDone(true);
                setConfirm(false);
              }
              setBusy(false);
            }}
          >
            Confirmar registro
          </button>
        </Modal>
      )}
    </>
  );
}
function CustomerDetail({
  data,
  cid,
  cmd,
  close,
  sell,
  redeem,
}: {
  data: View;
  cid: string;
  cmd: Command;
  close: () => void;
  sell: (id: string) => void;
  redeem: (id: string) => void;
}) {
  const c = data.customers.find((c) => c.id === cid)!;
  const [tab, setTab] = useState("overview"),
    [action, setAction] = useState<any>(null),
    [notice, setNotice] = useState(""),
    [editingDetails, setEditingDetails] = useState(false),
    [authorizeAccount, setAuthorizeAccount] = useState(false);
  if (!c) return null;
  const bands = ("bands" in c.account ? c.account.bands : []) as number[];
  const admin = data.actor.role === "admin";
  const accountRestricted = ["Vencida", "Bloqueada"].includes(c.accountStatus);
  const purchases = data.purchases
    .filter((p) => p.customerId === cid)
    .slice()
    .reverse();
  const nameParts = c.name.includes(",")
    ? c.name.split(",").map((part) => part.trim())
    : [c.name.trim().split(/\s+/).slice(-1).join(" "), c.name.trim().split(/\s+/).slice(0, -1).join(" ")];
  return (
    <Modal title={c.name} close={() => {
      if (!editingDetails || confirm("¿Descartar los cambios de datos?")) close();
    }}>
      <div className="row">
        <span>Club: <Pill value={c.status} /></span>
        <span>Cta. cte.: <Pill value={c.accountStatus} /></span>
        <span>
          {c.points} puntos · {c.pendingPoints} pendientes
        </span>
      </div>
      <div className="filter-chips">
        {[
          ["overview", "Datos"],
          ["purchases", "Compras"],
          ["vouchers", "Vouchers"],
          ["account", "Cuenta"],
          ["history", "Movimientos"],
        ].map(([key, title]) => (
          <button
            key={key}
            className={tab === key ? "selected" : ""}
            onClick={() => {
              if (editingDetails && key !== tab && !confirm("¿Descartar los cambios de datos?")) return;
              if (key !== tab) setEditingDetails(false);
              setTab(key);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {notice && <div className="note">{notice}</div>}
      {tab === "overview" && (
        <>
          <p>
            {c.email || "Sin email"}
            <br />
            {c.phone}
            <br />
            Cumpleaños: {c.birthday || "Sin completar"}
          </p>
          <p className="muted">
            Bases aceptadas: {date(c.acceptedAt)}
            {c.acceptedAt && <> · versión {c.termsVersion || "No registrada"}</>}
            <br />
            Privacidad: versión {c.privacyVersion || "No registrada"}
            <br />
            Email: {c.emailConsent ? "Acepta" : "No acepta"} · WhatsApp:{" "}
            {c.whatsappConsent ? "Acepta" : "No acepta"}
          </p>
          {editingDetails ? (
            <form onSubmit={async (event) => {
              event.preventDefault();
              const values = Object.fromEntries(new FormData(event.currentTarget));
              if (await cmd("customer.details", { customerId: cid, ...values })) {
                setEditingDetails(false);
                setNotice("Datos actualizados.");
              }
            }}>
              <div className="two-col">
                <Field label="Nombre"><input name="firstName" required defaultValue={c.firstName || nameParts[1]} /></Field>
                <Field label="Apellido"><input name="lastName" required defaultValue={c.lastName || nameParts[0]} /></Field>
                <Field label="Celular con código de área"><input name="phone" defaultValue={c.phone} placeholder="+54 9 261 555-1234" /></Field>
                <Field label="Cumpleaños (DD/MM)"><input name="birthday" defaultValue={c.birthday} placeholder="DD/MM" /></Field>
                <Field label="Nombre en Ninox"><input name="ninox" maxLength={200} defaultValue={c.ninox} /></Field>
              </div>
              <div className="row">
                <button className="primary" type="submit">Guardar datos</button>
                <button type="button" onClick={() => { if (confirm("¿Descartar los cambios de datos?")) setEditingDetails(false); }}>Cancelar</button>
              </div>
            </form>
          ) : <button type="button" onClick={() => setEditingDetails(true)}>Editar datos</button>}
          {c.pendingEmailChange ? (
            <p className="note warn">Cambio de email pendiente de aprobación: {c.pendingEmailChange.email}.</p>
          ) : !admin && (
            <form onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const values = new FormData(form);
              if (await cmd("customer.email.request", { customerId: cid, email: values.get("email") })) {
                form.reset();
                setNotice("Solicitud enviada a administración.");
              }
            }}>
              <Field label="Solicitar cambio de email"><input name="email" type="email" required /></Field>
              <button type="submit">Solicitar aprobación</button>
            </form>
          )}
          {c.status === "active" && (
            <section className="card">
              <h3>Canjear puntos en el local</h3>
              {accountRestricted && (
                <div className="note warn">
                  Cuenta corriente {c.accountStatus.toLowerCase()}.
                  {admin && (
                    <CheckBox
                      checked={authorizeAccount}
                      onChange={setAuthorizeAccount}
                    >
                      Ya regularizó su cuenta: autorizo el canje.
                    </CheckBox>
                  )}
                </div>
              )}
              {data.config.catalog.map((v, i) =>
                v.enabled !== false && v.points <= c.points ? (
                  <button
                    key={i}
                    disabled={
                      accountRestricted && (!admin || !authorizeAccount)
                    }
                    onClick={() => {
                      if (
                        confirm(
                          `Se descontarán ${v.points} puntos por un voucher de ${cash(v.amount)}. Compra mínima ${cash(v.min)}. ¿Confirmar canje?`,
                        )
                      )
                        void cmd("voucher.request", {
                          customerId: cid,
                          catalogIndex: i,
                          accepted: true,
                          authorizeAccount:
                            accountRestricted && authorizeAccount,
                        });
                    }}
                  >
                    {v.points} puntos → {cash(v.amount)}
                  </button>
                ) : null,
              )}
            </section>
          )}
          <div className="row">
            <button className="primary" onClick={() => sell(cid)}>
              Cargar compra
            </button>
            {admin && c.status === "approval" && (
              <>
                <ApproveRegistration cid={cid} cmd={cmd} />
                <button
                  onClick={() =>
                    setAction({
                      type: "registration.reject",
                      title: "Rechazar registro",
                    })
                  }
                >
                  Rechazar
                </button>
              </>
            )}
            {c.status === "pending" && (
              <button
                onClick={async () => {
                  try {
                    const r = await api("invite", {
                      customerId: cid,
                      copyOnly: true,
                    });
                    await navigator.clipboard.writeText(r.link);
                    setNotice(
                      "Enlace de activación copiado. Vence en 48 horas.",
                    );
                  } catch (e) {
                    setNotice((e as Error).message);
                  }
                }}
              >
                Copiar enlace de activación
              </button>
            )}
            {admin && (
              <button
                onClick={() => {
                  const email = prompt("Nuevo email", c.email);
                  if (email)
                    void cmd("customer.email", { customerId: cid, email });
                }}
              >
                Cambiar email
              </button>
            )}
            {admin && (
              <button
                onClick={() =>
                  void cmd("account.toggle", {
                    customerId: cid,
                    enabled: !c.hasAccount,
                  })
                }
              >
                {c.hasAccount
                  ? "Quitar cuenta corriente"
                  : "Habilitar cuenta corriente"}
              </button>
            )}
            {!admin && (
              <button
                onClick={() =>
                  void cmd("account.requested", {
                    customerId: cid,
                    enabled: true,
                  })
                }
              >
                Pidió cuenta corriente
              </button>
            )}
            {c.status === "pending" && c.lastInvite && (
              <p>
                Invitación enviada hace{" "}
                {Math.max(
                  0,
                  Math.floor(
                    (Date.now() - Date.parse(c.lastInvite)) / 86400000,
                  ),
                )}{" "}
                días ·{" "}
                {labels[c.invitationStatus || "pending"] || c.invitationStatus}
              </p>
            )}
            {c.duplicate && (
              <p className="note">
                Coincide el nombre o celular con otra cuenta. Revisá antes de
                aprobar.
              </p>
            )}
            {admin && c.duplicate && !c.acceptedAt && c.status !== "active" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const target = String(
                    new FormData(e.currentTarget).get("target") || "",
                  );
                  const kept = data.customers.find((x) => x.id === target);
                  if (
                    kept &&
                    confirm(
                      `Se conservará ${kept.name} (${kept.email}), se trasladarán los movimientos y se eliminará esta cuenta duplicada sin activar. ¿Confirmar unificación?`,
                    )
                  ) {
                    if (await cmd("customer.merge", { source: cid, target }))
                      close();
                  }
                }}
              >
                <Field label="Unificar duplicado en la cuenta que se conserva">
                  <select name="target" required defaultValue="">
                    <option value="" disabled>
                      Elegí la cuenta a conservar
                    </option>
                    {data.customers
                      .filter(
                        (x) =>
                          x.id !== cid &&
                          ((c.phone && x.phone === c.phone) ||
                            x.name.toLowerCase() === c.name.toLowerCase()),
                      )
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {x.email}
                        </option>
                      ))}
                  </select>
                </Field>
                <p className="muted">
                  Solo cuentas origen sin activar, sin vouchers ni cuenta
                  corriente. Se conserva el acceso de la cuenta destino.
                </p>
                <button type="submit">Revisar y unificar</button>
              </form>
            )}
            {c.status !== "approval" && (
              <button
                onClick={async () => {
                  try {
                    await api("invite", {
                      customerId: cid,
                      reset: c.status !== "pending",
                    });
                    setNotice("Enlace agregado a la cola de email.");
                  } catch (e) {
                    setNotice((e as Error).message);
                  }
                }}
              >
                {c.status === "pending"
                  ? "Enviar invitación"
                  : "Enviar recuperación"}
              </button>
            )}
            {admin && (
              <>
                <button
                  onClick={() =>
                    setAction({
                      type: "points.adjust",
                      title: "Ajustar puntos",
                    })
                  }
                >
                  Ajustar puntos
                </button>
                {["active", "blocked"].includes(c.status) && (
                  <button
                    className="danger"
                    onClick={() =>
                      setAction({
                        type: "customer.block",
                        title:
                          c.status === "blocked"
                            ? "Desbloquear cuenta"
                            : "Bloquear cuenta",
                      })
                    }
                  >
                    {c.status === "blocked" ? "Desbloquear" : "Bloquear"}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
      {tab === "purchases" && (
        <>
          {purchases.map((p) => (
            <section className="mini-card" key={p.id}>
              <div className="row between">
                <b>{p.ticket}</b>
                <Pill value={p.status} />
              </div>
              <p>
                {date(p.createdAt)} · Pagó {cash(p.paid)} · {p.points} puntos
                {p.multiplierCampaigns?.length ? ` · x${p.multiplierCampaigns[0].multiplier}: ${p.multiplierCampaigns.map((campaign) => campaign.name).join(", ")}` : ""}
              </p>
              {p.status === "active" &&
                (Date.parse(data.now) - Date.parse(p.createdAt)) / 864e5 <=
                  (data.config as Config).annulDays && (
                  <button
                    className="text"
                    onClick={() =>
                      setAction({
                        type: "purchase.annul",
                        id: p.id,
                        title: "Solicitar anulación",
                      })
                    }
                  >
                    Anular compra
                  </button>
                )}
              {p.status === "annul_pending" && admin && (
                <>
                  <p className="note warn">
                    Saldo resultante estimado: {c.points - p.points} puntos. Se
                    restan los puntos de la compra y se rehabilita su voucher si
                    sigue vigente.
                  </p>
                  <div className="row">
                    <button
                      onClick={() =>
                        setAction({
                          type: "annul.approve",
                          id: p.id,
                          title: "Aprobar anulación",
                        })
                      }
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={() => void cmd("annul.reject", { id: p.id })}
                    >
                      Rechazar
                    </button>
                  </div>
                </>
              )}
            </section>
          ))}
          {!purchases.length && <Empty>Sin compras registradas.</Empty>}
        </>
      )}
      {tab === "account" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void cmd("account.update", {
              customerId: cid,
              bands: [0, 1, 2, 3, 4].map((i) => Number(f.get("band" + i))),
            });
          }}
        >
          <div className="row">
            <span>Estado de cuenta corriente:</span>
            <Pill value={c.accountStatus} />
          </div>
          {admin && c.hasAccount && (
            <Field label="Cambiar estado de cuenta corriente">
              <select
                value={c.accountStatus}
                onChange={(e) => {
                  if (
                    confirm(
                      `¿Cambiar el estado de la cuenta a ${e.target.value}?`,
                    )
                  )
                    void cmd("account.state", {
                      customerId: cid,
                      state: e.target.value,
                    });
                }}
              >
                <option value="Activa">Activa</option>
                <option value="Vencida">Vencida</option>
                <option value="Bloqueada">Bloqueada</option>
              </select>
            </Field>
          )}
          <p>
            Saldo total: <b>{cash(bands.reduce((a, b) => a + b, 0))}</b>
          </p>
          <div className="two-col">
            {["15 días", "30 días", "60 días", "90 días", "+90 días"].map(
              (label, i) => (
                <Field label={label} key={label}>
                  <input
                    name={"band" + i}
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!admin || !c.hasAccount}
                    defaultValue={bands[i] || 0}
                  />
                </Field>
              ),
            )}
          </div>
          <small>Actualizado el {date(c.account.updatedAt)}</small>
          <button className="primary" disabled={!admin || !c.hasAccount}>
            Actualizar cuenta
          </button>
        </form>
      )}
      {tab === "vouchers" && (
        <>
          {data.vouchers
            .filter((v) => v.customerId === cid)
            .map((v) => (
              <div className="mini-card" key={v.id}>
                <div className="row between">
                  <strong>
                    {cash(v.amount)} · {labels[v.kind]}
                  </strong>
                  <Pill value={v.status} />
                </div>
                <p>
                  {v.code} · Vence {date(v.expires)}
                </p>
                {v.status === "requested" && (
                  <button
                    onClick={() =>
                      setAction({
                        type: "voucher.cancel",
                        id: v.id,
                        title: "Cancelar solicitud de voucher",
                      })
                    }
                  >
                    Cancelar solicitud
                  </button>
                )}
                {["available", "requested"].includes(v.status) && (
                  <button onClick={() => redeem(v.id)}>Canjear en caja</button>
                )}
              </div>
            ))}
        </>
      )}
      {tab === "history" && (
        <History data={data} customerId={cid} />
      )}
      {action && (
        <section className="card soft">
          <h3>{action.title}</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              if (
                await cmd(action.type, {
                  ...f,
                  id: action.id,
                  customerId: cid,
                  points: Number(f.points),
                  blocked: c.status !== "blocked",
                  penalty: f.penalty === "on",
                })
              )
                setAction(null);
            }}
          >
            <Field label="Motivo">
              <textarea name="reason" required minLength={3} />
            </Field>
            {action.type === "points.adjust" && (
              <Field label="Puntos (positivo suma, negativo resta)">
                <input name="points" type="number" step="1" required />
              </Field>
            )}
            {action.type === "customer.block" && c.status !== "blocked" && (
              <label className="check">
                <input name="penalty" type="checkbox" />
                También quitar los {Math.max(0, c.points) +
                  c.pendingPoints}{" "}
                puntos disponibles y retenidos. Esta pérdida no se revierte al
                desbloquear.
              </label>
            )}
            <div className="row">
              <button className="primary">Confirmar</button>
              <button type="button" onClick={() => setAction(null)}>
                Volver
              </button>
            </div>
          </form>
        </section>
      )}
    </Modal>
  );
}
function Campaigns({ data, cmd }: { data: View; cmd: Command }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {data.actor.role === "admin" && (
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="primary" onClick={() => setOpen(true)}>
            <Plus size={17} />
            Nueva campaña
          </button>
        </div>
      )}
      {data.campaigns.map((c) => (
        <section className="card" key={c.id}>
          <div className="row between">
            <h2>{c.name}</h2>
            <span className="pill">×{c.multiplier} puntos</span>
          </div>
          <p>{c.body}</p>
          <p className="muted">
            {date(c.from)} — {date(c.to)} ·{" "}
            {c.paused
              ? "Pausada"
              : c.to < data.now
                ? "Finalizada"
                : c.from > data.now
                  ? "Programada"
                  : "Activa"}
          </p>
          <button
            onClick={() =>
              void cmd("campaign.save", { ...c, paused: !c.paused })
            }
          >
            {c.paused ? "Reanudar" : "Pausar"}
          </button>
        </section>
      ))}
      {!data.campaigns.length && (
        <Empty>Todavía no hay campañas. Creá la primera cuando quieras.</Empty>
      )}
      {open && (
        <Modal title="Nueva campaña" close={() => setOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              if (
                await cmd("campaign.save", {
                  ...f,
                  multiplier: Number(f.multiplier),
                  from: new Date(String(f.from)).toISOString(),
                  to: new Date(String(f.to)).toISOString(),
                })
              )
                setOpen(false);
            }}
          >
            <Field label="Nombre">
              <input name="name" required />
            </Field>
            <Field label="Beneficio">
              <select name="multiplier">
                <option value="2">Doble puntaje</option>
                <option value="3">Triple puntaje</option>
              </select>
            </Field>
            <div className="two-col">
              <Field label="Inicio (hora de esta computadora)">
                <input name="from" type="datetime-local" required />
              </Field>
              <Field label="Fin (hora de esta computadora)">
                <input name="to" type="datetime-local" required />
              </Field>
            </div>
            <Field label="Mensaje para las socias">
              <textarea name="body" required />
            </Field>
            <p className="note">
              Llega al portal de las cuentas activas. La copia por email respeta
              el consentimiento.
            </p>
            <button className="primary">Programar campaña</button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Messages({ data, cmd }: { data: View; cmd: Command }) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [problemsOnly, setProblemsOnly] = useState(false),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<MessageHistoryItem | null>(null);
  const history = messageHistory(data);
  const problem = (item: MessageHistoryItem) =>
    !!item.outbox &&
    ["pending", "bounced", "failed"].includes(item.outbox.status);
  const problems = history.filter(problem).length;
  const filtered = history.filter(
    (item) =>
      (!problemsOnly || problem(item)) &&
      `${item.customerName} ${item.email} ${item.title}`
        .toLocaleLowerCase("es-AR")
        .includes(query.trim().toLocaleLowerCase("es-AR")),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  const currentPage = Math.min(page, pages);
  return (
    <>
      <div className="row">
        <button className="primary" onClick={() => setOpen(true)}>
          <Plus size={17} /> Nuevo mensaje
        </button>
      </div>
      {problems > 0 && (
        <p className="note warn">
          {problems} emails sin enviar o con problemas ·{" "}
          <button
            onClick={() => {
              setProblemsOnly(true);
              setPage(1);
            }}
          >
            Ver lista
          </button>
        </p>
      )}
      <section className="card">
        <h2>Historial de mensajes</h2>
        <div className="two-col">
          <Field label="Buscar por clienta, email o título">
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Estado">
            <select
              value={problemsOnly ? "problems" : "all"}
              onChange={(e) => {
                setProblemsOnly(e.target.value === "problems");
                setPage(1);
              }}
            >
              <option value="all">Todos</option>
              <option value="problems">Con problemas</option>
            </select>
          </Field>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha y hora</th>
                <th>Clienta</th>
                <th>Mensaje</th>
                <th>Estado del envío</th>
                <th>Lectura</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice((currentPage - 1) * 50, currentPage * 50)
                .map((item) => (
                  <tr key={item.id} onClick={() => setSelected(item)}>
                    <td>
                      {new Date(item.createdAt).toLocaleString("es-AR", {
                        timeZone: "America/Argentina/Mendoza",
                      })}
                    </td>
                    <td>
                      {item.customerName}
                      <small>{item.email}</small>
                    </td>
                    <td>
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(item);
                        }}
                      >
                        {item.title}
                      </button>
                      {(item.message?.source === "automatic" ||
                        item.outbox?.templateKey) && <small>Automático{item.message?.automationName || item.outbox?.automationName ? ` · ${item.message?.automationName || item.outbox?.automationName}` : ""}</small>}
                    </td>
                    <td>
                      {item.outbox ? (
                        <EmailStatus value={item.outbox.status} />
                      ) : data.actor.role === "admin" ? (
                        "Solo portal"
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {item.message
                        ? item.message.readAt
                          ? "Leído"
                          : "Sin leer"
                        : "—"}
                    </td>
                    <td>
                      {item.outbox && problem(item) && (
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            void cmd("outbox.retry", { id: item.outbox!.id });
                          }}
                        >
                          Reintentar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <Empty>No hay mensajes para mostrar.</Empty>}
        {pages > 1 && (
          <div className="row">
            <button
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Anterior
            </button>
            <span>
              Página {currentPage} de {pages}
            </span>
            <button
              disabled={currentPage === pages}
              onClick={() => setPage(currentPage + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
      {open && (
        <Modal title="Nuevo mensaje" close={() => setOpen(false)}>
          <MessageComposer
            cmd={cmd}
            onSent={() => setOpen(false)}
            customers={data.customers}
          />
        </Modal>
      )}
      {selected && (
        <Modal title={selected.title} close={() => setSelected(null)}>
          <p>
            {selected.customerName}
            {selected.email && ` · ${selected.email}`}
          </p>
          {selected.message ? (
            <p>{selected.message.body}</p>
          ) : (
            <p>
              El contenido de este email no está disponible en el historial.
            </p>
          )}
          {selected.outbox && <EmailStatus value={selected.outbox.status} />}
          {selected.message && (
            <p>{selected.message.readAt ? "Leído" : "Sin leer"}</p>
          )}
        </Modal>
      )}
    </>
  );
}
function ImportCustomerPicker({
  customers,
  name,
  selected,
  onSelect,
}: {
  customers: View["customers"];
  name: string;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(name.replace(/bloqueada/gi, "").trim());
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const terms = normalize(query).split(/[^a-z0-9@.]+/).filter(Boolean);
  const matches = open && terms.length
    ? customers.filter((customer) => {
        const words = normalize(`${customer.name} ${customer.ninox || ""} ${customer.email}`).split(/[^a-z0-9@.]+/);
        return terms.every((term) => words.some((word) =>
          word.includes(term) || (term.length >= 4 && word.length >= 4 && word.slice(0, 3) === term.slice(0, 3)),
        ));
      }).slice(0, 25)
    : [];
  const customer = customers.find((item) => item.id === selected);
  return (
    <div>
      {customer && <p>Asignada: {customer.name}</p>}
      <button type="button" onClick={() => setOpen(!open)}>{open ? "Cerrar búsqueda" : customer ? "Cambiar clienta" : "Buscar clienta"}</button>
      {open && <>
        <input aria-label={`Buscar clienta para ${name}`} value={query} onChange={(event) => setQuery(event.target.value)} />
        {matches.map((item) => <button type="button" key={item.id} onClick={() => { onSelect(item.id); setOpen(false); }}>{item.name} · {item.email}</button>)}
        {!matches.length && <small>No hay coincidencias; probá con otra parte del nombre o email.</small>}
        {matches.length === 25 && <small>Mostrando las primeras 25 coincidencias; refiná la búsqueda.</small>}
      </>}
    </div>
  );
}
function Import({
  data,
  refresh,
}: {
  data: View;
  refresh: () => Promise<void>;
}) {
  type BalancePlan = {
    count: number;
    changes: {
      customerId: string;
      name: string;
      from: string;
      to: string;
      absentFromSelection?: boolean;
    }[];
    accountCount: number;
    percentage: number;
    requiresExtraConfirmation: boolean;
    older: boolean;
    previousFileDate?: string;
    duplicate: boolean;
    fingerprint: string;
  };
  type ImportHistory = {
    id: string;
    at: string;
    kind: string;
    count: number;
    fileDate?: string;
    actor: string;
    undone: boolean;
    canUndo: boolean;
  };
  const [kind, setKind] = useState("master"),
    [base64, setBase64] = useState(""),
    [rows, setRows] = useState<any[]>([]),
    [selection, setSelection] = useState<Record<number, string>>({}),
    [enableAccounts, setEnableAccounts] = useState<Record<number, boolean>>({}),
    [blockAccounts, setBlockAccounts] = useState<Record<number, boolean>>({}),
    [ignoredRows, setIgnoredRows] = useState<number[]>([]),
    [fileDate, setFileDate] = useState(data.now.slice(0, 10)),
    [zero, setZero] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [plan, setPlan] = useState<BalancePlan | null>(null),
    [confirmMassChange, setConfirmMassChange] = useState(false),
    [confirmOlder, setConfirmOlder] = useState(false),
    [confirmDuplicate, setConfirmDuplicate] = useState(false),
    [history, setHistory] = useState<ImportHistory[]>([]),
    [importedMaster, setImportedMaster] = useState(false),
    [name, setName] = useState("");
  async function loadHistory() {
    const result = await api<{ imports: ImportHistory[] }>("import/history");
    setHistory(result.imports);
  }
  useEffect(() => {
    void loadHistory().catch((error: Error) => setError(error.message));
  }, []);
  const importInput = () => ({
    base64,
    kind,
    fileDate,
    zeroMissing: zero,
    ignoredRows,
    selection: Object.entries(selection).map(([row, customerId]) => ({
      row: Number(row),
      customerId: customerId === "yes" ? undefined : customerId,
      enableAccount: enableAccounts[Number(row)] === true,
      blockAccount: blockAccounts[Number(row)] === true,
    })),
  });
  async function confirmImport(balancePlan?: BalancePlan) {
    setBusy(true);
    try {
      const r = await api("import/confirm", {
        ...importInput(),
        fingerprint: balancePlan?.fingerprint,
        confirmMassChange,
        confirmOlder,
        confirmDuplicate,
      });
      setPlan(null);
      setRows([]);
      setSelection({});
      setEnableAccounts({});
      setBlockAccounts({});
      setIgnoredRows([]);
      setImportedMaster(kind === "master");
      const changes = (r.changes as { name: string; to: string }[])
        .map((change) => `${change.name}: ${change.to}`)
        .join("; ");
      setError(
        `${r.count} filas importadas correctamente.${changes ? ` Cambios de estado: ${changes}.` : ""}`,
      );
      await refresh();
      await loadHistory();
    } catch (e) {
      setPlan(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function preview(file: File) {
    setBusy(true);
    setBase64("");
    setRows([]);
    setSelection({});
    setEnableAccounts({});
    setBlockAccounts({});
    setIgnoredRows([]);
    setError("");
    setName(file.name);
    try {
      if (file.size > 8e6) throw new Error("El máximo es 8 MB.");
      const b64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const r = await api("import/preview", { base64: b64, kind });
      setBase64(b64);
      setRows(r.rows);
      setSelection(
        Object.fromEntries(
          r.rows
            .filter((x: any) => x.status === "ready")
            .map((x: any) => [x.row, x.customerId || "yes"]),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="card">
        <h2>¿Qué querés importar?</h2>
        <div className="row">
          {[["master", "Clientas"], ["balances", "Cuenta corriente"]].map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={kind === value}
              onClick={() => {
                if (kind === value) return;
                setKind(value);
                setImportedMaster(false);
                setRows([]);
                setBase64("");
                setName("");
                setError("");
                setSelection({});
                setEnableAccounts({});
                setBlockAccounts({});
                setIgnoredRows([]);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {kind === "master" && (
          <a className="button" href="/api/import/client-template">
            Descargar plantilla de clientas
          </a>
        )}
        <p>Archivo .xlsx o .csv, hasta 10.000 filas y 8 MB.</p>
        {history.some((entry) => entry.canUndo) && (
          <button
            onClick={async () => {
              if (
                !confirm(
                  "¿Deshacer la última importación? Se rechazará si los datos cambiaron después o hay movimientos asociados.",
                )
              )
                return;
              try {
                const r = await api("import/undo", {});
                setError(`Importación deshecha: ${r.count} clientas.`);
                await refresh();
                await loadHistory();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Deshacer última importación
          </button>
        )}
        {history.length > 0 && (
          <details>
            <summary>Historial de importaciones</summary>
            {history.map((entry) => (
              <p key={entry.id}>
                {date(entry.at)} · {entry.actor} ·{" "}
                {entry.kind === "balances" ? "Cuenta corriente" : "Clientas"} ·{" "}
                {entry.count} filas{entry.undone ? " · Deshecha" : ""}
              </p>
            ))}
          </details>
        )}
        {base64 && <p>
          {rows.length} filas: {rows.filter((r) => r.status === "ready").length}{" "}
          listas, {rows.filter((r) => r.status !== "ready").length} para revisar.
        </p>}
        {rows.some((row) => row.error) && <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob(
                [
                  rows
                    .filter((r) => r.error)
                    .map((r) => `Fila ${r.row}: ${r.error}`)
                    .join("\n"),
                ],
                { type: "text/plain" },
              ),
            );
            a.download = "errores-importacion.txt";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          Descargar errores
        </button>}
      </section>
      {importedMaster && <section className="card">
        <InvitationBatches refresh={refresh} />
      </section>}
      <section className="card">
        {kind === "balances" && (
          <Field label="Fecha de generación del archivo">
            <input
              type="date"
              value={fileDate}
              max={data.now.slice(0, 10)}
              onChange={(e) => setFileDate(e.target.value)}
            />
          </Field>
        )}
        <label className="upload-zone">
          <Upload size={30} />
          <strong>
            {busy ? "Leyendo planilla…" : "Elegí tu archivo .xlsx o .csv"}
          </strong>
          <span>{name || "Hasta 8 MB · 10.000 filas"}</span>
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void preview(f);
              e.target.value = "";
            }}
          />
        </label>
        {error && (
          <p className="note warn" role="status">
            {error}
          </p>
        )}
      </section>
      {rows.length > 0 && (
        <section className="card">
          <header>
            <h2>Revisión de {rows.length} filas</h2>
            <span>{Object.keys(selection).length} seleccionadas</span>
          </header>
          <p className="muted">
            Las filas con errores del maestro deben corregirse en el Excel. Los
            nombres sin coincidencia de Ninox pueden asignarse manualmente. Las
            filas no seleccionadas se ignoran.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Incluir</th>
                  <th>Fila / nombre</th>
                  <th>Revisión</th>
                  {kind === "balances" && <th>Vincular a clienta</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row}>
                    <td>
                      <input
                        aria-label={"Incluir fila " + r.row}
                        type="checkbox"
                        checked={r.row in selection}
                        disabled={
                          (kind === "master" && r.status !== "ready") ||
                          r.error?.includes("tramos")
                        }
                        onChange={(e) => {
                          if (e.target.checked)
                            setIgnoredRows((ids) =>
                              ids.filter((id) => id !== r.row),
                            );
                          else {
                            setEnableAccounts((items) => ({ ...items, [r.row]: false }));
                            setBlockAccounts((items) => ({ ...items, [r.row]: false }));
                          }
                          setSelection((s) => {
                            const next = { ...s };
                            if (e.target.checked)
                              next[r.row] = r.customerId || "yes";
                            else delete next[r.row];
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td>
                      {r.row}. {r.name}
                      {r.blocked && (
                        <small className="red">Marcada BLOQUEADA</small>
                      )}
                    </td>
                    <td>{r.error || "Lista para importar"}</td>
                    {kind === "balances" && (
                      <td>
                        <ImportCustomerPicker
                          customers={data.customers}
                          name={r.name}
                          selected={selection[r.row] || r.customerId || ""}
                          onSelect={(value) => {
                            if (value)
                              setIgnoredRows((ids) =>
                                ids.filter((id) => id !== r.row),
                              );
                            setEnableAccounts((items) => ({ ...items, [r.row]: false }));
                            setBlockAccounts((items) => ({ ...items, [r.row]: false }));
                            setSelection((s) => {
                              const next = { ...s };
                              if (value) next[r.row] = value;
                              else delete next[r.row];
                              return next;
                            });
                          }}
                        />
                        {r.row in selection && (() => {
                          const customer = data.customers.find((item) => item.id === selection[r.row]);
                          return customer && <>
                            {!customer.hasAccount && <label className="check"><input type="checkbox" checked={!!enableAccounts[r.row]} onChange={(event) => setEnableAccounts((items) => ({ ...items, [r.row]: event.target.checked }))} />Habilitar cuenta corriente para esta importación</label>}
                            {r.blocked && customer.accountStatus !== "Bloqueada" && <label className="check"><input type="checkbox" checked={!!blockAccounts[r.row]} onChange={(event) => setBlockAccounts((items) => ({ ...items, [r.row]: event.target.checked }))} />Bloquear cuenta corriente</label>}
                          </>;
                        })()}
                        {!r.customerId && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={ignoredRows.includes(r.row)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setEnableAccounts((items) => ({ ...items, [r.row]: false }));
                                  setBlockAccounts((items) => ({ ...items, [r.row]: false }));
                                  setSelection((s) => {
                                    const next = { ...s };
                                    delete next[r.row];
                                    return next;
                                  });
                                  setIgnoredRows((ids) => [...ids, r.row]);
                                } else
                                  setIgnoredRows((ids) =>
                                    ids.filter((id) => id !== r.row),
                                  );
                              }}
                            />
                            No está en el Club
                          </label>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {kind === "balances" && (
            <CheckBox checked={zero} onChange={setZero}>
              Dejar en cero las cuentas que no figuran en el archivo (resolvé
              antes todas las filas sin coincidencia).
            </CheckBox>
          )}
          <button
            className="primary"
            disabled={busy || !Object.keys(selection).length}
            onClick={async () => {
              if (kind !== "balances") {
                await confirmImport();
                return;
              }
              setBusy(true);
              try {
                setError("");
                setConfirmMassChange(false);
                setConfirmOlder(false);
                setConfirmDuplicate(false);
                setPlan(await api<BalancePlan>("import/plan", importInput()));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {kind === "balances"
              ? "Revisar resumen de"
              : "Confirmar importación de"}{" "}
            {Object.keys(selection).length} filas
          </button>
        </section>
      )}
      {plan && (
        <Modal
          title="Revisar importación de saldos"
          close={() => !busy && setPlan(null)}
        >
          <p>
            Se actualizarán {plan.count} filas. {plan.changes.length} de{" "}
            {plan.accountCount} cuentas cambiarán de estado.
          </p>
          {zero && (
            <p className="note warn">
              Las cuentas que no figuren en el archivo se pondrán en cero.
            </p>
          )}
          {plan.changes.length > 0 ? (
            <ul>
              {plan.changes.map((change) => (
                <li key={change.customerId}>
                  {change.name}: {change.from} → {change.to}
                  {change.absentFromSelection && " (no figura en el archivo)"}
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay cambios de estado.</p>
          )}
          {rows.filter((row) => !(row.row in selection)).length > 0 && (
            <p>
              Filas no incluidas:{" "}
              {rows
                .filter((row) => !(row.row in selection))
                .map((row) => row.name)
                .join(", ")}
              .
            </p>
          )}
          {plan.requiresExtraConfirmation && (
            <CheckBox
              checked={confirmMassChange}
              onChange={setConfirmMassChange}
            >
              Confirmo los cambios de estado de {plan.percentage.toFixed(1)}% de
              las cuentas corrientes.
            </CheckBox>
          )}
          {plan.older && (
            <CheckBox checked={confirmOlder} onChange={setConfirmOlder}>
              Este archivo es anterior al último cargado (
              {plan.previousFileDate}). Confirmo que quiero importarlo
              igualmente.
            </CheckBox>
          )}
          {plan.duplicate && (
            <CheckBox checked={confirmDuplicate} onChange={setConfirmDuplicate}>
              Este archivo ya fue cargado. Confirmo que quiero importarlo otra
              vez.
            </CheckBox>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              (plan.requiresExtraConfirmation && !confirmMassChange) ||
              (plan.older && !confirmOlder) ||
              (plan.duplicate && !confirmDuplicate)
            }
            onClick={() => void confirmImport(plan)}
          >
            Confirmar importación
          </button>
        </Modal>
      )}
    </>
  );
}
function Reports({ data }: { data: View }) {
  const [from, setFrom] = useState(data.now.slice(0, 7) + "-01"),
    [to, setTo] = useState(data.now.slice(0, 10));
  const purchases = data.purchases.filter(
    (p) =>
      p.createdAt.slice(0, 10) >= from &&
      p.createdAt.slice(0, 10) <= to &&
      p.status !== "annulled",
  );
  const vouchers = data.vouchers.filter(
    (v) =>
      v.status === "redeemed" &&
      v.redeemedAt &&
      v.redeemedAt.slice(0, 10) >= from &&
      v.redeemedAt.slice(0, 10) <= to,
  );
  const total = purchases.reduce((n, p) => n + p.paid, 0);
  const points = purchases.reduce((n, p) => n + p.points, 0);
  const circulation = data.customers.reduce(
    (n, c) => n + c.points + c.pendingPoints,
    0,
  );
  function csv() {
    const rows = [
      ["Fecha", "Ticket", "Clienta", "Importe", "Pagado", "Puntos", "Estado"],
      ...purchases.map((p) => [
        date(p.createdAt),
        p.ticket,
        data.customers.find((c) => c.id === p.customerId)?.name || "",
        p.amount,
        p.paid,
        p.points,
        labels[p.status],
      ]),
    ];
    const escape = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const blob = new Blob(
      ["\uFEFF" + rows.map((row) => row.map(escape).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8;" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `morowa-compras-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <>
      <div className="row no-print">
        <button onClick={csv}>
          <Download size={17} />
          Exportar CSV
        </button>
        <button onClick={() => window.print()}>Imprimir A4</button>
      </div>
      <div className="toolbar no-print">
        <Field label="Desde">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="Hasta">
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
      </div>
      <div className="stats">
        <Stat
          title="Ventas registradas"
          value={purchases.length}
          icon={<ShoppingBag />}
        />
        <Stat title="Total pagado" value={cash(total)} icon={<BarChart3 />} />
        <Stat title="Puntos emitidos" value={points} icon={<Heart />} />
        <Stat
          title="Vouchers utilizados"
          value={vouchers.length}
          icon={<Ticket />}
        />
      </div>
      <div className="two-col">
        <section className="card">
          <h2>El Club hoy</h2>
          <div className="line-item">
            <span>Socias activas</span>
            <b>{data.customers.filter((c) => c.status === "active").length}</b>
          </div>
          <div className="line-item">
            <span>Puntos en circulación (incluye retenidos)</span>
            <b>{circulation}</b>
          </div>
          <div className="line-item">
            <span>Descuento potencial estimado</span>
            <b>{cash(circulation * 25)}</b>
          </div>
          <small className="muted">
            Estimación con relación inicial de $25 por punto; no es deuda
            contable ni se convierte en efectivo.
          </small>
          <div className="line-item">
            <span>Costo de vouchers en el período</span>
            <b>{cash(vouchers.reduce((n, v) => n + v.amount, 0))}</b>
          </div>
        </section>
        <section className="card">
          <h2>Lectura de mensajes</h2>
          <div
            className="report-donut"
            style={
              {
                "--percent": `${data.messages.length ? (data.messages.filter((m) => m.readAt).length / data.messages.length) * 100 : 0}%`,
              } as React.CSSProperties
            }
          >
            <div>
              <b>
                {data.messages.length
                  ? Math.round(
                      (data.messages.filter((m) => m.readAt).length /
                        data.messages.length) *
                        100,
                    )
                  : 0}
                %
              </b>
              <small>leídos</small>
            </div>
          </div>
          <p className="center muted">
            {data.messages.filter((m) => m.readAt).length} de{" "}
            {data.messages.length} mensajes con lectura confirmada.
          </p>
        </section>
      </div>
      <section className="card soft">
        <h2>Para seguir mejorando</h2>
        <p>
          Revisá las solicitudes que llevan más de 7 días, mantené actualizadas
          las cuentas y acompañá a las clientas que todavía no aceptaron las
          bases.
        </p>
        <p className="muted">
          La comparación de frecuencia antes y después del alta requiere
          importar un histórico previo de compras; no se estima con datos
          inexistentes.
        </p>
      </section>
    </>
  );
}
function Configuration({
  data,
  cmd,
  onDirty,
  initialTarget,
}: {
  data: View;
  cmd: Command;
  onDirty: (dirty: boolean) => void;
  initialTarget: string;
}) {
  const [cfg, setCfg] = useState<Config>(() =>
      structuredClone(data.config as Config),
    ),
    [tab, setTab] = useState(initialTarget ? "vouchers" : "points"),
    [selectedTemplate, setSelectedTemplate] = useState(""),
    [customEditing, setCustomEditing] = useState(false),
    [audience, setAudience] = useState<{ key: string; count: number } | null>(null),
    [newPdv, setNewPdv] = useState(""),
    [legalHistory, setLegalHistory] = useState<{ title: string; entries: { at: string; detail: { previous: { version: string; text: string }; current: { version: string; text: string } } }[] } | null>(null),
    [notice, setNotice] = useState("");
  const dirty = JSON.stringify(cfg) !== JSON.stringify(data.config);
  useEffect(() => {
    if (initialTarget) document.getElementById(initialTarget)?.scrollIntoView({ block: "center" });
  }, [initialTarget]);
  useEffect(() => {
    onDirty(dirty || customEditing);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty || customEditing) e.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, customEditing, onDirty]);
  const leaveCustomEditor = () => {
    if (customEditing && !confirm("Hay cambios sin guardar en el mensaje automático. ¿Salir del editor?")) return false;
    setCustomEditing(false);
    return true;
  };
  const update = (key: keyof Config, value: any) => {
    setAudience(null);
    setCfg((c) => ({ ...c, [key]: value }));
  };
  const templateNames: Record<string, string> = {
    invite: "Invitación",
    welcome: "Bienvenida",
    purchaseApproved: "Compra aprobada",
    purchaseRejected: "Compra rechazada",
    expiry: "Puntos por vencer",
    voucherExpiry: "Voucher por vencer",
    birthday: "Cumpleaños",
    recovery: "Recuperar contraseña",
    teamActivation: "Activación de usuario del equipo",
  };
  const accessTemplate = (key: string) =>
    ["invite", "recovery", "teamActivation"].includes(key);
  const templateVariables: Record<string, string[]> = {
    invite: ["nombre", "link"],
    recovery: ["nombre", "link"],
    teamActivation: ["nombre", "link"],
    welcome: ["nombre", "monto", "regalo", "minima", "dias"],
    birthday: ["nombre", "monto", "regalo", "minima", "dias"],
    expiry: ["nombre", "puntos", "fecha"],
    voucherExpiry: ["nombre", "codigo", "fecha"],
    purchaseApproved: ["nombre", "ticket", "motivo"],
    purchaseRejected: ["nombre", "ticket", "motivo"],
  };
  const templateWhen = (key: string) =>
    key === "invite"
      ? "Cuando el equipo la solicita"
      : key === "welcome"
        ? "Al activar la cuenta"
        : key === "birthday"
          ? cfg.birthdayTiming === "before"
            ? `${cfg.birthdayDaysBefore ?? 1} días antes del cumpleaños`
            : cfg.birthdayTiming === "week"
              ? "El lunes de la semana del cumpleaños"
              : "El día del cumpleaños"
          : key === "expiry"
            ? `${cfg.warnDays} días antes de vencer los puntos`
            : key === "voucherExpiry"
              ? `${cfg.voucherWarnDays ?? 3} días antes de vencer el voucher`
              : key === "recovery"
                ? "Cuando se solicita recuperar la contraseña"
                : key === "teamActivation"
                  ? "Cuando el equipo envía un enlace de activación"
                  : "Cuando el equipo resuelve un ticket";
  const templateEvents = (key: string) => [
    ...data.messages.filter((message) => message.templateKey === key).map((message) => message.createdAt),
    ...data.outbox.filter((email) => email.templateKey === key && !email.messageId).map((email) => email.createdAt),
  ].sort();
  const showLegalHistory = async (field: "terms" | "privacy" | "conditions", title: string) => {
    try {
      const entries = await api<NonNullable<typeof legalHistory>["entries"]>("legal/history?field=" + field);
      setLegalHistory({ title, entries });
    } catch (e) {
      setNotice((e as Error).message);
    }
  };
  const legalVersion = (value?: string) =>
    !value || value.startsWith("prueba-") ? "Versión de prueba" : `Actualizado el ${date(value)}`;
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            confirm("¿Guardar los cambios de configuración?") &&
            (await cmd("config.save", cfg))
          )
            setNotice("Configuración guardada.");
        }}
      >
        <div className="filter-chips">
          {[
            ["points", "Puntos y plazos"],
            ["vouchers", "Vouchers y regalos"],
            ["texts", "Textos del Club"],
            ["messages", "Mensajes automáticos"],
            ["account", "Cuenta corriente y WhatsApp"],
          ].map(([key, title]) => (
            <button
              type="button"
              className={tab === key ? "selected" : ""}
              key={key}
              onClick={() => { if (key === tab || leaveCustomEditor()) setTab(key); }}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="note">
          Los cambios aplican desde ahora. Los vouchers ya emitidos o
          solicitados conservan sus condiciones.
        </div>
        <p>{dirty ? "Hay cambios sin guardar." : ""}</p>
        {tab === "points" && (
          <section className="card">
            <h2>Puntos y plazos</h2>
            <p>
              Redondeo: con 1 punto por $1.000 y redondeo cercano, $149.500 dan
              150 puntos. El saldo de cuenta corriente se considera
              desactualizado a los 7 días desde su última importación.
            </p>
            <Field label="Máximo de vouchers por clienta por día">
              <input
                type="number"
                min="1"
                value={cfg.dailyVoucherLimit ?? 1}
                onChange={(e) =>
                  update("dailyVoucherLimit", Number(e.target.value))
                }
              />
            </Field>
            <Field label="Compra sin cargar: urgente después de (días)">
              <input type="number" min="1" max="9999" value={cfg.teamUrgentDays ?? 7} onChange={(e) => update("teamUrgentDays", Number(e.target.value))} />
            </Field>
            <div className="three-col">
              {(
                [
                  ["per1000", "Puntos por $1.000"],
                  ["expiryMonths", "Vigencia de puntos (meses)"],
                  [
                    "requestDays",
                    "Plazo para usar un voucher solicitado (días)",
                  ],
                  ["annulDays", "Plazo de anulación (días)"],
                  [
                    "staleDays",
                    "Vigencia del saldo desde su actualización (días)",
                  ],
                ] as const
              ).map(([k, l]) => (
                <Field key={k} label={l}>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={cfg[k]}
                    onChange={(e) => update(k, Number(e.target.value))}
                  />
                </Field>
              ))}
              <Field label="Redondeo">
                <select
                  value={cfg.rounding}
                  onChange={(e) => update("rounding", e.target.value)}
                >
                  <option value="near">Al más cercano</option>
                  <option value="down">Hacia abajo</option>
                  <option value="up">Hacia arriba</option>
                </select>
              </Field>
              <div className="field">
                <span>Puntos de venta de Ninox</span>
                <div className="row">
                  {cfg.pdv.map((pdv) => <span key={pdv} className="pill">
                    {pdv}{defaultPointOfSale(cfg.pdv, cfg.defaultPdv) === pdv ? " ★" : ""}
                    {" "}<button type="button" aria-label={`Quitar punto de venta ${pdv}`} disabled={cfg.pdv.length === 1} onClick={() => {
                      const remaining = cfg.pdv.filter((item) => item !== pdv);
                      setAudience(null);
                      setCfg((current) => ({ ...current, pdv: remaining, defaultPdv: defaultPointOfSale(remaining, current.defaultPdv) }));
                    }}>×</button>
                  </span>)}
                </div>
                <div className="row">
                  <input aria-label="Nuevo punto de venta" inputMode="numeric" maxLength={4} value={newPdv} onChange={(e) => setNewPdv(e.target.value)} />
                  <button type="button" onClick={() => {
                    if (!/^\d{4}$/.test(newPdv)) {
                      setNotice("El punto de venta debe tener cuatro dígitos.");
                      return;
                    }
                    if (cfg.pdv.includes(newPdv)) {
                      setNotice("Ese punto de venta ya está en la lista.");
                      return;
                    }
                    update("pdv", [...cfg.pdv, newPdv]);
                    setNewPdv("");
                    setNotice("");
                  }}>+ Agregar</button>
                </div>
                <small>★ indica el predeterminado al cargar un ticket.</small>
              </div>
              <Field label="Punto de venta predeterminado">
                <select
                  value={defaultPointOfSale(cfg.pdv, cfg.defaultPdv)}
                  onChange={(e) => update("defaultPdv", e.target.value)}
                >
                  {cfg.pdv.filter(Boolean).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>
        )}
        {tab === "vouchers" && (
          <>
            <section className="card">
              <header>
                <h2>Catálogo de vouchers</h2>
                <button
                  type="button"
                  onClick={() =>
                    update("catalog", [
                      ...cfg.catalog,
                      { amount: 5000, points: 200, min: 50000 },
                    ])
                  }
                >
                  <Plus size={16} />
                  Agregar
                </button>
              </header>
              {cfg.catalog.map((v, i) => !v.removed && (
                <div className="toolbar" key={i} id={`voucher-point-${i}`}>
                  {(
                    [
                      ["amount", "Valor del voucher ($)"],
                      ["points", "Costo en puntos"],
                      ["min", "Compra mínima ($)"],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input
                        type="number"
                        min="1"
                        value={v[key]}
                        onChange={(e) =>
                          update(
                            "catalog",
                            cfg.catalog.map((x, j) =>
                              i === j
                                ? { ...x, [key]: Number(e.target.value) }
                                : x,
                            ),
                          )
                        }
                      />
                    </Field>
                  ))}
                  <Field label="Vigencia (días)">
                    <input
                      type="number"
                      min="1"
                      max="9999"
                      value={v.days ?? cfg.requestDays}
                      onChange={(event) =>
                        update("catalog", cfg.catalog.map((item, index) =>
                          index === i ? { ...item, days: Number(event.target.value) } : item,
                        ))
                      }
                    />
                  </Field>
                  <small>
                    {(
                      ((v.amount * cfg.per1000) / (v.points * 1000)) *
                      100
                    ).toFixed(2)}
                    % de devolución ·{" "}
                    {v.enabled === false ? "Desactivado" : "Activo"}
                  </small>
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        "catalog",
                        cfg.catalog.map((x, j) =>
                          j === i ? { ...x, enabled: x.enabled === false } : x,
                        ),
                      )
                    }
                  >
                    {v.enabled === false ? "Activar" : "Desactivar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("¿Quitar este voucher del catálogo? Los vouchers ya emitidos conservarán sus condiciones.")) {
                        update("catalog", cfg.catalog.map((item, index) =>
                          index === i ? { ...item, enabled: false, removed: true } : item,
                        ));
                      }
                    }}
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </section>
            <div className="two-col">
              {(["welcome", "birthday"] as const).map((k) => (
                <section className="card" key={k} id={`voucher-${k}`}>
                  <h2>
                    {k === "welcome"
                      ? "Regalo de bienvenida"
                      : "Regalo de cumpleaños"}
                  </h2>
                  {(
                    [
                      ["amount", "Monto ($)"],
                      ["min", "Compra mínima ($)"],
                      ["days", "Vigencia (días)"],
                    ] as const
                  ).map(([key, label]) => (
                    <Field label={label} key={key}>
                      <input
                        type="number"
                        min="1"
                        value={cfg[k][key]}
                        onChange={(e) =>
                          update(k, {
                            ...cfg[k],
                            [key]: Number(e.target.value),
                          })
                        }
                      />
                    </Field>
                  ))}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={cfg[k].enabled !== false}
                      onChange={(event) => update(k, { ...cfg[k], enabled: event.target.checked })}
                    />
                    Regalo activo
                  </label>
                </section>
              ))}
            </div>
            <section className="card">
              <h2>Códigos de barras de Ninox</h2>
              <p>
                Subí la imagen correspondiente a cada monto. Solo el equipo
                puede verla.
              </p>
              {[
                ...new Set([
                  ...cfg.catalog.filter((v) => !v.removed).map((v) => v.amount),
                  cfg.welcome.amount,
                  cfg.birthday.amount,
                ]),
              ]
                .filter((amount) => amount > 0)
                .map((amount) => (
                  <div className="line-item" key={amount}>
                    <span>
                      {cash(amount)}
                      {cfg.barcodeImages?.[String(amount)] && (
                        <small>Imagen cargada</small>
                      )}
                    </span>
                    <label>
                      <span>Subir imagen para {cash(amount)}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          if (
                            !["image/png", "image/jpeg", "image/webp"].includes(
                              file.type,
                            ) ||
                            file.size > 500000
                          ) {
                            setNotice(
                              "Elegí una imagen JPG, PNG o WebP de hasta 500 KB.",
                            );
                            return;
                          }
                          try {
                            const image = await new Promise<string>(
                              (resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () =>
                                  resolve(String(reader.result));
                                reader.onerror = () =>
                                  reject(
                                    new Error("No se pudo leer la imagen."),
                                  );
                                reader.readAsDataURL(file);
                              },
                            );
                            setCfg((current) => ({
                              ...current,
                              barcodeImages: {
                                ...current.barcodeImages,
                                [String(amount)]: image,
                              },
                            }));
                          } catch (error) {
                            setNotice((error as Error).message);
                          }
                        }}
                      />
                    </label>
                    {cfg.barcodeImages?.[String(amount)] && (
                      <button
                        type="button"
                        onClick={() =>
                          setCfg((current) => {
                            const images = { ...current.barcodeImages };
                            delete images[String(amount)];
                            return { ...current, barcodeImages: images };
                          })
                        }
                      >
                        Quitar imagen
                      </button>
                    )}
                  </div>
                ))}
            </section>
          </>
        )}
        {tab === "account" && (
          <section className="card">
            <h2>Cuenta corriente y WhatsApp</h2>
            <Field label="Monto mínimo en +90 días para pasar a Vencida ($)">
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={cfg.accountOverdueMinimum ?? 0}
                onChange={(e) =>
                  update("accountOverdueMinimum", Number(e.target.value))
                }
              />
            </Field>
            <Field label="Pedir confirmación extra si cambia más de este porcentaje de cuentas (%)">
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                required
                value={cfg.accountChangeConfirmPercent ?? 100 / 3}
                onChange={(e) =>
                  update("accountChangeConfirmPercent", Number(e.target.value))
                }
              />
            </Field>
            <Field label="WhatsApp del local (código de país y número)">
              <input
                value={cfg.shopWhatsapp ?? data.shopWhatsapp}
                onChange={(e) =>
                  update("shopWhatsapp", e.target.value.replace(/\D/g, ""))
                }
                placeholder="5492615550000"
              />
            </Field>
            {(
              [
                ["whatsappActive", "Mensaje con cuenta activa"],
                ["whatsappOverdue", "Mensaje con cuenta vencida"],
                ["whatsappBlocked", "Mensaje con cuenta bloqueada"],
              ] as const
            ).map(([key, label]) => (
              <Field label={label} key={key}>
                <textarea
                  value={cfg[key] ?? ""}
                  onChange={(e) => update(key, e.target.value)}
                  placeholder="Usá [nombre] para incluir el nombre de la clienta."
                />
              </Field>
            ))}
            <small>
              Si no se carga un mensaje, se usa el texto predeterminado.
            </small>
          </section>
        )}
        {tab === "texts" && (
          <section className="card">
            <h2>Textos del Club</h2>
            <p>
              Entorno de prueba: no son textos legales aprobados. {"{min}"}:
              compra mínima; {"{dias}"}: vigencia; {"{bmin}"}: mínimo del regalo
              de cumpleaños.
            </p>
            <Field label="Política de privacidad">
              <textarea
                rows={8}
                value={cfg.privacy || ""}
                onChange={(e) => update("privacy", e.target.value)}
              />
            </Field>
            <p>{legalVersion(cfg.privacyVersion)} · <button type="button" onClick={() => void showLegalHistory("privacy", "Política de privacidad")}>Ver historial</button></p>
            <Field label="Condiciones del canje ({min}, {dias}, {bmin})">
              <textarea
                value={cfg.conditions}
                onChange={(e) => update("conditions", e.target.value)}
                rows={5}
              />
            </Field>
            <p>{legalVersion(cfg.conditionsVersion)} · <button type="button" onClick={() => void showLegalHistory("conditions", "Condiciones del canje")}>Ver historial</button></p>
            <Field label="Bases y condiciones">
              <textarea
                value={cfg.terms}
                onChange={(e) => update("terms", e.target.value)}
                rows={6}
              />
            </Field>
            <p>{legalVersion(cfg.termsVersion)} · <button type="button" onClick={() => void showLegalHistory("terms", "Bases del Club")}>Ver historial</button></p>
            <details>
              <summary>Vista previa como la ve la clienta</summary>
              <h3>Bases del Club</h3><p className="pre">{cfg.terms}</p>
              <h3>Política de privacidad</h3><p className="pre">{cfg.privacy}</p>
              <h3>Condiciones del canje (ejemplo)</h3>
              <p className="pre">{cfg.conditions.replaceAll("{min}", cash(cfg.catalog[0]?.min ?? 0)).replaceAll("{dias}", String(cfg.requestDays)).replaceAll("{bmin}", cash(cfg.catalog[0]?.min ?? 0))}</p>
            </details>
            <button type="submit" disabled={!dirty}>Publicar nueva versión</button>
          </section>
        )}
        {tab === "messages" && (
          <section className="card">
            {!selectedTemplate ? (
              <>
                <h2>Mensajes automáticos</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Nombre</th><th>Cuándo se envía</th><th>Por dónde</th><th>Estado</th><th>Último registro</th></tr></thead>
                    <tbody>
                      {Object.entries(cfg.templates).map(([key, item]) => (
                        <tr key={key} onClick={() => { if (leaveCustomEditor()) setSelectedTemplate(key); }}>
                          <td><button type="button">{templateNames[key] || key}</button></td>
                          <td>{templateWhen(key)}</td>
                          <td>{accessTemplate(key) ? "Email" : item.channel === "portal" ? "Portal" : item.channel === "email" ? "Email" : "Portal y email"}</td>
                          <td>{item.enabled ? "Activo" : "Apagado"}</td>
                          <td>{date(templateEvents(key).at(-1))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <button type="button" onClick={() => setSelectedTemplate("")}>← Todos los mensajes automáticos</button>
            )}
            {Object.entries(cfg.templates).filter(([key]) => key === selectedTemplate).map(([k, t]) => (
              <div key={k}>
                <h2>{templateNames[k] || k}</h2>
                <p>
                  Cuándo se envía: {templateWhen(k)}.
                </p>
                {["expiry", "voucherExpiry", "birthday"].includes(k) && <>
                  <button type="button" onClick={async () => {
                    try {
                      const result = await api<{ count: number }>("templates/audience", { key: k, config: cfg });
                      setAudience({ key: k, count: result.count });
                    } catch (e) {
                      setAudience(null);
                      setNotice((e as Error).message);
                    }
                  }}>Calcular destinatarias ahora</button>
                  {audience?.key === k && <p>Al calcular, les habría llegado a {audience.count} clientas. El resultado puede cambiar con los datos y la hora.</p>}
                </>}
                {k === "invite" && (
                  <>
                    <Field label="Espera entre invitaciones (días)">
                      <input type="number" min="1" value={cfg.reinviteDays} onChange={(e) => update("reinviteDays", Number(e.target.value))} />
                    </Field>
                    <Field label="Invitaciones por día">
                      <input type="number" min="1" max="50" value={cfg.dailyInviteLimit ?? 50} onChange={(e) => update("dailyInviteLimit", Number(e.target.value))} />
                    </Field>
                  </>
                )}
                {k === "expiry" && (
                  <>
                    <Field label="Avisar antes de vencer los puntos (días)">
                      <input type="number" min="1" value={cfg.warnDays} onChange={(e) => update("warnDays", Number(e.target.value))} />
                    </Field>
                    <CheckBox checked={!!cfg.secondExpiryReminder} onChange={(value) => update("secondExpiryReminder", value)}>Segundo recordatorio</CheckBox>
                    {cfg.secondExpiryReminder && <Field label="Días antes del vencimiento para el segundo aviso">
                      <input type="number" min="1" value={cfg.secondExpiryDays ?? 7} onChange={(e) => update("secondExpiryDays", Number(e.target.value))} />
                    </Field>}
                    <Field label="Hora de envío de avisos de puntos (Argentina, opcional)">
                      <input type="time" value={cfg.expiryTime || ""} onChange={(e) => update("expiryTime", e.target.value)} />
                    </Field>
                  </>
                )}
                {k === "voucherExpiry" && (
                  <>
                    <Field label="Avisar antes de vencer el voucher (días)">
                      <input type="number" min="1" value={cfg.voucherWarnDays ?? 3} onChange={(e) => update("voucherWarnDays", Number(e.target.value))} />
                    </Field>
                    <Field label="Hora de envío de avisos de vouchers (Argentina, opcional)">
                      <input type="time" value={cfg.voucherExpiryTime || ""} onChange={(e) => update("voucherExpiryTime", e.target.value)} />
                    </Field>
                  </>
                )}
                {k === "birthday" && (
                  <>
                    <Field label="Cuándo enviar el regalo de cumpleaños">
                      <select value={cfg.birthdayTiming ?? "day"} onChange={(e) => update("birthdayTiming", e.target.value)}>
                        <option value="day">El día del cumpleaños</option>
                        <option value="before">Días antes</option>
                        <option value="week">El lunes de la semana del cumpleaños</option>
                      </select>
                    </Field>
                    {cfg.birthdayTiming === "before" && <Field label="Días antes del cumpleaños">
                      <input type="number" min="1" max="365" value={cfg.birthdayDaysBefore ?? 1} onChange={(e) => update("birthdayDaysBefore", Number(e.target.value))} />
                    </Field>}
                    <Field label="Hora de cumpleaños (Argentina)">
                      <input type="number" min="0" max="23" value={cfg.birthdayHour ?? 9} onChange={(e) => update("birthdayHour", Number(e.target.value))} />
                    </Field>
                    <button type="button" onClick={() => setTab("vouchers")}>Editar importe y vigencia del regalo</button>
                  </>
                )}
                {accessTemplate(k) ? <p>Por dónde: Email. Los enlaces de acceso son privados.</p> : <Field label="Por dónde">
                  <select
                    value={t.channel || "both"}
                    onChange={(e) =>
                      update("templates", {
                        ...cfg.templates,
                        [k]: { ...t, channel: e.target.value },
                      })
                    }
                  >
                    <option value="both">Portal y email</option>
                    <option value="portal">Portal</option>
                    <option value="email">Email</option>
                  </select>
                </Field>}
                <MessageEditor title={t.title} body={t.body}
                  channel={accessTemplate(k) ? "email" : t.channel || "both"} promotional={promotionalTemplate(k)}
                  onTitleChange={(title) => update("templates", { ...cfg.templates, [k]: { ...t, title } })}
                  onBodyChange={(body) => update("templates", { ...cfg.templates, [k]: { ...t, body } })}
                  variables={Object.entries({
                    nombre: "Nombre", monto: "Monto", regalo: "Regalo", minima: "Compra mínima",
                    dias: "Días", fecha: "Fecha", puntos: "Puntos", codigo: "Código",
                    ticket: "Ticket", motivo: "Motivo", link: "Enlace",
                  }).filter(([key]) => (templateVariables[k] || []).includes(key)).map(([key, label]) => ({ key, label }))} />
                <p>
                  {templateEvents(k).length} mensajes registrados · Último: {date(templateEvents(k).at(-1))}
                </p>
                <p>
                  Emails enviados o entregados: {data.outbox.filter((item) => item.templateKey === k && ["sent", "delivered", "bounced"].includes(item.status)).length}
                  {" · "}Mensajes de portal leídos: {data.messages.filter((item) => item.templateKey === k && item.readAt).length} de {data.messages.filter((item) => item.templateKey === k).length}
                  {" · "}Aperturas de email: no disponibles.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await api("templates/test", {
                        key: k,
                        draft: t,
                      });
                      setNotice(r.message);
                    } catch (e) {
                      setNotice((e as Error).message);
                    }
                  }}
                >
                  Enviarme una prueba
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm("¿Restaurar el texto original?")) {
                      try {
                        const result = await api<{
                          template: (typeof cfg.templates)[string];
                        }>("templates/reset", { key: k, preview: true });
                        update("templates", {
                          ...cfg.templates,
                          [k]: result.template,
                        });
                        setNotice(
                          "Texto restaurado. Guardá la configuración para aplicarlo.",
                        );
                      } catch (e) {
                        setNotice((e as Error).message);
                      }
                    }
                  }}
                >
                  Restaurar texto original
                </button>
                <div className="stack">
                  <CheckBox
                    checked={t.enabled}
                    onChange={(v) =>
                      update("templates", {
                        ...cfg.templates,
                        [k]: { ...t, enabled: v },
                      })
                    }
                  >
                    Mensaje habilitado
                  </CheckBox>
                </div>
              </div>
            ))}
          </section>
        )}
        {tab === "messages" && !selectedTemplate && <CustomAutomations data={data} cmd={cmd} onEditing={setCustomEditing} />}
        {notice && <div className="note good">{notice}</div>}
        <button
          className="primary"
          disabled={!dirty}
          style={{ position: "sticky", bottom: 16, zIndex: 2 }}
        >
          Guardar configuración
        </button>
      </form>
      {legalHistory && <Modal title={`Historial · ${legalHistory.title}`} close={() => setLegalHistory(null)}>
        {!legalHistory.entries.length && <p>No hay cambios registrados desde que se habilitó el historial.</p>}
        {legalHistory.entries.map((entry, index) => <section key={`${entry.at}-${index}`}>
          <strong>Actualizado el {date(entry.at)}</strong>
          <details><summary>Versión anterior · {legalVersion(entry.detail.previous.version)}</summary><p className="pre">{entry.detail.previous.text}</p></details>
          <details><summary>Versión publicada · {legalVersion(entry.detail.current.version)}</summary><p className="pre">{entry.detail.current.text}</p></details>
        </section>)}
      </Modal>}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
