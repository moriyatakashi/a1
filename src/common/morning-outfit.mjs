export function outfitText(today, yesterday) {
  const current = typeof today === "string" ? today.trim() : "";
  const previous = typeof yesterday === "string" ? yesterday.trim() : "";
  if (!current) return "";
  return previous && previous !== current ? `昨日: ${previous} → 今日: ${current}` : current;
}

export async function showMorningOutfit(element) {
  const { jstDay } = await import("./utils.js");
  const { doc, getDoc } = await import("./sdk/firestore.js");
  const { db, ensureReadLogin } = await import("./firebase.js");
  await ensureReadLogin();
  const now = Date.now();
  const [today, yesterday] = await Promise.all([
    getDoc(doc(db, "outfit", jstDay(now))),
    getDoc(doc(db, "outfit", jstDay(now - 86_400_000))),
  ]);
  const line = outfitText(today.data()?.line, yesterday.data()?.line);
  if (!line) return;
  const heading = document.createElement("h2");
  heading.textContent = "服と傘";
  const paragraph = document.createElement("p");
  paragraph.textContent = line;
  element.replaceChildren(heading, paragraph);
  element.hidden = false;
}
