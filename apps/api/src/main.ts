import { migrateClientChanges, CLIENT_CHANGES_MIGRATION } from "./migration";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Module,
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  Query,
  HttpException,
} from "@nestjs/common";
import { Request, Response, json, static as serveStatic } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { hash, compare } from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyResendWebhook,
  mailConfigured,
  processMailQueue,
  queueAccessEmail,
  requireMail,
  testMailRecipient,
  verifyResendWebhook,
} from "./mail";
import { customerForEmail } from "./identity";
import { footer, promotionalTemplate } from "./message-text";
import { processAutomations, queueAutomationTest } from "./automations";
import { historyRows, HistoryQuery } from "./history";
import { bootstrap } from "./bootstrap";
import { Store } from "./store";
import {
  Actor,
  State,
  User,
  id,
  ensure,
  digits,
  days,
  audit,
  execute,
  publicView,
  daily,
  newCustomer,
  gift,
  defaultConfig,
  activateCustomer,
  normalized,
  notify,
  purchaseCampaigns,
} from "./domain";
import ExcelJS from "exceljs";
import { reportRows } from "./reports";
import {
  cancelInvitationBatch,
  invitationPlan,
  invitationsSentToday,
  processInvitationBatch,
  startInvitationBatch,
} from "./invitations";
import { extensionCommand, promotionAudience } from "./extensions";
import {
  emailKey,
  personName,
  birthdayInput,
  argentinaPhone,
  acceptTerms,
  acceptUpdatedTerms,
  currentLegalVersion,
  needsLegalAcceptance,
} from "./identity";
import {
  parseWorkbook,
  applyImport,
  planBalanceImport,
  balanceImportWarnings,
  undoLastImport,
  importHistory,
  clientImportTemplate,
} from "./imports";
const store = new Store();
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
const now = () => new Date().toISOString();
function historyFilters(q: Record<string, unknown>): HistoryQuery {
  const filters: HistoryQuery = {};
  for (const key of ["customerId", "search", "type", "actorId", "status", "from", "to"] as const) {
    const value = q[key];
    ensure(value === undefined || (typeof value === "string" && value.length <= 200), "Filtro inválido.");
    if (typeof value === "string" && value) filters[key] = value;
  }
  return filters;
}
function balancePlanFingerprint(s: State, b: any) {
  return digest(
    JSON.stringify({
      file: digest(b.base64),
      selection: b.selection,
      fileDate: b.fileDate,
      zeroMissing: b.zeroMissing === true,
      ignoredRows: b.ignoredRows || [],
      minimum: s.config.accountOverdueMinimum,
      threshold: s.config.accountChangeConfirmPercent,
      importHistory: s.audit
        .filter(
          (entry) =>
            (entry.action === "import.confirmed" &&
              entry.target === "balances") ||
            entry.action === "import.undone",
        )
        .map(({ id, detail }) => ({ id, detail }))
        .sort((a, b) => a.id.localeCompare(b.id)),
      customers: s.customers.map(
        ({ id, name, ninox, hasAccount, account }) => ({
          id,
          name,
          ninox,
          hasAccount,
          account,
        }),
      ),
    }),
  );
}
const webOrigin = () =>
  process.env.WEB_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  "http://localhost:5173";
