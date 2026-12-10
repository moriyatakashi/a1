import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {browserPopupRedirectResolver, GoogleAuthProvider, initializeAuth, inMemoryPersistence,
  multiFactor, signInWithPopup, signOut, TotpMultiFactorGenerator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
const auth = initializeAuth(initializeApp({
  apiKey: "AIzaSyDC02m-6rtywp6qmXQ8LGQ-VSfXBIRvxO8",
  authDomain: "sawa-roreki.firebaseapp.com",
  projectId: "sawa-roreki",
  appId: "1:745419768759:web:cc63690386424c42cd1e32"
}), {
  persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver
});
const provider = new GoogleAuthProvider();
provider.setCustomParameters({prompt:"select_account"});
const el = id => document.getElementById(id);
let user = null, secret = null, busy = false;
function render(message) {
  el("status").textContent = message;
  el("account").hidden = !user;
  el("enroll").hidden = !secret;
  el("prepare").hidden = !!secret;
  el("login").disabled = busy || !!user;
  for (const button of el("account").querySelectorAll("button")) button.disabled = busy;
}
function clear() {
  user = null;
  secret = null;
  el("email").textContent = "";
  el("key").value = "";
  el("code").value = "";
}
window.addEventListener("pagehide", () => {clear(); render("ページを開き直してログインしてください。");});
async function run(action, working) {
  if (busy) return;
  busy = true;
  render(working);
  let message;
  try {
    message = await action();
  } catch (err) {
    if (err?.code === "auth/invalid-verification-code" && secret) {
      message = "6桁が一致しません。認証アプリの最新のコードを入力してください。";
    } else {
      clear();
      await signOut(auth).catch(() => {});
      message = err?.code === "auth/multi-factor-auth-required"
        ? "このアカウントはすでに多要素認証を使っています。ログイン確認ページで試してください。"
        : "処理を確認できませんでした。Safariでログインし直してください。";
    }
  } finally {
    busy = false;
    render(message);
  }
}
el("login").addEventListener("click", () => run(async () => {
  const result = await signInWithPopup(auth, provider);
  if (!result.user.emailVerified || !result.user.email) {
    await signOut(auth);
    return "確認済みメールアドレスのある Google アカウントでログインしてください。";
  }
  user = result.user;
  el("email").textContent = "登録先：" + user.email;
  return "登録先を確認して、キーを表示してください。";
},"Google ログインを開いています。"));
el("prepare").addEventListener("click", () => run(async () => {
  if (!user || auth.currentUser?.uid !== user.uid) return "先にログインしてください。";
  secret = await TotpMultiFactorGenerator.generateSecret(await multiFactor(user).getSession());
  el("key").value = secret.secretKey;
  return "キーを認証アプリに入力し、表示された6桁をこのページに入れてください。";
},"登録キーを用意しています。"));
el("copy").addEventListener("click", async () => {
  if (!secret || busy) return;
  try {
    await navigator.clipboard.writeText(el("key").value);
    render("コピーしました。認証アプリのキー欄にだけ貼り付けてください。");
  } catch {
    el("key").focus();
    el("key").select();
    render("自動でコピーできない場合は、選択されたキーを手動でコピーしてください。");
  }
});
el("enroll").addEventListener("submit", event => {
  event.preventDefault();
  const digits = el("code").value;
  el("code").value = "";
  if (!user || !secret || auth.currentUser?.uid !== user.uid || !/^[0-9]{6}$/.test(digits)) return;
  void run(async () => {
    await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret,digits),"沢 a2");
    clear();
    await signOut(auth);
    return "沢の6桁を登録しました。「ログイン確認へ戻る」から、もう一度 Google と6桁でログインしてください。";
  },"登録しています。");
});
el("cancel").addEventListener("click", () => run(async () => {
  clear();
  await signOut(auth);
  return "登録を取り消しました。";
},"取り消しています。"));
render("Google でログインしてください。");
