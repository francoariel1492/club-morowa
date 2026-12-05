import { ensure, digits, State, Customer, validateBirthday } from "./domain";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
export const emailKey = (value: unknown) =>
  String(value || "")
    .trim()
    .toLowerCase();
export function personName(value: unknown) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("es-AR")
    .replace(/(^|[\s'-])\p{L}/gu, (c) => c.toLocaleUpperCase("es-AR"));
}
export function birthdayInput(value: unknown) {
  const v = String(value || "").trim();
  const parts = v.includes("/")
    ? v.split("/")
    : v.length === 4
      ? [v.slice(0, 2), v.slice(2)]
      : [];
  ensure(
    parts.length === 2 && parts.every((p) => /^\d{1,2}$/.test(p)),
    "Completá tu cumpleaños con día y mes (DD/MM).",
  );
  const result = parts.map((p) => p.padStart(2, "0")).join("/");
  validateBirthday(result);
  return result;
}
export function argentinaPhone(area: unknown, number: unknown) {
  let a = digits(area).replace(/^0/, "");
  let n = digits(number).replace(/^15/, "");
  ensure(
    a.length >= 2 && a.length <= 4 && (a + n).length === 10,
    "El código de área y celular deben sumar 10 dígitos, sin 0 ni 15.",
  );
  return "549" + a + n;
}
export function fullArgentinaPhone(value: string) {
  ensure(/^[+\d\s()-]+$/.test(value), "Revisá el celular y su código de área.");
  const parsed = parsePhoneNumberFromString(value, "AR");
  ensure(parsed?.country === "AR" && parsed.isValid(), "No se pudo determinar el código de área del celular.");
  const mobile = parsed.number.startsWith("+549")
    ? parsed
    : parsePhoneNumberFromString(`+549${parsed.nationalNumber}`);
  ensure(mobile?.country === "AR" && mobile.isValid() && mobile.getType() === "MOBILE", "Revisá el celular y su código de área.");
  return mobile.number.slice(1);
}
export function acceptTerms(s: State, c: Customer, input: any, now: string) {
  ensure(
    input.accepted === true,
    "Aceptá las bases y la política de privacidad.",
  );
  c.acceptedAt = now;
  c.termsVersion = s.config.termsVersion || "prueba-2026-11-15";
  c.privacyVersion = s.config.privacyVersion || "prueba-2026-11-15";
  c.emailConsent = input.emailConsent === true;
  c.whatsappConsent = input.whatsappConsent === true;
}

export function currentLegalVersion(s: State) {
  return {
    termsVersion: s.config.termsVersion || "prueba-2026-11-15",
    privacyVersion: s.config.privacyVersion || "prueba-2026-11-15",
  };
}

export function needsLegalAcceptance(s: State, c: Customer) {
  const version = currentLegalVersion(s);
  return !c.acceptedAt ||
    c.termsVersion !== version.termsVersion ||
    c.privacyVersion !== version.privacyVersion;
}

export function acceptUpdatedTerms(
  s: State,
  c: Customer,
  input: { accepted?: unknown; termsVersion?: unknown; privacyVersion?: unknown },
  now: string,
) {
  const version = currentLegalVersion(s);
  ensure(input.accepted === true, "Aceptá las bases y la política de privacidad.");
  ensure(
    input.termsVersion === version.termsVersion &&
      input.privacyVersion === version.privacyVersion,
    "Los textos cambiaron. Revisá las versiones actuales antes de aceptar.",
  );
  c.acceptedAt = now;
  Object.assign(c, version);
}



// Legacy imports can contain unused invitations sharing an activated email.
// Never select an arbitrary account when multiple activated accounts exist.
export function customerForEmail(s: State, email: string) {
  const matches = s.customers.filter(c => c.email.trim().toLowerCase() === email.trim().toLowerCase());
  const activated = matches.filter(c => c.status === "active" || c.status === "blocked");
  const candidates = activated.length ? activated : matches;
  ensure(candidates.length <= 1, "Hay cuentas duplicadas con este email. Contactá al administrador para unificarlas.");
  return candidates[0];
}
