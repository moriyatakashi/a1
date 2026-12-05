import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {initializeAuth, browserPopupRedirectResolver, inMemoryPersistence, GoogleAuthProvider,
  signInWithPopup, getMultiFactorResolver, TotpMultiFactorGenerator, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Public Firebase web-app settings. No service key, token, or TOTP seed belongs here.
const app = initializeApp({
  apiKey: "AIzaSyDC02m-6rtywp6qmXQ8LGQ-VSfXBIRvxO8",
  authDomain: "sawa-roreki.firebaseapp.com",
  projectId: "sawa-roreki",
  appId: "1:745419768759:web:cc63690386424c42cd1e32"
});
const auth = initializeAuth(app, {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
});
const provider = new GoogleAuthProvider();
provider.setCustomParameters({prompt:"select_account"});

const el = id => document.getElementById(id);
const start = el("start"), factor = el("factor"), code = el("code"), status = el("status");
const fixtureMode = new URLSearchParams(location.search).get("fixture") === "1";
const fixture = el("fixture"), row = el("fixture-row");
const endpoint = "https://asia-northeast2-sawa-roreki.cloudfunctions.net/sawa-owner-preview";
function closeFixture() { row.textContent = ""; fixture.hidden = true; }
el("close-fixture").addEventListener("click", closeFixture);
window.addEventListener("pagehide", closeFixture);
async function showFixture(user) {
  try {
    const token = await user.getIdToken();
    const response = await fetch(endpoint, {
      headers: {Authorization:"Bearer "+token},
      cache:"no-store", credentials:"omit", redirect:"error"
    });
    if ([401,403].includes(response.status)) return "Google＋6桁は通りましたが、サーバーから閲覧を許可されませんでした。";
    if (!response.ok) return "Google＋6桁は通りましたが、試験用の一覧はまだ利用できません。";
    const {preview,tickets} = await response.json();
    const ticket = tickets?.[0];
    if (preview !== true || !Array.isArray(tickets) || tickets.length !== 1 ||
        !ticket || ticket.status !== "架空" ||
        [ticket.number,ticket.title].some(x => typeof x !== "string" || x.length > 150)) {
      return "試験用として確認できないため、一覧は表示しません。";
    }
    row.textContent = [ticket.number,ticket.title,ticket.status].join(" ／ ");
    fixture.hidden = false;
    return "本人確認が通り、架空の票を1件取得しました。";
  } catch {
    return "Google＋6桁は通りましたが、試験用の一覧には接続できませんでした。";
  }
}
let challenge = null;
let running = false;
function update(message) {
  status.textContent = message;
  factor.hidden = !challenge;
  start.disabled = running || !!challenge;
  for (const button of factor.querySelectorAll("button")) button.disabled = running;
}
const loginErrors = {
  "auth/popup-blocked":"Google の画面を開けませんでした。Safari で開き直すか、ポップアップの設定を確認してください。",
  "auth/popup-closed-by-user":"ログイン画面が閉じられました。もう一度押せます。",
  "auth/unauthorized-domain":"このページのドメインが沢の Firebase で承認されていません。",
  "auth/operation-not-allowed":"沢の Firebase で Google ログインが有効ではありません。",
  "auth/network-request-failed":"Google に接続できませんでした。通信状況を確認してもう一度押してください。"
};
start.addEventListener("click", async () => {
  if (running || challenge) return;
  running = true;
  closeFixture();
  update("Google のログイン画面を開いています。");
  let message;
  try {
    await signInWithPopup(auth, provider);
    await signOut(auth);
    message = "Google ログインは成功しました。6桁と票の閲覧はまだです。";
  } catch (error) {
    if (error?.code === "auth/multi-factor-auth-required") {
      try {
        const resolver = getMultiFactorResolver(auth, error);
        const hint = resolver.hints.find(item => item.factorId === TotpMultiFactorGenerator.FACTOR_ID);
        if (hint) challenge = {resolver, uid:hint.uid};
      } catch { /* Keep the confirmation screen closed if no challenge can be read. */ }
      message = challenge ? "沢用の認証アプリに出ているコードを入力してください。" : "沢用の6桁が確認できません。票は開いていません。";
    } else {
      message = loginErrors[error?.code] || "ログインを確認できませんでした。票は開いていません。";
    }
  } finally {
    running = false;
    update(message);
    if (challenge) code.focus();
  }
});
factor.addEventListener("submit", async event => {
  event.preventDefault();
  const active = challenge;
  if (running || !active || !/^[0-9]{6}$/.test(code.value)) return;
  const digits = code.value;
  code.value = "";
  running = true;
  update("6桁を確認しています。");
  let message;
  try {
    const {user} = await active.resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(active.uid, digits));
    challenge = null;
    try {
      message = fixtureMode ? await showFixture(user)
        : "Google ログインと6桁を確認できました。この画面は試験用なので、票は表示しません。";
    } finally {
      await signOut(auth);
    }
  } catch (error) {
    if (error?.code === "auth/invalid-verification-code") {
      message = "コードが一致しません。認証アプリの最新のコードで試してください。";
    } else {
      challenge = null;
      message = "6桁を確認できませんでした。Google ログインからやり直してください。";
    }
  } finally {
    running = false;
    update(message);
    (challenge ? code : start).focus();
  }
});
el("cancel").addEventListener("click", () => {
  challenge = null;
  code.value = "";
  update("取り消しました。");
  start.focus();
});
update(fixtureMode ? "Google と6桁でログインし、架空の票を取得する確認です。" : "準備できました。");
