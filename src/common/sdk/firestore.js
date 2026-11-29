// Firebase SDK(Firestore)の入り口。版はここと app.js・auth.js の3か所だけに書く(ah-198、すまの見立て6)。
// 版を上げるときは3つとも同じ版にそろえる。e2e のスタブ(e2e/firebase-stub.js)は gstatic の URL を版を問わず差し替える。
export * from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