function actor(s: State, req: Request, allowSetup = false, allowLegal = false): Actor {
  const session = s.sessions.find(
    (t) =>
      t.id === digest(req.cookies?.morowa_session || "") && t.expires > now(),
  );
  const u = s.users.find((u) => u.id === session?.userId);
  if (session?.lastActive && days(session.lastActive, 30 / 1440) < now())
    throw new HttpException(
      "Tu sesión venció por inactividad. Volvé a ingresar.",
      401,
    );
  if (!u || u.disabled)
    throw new HttpException("Iniciá sesión para continuar.", 401);
  if (u.mustChange && !allowSetup)
    throw new HttpException("Completá el primer ingreso.", 403);
  const portal = u.role === "customer" || (!!u.customerId && (u.teamDisabled || session?.view === "portal"));
  if (portal && !allowLegal) {
    const customer = s.customers.find((c) => c.id === u.customerId);
    if (!customer) throw new HttpException("Cuenta de clienta inexistente.", 403);
    if (needsLegalAcceptance(s, customer))
      throw new HttpException({ message: "Revisá y aceptá las bases actualizadas.", code: "TERMS_REQUIRED" }, 403);
  }
  return { id: u.id, role: portal ? "customer" : u.role, customerId: u.customerId };
}
function sessionDetails(s: State, u: User, view: "portal" | "panel" = "panel") {
  const portal = u.role === "customer" || (!!u.customerId && (u.teamDisabled || view === "portal"));
  const customer = portal
    ? s.customers.find((item) => item.id === u.customerId)
    : undefined;
  return {
    actor: { id: u.id, role: portal ? "customer" as const : u.role, customerId: u.customerId },
    canSwitchView: u.role !== "customer" && !!u.customerId && !u.teamDisabled &&
      s.customers.some((item) => item.id === u.customerId && ["active", "blocked"].includes(item.status)),
    mustChange: u.mustChange,
    legal: customer && needsLegalAcceptance(s, customer)
      ? {
          ...currentLegalVersion(s),
          terms: s.config.terms,
          privacy: s.config.privacy || "Política de prueba pendiente de aprobación.",
        }
      : null,
  };
}
function cookie(res: Response, value: string) {
  res.cookie("morowa_session", value, {
    httpOnly: true,
    secure:
      process.env.COOKIE_SECURE === "true" ||
      process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 8 * 3600000,
    path: "/",
  });
}
async function credentials(s: State, cid: string, password?: string) {
  const c = s.customers.find((c) => c.id === cid)!;
  if (!s.users.some((u) => u.customerId === cid))
    s.users.push({
      id: id(),
      login: c.email.toLowerCase(),
      customerId: cid,
      role: "customer",
      passwordHash: await hash(password || randomBytes(32).toString("hex"), 12),
      mustChange: true,
      createdAt: now(),
      failures: 0,
    });
}
async function invitation(s: State, u: User, reset = false, copyOnly = false) {
  const c = s.customers.find((c) => c.id === u.customerId);
  ensure(
    !u.disabled && (!c || ["pending", "active", "blocked"].includes(c.status)),
    "La cuenta aún no está aprobada.",
  );
  ensure(
    !u.lastInvite || days(u.lastInvite, 1 / 1440) <= now(),
    "Esperá un minuto antes de generar otro enlace.",
  );
  const raw = randomBytes(32).toString("hex");
  u.tokenHash = digest(raw);
  const hours = c?.status === "pending" || (!c && u.mustChange) ? 48 : 4;
  u.tokenExpires = days(now(), hours / 24);
  u.lastInvite = now();
  u.inviteCount = (u.inviteCount || 0) + 1;
  const link = webOrigin() + "/#activar/" + raw;
  if (!copyOnly) {
    const key = reset && (c?.status !== "pending" && !u.mustChange)
      ? "recovery"
      : c ? "invite" : "teamActivation";
    const t = s.config.templates[key];
    ensure(t?.enabled, "El envío de este mensaje de acceso está deshabilitado.");
    ensure(t.body.includes("{link}"), "La plantilla de acceso debe contener {link}.");
    ensure(!t.title.includes("{link}"), "El enlace de acceso no puede ir en el título.");
    const fill = (text: string) => text
      .replaceAll("{link}", link)
      .replaceAll("{nombre}", c?.firstName || u.name || "equipo");
    const body = `${fill(t.body)} Este enlace vence en ${hours} horas y se puede usar una sola vez.`;
    queueAccessEmail(s, c?.email || u.login, fill(t.title), body, now(), key, c?.id);
  }
  return link;
}
const limiter = new Map<string, { count: number; until: number }>();
function rate(req: Request) {
  const key = req.ip || "local";
  const entry = limiter.get(key);
  if (entry && entry.until > Date.now()) {
    if (++entry.count > 30)
      throw new HttpException("Demasiados intentos. Probá en 15 minutos.", 429);
  } else limiter.set(key, { count: 1, until: Date.now() + 900000 });
  if (limiter.size > 10000)
    for (const [k, v] of limiter) if (v.until < Date.now()) limiter.delete(k);
}
@Controller("api")
class Api {
  @Get("health") health() {
    return {
      ok: true,
      service: "Club Morowa",
      revision: process.env.RENDER_GIT_COMMIT?.slice(0, 12) || "local",
    };
  }
  @Post("webhooks/resend") async resendWebhook(@Req() req: Request) {
    const secret = process.env.RESEND_WEBHOOK_SECRET,
      rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!secret)
      throw new HttpException("Webhook de correo no configurado.", 503);
    if (!rawBody) throw new HttpException("Webhook inválido.", 400);
    let event;
    try {
      event = verifyResendWebhook(
        rawBody,
        {
          "svix-id": req.get("svix-id"),
          "svix-timestamp": req.get("svix-timestamp"),
          "svix-signature": req.get("svix-signature"),
        },
        secret,
      );
    } catch {
      throw new HttpException("Webhook inválido.", 401);
    }
    const updated = await store.tx((s) => applyResendWebhook(s, event));
    if (
      !updated &&
      [
        "email.sent",
        "email.delivered",
        "email.bounced",
        "email.failed",
      ].includes(event.type)
    )
      throw new HttpException("El correo todavía no está sincronizado.", 503);
    return { ok: true };
  }
  @Get("session") session(@Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req, true, true);
      const u = s.users.find((u) => u.id === a.id)!;
      const session = s.sessions.find((item) => item.id === digest(req.cookies?.morowa_session || ""));
      return sessionDetails(s, u, session?.view);
    });
  }
  @Post("session/view") switchView(@Body() body: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req, false, true);
      const user = s.users.find((item) => item.id === a.id)!;
      ensure(user.role !== "customer" && user.customerId && !user.teamDisabled, "Esta cuenta no tiene acceso al panel y al portal.");
      ensure(body.view === "portal" || body.view === "panel", "Vista inválida.");
      const customer = s.customers.find((item) => item.id === user.customerId);
      ensure(customer && ["active", "blocked"].includes(customer.status), "La cuenta de clienta no está activa.");
      const session = s.sessions.find((item) => item.id === digest(req.cookies?.morowa_session || ""));
      ensure(session, "La sesión venció.");
      session.view = body.view;
      return sessionDetails(s, user, session.view);
    });
  }
  @Post("login") async login(
    @Body() b: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    rate(req);
    const result = await store.tx(async (s) => {
      const login = emailKey(b.login || b.email);
      const customer = customerForEmail(s, login);
      const matches = s.users.filter((u) =>
        u.role === "customer"
          ? u.customerId === customer?.id
          : u.login.toLowerCase() === login,
      );
      const u =
        matches.length === 1 &&
        (login.includes("@") ||
          (login === "ventas" && matches[0].role === "seller"))
          ? matches[0]
          : undefined;
      const failure = {
        error: "Datos incorrectos o acceso temporalmente no disponible.",
      };
      if (!u || u.disabled || (u.lockedUntil && u.lockedUntil > now()))
        return failure;
      const c = s.customers.find((c) => c.id === u.customerId);
      if (!(await compare(String(b.password || ""), u.passwordHash))) {
        u.failures++;
        if (u.failures >= 5) {
          u.lockedUntil = days(now(), 15 / 1440);
          u.failures = 0;
        }
        return failure;
      }
      const customerOnly = u.role === "customer" || u.teamDisabled;
      if (customerOnly && c?.status === "approval")
        return {
          error: "Tu solicitud está en revisión, te avisamos por mail.",
        };
      if (customerOnly && c?.status === "rejected") return failure;
      if ((customerOnly && c?.status === "pending") || u.mustChange)
        return {
          error:
            "Activá tu cuenta desde el enlace de invitación. Podés solicitarlo en Olvidé mi contraseña.",
        };
      u.failures = 0;
      u.lastLogin = now();
      const raw = randomBytes(32).toString("hex");
      s.sessions.push({
        id: digest(raw),
        userId: u.id,
        expires: days(now(), 8 / 24),
        lastActive: now(),
      });
      return {
        raw,
        ...sessionDetails(s, u),
      };
    });
    if ("error" in result) throw new HttpException(result.error!, 401);
    cookie(res, result.raw);
    const { raw, ...safe } = result;
    return safe;
  }
  @Post("activity") activity(@Req() req: Request) {
    return store.tx((s) => {
      actor(s, req, true, true);
      const t = s.sessions.find(
        (t) => t.id === digest(req.cookies?.morowa_session || ""),
      );
      if (t) t.lastActive = now();
      return { ok: true };
    });
  }
  @Post("logout") logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.clearCookie("morowa_session", { path: "/" });
    return store.tx((s) => {
      s.sessions = s.sessions.filter(
        (t) => t.id !== digest(req.cookies?.morowa_session || ""),
      );
      return { ok: true };
    });
  }
  @Post("legal/accept") legalAccept(@Body() body: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req, false, true);
      ensure(a.role === "customer" && a.customerId, "Solo una clienta puede aceptar sus bases.");
      const customer = s.customers.find((item) => item.id === a.customerId);
      ensure(customer, "Cuenta de clienta inexistente.");
      ensure(needsLegalAcceptance(s, customer), "Las bases actuales ya fueron aceptadas.");
      acceptUpdatedTerms(s, customer, body, now());
      audit(s, a, "terms.accepted", customer.id, currentLegalVersion(s), now());
      const user = s.users.find((item) => item.id === a.id)!;
      return sessionDetails(s, user, "portal");
    });
  }
  @Get("legal/history") legalHistory(@Query("field") field: string, @Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      ensure(["terms", "privacy", "conditions"].includes(field), "Texto inválido.");
      return s.audit.filter((entry) => entry.action === "legal.updated" && entry.target === field)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(({ at, actorId, detail }) => ({ at, actorId, detail }));
    });
  }
  @Get("public-config") publicConfig() {
    return store.tx((s) => ({
      terms: s.config.terms,
      privacy:
        s.config.privacy || "Política de prueba pendiente de aprobación.",
      termsVersion: s.config.termsVersion,
      privacyVersion: s.config.privacyVersion,
    }));
  }
  @Post("register") register(@Body() b: any, @Req() req: Request) {
    rate(req);
    return store.tx(async (s) => {
      const email = emailKey(b.email);
      const existing = customerForEmail(s, email);
      if (existing) {
        if (existing.status === "pending") {
          await credentials(s, existing.id);
          const u = s.users.find((u) => u.customerId === existing.id)!;
          if (!u.lastInvite || days(u.lastInvite, 1 / 1440) <= now())
            await invitation(s, u);
          return { message: "Ya estás en el Club, revisá tu mail." };
        }
        return {
          message:
            existing.status === "active"
              ? "Ya tenés cuenta, ingresá."
              : "Tu solicitud está en revisión, te avisamos por mail.",
        };
      }
      const firstName = personName(b.firstName),
        lastName = personName(b.lastName);
      ensure(
        firstName.length >= 2 && lastName.length >= 2,
        "Completá nombre y apellido.",
      );
      ensure(
        typeof b.password === "string" &&
          b.password.length >= 8 &&
          Buffer.byteLength(b.password) <= 72,
        "La contraseña necesita al menos 8 caracteres y hasta 72 bytes.",
      );
      const phone = argentinaPhone(b.area, b.phone),
        birthday = birthdayInput(b.birthday);
      const c = newCustomer(
        s,
        {
          name: lastName + ", " + firstName,
          firstName,
          lastName,
          email,
          phone,
          birthday,
        },
        now(),
        "approval",
      );
      acceptTerms(s, c, b, now());
      await credentials(s, c.id, b.password);
      const u = s.users.find((u) => u.customerId === c.id)!;
      u.mustChange = false;
      audit(
        s,
        { id: "public", role: "customer" },
        "registration.requested",
        c.id,
        { termsVersion: c.termsVersion, privacyVersion: c.privacyVersion },
        now(),
      );
      notify(
        s,
        c,
        "Recibimos tu solicitud al Club Morowa",
        `Hola ${c.firstName}, recibimos tu solicitud. El equipo la revisará y te avisaremos por email cuando esté aprobada. Todavía no necesitás activar nada: después podrás ingresar con el email y la contraseña que elegiste.`,
        "service",
        now(),
      );
      for (const admin of s.users.filter(
        (u) => u.role === "admin" && !u.disabled && !u.teamDisabled,
      ))
        s.outbox.push({
          id: id(),
          to: admin.login,
          subject: "Nueva solicitud de registro",
          text: `${c.name} solicitó ingresar al Club. Revisala en Pendientes.`,
          status: "pending",
          attempts: 0,
          createdAt: now(),
        });
      return {
        registrationCreated: true,
        message:
          "¡Gracias por sumarte! Revisamos tu solicitud y te avisamos por mail. Si no lo ves, revisá spam o promociones.",
      };
    });
  }
  @Post("team/register-club") registerTeamCustomer(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin" || a.role === "seller", "Solo integrantes del equipo.");
      const u = s.users.find((item) => item.id === a.id)!;
      ensure(!u.customerId && u.login !== "ventas", "Esta cuenta ya tiene una solicitud o no usa un email personal.");
      ensure(!customerForEmail(s, u.login), "Ya existe una clienta con este email; contactá a administración.");
      ensure(
        s.users.filter((item) => item.login.toLowerCase() === u.login.toLowerCase()).length === 1,
        "El email está duplicado; contactá a administración.",
      );
      const firstName = personName(b.firstName), lastName = personName(b.lastName);
      ensure(firstName.length >= 2 && lastName.length >= 2, "Completá nombre y apellido.");
      const version = currentLegalVersion(s);
      ensure(b.termsVersion === version.termsVersion && b.privacyVersion === version.privacyVersion,
        "Los textos cambiaron. Revisá las versiones actuales antes de aceptar.");
      const c = newCustomer(s, {
        firstName, lastName, name: `${lastName}, ${firstName}`, email: u.login,
        phone: argentinaPhone(b.area, b.phone), birthday: birthdayInput(b.birthday),
      }, now(), "approval", u.id);
      acceptTerms(s, c, b, now());
      u.customerId = c.id;
      audit(s, a, "registration.requested", c.id, currentLegalVersion(s), now());
      notify(s, c, "Recibimos tu solicitud al Club Morowa",
        `Hola ${c.firstName}, recibimos tu solicitud. El equipo la revisará y te avisaremos por email cuando esté aprobada.`,
        "service", now());
      for (const admin of s.users.filter((item) => item.role === "admin" && !item.disabled && !item.teamDisabled))
        s.outbox.push({
          id: id(), to: admin.login, subject: "Nueva solicitud de registro",
          text: `${c.name} solicitó ingresar al Club. Revisala en Pendientes.`,
          status: "pending", attempts: 0, createdAt: now(),
        });
      return { ok: true, message: "Solicitud enviada. Administración debe aprobarla." };
    });
  }
  @Post("recover") recover(@Body() b: any, @Req() req: Request) {
    rate(req);
    if (!store.demo) requireMail();
    return store.tx(async (s) => {
      ensure(
        ["invite", "recovery", "teamActivation"].every((key) => s.config.templates[key]?.enabled),
        "La recuperación por email no está disponible. Contactá al equipo.",
      );
      const email = emailKey(b.email || b.login),
        c = customerForEmail(s, email);
      if (c) await credentials(s, c.id);
      const u = s.users.find((u) =>
        c ? u.customerId === c.id : u.login === email,
      );
      if (
        u &&
        !u.disabled &&
        (!c || ["pending", "active", "blocked"].includes(c.status)) &&
        (!u.lastInvite || days(u.lastInvite, 1 / 1440) <= now())
      ) {
        await invitation(s, u, true);
      }
      return {
        ok: true,
        message: store.demo
          ? "Modo demostración: no se envían correos reales. Si ese email está en el Club, el enlace queda en la cola simulada."
          : "Si ese email está en el Club y la cuenta está habilitada, recibirás un enlace. Revisá tu bandeja y spam. Podés solicitar otro después de un minuto.",
      };
    });
  }
  @Post("activation-info") activationInfo(@Body() b: any, @Req() req: Request) {
    rate(req);
    return store.tx((s) => {
      const u = s.users.find(
        (u) =>
          !u.disabled &&
          u.tokenHash === digest(String(b.token)) &&
          u.tokenExpires! > now(),
      );
      ensure(u, "El enlace venció o ya fue utilizado.");
      const c = s.customers.find((c) => c.id === u.customerId);
      return {
        expiresAt: u.tokenExpires,
        needsActivation: c?.status === "pending",
        needsBirthday: !!c && !c.birthday,
        needsPhone: !!c && !c.phone,
      };
    });
  }
  @Post("activate") activate(
    @Body() b: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    rate(req);
    return store.tx(async (s) => {
      const u = s.users.find(
        (u) =>
          u.tokenHash === digest(String(b.token)) && u.tokenExpires! > now(),
      );
      ensure(u && !u.disabled, "El enlace venció o ya fue utilizado.");
      ensure(
        String(b.password || "").length >= 8,
        "La contraseña necesita al menos 8 caracteres.",
      );
      const c = s.customers.find((c) => c.id === u.customerId);
      ensure(
        !c || ["pending", "active", "blocked"].includes(c.status),
        "La cuenta aún no está aprobada.",
      );
      if (c?.status === "pending") {
        if (!c.birthday) c.birthday = birthdayInput(b.birthday);
        if (!c.phone) c.phone = argentinaPhone(b.area, b.phone);
        acceptTerms(s, c, b, now());
        activateCustomer(s, c, now());
        processAutomations(s, now());
        audit(
          s,
          { id: u.id, role: u.role },
          "terms.accepted",
          c.id,
          { termsVersion: c.termsVersion, privacyVersion: c.privacyVersion },
          now(),
        );
      }
      u.mustChange = false;
      u.failures = 0;
      u.lockedUntil = undefined;
      u.passwordHash = await hash(b.password, 12);
      u.tokenHash = undefined;
      u.tokenExpires = undefined;
      s.sessions = s.sessions.filter((t) => t.userId !== u.id);
      const raw = randomBytes(32).toString("hex");
      s.sessions.push({
        id: digest(raw),
        userId: u.id,
        expires: days(now(), 8 / 24),
        lastActive: now(),
      });
      cookie(res, raw);
      return {
        ...sessionDetails(s, u),
      };
    });
  }
  @Get("state") state(@Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      daily(s, now());
      return {
        ...publicView(s, a, now()),
        shopWhatsapp: s.config.shopWhatsapp ?? process.env.SHOP_WHATSAPP ?? "",
        demo: store.demo,
        currentUser: {
          name: s.users.find((u) => u.id === a.id)?.name,
          email: s.users.find((u) => u.id === a.id)!.login,
          customerStatus: s.customers.find((c) => c.id === a.customerId)?.status,
        },
        mailReady: a.role === "admin" ? mailConfigured() : undefined,
        mailTestRecipient: a.role === "admin" ? testMailRecipient() : undefined,
      };
    });
  }
  @Get("customers/search") search(@Query("q") q: string, @Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role !== "customer", "Sin permiso.");
      const term = normalized(String(q || ""));
      ensure(term.length >= 2, "Ingresá al menos dos caracteres.");
      return s.customers
        .filter((c) =>
          [c.name, c.email, c.phone].some((value) =>
            normalized(value).includes(term),
          ),
        )
        .map((c) => c.id);
    });
  }
  @Get("campaigns/eligible") eligibleCampaigns(
    @Query("customerId") customerId: string,
    @Req() req: Request,
  ) {
    return store.tx((s) => {
      ensure(actor(s, req).role !== "customer", "Sin permiso.");
      ensure(s.customers.some((c) => c.id === customerId), "Clienta inexistente.");
      return purchaseCampaigns(s, customerId, now()).map(
        ({ name, multiplier }) => ({ name, multiplier }),
      );
    });
  }
  @Post("command") command(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      daily(s, now());
      if (extensionCommand(s, a, b.action, b.input || {}, now())) {
        if (b.action === "message.schedule") daily(s, now());
        else processAutomations(s, now());
        return { ok: true };
      }
      if (b.action === "customer.create" && a.role !== "admin")
        b.input = { ...b.input, hasAccount: false };
      const result = execute(s, a, b.action, b.input || {}, now());
      if (b.action === "customer.create") {
        await credentials(s, result.id);
        await invitation(
          s,
          s.users.find((u) => u.customerId === result.id)!,
        );
      }
      if (b.action === "registration.approve")
        await credentials(s, b.input.customerId);
      processAutomations(s, now());
      return result;
    });
  }
  @Post("message/audience") messageAudience(
    @Body() b: any,
    @Req() req: Request,
  ) {
    return store.tx((s) => {
      ensure(actor(s, req).role !== "customer", "Solo equipo.");
      ensure(
        ["all", "inactive", "birthday", "expiry", "best"].includes(b.segment),
        "Grupo de destinatarias inválido.",
      );
      ensure(
        !b.customerId ||
          s.customers.some(
            (c) => c.id === b.customerId && c.status === "active",
          ),
        "La clienta seleccionada no está activa.",
      );
      const { recipients, noConsent, atLimit } = promotionAudience(
        s,
        b.segment,
        now(),
        b.customerId,
      );
      return { count: recipients.length, noConsent, atLimit };
    });
  }
  @Post("invite") invite(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      ensure(a.role !== "customer", "Sin permiso.");
      const u = s.users.find((u) => u.customerId === b.customerId);
      ensure(u, "Cuenta inexistente.");
      const link = await invitation(
        s,
        u,
        b.reset === true,
        b.copyOnly === true,
      );
      audit(
        s,
        a,
        b.copyOnly
          ? "activation.link_copied"
          : b.reset
            ? "password.reset_requested"
            : "invitation.queued",
        b.customerId,
        {},
        now(),
      );
      return {
        ok: true,
        link: b.copyOnly ? link : undefined,
        message: b.copyOnly
          ? "Enlace generado"
          : mailConfigured()
            ? "Invitación en cola"
            : "Guardado en cola; envío de emails no configurado",
      };
    });
  }
  @Get("import/client-template") clientTemplate(@Req() req: Request, @Res() res: Response) {
    return store.tx(async (s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      const workbook = clientImportTemplate();
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=Plantilla_Clientas_Club_Morowa.xlsx");
      res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
    });
  }
  @Post("import/preview") preview(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      return { rows: await parseWorkbook(b.base64, b.kind, s) };
    });
  }
  @Get("import/history") history(@Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      return { imports: importHistory(s) };
    });
  }
  @Post("import/plan") importPlan(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      ensure(
        b.kind === "balances" && Array.isArray(b.selection),
        "Importación inválida.",
      );
      const rows = await parseWorkbook(b.base64, b.kind, s);
      const plan = planBalanceImport(
        s,
        a,
        rows,
        b.selection,
        b.fileDate,
        b.zeroMissing === true,
        now(),
        b.ignoredRows || [],
      );
      const warnings = balanceImportWarnings(
        s,
        createHash("sha256")
          .update(Buffer.from(b.base64, "base64"))
          .digest("hex"),
        b.fileDate,
      );
      return {
        ...plan,
        ...warnings,
        fingerprint: balancePlanFingerprint(s, b),
      };
    });
  }
  @Post("import/confirm") importConfirm(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      ensure(Array.isArray(b.selection), "Selección inválida.");
      const rows = await parseWorkbook(b.base64, b.kind, s);
      if (b.kind === "balances") {
        ensure(
          b.fingerprint === balancePlanFingerprint(s, b),
          "La información cambió. Revisá nuevamente el resumen antes de importar.",
        );
        const plan = planBalanceImport(
          s,
          a,
          rows,
          b.selection,
          b.fileDate,
          b.zeroMissing === true,
          now(),
          b.ignoredRows || [],
        );
        ensure(
          !plan.requiresExtraConfirmation || b.confirmMassChange === true,
          "Confirmá expresamente los cambios masivos de estado.",
        );
        const warnings = balanceImportWarnings(
          s,
          createHash("sha256")
            .update(Buffer.from(b.base64, "base64"))
            .digest("hex"),
          b.fileDate,
        );
        ensure(
          !warnings.older || b.confirmOlder === true,
          "Confirmá que querés importar un archivo anterior al último cargado.",
        );
        ensure(
          !warnings.duplicate || b.confirmDuplicate === true,
          "Confirmá que querés volver a importar este archivo.",
        );
      }
      const result = applyImport(
        s,
        a,
        rows,
        b.kind,
        b.selection,
        b.fileDate,
        b.zeroMissing === true,
        now(),
        b.ignoredRows || [],
        createHash("sha256")
          .update(Buffer.from(b.base64, "base64"))
          .digest("hex"),
      );
      for (const c of s.customers.filter((c) => c.status === "pending"))
        await credentials(s, c.id);
      return result;
    });
  }
  @Get("ticket/photo") ticketPhoto(
    @Query("id") ticketId: string,
    @Req() req: Request,
  ) {
    return store.tx((s) => {
      ensure(actor(s, req).role !== "customer", "Solo equipo.");
      const t = s.submissions.find((t) => t.id === ticketId);
      ensure(t, "Ticket inexistente.");
      return { photo: t.photo };
    });
  }
  @Get("history") movementHistory(@Query() q: Record<string, unknown>, @Req() req: Request) {
    return store.tx((s) => {
      const filters = historyFilters(q);
      const page = Number(q.page || 1);
      ensure(Number.isInteger(page) && page >= 1, "Página inválida.");
      const result = historyRows(s, actor(s, req), filters);
      return { rows: result.rows.slice((page - 1) * 50, page * 50), total: result.rows.length, actors: result.actors };
    });
  }
  @Get("history/excel") historyExcel(@Query() q: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
    return store.tx(async (s) => {
      const result = historyRows(s, actor(s, req), historyFilters(q));
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Historial");
      sheet.columns = [
        { header: "Fecha y hora", key: "at", width: 25 },
        { header: "Movimiento", key: "label", width: 32 },
        { header: "Clienta", key: "customer", width: 28 },
        { header: "Quién", key: "actor", width: 26 },
        { header: "Estado", key: "status", width: 18 },
        { header: "Detalle", key: "detail", width: 45 },
        { header: "Importe", key: "amount", width: 18 },
        { header: "Puntos", key: "points", width: 16 },
      ];
      sheet.addRows(result.rows.map((row) => ({ ...row, at: new Date(row.at).toLocaleString("es-AR", { timeZone: "America/Argentina/Mendoza" }) })));
      sheet.getRow(1).font = { bold: true };
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=morowa-historial.xlsx");
      res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
    });
  }
  @Get("reports") reports(@Query() q: any, @Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      const from = q.from || days(now(), -30),
        to = q.to || now();
      ensure(
        Number.isFinite(Date.parse(from)) &&
          Number.isFinite(Date.parse(to)) &&
          from <= to,
        "Período inválido.",
      );
      return {
        rows: reportRows(s, q.type || "summary", from, to, now(), q.order),
      };
    });
  }
  @Get("reports/excel") reportExcel(
    @Query() q: any,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return store.tx(async (s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      const rows = reportRows(
        s,
        q.type || "summary",
        q.from || days(now(), -30),
        q.to || now(),
        now(),
        q.order,
      );
      const w = new ExcelJS.Workbook();
      const sheet = w.addWorksheet("Reporte");
      sheet.columns = Object.keys(rows[0] || { Resultado: "" }).map((k) => ({
        header: k,
        key: k,
        width: 25,
      }));
      sheet.addRows(rows);
      sheet.getRow(1).font = { bold: true };
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=morowa-reporte.xlsx",
      );
      res.send(Buffer.from(await w.xlsx.writeBuffer()));
    });
  }
  @Post("import/undo") undoImport(@Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      return undoLastImport(s, a, now());
    });
  }
  @Get("invite/batch-plan") batchPlan(@Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      return invitationPlan(s, now());
    });
  }
  @Post("invite/batch-schedule") scheduleBatch(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      if (!store.demo) requireMail();
      const batch = startInvitationBatch(s, a, b.fingerprint, now());
      return { count: batch.total };
    });
  }
  @Post("invite/batch-cancel") cancelBatch(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      cancelInvitationBatch(s, actor(s, req), b.id, now());
      return { ok: true };
    });
  }
  @Post("invite/batch") inviteBatch(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      const count = Number(b.count);
      const limit = s.config.dailyInviteLimit ?? 50;
      ensure(Number.isInteger(count) && count >= 1 && count <= limit, "Tamaño de tanda inválido.");
      const used = invitationsSentToday(s, now());
      ensure(used + count <= limit, `Máximo ${limit} invitaciones por día.`);
      let sent = 0;
      for (const c of s.customers
        .filter((c) => c.status === "pending")
        .sort((a, b) => a.joined.localeCompare(b.joined))) {
        if (sent >= count) break;
        await credentials(s, c.id);
        const u = s.users.find((u) => u.customerId === c.id)!;
        if (u.lastInvite && days(u.lastInvite, s.config.reinviteDays) > now())
          continue;
        await invitation(s, u);
        audit(s, a, "invitation.batch_item", c.id, {}, now());
        sent++;
      }
      return { count: sent };
    });
  }
  @Post("templates/audience") templateAudience(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      ensure(["expiry", "voucherExpiry", "birthday"].includes(b.key), "Este mensaje no tiene destinatarias programadas.");
      const preview = structuredClone(s);
      execute(preview, a, "config.save", b.config, now());
      for (const [key, template] of Object.entries(preview.config.templates))
        if (key !== b.key) template.enabled = false;
      preview.campaigns = [];
      preview.automations = [];
      const messages = preview.messages.length, outbox = preview.outbox.length;
      daily(preview, now());
      const recipients = new Set([
        ...preview.messages.slice(messages).filter((item) => item.templateKey === b.key).map((item) => item.customerId),
        ...preview.outbox.slice(outbox).filter((item) => item.templateKey === b.key && item.customerId).map((item) => item.customerId!),
      ]);
      return { count: recipients.size };
    });
  }
  @Post("templates/test") testTemplate(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      const u = s.users.find((u) => u.id === a.id)!;
      const saved = s.config.templates[b.key];
      ensure(saved || b.key === "campaign", "Plantilla inexistente.");
      const t = b.draft === undefined ? saved : b.draft;
      ensure(
        t &&
          typeof t.title === "string" &&
          t.title.trim().length > 0 &&
          t.title.length <= 200 &&
          typeof t.body === "string" &&
          t.body.trim().length > 0 &&
          t.body.length <= 10000,
        "Completá un título y texto válidos para la prueba.",
      );
      const sample = (text: string) => text
        .replaceAll("{nombre}", "Ana")
        .replaceAll("{link}", webOrigin())
        .replace(/\{monto\}|\{regalo\}/g, "$5.000")
        .replaceAll("{minima}", "$50.000")
        .replaceAll("{dias}", "30")
        .replaceAll("{fecha}", "31/12/2026")
        .replaceAll("{puntos}", "200")
        .replaceAll("{codigo}", "MOR-EJEMPLO")
        .replaceAll("{ticket}", "0001-12345678")
        .replaceAll("{motivo}", "Motivo de ejemplo");
      s.outbox.push({
        id: id(),
        to: u.login,
        subject: "[PRUEBA] " + sample(t.title),
        text: sample(t.body.replace(footer, "")) + (promotionalTemplate(b.key) ? footer : ""),
        status: "pending",
        attempts: 0,
        createdAt: now(),
      });
      return {
        ok: true,
        message: store.demo
          ? "Prueba guardada en la cola simulada; no se envió email real."
          : "Prueba en cola.",
      };
    });
  }
  @Post("automations/test") testAutomation(@Body() b: unknown, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      if (!store.demo) requireMail();
      const emailId = queueAutomationTest(s, a, b, now());
      return { id: emailId, message: store.demo
        ? "Prueba en cola simulada. Marcá el email como enviado en Mensajes para completar la prueba."
        : "Prueba en cola. Activá el mensaje cuando el envío figure como enviado." };
    });
  }
  @Post("templates/reset") resetTemplate(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      ensure(defaultConfig.templates[b.key], "Plantilla inexistente.");
      if (b.preview === true)
        return { template: structuredClone(defaultConfig.templates[b.key]) };
      s.config.templates[b.key] = structuredClone(
        defaultConfig.templates[b.key],
      );
      audit(s, a, "template.restored", b.key, {}, now());
      return { ok: true };
    });
  }
  @Post("test/email-event") testEmail(@Body() b: any, @Req() req: Request) {
    return store.tx((s) => {
      ensure(
        store.demo && actor(s, req).role === "admin",
        "Solo entorno de prueba y administración.",
      );
      const o = s.outbox.find((o) => o.id === b.id);
      ensure(
        o && ["sent", "delivered", "bounced", "failed"].includes(b.status),
        "Estado inválido.",
      );
      o.status = b.status;
      audit(
        s,
        { id: "demo", role: "admin" },
        "email.simulated",
        o.id,
        { status: b.status },
        now(),
      );
      return { ok: true };
    });
  }
  @Get("team") team(@Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      return s.users
        .filter((u) => u.role !== "customer")
        .map(({ id, name, login, role, disabled, teamDisabled, lastInvite, lastLogin, mustChange, customerId }) => ({
          id,
          name,
          login,
          role,
          disabled: !!disabled || !!teamDisabled,
          linkedCustomer: !!customerId,
          lastInvite,
          lastLogin,
          mustChange,
        }));
    });
  }
  @Post("team") teamSave(@Body() b: any, @Req() req: Request) {
    return store.tx(async (s) => {
      const a = actor(s, req);
      ensure(a.role === "admin", "Solo administradora.");
      let u = s.users.find((u) => u.id === b.id && u.role !== "customer");
      let created = false;
      let linked = false;
      ensure(!b.id || u, "Usuario inexistente.");
      if (!u) {
        const login = emailKey(b.email);
        const shared = login === "ventas";
        ensure(shared || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login), "Email o usuario inválido.");
        ensure(String(b.name || "").trim(), "Completá el nombre.");
        const customer = shared ? undefined : customerForEmail(s, login);
        const existing = s.users.filter((item) => item.login.toLowerCase() === login);
        if (customer) {
          ensure(customer.status === "active", "La clienta debe tener una cuenta activa para vincularla al equipo.");
          ensure(existing.length === 1 && existing[0].role === "customer" && existing[0].customerId === customer.id && !existing[0].disabled && !existing[0].mustChange, "No se puede vincular esta cuenta; revisá sus credenciales.");
          if (b.linkCustomer !== true) return { needsConfirmation: true, customerName: customer.name };
          u = existing[0];
          u.name = personName(b.name);
          u.role = "seller";
          linked = true;
        } else {
          ensure(existing.length === 0, "Email o usuario duplicado.");
        }
        if (shared) {
          ensure(
            b.role !== "admin",
            "El usuario compartido solo puede ser vendedora.",
          );
          ensure(
            typeof b.password === "string" &&
              b.password.length >= 8 &&
              Buffer.byteLength(b.password) <= 72,
            "La contraseña necesita al menos 8 caracteres y hasta 72 bytes.",
          );
        }
        if (!u) {
          u = {
          id: id(),
          name: personName(b.name),
          login,
          role: "seller",
          passwordHash: await hash(
            shared ? b.password : randomBytes(32).toString("hex"),
            12,
          ),
          mustChange: !shared,
          createdAt: now(),
          failures: 0,
          };
          s.users.push(u);
          created = true;
        }
      }
      if (b.role) {
        ensure(["admin", "seller"].includes(b.role), "Rol inválido.");
        ensure(
          u.login !== "ventas" || b.role === "seller",
          "El usuario compartido solo puede ser vendedora.",
        );
        ensure(
          u.id !== a.id || b.role === "admin",
          "No podés quitarte tu propio acceso de administración.",
        );
        u.role = b.role;
      }
      if (typeof b.disabled === "boolean") {
        ensure(u.id !== a.id, "No podés desactivar tu propio usuario.");
        if (u.customerId) {
          u.teamDisabled = b.disabled;
          u.disabled = false;
        } else {
          u.disabled = b.disabled;
        }
      }
      ensure(
        b.password === undefined || u.login === "ventas",
        "La contraseña directa solo está disponible para ventas.",
      );
      if (!created && b.password !== undefined && u.login === "ventas") {
        ensure(
          typeof b.password === "string" &&
            b.password.length >= 8 &&
            Buffer.byteLength(b.password) <= 72,
          "La contraseña necesita al menos 8 caracteres y hasta 72 bytes.",
        );
        u.passwordHash = await hash(b.password, 12);
        u.mustChange = false;
        u.failures = 0;
        u.lockedUntil = undefined;
      }
      s.sessions = s.sessions.filter(
        (t) => t.userId !== u!.id || u!.id === a.id,
      );
      let link;
      if ((b.invite || b.copyOnly) && !linked) {
        ensure(
          u.login !== "ventas",
          "El usuario ventas no recibe invitaciones por email.",
        );
        link = await invitation(s, u, true, b.copyOnly === true);
      }
      audit(
        s,
        a,
        "team.updated",
        u.id,
        { role: u.role, disabled: !!u.disabled || !!u.teamDisabled },
        now(),
      );
      return { ok: true, linked, link: b.copyOnly ? link : undefined };
    });
  }
  @Post("jobs/run") jobs(@Req() req: Request) {
    return store.tx((s) => {
      ensure(actor(s, req).role === "admin", "Solo administradora.");
      daily(s, now());
      return { ok: true };
    });
  }
}
@Module({ controllers: [Api] })
class AppModule {}
async function main() {
  testMailRecipient();
  await store.init();
  await bootstrap(store);
  await store.tx(migrateClientChanges, CLIENT_CHANGES_MIGRATION);
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  let mailRunning = false;
  let mailRequested = false;
  let closing = false;
  let mailTask: Promise<void> | undefined;
  let invitationTask: Promise<void> | undefined;
  let invitationsRunning = false;
  const wakeMail = () => {
    if (closing || store.demo || !mailConfigured()) return;
    mailRequested = true;
    if (mailRunning) return;
    mailRunning = true;
    mailTask = (async () => {
      try {
        while (mailRequested && !closing) {
          mailRequested = false;
          const count = await store.tx((s) => processMailQueue(s, now()));
          if (count === 10) mailRequested = true;
        }
      } catch (e) {
        console.error("Envío de emails falló:", e);
      } finally {
        mailRunning = false;
      }
    })();
  };
  const wakeInvitations = () => {
    if (closing || invitationsRunning) return;
    invitationsRunning = true;
    invitationTask = (async () => {
      try {
        let more = true;
        while (more && !closing) {
          more = await store.tx((s) => processInvitationBatch(
            s,
            now(),
            store.demo || mailConfigured(),
            async (customerId) => {
              await credentials(s, customerId);
              const user = s.users.find((item) => item.customerId === customerId);
              ensure(user, "No se pudo preparar la cuenta de la clienta.");
              await invitation(s, user);
            },
          ));
        }
      } catch (error) {
        console.error("Tanda de invitaciones falló:", error);
        try {
          await store.tx((s) => {
            const batch = s.invitationBatches.find((item) => item.status === "running");
            if (batch) batch.error = "No se pudo preparar la invitación. Se volverá a intentar; revisá los registros.";
          });
        } catch (recordError) {
          console.error("No se pudo registrar el error de la tanda:", recordError);
        }
      } finally {
        invitationsRunning = false;
        wakeMail();
      }
    })();
  };
  if (process.env.NODE_ENV === "production")
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.use(
    json({
      limit: "12mb",
      verify(req, _res, body) {
        if (req.url?.split("?")[0] === "/api/webhooks/resend")
          (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(body);
      },
    }),
  );
  app.use(helmet());
  app.use(cookieParser());
  const origins = new Set([
    webOrigin(),
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    ...(process.env.EXTRA_WEB_ORIGINS || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ]);
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || origins.has(origin)),
    credentials: true,
  });
  app.use((req: Request, res: Response, next: () => void) => {
    if (
      req.method === "POST" &&
      req.path !== "/api/webhooks/resend" &&
      (!req.headers.origin || !origins.has(req.headers.origin))
    ) {
      res.status(403).json({ message: "Origen no autorizado." });
      return;
    }
    next();
  });
  app.use((req: Request, res: Response, next: () => void) => {
    if (req.method === "POST" && req.path !== "/api/webhooks/resend")
      res.once("finish", () => {
        wakeMail();
        wakeInvitations();
      });
    next();
  });
  app.useGlobalFilters({
    catch(e: any, host: any) {
      const res = host.switchToHttp().getResponse() as Response;
      const details = e instanceof HttpException ? e.getResponse() : undefined;
      res.status(e instanceof HttpException ? e.getStatus() : 400).json({
        message:
          e instanceof Error ? e.message : "No se pudo completar la operación.",
        ...(details && typeof details === "object" && "code" in details && details.code === "TERMS_REQUIRED"
          ? { code: "TERMS_REQUIRED" }
          : {}),
      });
    },
  });
  const webDist = resolve(__dirname, "../../web/dist");
  if (process.env.SERVE_WEB === "true" && existsSync(webDist)) {
    app.use(serveStatic(webDist));
  }
  await app.listen(
    Number(process.env.PORT || 3001),
    process.env.HOST ||
      (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
  );
  console.log(`API Morowa en http://localhost:${process.env.PORT || 3001}`);
  wakeMail();
  wakeInvitations();
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await store.tx((s) => daily(s, now()));
    } catch (e) {
      console.error("Tarea programada falló:", e);
    } finally {
      running = false;
      wakeMail();
      wakeInvitations();
    }
  }, 60000);
  const close = async () => {
    closing = true;
    clearInterval(timer);
    await app.close();
    await mailTask;
    await invitationTask;
    await store.close();
    process.exit(0);
  };
  process.on("SIGTERM", close);
  process.on("SIGINT", close);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
