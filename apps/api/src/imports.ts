import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { isDeepStrictEqual } from "node:util";
import {
  emailKey,
  personName,
  argentinaPhone,
  fullArgentinaPhone,
  birthdayInput,
} from "./identity";
import {
  ensure,
  normalized,
  digits,
  State,
  newCustomer,
  audit,
  Actor,
  accountStatus,
} from "./domain";
const headerKey = (s: string) => normalized(s.replace(/\+/g, "mas "));
export interface ImportRow {
  row: number;
  name: string;
  data: any;
  customerId?: string;
  status: string;
  error?: string;
  blocked?: boolean;
}
type BalanceSnapshot = {
  customerId: string;
  hasAccount: boolean | undefined;
  currentHasAccount?: boolean;
  previous: State["customers"][number]["account"];
  current: State["customers"][number]["account"];
  previousNinox: string;
  currentNinox: string;
};
type ImportSelection = {
  row: number;
  customerId?: string;
  enableAccount?: boolean;
  blockAccount?: boolean;
};
type ImportDetail = {
  count?: number;
  fileDate?: string;
  fileHash?: string;
  sequence?: number;
  balances?: BalanceSnapshot[];
};
export function importHistory(s: State) {
  const undone = new Set(
    s.audit
      .filter((entry) => entry.action === "import.undone")
      .map((entry) => entry.target),
  );
  const latest = activeImports(s)[0];
  return s.audit
    .filter((entry) => entry.action === "import.confirmed")
    .sort((a, b) => {
      const aSeq = (a.detail as ImportDetail).sequence || 0;
      const bSeq = (b.detail as ImportDetail).sequence || 0;
      return (
        bSeq - aSeq || b.at.localeCompare(a.at) || b.id.localeCompare(a.id)
      );
    })
    .slice(0, 20)
    .map((entry) => {
      const detail = entry.detail as ImportDetail;
      const user = s.users.find((item) => item.id === entry.actorId);
      return {
        id: entry.id,
        at: entry.at,
        kind: entry.target,
        count: detail.count ?? 0,
        fileDate: detail.fileDate,
        actor: user?.name || user?.login || "Equipo",
        undone:
          undone.has(entry.id) || (!detail.sequence && undone.has(entry.at)),
        canUndo:
          latest?.id === entry.id &&
          (entry.target === "master" || Array.isArray(detail.balances)),
      };
    });
}
function activeImports(s: State) {
  const undone = new Set(
    s.audit
      .filter((entry) => entry.action === "import.undone")
      .map((entry) => entry.target),
  );
  return s.audit
    .filter(
      (entry) =>
        entry.action === "import.confirmed" &&
        !undone.has(entry.id) &&
        !(!(entry.detail as ImportDetail).sequence && undone.has(entry.at)),
    )
    .sort((a, b) => {
      const aSeq = (a.detail as ImportDetail).sequence || 0;
      const bSeq = (b.detail as ImportDetail).sequence || 0;
      return (
        bSeq - aSeq || b.at.localeCompare(a.at) || b.id.localeCompare(a.id)
      );
    });
}
export function balanceImportWarnings(
  s: State,
  fileHash: string,
  fileDate: string,
) {
  const imports = activeImports(s)
    .filter((entry) => entry.target === "balances")
    .map((entry) => entry.detail as ImportDetail);
  const latest = imports[0];
  return {
    duplicate: imports.some((entry) => entry.fileHash === fileHash),
    previousFileDate: latest?.fileDate,
    older: !!latest?.fileDate && fileDate < latest.fileDate,
  };
}
export function clientImportTemplate() {
  const book = new ExcelJS.Workbook();
  const columns = ["Apellido", "Nombre", "Email", "Celular", "Cumpleaños"];
  const clients = book.addWorksheet("Clientas");
  const example = book.addWorksheet("Ejemplo");
  for (const sheet of [clients, example]) {
    sheet.addRow(columns);
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((column) => { column.width = 25; });
    sheet.getColumn(4).numFmt = "@";
    sheet.getColumn(5).numFmt = "@";
  }
  example.addRows([
    ["Pérez", "Ana", "ana@example.invalid", "261 555 1234", "27/10"],
    ["Gómez", "Lucía", "lucia@example.invalid", "263 555 1234", "02/04"],
    ["Ruiz", "María", "maria@example.invalid", "", ""],
  ]);
  return book;
}
export async function parseWorkbook(
  base64: string,
  kind: string,
  s: State,
): Promise<ImportRow[]> {
  ensure(
    typeof base64 === "string" && base64.length < 12e6,
    "Archivo demasiado grande (máximo 8 MB).",
  );
  ensure(
    ["master", "balances"].includes(kind),
    "Tipo de importación inválido.",
  );
  const book = new ExcelJS.Workbook();
  const buffer = Buffer.from(base64, "base64");
  if (buffer[0] === 0x50 && buffer[1] === 0x4b)
    await book.xlsx.load(buffer as any);
  else await book.csv.read(Readable.from([buffer]));
  const templateSheets =
    kind === "master" &&
    book.worksheets.length === 2 &&
    !!book.getWorksheet("Clientas") &&
    !!book.getWorksheet("Ejemplo");
  ensure(
    book.worksheets.length === 1 || templateSheets,
    "Usá una sola hoja o la plantilla de clientas sin agregar hojas.",
  );
  const sheet = templateSheets ? book.getWorksheet("Clientas") : book.worksheets[0];
  ensure(sheet, "El archivo no tiene hojas.");
  ensure(
    !Object.keys((sheet as any)._merges || {}).length,
    "El archivo no debe contener celdas combinadas.",
  );
  ensure(sheet.rowCount <= 10001, "Máximo 10.000 filas.");
  const headers: Record<string, number> = {};
  sheet.getRow(1).eachCell((cell, n) => {
    headers[headerKey(String(cell.text))] = n;
  });
  const required =
    kind === "master"
      ? ["Apellido", "Nombre", "Email"]
      : [
          "Cliente",
          "Saldo",
          "15 dias",
          "30 dias",
          "60 dias",
          "90 dias",
          "+90 dias",
        ];
  for (const h of required)
    ensure(headers[headerKey(h)], `Falta la columna ${h}.`);
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  let totals: number[] | undefined;
  const text = (row: ExcelJS.Row, key: string) => {
    const cell = row.getCell(headers[headerKey(key)] || sheet.columnCount + 1);
    return cell.text.trim();
  };
  const amount = (v: string) => {
    const cleaned = v.replace(/[$\s]/g, "");
    if (!cleaned) return 0;
    if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned))
      return Number(cleaned.replace(/\./g, "").replace(",", "."));
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) return Number(cleaned);
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  };
  sheet.eachRow((row, i) => {
    if (i === 1) return;
    if (kind === "master") {
      const firstName = personName(text(row, "Nombre")),
        lastName = personName(text(row, "Apellido"));
      const email = emailKey(text(row, "Email")),
        name = lastName + ", " + firstName;
      if (!firstName && !lastName && !email) return;
      const errors: string[] = [];
      const data = {
        firstName,
        lastName,
        name,
        email,
        dni: digits(text(row, "DNI")),
        phone: "",
        birthday: "",
        hasAccount: /^(si|sí)$/i.test(text(row, "Cuenta corriente")),
      };
      if (!firstName || !lastName) errors.push("Completá Nombre y Apellido");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        errors.push("Email inválido");
      if (
        seen.has(email) ||
        s.customers.some((c) => c.email.toLowerCase() === email)
      )
        errors.push("Email duplicado");
      if (
        seen.has(normalized(name)) ||
        s.customers.some((c) => normalized(c.name) === normalized(name))
      )
        errors.push("Nombre y apellido repetidos: revisar");
      if (data.dni && !/^\d{7,9}$/.test(data.dni))
        errors.push("DNI opcional inválido");
      const cc = text(row, "Cuenta corriente");
      if (cc && !/^(si|sí|no)$/i.test(cc))
        errors.push("Cuenta corriente: indicá Sí o No");
      try {
        if (text(row, "Celular")) {
          const area = text(row, "Código de área");
          data.phone = area
            ? argentinaPhone(area, text(row, "Celular"))
            : fullArgentinaPhone(text(row, "Celular"));
        }
      } catch (e) {
        errors.push((e as Error).message);
      }
      try {
        const birthdayCell = row.getCell(
          headers[headerKey("Cumpleaños")] || sheet.columnCount + 1,
        );
        if (birthdayCell.value instanceof Date) {
          data.birthday = birthdayInput(
            `${birthdayCell.value.getUTCDate()}/${birthdayCell.value.getUTCMonth() + 1}`,
          );
        } else if (birthdayCell.text.trim()) {
          data.birthday = birthdayInput(
            birthdayCell.text
              .trim()
              .replace(/^(\d{1,2}\/\d{1,2})\/\d{4}$/, "$1"),
          );
        }
      } catch (e) {
        errors.push((e as Error).message);
      }
      seen.add(email);
      seen.add(normalized(name));
      rows.push({
        row: i,
        name,
        data,
        status: errors.length ? "review" : "ready",
        error: errors.join(". "),
      });
    } else {
      const name = text(row, "Cliente");
      if (!name) return;
      const values = [
        "Saldo",
        "15 dias",
        "30 dias",
        "60 dias",
        "90 dias",
        "+90 dias",
      ].map((k) => {
        const cell = row.getCell(headers[headerKey(k)]);
        return typeof cell.value === "number" ? cell.value : amount(cell.text);
      });
      if (normalized(name) === "totales") {
        totals = values;
        return;
      }
      const match = s.customers.filter(
        (c) => normalized(c.ninox || c.name) === normalized(name),
      );
      const invalid =
        values.some((v) => !Number.isFinite(v) || v < 0) ||
        Math.abs(values[0] - values.slice(1).reduce((a, b) => a + b, 0)) > 0.01;
      const data = {
        bands: values.slice(1),
        total: values[0],
        lastDocument: text(row, "Ultimo Comp."),
      };
      rows.push({
        row: i,
        name,
        data,
        customerId: match.length === 1 ? match[0].id : undefined,
        status:
          invalid || match.length !== 1 || !match[0]?.hasAccount
            ? "review"
            : "ready",
        blocked: /bloqueada/i.test(name),
        error: invalid
          ? "Saldo y tramos no coinciden."
          : match.length > 1
            ? "Coincidencia ambigua."
            : match.length === 0
              ? "Sin coincidencia: asigná una clienta o ignorá la fila."
              : !match[0]?.hasAccount
                ? "La clienta no tiene cuenta corriente habilitada."
                : undefined,
      });
    }
  });
  if (totals) {
    const computed = [0, 0, 0, 0, 0, 0];
    for (const r of rows)
      [r.data.total, ...r.data.bands].forEach((v, i) => (computed[i] += v));
    ensure(
      totals.every(
        (v, i) => Number.isFinite(v) && Math.abs(v - computed[i]) < 0.01,
      ),
      "La fila TOTALES no coincide con las filas leídas. Revisá el archivo.",
    );
  }
  return rows;
}
export function applyImport(
  s: State,
  a: Actor,
  rows: ImportRow[],
  kind: string,
  selection: ImportSelection[],
  fileDate: string,
  zeroMissing: boolean,
  now: string,
  ignoredRows: number[] = [],
  fileHash?: string,
) {
  ensure(
    /^\d{4}-\d{2}-\d{2}$/.test(fileDate) &&
      Number.isFinite(Date.parse(fileDate)) &&
      new Date(fileDate).toISOString().slice(0, 10) === fileDate &&
      fileDate <= now.slice(0, 10),
    "Fecha del archivo inválida.",
  );
  ensure(
    Array.isArray(selection) && selection.length > 0,
    "Elegí al menos una fila para importar.",
  );
  const before =
    kind === "balances"
      ? new Map(
          s.customers.map((c) => [
            c.id,
            {
              account: structuredClone(c.account),
              ninox: c.ninox,
              hasAccount: c.hasAccount,
            },
          ]),
        )
      : new Map<
          string,
          {
            account: State["customers"][number]["account"];
            ninox: string;
            hasAccount: boolean | undefined;
          }
        >();
  const selectedRows = new Set(selection.map((item) => item.row));
  ensure(
    selectedRows.size === selection.length,
    "Hay filas seleccionadas más de una vez.",
  );
  ensure(
    Array.isArray(ignoredRows) &&
      ignoredRows.every(
        (number) =>
          Number.isInteger(number) &&
          rows.some((row) => row.row === number && !row.customerId) &&
          !selectedRows.has(number),
      ),
    "Las filas ignoradas no son válidas.",
  );
  if (kind === "balances" && zeroMissing) {
    ensure(
      rows.every(
        (row) =>
          selectedRows.has(row.row) ||
          !!row.customerId ||
          ignoredRows.includes(row.row),
      ),
      "Resolvé o marcá como fuera del Club cada fila sin coincidencia antes de poner cuentas en cero.",
    );
  }
  const present = new Set(
    rows
      .filter((row) => !selectedRows.has(row.row) && row.customerId)
      .map((row) => row.customerId),
  );
  const done = new Set<string>();
  let count = 0;
  const changes: {
    customerId: string;
    name: string;
    from: string;
    to: string;
    absentFromSelection?: boolean;
  }[] = [];
  for (const pick of selection) {
    const r = rows.find((r) => r.row === pick.row);
    ensure(r, "Fila inexistente.");
    if (kind === "master") {
      ensure(
        r.status === "ready",
        "Corregí los errores del archivo maestro antes de importar.",
      );
      const created = newCustomer(s, r.data, now);
      created.importId = now;
      count++;
    } else {
      ensure(
        !r.error?.includes("tramos"),
        "Corregí saldo y tramos en el archivo.",
      );
      const c = s.customers.find(
        (c) => c.id === (pick.customerId || r.customerId),
      );
      ensure(c, "Elegí una clienta para cada fila seleccionada.");
      ensure(
        (pick.enableAccount === undefined || typeof pick.enableAccount === "boolean") &&
        (pick.blockAccount === undefined || typeof pick.blockAccount === "boolean"),
        "Opciones de cuenta inválidas.",
      );
      ensure(!pick.blockAccount || r.blocked, "Solo se puede bloquear desde una fila marcada BLOQUEADA.");
      ensure(c.hasAccount || pick.enableAccount === true, "La clienta no tiene cuenta corriente habilitada.");
      ensure(!done.has(c.id), "Dos filas apuntan a la misma clienta.");
      done.add(c.id);
      const previous = accountStatus(c);
      if (previous === "Bloqueada") continue;
      const previousAccount = structuredClone(c.account);
      if (!c.hasAccount) {
        c.hasAccount = true;
        audit(s, a, "account.toggle", c.id, { enabled: true, source: "balance_import" }, now);
      }
      const next = pick.blockAccount ? "Bloqueada" :
        r.data.bands[4] > (s.config.accountOverdueMinimum ?? 0)
          ? "Vencida"
          : "Activa";
      c.ninox = r.name.replace(/bloqueada/gi, "").trim();
      c.account = {
        bands: r.data.bands,
        updatedAt: fileDate + "T12:00:00.000Z",
        state: next,
      };
      audit(
        s,
        a,
        "account.balance_imported",
        c.id,
        {
          previous: previousAccount,
          current: c.account,
          fileDate,
        },
        now,
      );
      if (previous !== next) {
        changes.push({
          customerId: c.id,
          name: c.name,
          from: previous,
          to: next,
        });
        audit(
          s,
          a,
          "account.state_imported",
          c.id,
          { from: previous, to: next, fileDate },
          now,
        );
      }
      count++;
    }
  }
  if (kind === "balances" && zeroMissing)
    for (const c of s.customers)
      if (
        c.hasAccount &&
        !done.has(c.id) &&
        !present.has(c.id) &&
        accountStatus(c) !== "Bloqueada"
      ) {
        const previous = accountStatus(c);
        const previousAccount = structuredClone(c.account);
        c.account = {
          bands: [0, 0, 0, 0, 0],
          updatedAt: fileDate + "T12:00:00.000Z",
          state: "Activa",
        };
        audit(
          s,
          a,
          "account.balance_imported",
          c.id,
          {
            previous: previousAccount,
            current: c.account,
            fileDate,
            absentFromSelection: true,
          },
          now,
        );
        if (previous !== "Activa") {
          changes.push({
            customerId: c.id,
            name: c.name,
            from: previous,
            to: "Activa",
            absentFromSelection: true,
          });
          audit(
            s,
            a,
            "account.state_imported",
            c.id,
            { from: previous, to: "Activa", fileDate },
            now,
          );
        }
      }
  const sequence =
    s.audit.reduce((max, entry) => {
      if (entry.action !== "import.confirmed") return max;
      const detail = entry.detail as { sequence?: number };
      return Math.max(max, detail.sequence || 0);
    }, 0) + 1;
  const balances: BalanceSnapshot[] = [];
  for (const c of s.customers) {
    const old = before.get(c.id);
    if (
      old &&
      (!isDeepStrictEqual(old.account, c.account) || old.ninox !== c.ninox || old.hasAccount !== c.hasAccount)
    )
      balances.push({
        customerId: c.id,
        hasAccount: old.hasAccount,
        currentHasAccount: c.hasAccount,
        previous: old.account,
        current: structuredClone(c.account),
        previousNinox: old.ninox,
        currentNinox: c.ninox,
      });
  }
  audit(
    s,
    a,
    "import.confirmed",
    kind,
    {
      count,
      fileDate,
      zeroMissing,
      fileHash,
      sequence,
      ...(kind === "balances" ? { balances } : {}),
    },
    now,
  );
  return { count, changes };
}

