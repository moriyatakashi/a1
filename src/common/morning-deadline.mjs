const DAY = 86400000;
const jst = new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"});

function day(year, month, date) {
  const ms = Date.UTC(year, month - 1, date);
  const check = new Date(ms);
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === date ? ms : NaN;
}

export function closestDeadline(threads, now = new Date()) {
  const [year, month, date] = jst.format(now).split("-").map(Number);
  const today = day(year, month, date);
  const candidates = [];
  for (const ticket of threads) {
    if (ticket.done || ticket.state === "済" || !Number.isInteger(ticket.seq)) continue;
    for (const tag of String(ticket.title ?? "").normalize("NFKC").matchAll(/【([^】]+)】/gu)) {
      const match = /^(?:締切\s*[:：]?\s*|[〜～]\s*)?(?:(\d{4})(?:年|[/-]))?(\d{1,2})(?:月|[/-])(\d{1,2})日?\s*(?:まで)?$/u.exec(tag[1].trim());
      if (!match) continue;
      const dates = (match[1] ? [+match[1]] : [year - 1, year, year + 1])
        .map((y) => day(y, +match[2], +match[3])).filter(Number.isFinite)
        .sort((a, b) => Math.abs(a - today) - Math.abs(b - today));
      if (dates[0] >= today) candidates.push({ seq: ticket.seq, title: ticket.title, days: (dates[0] - today) / DAY });
    }
  }
  return candidates.sort((a, b) => a.days - b.days || a.seq - b.seq)[0] ?? null;
}

export async function showMorningDeadline(element) {
  const { fetchAllAh } = await import("../m3/af-store.js");
  const ticket = closestDeadline(await fetchAllAh());
  const heading = document.createElement("h2");
  heading.textContent = "朝の盤";
  const line = document.createElement("p");
  line.textContent = ticket ? `締切 ${ticket.days === 0 ? "今日" : `あと${ticket.days}日`} · ah-${ticket.seq} ${ticket.title}` : "締切が見つかりませんでした";
  element.replaceChildren(heading, line);
  element.hidden = false;
}
