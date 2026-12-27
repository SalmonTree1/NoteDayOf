export type Channel = "whatsapp" | "telegram" | "sms";

export function wishText(name: string) {
  const first = name.split(" ")[0] ?? name;
  return `Happy birthday, ${first}! Hope your day is a good one.`;
}

export function wishLink(
  channel: Channel,
  phone: string,
  telegram: string,
  message: string,
) {
  const text = encodeURIComponent(message);
  const digits = phone.replace(/\D/g, "");
  if (channel === "telegram") {
    const handle = telegram.replace(/^@/, "").trim();
    return handle
      ? `https://t.me/${handle}?text=${text}`
      : `https://t.me/share/url?url=&text=${text}`;
  }
  if (channel === "sms") return `sms:${digits}?body=${text}`;
  return `https://wa.me/${digits}?text=${text}`;
}
