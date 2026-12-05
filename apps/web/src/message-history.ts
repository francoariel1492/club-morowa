import type { View } from "./api";

type Message = View["messages"][number];
type Email = View["outbox"][number];
export interface MessageHistoryItem {
  id: string;
  createdAt: string;
  title: string;
  customerName: string;
  email: string;
  message?: Message;
  outbox?: Email;
}

export function messageHistory(
  data: Pick<View, "customers" | "messages" | "outbox">,
) {
  const customers = new Map(data.customers.map((c) => [c.id, c]));
  const byEmail = new Map<string, View["customers"]>();
  for (const customer of data.customers) {
    const email = customer.email.toLowerCase();
    byEmail.set(email, [...(byEmail.get(email) || []), customer]);
  }
  const messages = new Map(data.messages.map((m) => [m.id, m]));
  const legacyMessages = new Map<string, Message[]>();
  const legacyEmails = new Map<string, Email[]>();
  const key = (email: string, title: string, at: string) =>
    JSON.stringify([email.toLowerCase(), title, at]);
  for (const message of data.messages) {
    const customer = customers.get(message.customerId);
    if (!customer) continue;
    const k = key(customer.email, message.title, message.createdAt);
    legacyMessages.set(k, [...(legacyMessages.get(k) || []), message]);
  }
  for (const outbox of data.outbox) {
    if (outbox.messageId) continue;
    const k = key(outbox.to, outbox.subject, outbox.createdAt);
    legacyEmails.set(k, [...(legacyEmails.get(k) || []), outbox]);
  }
  const linked = new Set<string>();
  const items: MessageHistoryItem[] = data.outbox.map((outbox) => {
    let message = outbox.messageId ? messages.get(outbox.messageId) : undefined;
    if (!outbox.messageId) {
      const k = key(outbox.to, outbox.subject, outbox.createdAt);
      const matches = legacyMessages.get(k) || [];
      if (matches.length === 1 && legacyEmails.get(k)?.length === 1)
        message = matches[0];
    }
    if (message) linked.add(message.id);
    const customerId = message?.customerId || outbox.customerId;
    const customer = customerId
      ? customers.get(customerId)
      : byEmail.get(outbox.to.toLowerCase())?.length === 1
        ? byEmail.get(outbox.to.toLowerCase())?.[0]
        : undefined;
    return {
      id: `email-${outbox.id}`,
      createdAt: outbox.createdAt,
      title: outbox.subject,
      customerName: customer?.name || outbox.to,
      email: outbox.to,
      message,
      outbox,
    };
  });
  for (const message of data.messages) {
    if (linked.has(message.id)) continue;
    const customer = customers.get(message.customerId);
    items.push({
      id: `portal-${message.id}`,
      createdAt: message.createdAt,
      title: message.title,
      customerName: customer?.name || "Clienta",
      email: customer?.email || "",
      message,
    });
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
