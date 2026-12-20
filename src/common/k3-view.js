// K-3-only browser read adapter. The alternate provider is injected, never selected by URL.
export function makeK3Reads({ source = "legacy", legacy, owner } = {}) {
  const kindOK = kind => kind === "ae" || kind === "bc";
  const idOK = id => typeof id === "string" && /^[A-Za-z0-9_-]{1,96}$/.test(id);
  if (source !== "legacy" && source !== "owner") throw Error("K-3の参照先が不明です");
  if (source === "legacy" && (!legacy?.list || !legacy?.notes)) throw Error("旧DBの読み取り未接続");
  if (source === "owner" && typeof owner !== "function") throw Error("本人用の読み取り未接続");
  function rowsOf(result, kind) {
    const rows = result?.rows;
    if (result?.version !== 2 || !Array.isArray(rows) || rows.length > 100) throw Error("K-3一覧の形式が違います");
    const ids = new Set(), seqs = new Set();
    return rows.map(row => {
      if (!row || !idOK(row.id) || ids.has(row.id) || !Number.isSafeInteger(row.seq) || row.seq < 1 ||
          seqs.has(row.seq) || typeof row.title !== "string" || typeof row.done !== "boolean" ||
          typeof row.dueDate !== "string" || typeof row.parent !== "string" || !Array.isArray(row.related) ||
          row.related.some(v => typeof v !== "string")) throw Error("K-3一覧の項目を確認できません");
      ids.add(row.id); seqs.add(row.seq);
      const {id, seq, title, done, dueDate, parent, related} = row;
      const projected={id, seq, title, done, dueDate, parent, related:[...related]};
      if (kind === "ae") {
        if (typeof row.body !== "string" || Array.from(row.body).length > 20000) {
          throw Error("目標の本文を確認できません");
        }
        projected.body=row.body;
      }
      return projected;
    });
  }
  return {
    async list(kind, explicitOpen = false) {
      if (!kindOK(kind)) throw Error("K-3対象外");
      if (source === "legacy") return legacy.list(kind, explicitOpen);
      return rowsOf(await owner({action:"k3-view-list",kind}),kind).filter(row => !row.done);
    },
    async notes(kind, id) {
      if (!kindOK(kind) || !idOK(id)) throw Error("K-3対象外");
      if (source === "legacy") return legacy.notes(kind, id);
      const result = await owner({action:"k3-view-notes",kind,id});
      if (result?.version !== 2 || !Array.isArray(result.notes) || result.notes.length > 200) throw Error("K-3メモの形式が違います");
      return result.notes.map(note => {
        if (!note || typeof note.body !== "string" || typeof note.createdAt !== "string") throw Error("K-3メモの項目を確認できません");
        return {body:note.body,createdAt:note.createdAt};
      });
    },
  };
}

const legacy = {
  async list(kind, explicitOpen) {
    const [{ collection, getDocs, query, where }, { db, ensureReadLogin, guardRead }] =
      await Promise.all([import("./sdk/firestore.js"), import("./firebase.js")]);
    await ensureReadLogin();
    const ref = collection(db, kind + "Threads");
    const snapshot = await guardRead(() => getDocs(explicitOpen ? query(ref, where("done", "==", false)) : ref));
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  async notes(kind, id) {
    const [{ collection, getDocs }, { db, ensureReadLogin, guardRead }] =
      await Promise.all([import("./sdk/firestore.js"), import("./firebase.js")]);
    await ensureReadLogin();
    const snapshot = await guardRead(() => getDocs(collection(db, kind + "Threads", id, "notes")));
    return snapshot.docs.map((d) => d.data());
  },
};

// Existing screens stay on legacy. No browser configuration or URL can opt into owner mode.
export const k3ViewReads = makeK3Reads({ legacy });