export function undoLastImport(s: State, a: Actor, now: string) {
  ensure(a.role === "admin", "Solo administradora.");
  const latest = activeImports(s)[0];
  ensure(latest, "No hay importación para deshacer.");
  const detail = latest.detail as ImportDetail;
  if (latest.target === "balances") {
    ensure(
      Array.isArray(detail.balances),
      "Esta importación antigua no tiene respaldo para deshacerla de forma segura.",
    );
    const customers = new Map(
      s.customers.map((customer) => [customer.id, customer]),
    );
    for (const snapshot of detail.balances) {
      const customer = customers.get(snapshot.customerId);
      ensure(
        customer &&
          customer.hasAccount === (snapshot.currentHasAccount ?? snapshot.hasAccount) &&
          isDeepStrictEqual(customer.account, snapshot.current) &&
          customer.ninox === snapshot.currentNinox,
        "Una cuenta cambió después de la importación. Revisala antes de deshacer.",
      );
    }
    for (const snapshot of detail.balances) {
      const customer = customers.get(snapshot.customerId)!;
      customer.account = structuredClone(snapshot.previous);
      customer.ninox = snapshot.previousNinox;
      customer.hasAccount = snapshot.hasAccount;
      audit(
        s,
        a,
        "account.balance_import_undone",
        customer.id,
        {
          importId: latest.id,
          previous: snapshot.current,
          current: snapshot.previous,
        },
        now,
      );
    }
    audit(
      s,
      a,
      "import.undone",
      latest.id,
      { kind: "balances", count: detail.balances.length },
      now,
    );
    return { count: detail.balances.length, kind: "balances" };
  }
  ensure(latest.target === "master", "Tipo de importación no reconocido.");
  const customers = s.customers.filter((c) => c.importId === latest.at);
  ensure(
    customers.length === detail.count && customers.length > 0,
    "No se puede identificar de forma segura la importación.",
  );
  ensure(
    customers.every(
      (c) =>
        c.status === "pending" &&
        !c.acceptedAt &&
        !s.purchases.some((p) => p.customerId === c.id) &&
        !s.vouchers.some((v) => v.customerId === c.id) &&
        !s.lots.some((l) => l.customerId === c.id) &&
        !s.messages.some((m) => m.customerId === c.id) &&
        !s.submissions.some((t) => t.customerId === c.id) &&
        !s.outbox.some((o) => o.to.toLowerCase() === c.email.toLowerCase()),
    ),
    "Hay cuentas activadas, movimientos o mensajes: no se puede deshacer.",
  );
  const ids = new Set(customers.map((c) => c.id));
  const users = new Set(
    s.users.filter((u) => ids.has(u.customerId || "")).map((u) => u.id),
  );
  s.customers = s.customers.filter((c) => !ids.has(c.id));
  s.users = s.users.filter((u) => !users.has(u.id));
  s.sessions = s.sessions.filter((session) => !users.has(session.userId));
  audit(
    s,
    a,
    "import.undone",
    latest.id,
    { kind: "master", count: ids.size },
    now,
  );
  return { count: ids.size, kind: "master" };
}

export function planBalanceImport(
  s: State,
  a: Actor,
  rows: ImportRow[],
  selection: ImportSelection[],
  fileDate: string,
  zeroMissing: boolean,
  now: string,
  ignoredRows: number[] = [],
) {
  const result = applyImport(
    structuredClone(s),
    a,
    rows,
    "balances",
    selection,
    fileDate,
    zeroMissing,
    now,
    ignoredRows,
  );
  const accountCount = s.customers.filter((c) => c.hasAccount).length;
  const percentage = accountCount
    ? (result.changes.length * 100) / accountCount
    : 0;
  return {
    ...result,
    accountCount,
    percentage,
    requiresExtraConfirmation:
      percentage > (s.config.accountChangeConfirmPercent ?? 100 / 3),
  };
}
