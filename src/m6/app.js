// app.js — m6 地図あそび(ab-44)。t14 の捨て案を1枚の地図の層とコーナーとして拾ったもの:
//   制覇ヒートマップ / フォグ・オブ・ウォー / Visits・Scores を地図に重ねる / 家人キャラが地図を歩く /
//   ご当地スタンプ帳 / 「知育」空目の県あてクイズ。
// 地図は m5 と同じ prefectures.geojson(実座標)をメルカトル投影して SVG にする(沖縄は左上の別枠)。
// 訪問・スコアは Firestore を読むだけ(読みは誰でも、Rules)。読みに失敗しても地図とクイズは動くよう、
// ストアは動的 import にしている。
// 10/03 の2回目(Takashi「減らすのは最小限で、いろいろ改良」): 次に晴らせる県(となりの未踏県)の層、地方ごとの制覇、
// 県の詳細(地方・県庁所在地・面積・となり)、クイズの種類(となり・広さ・県庁所在地・まちがい直し)を足した。
// 表と計算は geo.js。まちがえた県はこの端末にだけ覚える(localStorage)。
// 同日の3回目: クイズは1回5問、正解50で1点を pointEvents に書く(このページで Firestore に書くのはこれだけ、quiz-point.js)。
// 10/04(ab-107): 霧を市区町村単位にもできるようにした(県だと日々の移動で地図が変わらないため)。境界は city/NN.json
// (scripts/build-m6-cities.mjs で作る)を、行ったことのある県の分だけ読む。どの市区町村かは訪問の緯度経度の内外で決める(geo.js)。
// 同日(ab-108): 日本100名城の層とスタンプ帳。表は castles.json(Wikidata から scripts/build-m6-castles.mjs で作る)、
// 訪問が城から1km以内に入ったら「行った」。まだの城は、いちばん近づいた距離を出す。
// 同日(ab-84 の1、Takashi「すすめたい、ルールも」): 願望マップ。行きたい場所を地図をタップして置く(Firestore の wishes、
// 置く・外すは Takashi 本人だけ、wish-store.js)。訪問が1km以内に入ったら「かなった」(名城と同じ決め方、書かない)。
// 10/07(ab-48、Takashi「やって」): 駅。表は stations.json(国土数値情報の鉄道データから scripts/build-m6-stations.mjs で作る、約9000駅)。
// 訪問ごとに、いちばん近い駅が0.5km以内ならその駅に行った(geo.js)。地図には行った駅だけ描き、新幹線の駅はスタンプ帳にする。
// 同日(ab-48 の続き): 市区町村役場(offices.json、霧の市区町村と同じ並び+政令市の市役所)と、ドーム6つ(domes.json、外から見れば行った)。
// どちらも訪問が0.5km以内なら行った。役所は市区町村の詳細にも出す(霧は晴れたが役所はまだ、が見えるように)。
// 同日(ab-48 の続き): お店。shops.json(OpenStreetMap から scripts/build-m6-shops.mjs で作る)。イオンモールは名城と同じ制覇、
// コメダは表が欠けているので行った数だけ。
// 10/09(礼文、ab-48 の続き): 銭湯・温泉と東横イン・アパホテルも、コメダと同じ「行った数」で足した(COUNT_SHOPS)。
// 10/18(礼文、ab-175): 本州と四国・九州・北海道をつなぐ橋・トンネル。続けて付けた訪問の島がちがえば渡った(geo.js の bridgeCrossings)。
// 点は1日1回まで(ab-153 と同じ)。点は m2 で訪問を保存したときに pointEvents に書く(catalogId bridge_cross、10/18 Takashi の答え A)。ここは数を出すだけ。

import { fetchWishes, addWish, removeWish } from "./wish-store.js?v=202610041800";
import { PER_POINT, loadBank, saveBank, writeQuizPoint, fetchQuizPoints } from "./quiz-point.js?v=202610031800";
import { REGIONS, regionOf, CAPITALS, areaText, adjacency, centers, distKm, frontier, regionProgress, QUIZ_KINDS, makeQuiz, prefCode, cityVisits, castleVisits, CASTLE_KM, wishVisits, WISH_KM, stationVisits, STATION_KM, STATION_KINDS, officeVisits, OFFICE_KM, OFFICE_KINDS, domeVisits, DOME_KM, aeonVisits, AEON_KM, COUNT_SHOPS, shopCountVisits, prefAt, BRIDGES, bridgeCrossings, bridgeDays, BRIDGE_POINTS, BRIDGE_REACH_KM, BRIDGE_DETOUR } from "./geo.js?v=202610181700";
import { esc } from "../common/utils.js";

const RAD = Math.PI / 180;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
function project(win, box) {
  const [W, S, E, N] = win, [px, py, pw, ph] = box;
  const x0 = W * RAD, y0 = mercY(N);
  const bw = (E - W) * RAD, bh = y0 - mercY(S);
  const s = Math.min(pw / bw, ph / bh);
  const ox = px + (pw - bw * s) / 2, oy = py + (ph - bh * s) / 2;
  const p = ([lon, lat]) => [ox + (lon * RAD - x0) * s, oy + (y0 - mercY(lat)) * s];
  // 逆向き(地図の座標 → [経度, 緯度])。願望マップでタップした所を緯度経度にする。
  p.inv = ([x, y]) => [((x - ox) / s + x0) / RAD, (2 * Math.atan(Math.exp(y0 - (y - oy) / s)) - Math.PI / 2) / RAD];
  return p;
}
// m5 と同じ窓。本土と、沖縄だけの別枠。
const MAIN = project([129.5, 30, 148.5, 46], [24, 20, 712, 716]);
const OKINAWA = "沖縄県";
const OKI_BOX = [30, 60, 170, 200]; // 沖縄の別枠(地図の座標)。点線の四角もここから描く
// 2026-10-10(Takashi「沖縄の四角がずれていない？」): 窓が本島(東経127.63〜128.33・北緯26.07〜26.88)の東側を
// 切っていて、本島の北半分が点線の四角の右へはみ出していた。窓を本島に合わせ、四角の内側(余白8)に収める。
const OKI_PAD = 8;
const OKI = project([127.55, 26.0, 128.4, 26.95],
  [OKI_BOX[0] + OKI_PAD, OKI_BOX[1] + OKI_PAD, OKI_BOX[2] - OKI_BOX[0] - 2 * OKI_PAD, OKI_BOX[3] - OKI_BOX[1] - 2 * OKI_PAD]);
const projFor = (pref) => (pref === OKINAWA ? OKI : MAIN);
// 訪問点は県が空のこともあるので、座標が沖縄あたりなら別枠で描く。
const projPoint = (v) => (v.pref === OKINAWA || (v.lng < 128.6 && v.lat < 27.6) ? OKI : MAIN)([v.lng, v.lat]);

const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
function toPath(geom, p) {
  return polysOf(geom).flat().map((ring) =>
    ring.map((pt, i) => (i ? "L" : "M") + p(pt).map((v) => v.toFixed(1)).join(" ")).join("") + "Z"
  ).join("");
}

// スタンプの字面: 「県」「府」「都」を落とす(北海道はそのまま)。
const shortName = (n) => (n === "北海道" ? n : n.replace(/[都府県]$/, ""));

// 県ごとの集計。visits = [{pref, date, time, place, lat, lng}], scores = [{date, score}]
export function aggregate(visits, scores) {
  const scoreByDate = new Map(scores.map((s) => [s.date, Number(s.score)]).filter(([, v]) => Number.isFinite(v)));
  const by = new Map();
  for (const v of visits) {
    if (!v.pref) continue;
    const a = by.get(v.pref) || { pref: v.pref, count: 0, dates: new Set(), first: "", places: [] };
    a.count++;
    if (v.date) {
      a.dates.add(v.date);
      if (!a.first || v.date < a.first) a.first = v.date;
    }
    a.places.push(v);
    by.set(v.pref, a);
  }
  for (const a of by.values()) {
    const sc = [...a.dates].map((d) => scoreByDate.get(d)).filter((x) => x !== undefined);
    a.avgScore = sc.length ? sc.reduce((s, x) => s + x, 0) / sc.length : null;
    a.places.sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time));
  }
  return by;
}

// 色: 霧・ヒートマップとも light/dark の地色に混ぜる(color-mix)。
const HEAT = "#e8743b", COOL = "#3b7dd8";
const mix = (c, pct) => `color-mix(in srgb, ${c} ${Math.round(pct)}%, var(--input-bg))`;

const svg = document.getElementById("map");
const $ = (id) => document.getElementById(id);
let features = [];
let agg = new Map();
let visits = [];
let selected = null;
let selectedCity = null;
let selectedCastle = null;
let castleState = [];
const castlesReady = fetch("castles.json").then((r) => (r.ok ? r.json() : [])).catch(() => []);
// 駅(ab-48)。stationAgg は rows の番号 → {i, count, first}(行った駅だけ)。
let stations = null;
let stationAgg = new Map();
let selectedStation = null;
const stationsReady = fetch("stations.json?v=202610071200").then((r) => (r.ok ? r.json() : null)).catch(() => null);
// 役所・ドーム(ab-48)。officeAgg は行の番号 → {i, count, first}(行った役所だけ)、domeState は domeVisits の結果。
let offices = [];
let officeAgg = new Map();
let officeByCode = new Map();
let selectedOffice = null;
let domeState = [];
let selectedDome = null;
const officesReady = fetch("offices.json?v=202610071500").then((r) => (r.ok ? r.json() : [])).catch(() => []);
const domesReady = fetch("domes.json?v=202610071500").then((r) => (r.ok ? r.json() : [])).catch(() => []);
// お店(ab-48)。aeonState は aeonVisits の結果、countAgg[コメダ・銭湯…の key] は行の番号 → {i, count, first}(行ったところだけ)。
// selectedCount は選んだ行った数のお店 { key, i }。
let shops = { aeon: [] };
let aeonState = [];
let countAgg = Object.fromEntries(COUNT_SHOPS.map((c) => [c.key, new Map()]));
let selectedAeon = null;
let selectedCount = null;
const shopsReady = fetch("shops.json?v=202610092300").then((r) => (r.ok ? r.json() : null)).catch(() => null);
// 橋・トンネル(ab-175)。bridgeCross は渡った回の一覧 [{key, date, from, to}]。
let bridgeCross = [];
let adj = new Map();
let centerOf = new Map();
let names = [];
// 市区町村(ab-107)。cityFeats は読み込んだ県の分だけ、cityAgg はコード→{code,name,pref,count,first}、cityTotal は県→市区町村の数。
let cityFeats = [];
let cityAgg = new Map();
const cityTotal = new Map();
const FOG_UNIT_KEY = "m6.fogUnit";
const fogUnit = () => $("fogUnit").value;

function drawMap() {
  const paths = features.map((f) => {
    const n = f.properties.N03_001;
    return `<path class="pref" data-p="${n}" d="${toPath(f.geometry, projFor(n))}"/>`;
  }).join("");
  svg.innerHTML = `
    <defs>
      <filter id="fogTex" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="7"/>
        <feColorMatrix values="0 0 0 0 0.62  0 0 0 0 0.66  0 0 0 0 0.70  0 0 0 -1.1 1.25"/>
      </filter>
      <mask id="fogMask"><rect width="760" height="760" fill="white"/><g id="fogHaze"></g><g id="fogHoles"></g></mask>
    </defs>
    <path d="M${OKI_BOX[0]} ${OKI_BOX[1]} H${OKI_BOX[2]} V${OKI_BOX[3]} H${OKI_BOX[0]} Z" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>
    <g id="prefs">${paths}</g>
    <g id="cities"></g>
    <g id="lakes">${lakeFeatures.map((f) => `<path class="lake" d="${toPath(f.geometry, MAIN)}"/>`).join("")}</g>
    <rect class="fog-rect" id="fog" width="760" height="760" filter="url(#fogTex)" mask="url(#fogMask)"/>
    <g id="front"></g>
    <g id="dots"></g>
    <g id="bridges"></g>
    <g id="stations"></g>
    <g id="offices"></g>
    <g id="domes"></g>
    <g id="shops"></g>
    <g id="castles"></g>
    <g id="wishes"></g>
    <g id="walk"></g>`;
  svg.addEventListener("click", (e) => {
    const d = e.target.dataset || {};
    if (wishMode) { pickWishAt(e.clientX, e.clientY); return; }
    if (d.w) selectWish(d.w);
    else if (d.k) selectCastle(Number(d.k));
    else if (d.s) selectStation(Number(d.s));
    else if (d.o) selectOffice(Number(d.o));
    else if (d.d) selectDome(Number(d.d));
    else if (d.b) selectBridge(d.b);
    else if (d.a) selectAeon(Number(d.a));
    else if (d.m) selectCount(d.m);
    else if (d.c) selectCity(d.c);
    else if (d.p) select(d.p);
  });
}

// 霧の穴: 県で/市区町村での切り替えに合わせて、県の形か市区町村の形をくり抜く。keys は県名か団体コード。
// 2026-10-10(ab-158、Takashi「一回でも行った都道府県は白」「行った県は白、行った市区町村はもっと白く(二段)」):
// 市区町村で見るとき、行った県はまるごと霧を薄くし(#fogHaze、灰色のマスク)、行った市区町村は霧を取る(#fogHoles、黒)。
const HAZE = "#4d4d4d"; // マスクの明るさ=霧の濃さ。行った県は霧が3割ほど残る
function holePath(sel, fill = "black") {
  return [...svg.querySelectorAll(sel)].map((el) => `<path d="${el.getAttribute("d")}" fill="${fill}"/>`).join("");
}
function setFogHoles(keys, unit = fogUnit(), hazePrefs = null) {
  const byCity = unit === "city";
  svg.querySelector("#fogHoles").innerHTML = keys.map((k) => holePath(byCity ? `#cities [data-c="${k}"]` : `#prefs [data-p="${k}"]`)).join("");
  // 薄くする県: 渡されなければ、開けた市区町村の県(霧を晴らす途中でも、開いた市区町村の県から薄くなる)
  const prefs = !byCity ? [] : hazePrefs || [...new Set(keys.map((k) => svg.querySelector(`#cities [data-c="${k}"]`)?.dataset.p).filter(Boolean))];
  svg.querySelector("#fogHaze").innerHTML = prefs.map((p) => holePath(`#prefs [data-p="${p}"]`, HAZE)).join("");
}
const openAllFog = () => (fogUnit() === "city" ? setFogHoles([...cityAgg.keys()], "city", [...agg.keys()]) : setFogHoles([...agg.keys()], "pref"));

// 行ったことのある県の市区町村を読み込んで描く(県ごとのファイル、読めなかった県は県単位のまま)。
async function loadCities() {
  const prefs = [...agg.keys()].filter((n) => prefCode(n) && !cityTotal.has(n));
  const got = await Promise.all(prefs.map((n) =>
    fetch(`city/${prefCode(n)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  got.forEach((gj, i) => {
    if (!gj) return;
    cityTotal.set(prefs[i], gj.features.length);
    cityFeats.push(...gj.features.map((f) => ({ ...f, pref: prefs[i] })));
  });
  const prefByCode = new Map(cityFeats.map((f) => [f.properties.c, f.pref]));
  cityAgg = cityVisits(visits, cityFeats, (c) => prefByCode.get(c));
  svg.querySelector("#cities").innerHTML = cityFeats.map((f) =>
    `<path class="city" data-c="${f.properties.c}" data-p="${esc(f.pref)}" d="${toPath(f.geometry, projFor(f.pref))}"/>`).join("");
}

function paint() {
  const by = $("colorBy").value;
  const byCity = fogUnit() === "city";
  const max = Math.max(1, ...[...agg.values()].map((a) => a.count));
  svg.querySelector("#cities").style.display = byCity ? "" : "none";
  // 市区町村で見るとき、訪問回数は市区町村ごとに塗る(その県の地色は塗らない)。
  const cmax = Math.max(1, ...[...cityAgg.values()].map((a) => a.count));
  svg.querySelectorAll("#cities .city").forEach((el) => {
    const a = cityAgg.get(el.dataset.c);
    el.style.fill = byCity && a && by === "count" ? mix(HEAT, 20 + 80 * (Math.log(1 + a.count) / Math.log(1 + cmax))) : "";
    el.classList.toggle("sel", el.dataset.c === selectedCity);
  });
  svg.querySelectorAll("#prefs .pref").forEach((el) => {
    const a = agg.get(el.dataset.p);
    let fill = "";
    if (a && by === "count" && !(byCity && cityTotal.has(el.dataset.p))) fill = mix(HEAT, 20 + 80 * (Math.log(1 + a.count) / Math.log(1 + max)));
    if (a && by === "score" && a.avgScore !== null) {
      // 80点を真ん中に、低いと青・高いと橙。
      const t = Math.max(-1, Math.min(1, (a.avgScore - 80) / 20));
      fill = mix(t >= 0 ? HEAT : COOL, 25 + 70 * Math.abs(t));
    }
    el.style.fill = fill;
    el.classList.toggle("sel", el.dataset.p === selected);
  });
  const lg = $("legend");
  if (by === "count") lg.innerHTML = `少<span class="bar" style="background:linear-gradient(90deg,${mix(HEAT, 20)},${HEAT})"></span>多(訪問回数、対数${byCity ? "、市区町村ごと" : ""})`;
  else if (by === "score") lg.innerHTML = `60<span class="bar" style="background:linear-gradient(90deg,${COOL},${mix(COOL, 25)},${mix(HEAT, 25)},${HEAT})"></span>100(その県にいた日の点数の平均)`;
  else lg.textContent = "";
  // 霧は少し透かして、県境がうっすら見えるようにする。
  $("fog").style.opacity = $("fogOn").checked ? 0.82 : 0;
  if ($("frontOn").checked && agg.size) lg.insertAdjacentHTML("beforeend", `<span class="front-key"></span>次に晴らせる県(行った県のとなり)`);
  // 次に晴らせる県は霧の上に点線で縁どる(霧の中でも見える)。
  const front = $("frontOn").checked ? frontier(new Set(agg.keys()), adj) : new Set();
  svg.querySelector("#front").innerHTML = [...front].map((n) =>
    [...svg.querySelectorAll(`#prefs [data-p="${n}"]`)].map((el) => `<path class="front" data-p="${n}" d="${el.getAttribute("d")}"/>`).join("")
  ).join("");
  fitView();
  svg.querySelector("#dots").innerHTML = $("dotsOn").checked
    ? visits.filter(hasXY).map((v) => { const [x, y] = projPoint(v); return `<circle class="dot" data-rk="1" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${dotR()}"/>`; }).join("")
    : "";
  // 橋・トンネル: 5つのつなぎを線で。渡ったら塗る、まだは点線。
  svg.querySelector("#bridges").innerHTML = $("bridgesOn").checked ? BRIDGES.map((b) => {
    const [x1, y1] = MAIN([b.a[1], b.a[0]]), [x2, y2] = MAIN([b.b[1], b.b[0]]);
    const done = bridgeCross.some((c) => c.key === b.key);
    return `<line class="bridge${done ? " done" : ""}" data-b="${b.key}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"><title>${esc(b.name)}(${esc(b.parts)})</title></line>`;
  }).join("") : "";
  // 駅: 行った駅だけ緑の小さな丸(9000駅ぜんぶは描かない)。選んだ駅は、まだでも白抜きで出す。
  const sts = !stations ? [] : [...($("stationsOn").checked ? stationAgg.keys() : []),
    ...(selectedStation !== null && !($("stationsOn").checked && stationAgg.has(selectedStation)) ? [selectedStation] : [])];
  svg.querySelector("#stations").innerHTML = sts.map((i) => {
    const r = stations.rows[i], [x, y] = projPoint({ lat: r[1], lng: r[2], pref: prefName(r[3]) });
    return `<circle class="station${stationAgg.has(i) ? " done" : ""}${i === selectedStation ? " sel" : ""}" data-s="${i}" data-rk="1.3" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 1.3).toFixed(2)}"><title>${esc(r[0])}駅</title></circle>`;
  }).join("");
  // 役所: 行った役所だけ紫の丸(選んだ役所は、まだでも白抜きで出す)。ドーム: 6つとも、行ったら塗りつぶし。
  const ofs = [...($("officesOn").checked ? officeAgg.keys() : []),
    ...(selectedOffice !== null && !($("officesOn").checked && officeAgg.has(selectedOffice)) ? [selectedOffice] : [])];
  svg.querySelector("#offices").innerHTML = ofs.map((i) => {
    const r = offices[i], [x, y] = projPoint({ lat: r[2], lng: r[3], pref: prefName(r[4]) });
    return `<circle class="office${officeAgg.has(i) ? " done" : ""}${i === selectedOffice ? " sel" : ""}" data-o="${i}" data-rk="1.5" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 1.5).toFixed(2)}"><title>${esc(r[1])}</title></circle>`;
  }).join("");
  svg.querySelector("#domes").innerHTML = $("domesOn").checked ? domeState.map((d) => {
    const [x, y] = projPoint(d);
    return `<circle class="dome${d.done ? " done" : ""}${d.num === selectedDome ? " sel" : ""}" data-d="${d.num}" data-rk="2.4" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 2.4).toFixed(2)}"><title>${esc(d.name)}</title></circle>`;
  }).join("") : "";
  // お店: イオンモールは全部(行ったら塗りつぶし)、コメダ・銭湯・ホテルは行ったところだけ(選んだところは、まだでも出す)。
  const sel = selectedCount;
  const kms = COUNT_SHOPS.flatMap(({ key }) => [...($("shopsOn").checked ? countAgg[key].keys() : []),
    ...(sel && sel.key === key && !($("shopsOn").checked && countAgg[key].has(sel.i)) ? [sel.i] : [])].map((i) => [key, i]));
  svg.querySelector("#shops").innerHTML = ($("shopsOn").checked ? aeonState : aeonState.filter((a) => a.num === selectedAeon)).map((a) => {
    const [x, y] = projPoint(a);
    return `<circle class="aeon${a.done ? " done" : ""}${a.num === selectedAeon ? " sel" : ""}" data-a="${a.num}" data-rk="1.6" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 1.6).toFixed(2)}"><title>${esc(a.name)}</title></circle>`;
  }).join("") + kms.map(([key, i]) => {
    const r = shops[key][i], [x, y] = projPoint({ lat: r[1], lng: r[2], pref: prefName(r[3]) });
    const on = sel && sel.key === key && sel.i === i;
    return `<circle class="${key}${countAgg[key].has(i) ? " done" : ""}${on ? " sel" : ""}" data-m="${key}:${i}" data-rk="1.4" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 1.4).toFixed(2)}"><title>${esc(r[0])}</title></circle>`;
  }).join("");
  // 100名城: 行った城は朱の丸、まだの城は白抜き。霧の上に出す(目標として見えるように)。
  svg.querySelector("#castles").innerHTML = $("castlesOn").checked
    ? castleState.map((c) => {
      const [x, y] = projPoint(c), rk = c.done ? 2 : 1.6;
      return `<circle class="castle${c.done ? " done" : ""}${c.num === selectedCastle ? " sel" : ""}" data-k="${c.num}" data-rk="${rk}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * rk).toFixed(2)}"><title>${c.num} ${esc(c.name)}</title></circle>`;
    }).join("")
    : "";
  // 行きたい場所: 青い丸(かなったら塗りつぶし)。置こうとしている所は点線の丸。名城よりさらに上に出す。
  const ws = $("wishesOn").checked || wishMode ? wishState : [];
  svg.querySelector("#wishes").innerHTML = ws.map((w) => {
    const [x, y] = projPoint(w);
    return `<circle class="wish${w.done ? " done" : ""}${w.id === selectedWish ? " sel" : ""}" data-w="${esc(w.id)}" data-rk="2.2" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 2.2).toFixed(2)}"><title>${esc(w.label)}</title></circle>`;
  }).join("") + (pendingWish ? (() => {
    const [x, y] = projPoint(pendingWish);
    return `<circle class="wish pending" data-rk="2.6" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dotR() * 2.6).toFixed(2)}"/>`;
  })() : "");
}

// 「行ったあたりに寄る」: 行った県(本土側)の外枠に、まわりを少し足した正方形の範囲を見せる。
// 市区町村で見ているときは、行った市区町村の外枠に寄る(県の外枠だと市区町村が小さすぎる)。
function fitView() {
  if (userView) { applyView(); return; }
  const byCity = fogUnit() === "city" && cityAgg.size;
  const els = !$("zoomIn").checked ? []
    : byCity ? [...cityAgg.values()].filter((a) => a.pref !== OKINAWA).flatMap((a) => [...svg.querySelectorAll(`#cities [data-c="${a.code}"]`)])
    : [...agg.keys()].filter((n) => n !== OKINAWA).flatMap((n) => [...svg.querySelectorAll(`#prefs [data-p="${n}"]`)]);
  if (!els.length) { svg.setAttribute("viewBox", "0 0 760 760"); return; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  els.forEach((el) => {
    const b = el.getBBox();
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  });
  const w = Math.min(760, Math.max(200, (x1 - x0) * 1.4, (y1 - y0) * 1.4));
  const x = Math.max(0, Math.min(760 - w, (x0 + x1) / 2 - w / 2));
  const y = Math.max(0, Math.min(760 - w, (y0 + y1) / 2 - w / 2));
  svg.setAttribute("viewBox", `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${w.toFixed(1)}`);
}

// 地図の拡大・移動(10/04、ab-44): ピンチ・Ctrl+ホイール(トラックパッドのピンチもこれ)・＋−で拡大縮小、ドラッグで移動。
// 一度動かしたら、タップなどで描き直しても寄せ直さない(「全体」で「行ったあたりに寄る」の表示に戻る)。
// 線は拡大しても太らないよう CSS の vector-effect、訪問点は大きさを表示の幅に合わせる。
let userView = null; // [x, y, w](正方形)
const viewBox = () => svg.getAttribute("viewBox").split(" ").map(Number);
const dotR = () => (Math.max(0.4, 2 * viewBox()[2] / 760)).toFixed(2);
function applyView() {
  const [x, y, w] = userView;
  svg.setAttribute("viewBox", `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${w.toFixed(2)}`);
  svg.querySelectorAll("[data-rk]").forEach((c) => c.setAttribute("r", (dotR() * c.dataset.rk).toFixed(2)));
  $("btnFit").hidden = false;
}
function setView(x, y, w) {
  w = Math.max(12, Math.min(760, w));
  userView = [Math.max(-w / 2, Math.min(760 - w / 2, x)), Math.max(-w / 2, Math.min(760 - w / 2, y)), w];
  applyView();
}
// 画面の座標 → 地図(viewBox)の座標。地図は正方形なので縦横同じ倍率。
function toMap(cx, cy, vb = viewBox()) {
  const r = svg.getBoundingClientRect();
  return [vb[0] + ((cx - r.left) / r.width) * vb[2], vb[1] + ((cy - r.top) / r.height) * vb[2]];
}
// (cx, cy) の下の地点を動かさずに k 倍の幅にする(k < 1 で拡大)。
function zoomAt(cx, cy, k, vb = viewBox()) {
  const [px, py] = toMap(cx, cy, vb);
  const w = Math.max(12, Math.min(760, vb[2] * k)), f = w / vb[2];
  setView(px - (px - vb[0]) * f, py - (py - vb[1]) * f, w);
}
function zoomCenter(k) {
  const r = svg.getBoundingClientRect();
  zoomAt(r.left + r.width / 2, r.top + r.height / 2, k);
}
svg.addEventListener("wheel", (e) => {
  if (!e.ctrlKey) return; // ふつうのホイールはページのスクロールのまま
  e.preventDefault();
  zoomAt(e.clientX, e.clientY, Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.01));
}, { passive: false });
const ptrs = new Map();
let gesture = null, dragged = false;
function startGesture() {
  const ps = [...ptrs.values()];
  gesture = ps.length ? { ps: ps.map((p) => ({ ...p })), vb: viewBox() } : null;
}
svg.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (!ptrs.size) dragged = false;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  startGesture();
});
svg.addEventListener("pointermove", (e) => {
  if (!ptrs.has(e.pointerId) || !gesture) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const now = [...ptrs.values()], [a0, b0] = gesture.ps, vb = gesture.vb;
  const r = svg.getBoundingClientRect(), s = vb[2] / r.width;
  if (now.length === 1 && a0) {
    const dx = now[0].x - a0.x, dy = now[0].y - a0.y;
    if (!dragged && Math.hypot(dx, dy) < 5) return; // 小さな揺れはタップのうち
    dragged = true;
    setView(vb[0] - dx * s, vb[1] - dy * s, vb[2]);
  } else if (now.length >= 2 && b0) {
    dragged = true;
    const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y), d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
    if (d0 < 1 || d1 < 1) return;
    // 始めの2本指の真ん中にあった地点が、いまの真ん中に来るように。
    const [px, py] = toMap((a0.x + b0.x) / 2, (a0.y + b0.y) / 2, vb);
    const w = Math.max(12, Math.min(760, vb[2] * d0 / d1));
    const mx = ((now[0].x + now[1].x) / 2 - r.left) / r.width, my = ((now[0].y + now[1].y) / 2 - r.top) / r.height;
    setView(px - mx * w, py - my * w, w);
  }
});
const endPtr = (e) => { if (ptrs.delete(e.pointerId)) startGesture(); };
["pointerup", "pointercancel", "pointerleave"].forEach((t) => svg.addEventListener(t, endPtr));
// ドラッグ・ピンチのあとの click は、県や市区町村を選んだことにしない。
svg.addEventListener("click", (e) => { if (dragged) { e.stopPropagation(); dragged = false; } }, true);
$("btnZoomIn").addEventListener("click", () => zoomCenter(0.6));
$("btnZoomOut").addEventListener("click", () => zoomCenter(1 / 0.6));
$("btnFit").addEventListener("click", () => { userView = null; $("btnFit").hidden = true; paint(); });

const hasXY = (v) => Number.isFinite(v.lat) && Number.isFinite(v.lng);

// 県の市区町村の制覇(読み込めた県だけ)。
function cityProgressText(n) {
  if (!cityTotal.has(n)) return "";
  const done = [...cityAgg.values()].filter((a) => a.pref === n).length;
  return `市区町村 ${done}/${cityTotal.get(n)}`;
}

function select(n) {
  selected = n;
  selectedCity = null;
  selectedCastle = null;
  selectedWish = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  paint();
  const a = agg.get(n);
  const ns = [...(adj.get(n) || [])];
  const nb = ns.length
    ? "となり: " + ns.map((m) => (agg.has(m) ? `${esc(m)}✓` : esc(m))).join("・")
    : "となりの県なし(海の向こう)";
  const cp = cityProgressText(n);
  const facts = `<div class="facts">${esc(regionOf(n))}地方 / 県庁所在地 ${esc(CAPITALS[n] || "?")} / 面積 ${areaText(n)}${cp ? " / " + cp : ""}<br>${nb}</div>`;
  if (!a) {
    const near = ns.filter((m) => agg.has(m));
    const hint = near.length ? `。${near.map(esc).join("・")}から入れる` : "";
    $("info").innerHTML = `<b>${esc(n)}</b> — まだ行っていない(霧の中)${hint}${facts}`;
    return;
  }
  const score = a.avgScore === null ? "点数なし" : `その日の点数 平均 ${a.avgScore.toFixed(1)}`;
  const recent = a.places.slice(0, 5).map((v) => `${esc(v.date)} ${esc(v.place)}`).join("<br>");
  $("info").innerHTML = `<b>${esc(n)}</b> — ${a.count}回・${a.dates.size}日、初訪問 ${esc(a.first || "?")}、${score}${facts}<div class="places">${recent}</div>`;
}

// 市区町村をタップしたとき。まだのところは霧の中、行ったところは回数と初訪問と最近の訪問。
function selectCity(c) {
  const f = cityFeats.find((x) => x.properties.c === c);
  if (!f) return;
  selected = f.pref;
  selectedCity = c;
  selectedCastle = null;
  selectedWish = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  paint();
  const a = cityAgg.get(c);
  const head = `<b>${esc(f.properties.n)}</b>(<button type="button" class="linkish" data-p="${esc(f.pref)}">${esc(f.pref)}</button>、${cityProgressText(f.pref)})`;
  if (!a) { $("info").innerHTML = `${head} — まだ行っていない(霧の中)${officeLine(c)}`; return; }
  const mine = visits.filter((v) => cityVisits([v], [f]).size)
    .sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time)).slice(0, 5);
  $("info").innerHTML = `${head} — ${a.count}回、初訪問 ${esc(a.first || "?")}${officeLine(c)}`
    + `<div class="places">${mine.map((v) => `${esc(v.date)} ${esc(v.place)}`).join("<br>")}</div>`;
}
$("info").addEventListener("click", (e) => {
  const d = e.target.dataset || {};
  if (d.p) select(d.p);
  else if (d.o) selectOffice(Number(d.o));
  else if (d.wishCastle) wishFromCastle(Number(d.wishCastle));
  else if (d.wishDel) dropWish(d.wishDel);
  else if (e.target.id === "wishSave") saveWish();
  else if (e.target.id === "wishCancel") { pendingWish = null; $("info").textContent = "置くのをやめた。"; paint(); }
});
$("info").addEventListener("keydown", (e) => { if (e.target.id === "wishLabel" && e.key === "Enter") saveWish(); });

// 地方ごとの制覇(バー)と、次の一県(最後の訪問地から近い、まだ行っていない県)。
// 10/08(Takashi): いちばん近い県だけだと毎回同じ(和歌山ばかり)になるので、近い順の上位 NEXT_PICK 県からランダムに選ぶ。
// 「別の県」で引き直せる。選んだ県は引き直すか訪問が増えるまで変えない(描き直しのたびに変わらないように)。
const NEXT_PICK = 5;
let nextPick = null;
function drawRegions() {
  const visited = new Set(agg.keys());
  $("regions").innerHTML = regionProgress(visited).map((r) =>
    `<div class="region${r.done === r.total ? " full" : ""}"><span>${esc(r.name)}</span><span class="rbar"><i style="width:${(100 * r.done / r.total).toFixed(0)}%"></i></span><span>${r.done}/${r.total}</span></div>`
  ).join("");
  const last = [...visits].filter(hasXY).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time))[0];
  const rest = names.filter((n) => !visited.has(n) && centerOf.has(n));
  if (!last || !rest.length) { $("nextPref").textContent = ""; return; }
  const front = frontier(visited, adj);
  const d = (n) => distKm(last, centerOf.get(n));
  const near = rest.sort((x, y) => d(x) - d(y)).slice(0, NEXT_PICK);
  if (!near.includes(nextPick)) nextPick = near[Math.floor(Math.random() * near.length)];
  const best = nextPick;
  $("nextPref").innerHTML = `次の一県: <button type="button" class="linkish" data-p="${esc(best)}">${esc(best)}</button>`
    + `(最後の訪問地 ${esc(last.place || last.pref || "")} から約${Math.round(d(best))}km${front.has(best) ? "、となりなので地続き" : ""})`
    + (near.length > 1 ? ` <button type="button" class="linkish" data-again="1">別の県</button>` : "");
}
$("nextPref").addEventListener("click", (e) => {
  const t = e.target.dataset || {};
  if (t.again) {
    const prev = nextPick;
    nextPick = null;
    for (let i = 0; i < 10 && (nextPick === null || nextPick === prev); i++) {
      nextPick = null;
      drawRegions();
    }
    return;
  }
  if (t.p) { select(t.p); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); }
});

// 霧を晴らす: 初訪問の早い順に、1県ずつ(市区町村で見ているときは1市区町村ずつ)穴を開ける(スクラッチくじの開封感)。
// 市区町村は数が多いので、全体で20秒くらいに収まるよう間隔を縮める。
let revealTimer = null;
function reveal() {
  clearInterval(revealTimer);
  $("fogOn").checked = true;
  paint();
  const byCity = fogUnit() === "city";
  const src = byCity ? [...cityAgg.values()] : [...agg.values()];
  const order = src.sort((a, b) => (a.first || "9").localeCompare(b.first || "9")).map((a) => (byCity ? a.code : a.pref));
  const opened = [];
  setFogHoles(opened);
  revealTimer = setInterval(() => {
    if (!order.length) { clearInterval(revealTimer); return; }
    const k = order.shift();
    opened.push(k);
    setFogHoles(opened);
    if (byCity) selectCity(k); else select(k);
  }, byCity ? Math.max(80, Math.min(450, 20000 / order.length)) : 450);
}

// 家人キャラが訪問を日付順にたどる。同じ場所に続けて居た分はまとめる。
let walkRaf = null;
function walk() {
  cancelAnimationFrame(walkRaf);
  const g = svg.querySelector("#walk");
  const pts = [];
  for (const v of [...visits].filter(hasXY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const [x, y] = projPoint(v);
    const last = pts[pts.length - 1];
    if (last && Math.hypot(last.x - x, last.y - y) < 1.5) continue;
    pts.push({ x, y, v });
  }
  if (pts.length < 1) { $("walkCaption").style.display = "none"; return; }
  const who = $("walkWho").value;
  g.innerHTML = `<path class="trail" d=""/><g class="walker"><circle r="9"/><text>${esc(who)}</text></g>`;
  const trail = g.querySelector(".trail"), me = g.querySelector(".walker"), cap = $("walkCaption");
  cap.style.display = "block";
  const HOP = Math.max(120, Math.min(500, 40000 / pts.length)); // 全体で長くても40秒くらい
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let i = 0, t0 = performance.now();
  const step = (now) => {
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
    const t = Math.min(1, (now - t0) / HOP);
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    me.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    trail.setAttribute("d", `${d} L${x.toFixed(1)} ${y.toFixed(1)}`);
    cap.textContent = `${b.v.date} ${b.v.place || b.v.pref || ""}`;
    if (t >= 1) {
      d += ` L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      i++; t0 = now;
      if (i >= pts.length - 1) { cap.textContent += "(おしまい)"; return; }
    }
    walkRaf = requestAnimationFrame(step);
  };
  walkRaf = requestAnimationFrame(step);
}

// ご当地スタンプ帳: 行った県は朱の判、まだの県は点線の空枠。
function hashAngle(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.codePointAt(0)) | 0;
  return (Math.abs(h) % 25) - 12;
}
// 地方ごとに見出しを付けて並べる(見出しは段の頭から全幅)。
function drawStamps() {
  $("stamps").innerHTML = REGIONS.map(([rname, ps]) =>
    `<div class="stamp-region">${esc(rname)} ${ps.filter((p) => agg.has(p)).length}/${ps.length}</div>` + ps.map(stampHtml).join("")
  ).join("");
}
function stampHtml(n) {
  const a = agg.get(n), s = shortName(n);
  const fs = s.length >= 3 ? 13 : 17;
  const art = a
    ? `<g transform="rotate(${hashAngle(n)} 28 28)"><circle cx="28" cy="28" r="24" fill="none" stroke="#c94545" stroke-width="3"/>
         <circle cx="28" cy="28" r="19" fill="none" stroke="#c94545" stroke-width="1"/>
         <text x="28" y="27" fill="#c94545" font-size="${fs}" font-weight="800" text-anchor="middle" dominant-baseline="central">${esc(s)}</text>
         <text x="28" y="41" fill="#c94545" font-size="6" text-anchor="middle">${esc((a.first || "").slice(2).replace(/-/g, "."))}</text></g>`
    : `<circle cx="28" cy="28" r="24" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>`;
  return `<div class="stamp"><svg viewBox="0 0 56 56">${art}</svg>${esc(n)}</div>`;
}

// クイズ: 種類(形あて・となり・広さ・県庁所在地)を選べる。「いろいろ」は毎回くじ引き、
// 「まちがい直し」はまちがえた県を主役にして出す。まちがえた県はこの端末にだけ覚える。
const MISSED_KEY = "m6.quizMissed";
const loadMissed = () => { try { return JSON.parse(localStorage.getItem(MISSED_KEY) || "[]"); } catch { return []; } };
const saveMissed = (a) => { try { localStorage.setItem(MISSED_KEY, JSON.stringify(a)); } catch { /* 覚えられなくても遊べる */ } };
// 1回=5問(Takashi「クイズ長すぎる、4回か5回くらい」)。回の終わりに、たまった正解が50を超えていたら1点(quiz-point.js)。
const ROUND = 5;
// 同日の4回目: 1回の中で同じ県を主役にしない、回の終わりに5問の振り返り、「いろいろ」にもときどきまちがえた県、
// キーボード(1〜4で答える・Enterで次へ)、これまでの地図クイズの加点の合計。
const quiz = { ok: 0, total: 0, streak: 0, best: 0, answered: false, q: null, n: 0, roundOk: 0, used: new Set(), log: [] };
let quizPoints = null; // これまでの地図クイズの加点(pointEvents から、読めなければ null)

function quizBox(qs, sel, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  qs.querySelectorAll(sel).forEach((el) => {
    const b = el.getBBox();
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  });
  const w = Math.max(160, (x1 - x0) * pad), h = Math.max(110, (y1 - y0) * pad);
  qs.setAttribute("viewBox", `${((x0 + x1) / 2 - w / 2).toFixed(1)} ${((y0 + y1) / 2 - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
}

function nextQuiz() {
  if (quiz.n >= ROUND) { quiz.n = 0; quiz.roundOk = 0; quiz.used.clear(); quiz.log = []; }
  $("quizSummary").innerHTML = "";
  showBank("");
  $("btnNext").textContent = "次へ";
  $("quizRound").textContent = `${quiz.n + 1} / ${ROUND}問目`;
  const mode = $("quizKind").value;
  const missed = loadMissed();
  const kinds = QUIZ_KINDS.map(([k]) => k);
  const kind = mode === "mix" || mode === "review" ? kinds[Math.floor(Math.random() * kinds.length)] : mode;
  // 「いろいろ」でも、まちがえた県があれば3問に1問くらいはそこから出す。
  const focus = mode === "review" || (mode === "mix" && Math.random() < 1 / 3) ? missed : null;
  const q = makeQuiz(kind, { names, adj, avoid: quiz.used }, Math.random, focus);
  quiz.q = q;
  quiz.answered = false;
  $("quizPrompt").textContent = (mode === "review" && !missed.length ? "(まちがえた県はまだ無いので、ふつうに出す)" : "") + q.prompt;
  $("quizAfter").textContent = "";
  const qs = $("quizMap");
  qs.innerHTML = features.map((f) => {
    const n = f.properties.N03_001;
    return `<path class="${q.marks[n] || ""}" data-p="${n}" d="${toPath(f.geometry, projFor(n))}"/>`;
  }).join("");
  quizBox(qs, ".target, .target2", q.kind === "area" ? 1.6 : 3);
  const choices = $("choices");
  choices.classList.toggle("two", q.choices.length === 2);
  choices.innerHTML = q.choices.map((c) => `<button type="button" data-n="${esc(c)}"${q.marks[c] ? ` data-mark="${q.marks[c]}"` : ""}>${esc(c)}</button>`).join("");
  choices.onclick = (e) => {
    const n = e.target.dataset && e.target.dataset.n;
    if (!n || quiz.answered) return;
    answer(n);
  };
}

function answer(n) {
  const q = quiz.q;
  quiz.answered = true;
  quiz.total++;
  quiz.n++;
  const right = n === q.answer;
  let missed = loadMissed().filter((p) => p !== q.pref);
  if (right) { quiz.roundOk++; saveBank(loadBank() + 1); quiz.ok++; quiz.streak++; quiz.best = Math.max(quiz.best, quiz.streak); }
  else { quiz.streak = 0; missed = [q.pref, ...missed].slice(0, 47); }
  saveMissed(missed);
  quiz.used.add(q.pref);
  quiz.log.push({ q, right, chosen: n });
  $("choices").querySelectorAll("button").forEach((b) => {
    if (b.dataset.n === q.answer) b.classList.add("ok");
    else if (b.dataset.n === n) b.classList.add("ng");
  });
  // 答えのあと: となりの県を塗って見せる。
  const qs = $("quizMap");
  for (const p of q.show) qs.querySelectorAll(`[data-p="${p}"]`).forEach((el) => el.classList.add("hint"));
  if (q.show.length) quizBox(qs, ".target, .hint", 1.3);
  $("quizAfter").textContent = (right ? "正解。" : "ざんねん。") + q.after;
  $("quizScore").textContent = `この回 ${quiz.roundOk} / ${quiz.n}`
    + (quiz.streak >= 2 ? `・${quiz.streak}連続` : "")
    + (agg.has(q.pref) ? `(${q.pref}は行ったことがある)` : "");
  $("missedCount").textContent = missed.length ? `まちがえた県 ${missed.length}` : "";
  showBank();
  if (quiz.n >= ROUND) endRound();
}

// たまった正解(この端末)。50で1点。
// extra を渡すと、その注記を覚えておく(加点の合計があとから読めて描き直すときも消えないように)。
let bankNote = "";
function showBank(extra) {
  if (extra !== undefined) bankNote = extra;
  const b = loadBank();
  $("quizBank").textContent = `たまった正解 ${Math.min(b, PER_POINT)} / ${PER_POINT}` + bankNote
    + (quizPoints ? `・これまでの地図クイズの加点 ${quizPoints}点` : "");
}

const summaryLine = (q) => ({
  shape: `形あて: ${q.answer}`,
  neighbor: `${q.pref}のとなり: ${q.answer}`,
  area: `${q.choices.join("と")}、広いのは ${q.answer}`,
  capital: `${q.pref}の県庁所在地: ${q.answer}`,
  region: `${q.pref}は${q.answer}`,
}[q.kind] || q.answer);

// 回の終わりの振り返り: 5問を ○× で並べる(まちがえた問は答えも)。
function drawSummary() {
  $("quizSummary").innerHTML = quiz.log.map(({ q, right, chosen }) =>
    `<li class="${right ? "ok" : "ng"}">${right ? "○" : "×"} ${esc(summaryLine(q))}${right ? "" : `(${esc(chosen)}と答えた)`}</li>`
  ).join("");
}

// 回の終わり: 結果を出し、正解が50たまっていれば1点書く。書けなければ、ためたまま次の回の終わりにまた試す。
async function endRound() {
  $("btnNext").textContent = `もう1回(${ROUND}問)`;
  $("quizAfter").textContent += ` ── ${ROUND}問中 ${quiz.roundOk}問 正解。`;
  drawSummary();
  if (loadBank() < PER_POINT) { showBank(`(あと${PER_POINT - loadBank()}で1点)`); return; }
  showBank("(1点を書いています…)");
  try {
    await writeQuizPoint();
    saveBank(loadBank() - PER_POINT);
    quizPoints = (quizPoints || 0) + 1;
    showBank("");
    $("quizAfter").textContent += "正解が50たまったので、1点 加点した(地図クイズ)。";
  } catch (e) {
    showBank("(1点はまだ書けていない。次の回の終わりにまた試す)");
    console.warn("m6: 地図クイズの加点に失敗", e);
  }
}

// ---- 日本100名城(ab-108) ----
const kmText = (d) => (d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString()) + "km";
function selectCastle(num) {
  const c = castleState.find((x) => x.num === num);
  if (!c) return;
  selectedCastle = num;
  selected = null;
  selectedCity = null;
  selectedWish = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  paint();
  const head = `<b>${c.num} ${esc(c.name)}</b>(<button type="button" class="linkish" data-p="${esc(c.pref)}">${esc(c.pref)}</button>、日本100名城)`;
  const wished = wishState.some((w) => distKm(w, c) <= WISH_KM);
  $("info").innerHTML = c.done
    ? `${head} — 行った(${CASTLE_KM}km以内に${c.count}回、初めて ${esc(c.first || "?")})`
    : `${head} — まだ。` + (Number.isFinite(c.near) ? `いちばん近づいたのは約${kmText(c.near)}(${esc(c.nearPlace)})` : "")
      + (wished ? "(行きたい場所に入っている)" : ` <button type="button" class="wish-btn" data-wish-castle="${c.num}">行きたいに入れる</button>`);
}
function drawCastles() {
  const done = castleState.filter((c) => c.done);
  $("statCastles").textContent = castleState.length ? done.length : "—";
  $("castleSummary").textContent = castleState.length
    ? `行った ${done.length} / 100(訪問が城から${CASTLE_KM}km以内に入ったら)` : "城の表が読めなかった";
  // あと少し: まだの城で、いちばん近づいたのが近い順に3つ。
  const close = castleState.filter((c) => !c.done && Number.isFinite(c.near)).sort((a, b) => a.near - b.near).slice(0, 3);
  $("castleClose").innerHTML = close.length ? "あと少し: " + close.map((c) =>
    `<button type="button" class="linkish" data-k="${c.num}">${esc(c.name)}</button>(約${kmText(c.near)}まで近づいた)`).join("・") : "";
  // 次の名城: 最後の訪問地からいちばん近い、まだの城。
  const last = [...visits].filter(hasXY).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time))[0];
  const rest = castleState.filter((c) => !c.done);
  if (last && rest.length) {
    const best = rest.sort((a, b) => distKm(last, a) - distKm(last, b))[0];
    $("castleNext").innerHTML = `次の名城: <button type="button" class="linkish" data-k="${best.num}">${esc(best.name)}</button>(最後の訪問地 ${esc(last.place || last.pref || "")} から約${kmText(distKm(last, best))})`;
  } else $("castleNext").textContent = "";
  $("castleBook").innerHTML = REGIONS.map(([rname, ps]) => {
    const cs = castleState.filter((c) => ps.includes(c.pref));
    return `<div class="stamp-region">${esc(rname)} ${cs.filter((c) => c.done).length}/${cs.length}</div>` + cs.map((c) =>
      `<button type="button" class="castle-stamp${c.done ? " done" : c.near <= 10 ? " near" : ""}" data-k="${c.num}"><span>${c.num}</span>${esc(c.name)}</button>`).join("");
  }).join("");
}
// ---- 駅(ab-48) ----
const PREF_NAMES = REGIONS.flatMap(([, ps]) => ps); // 県コード順(prefCode と同じ並び)
const prefName = (code) => PREF_NAMES[code - 1] || "";
const kindText = (bits) => STATION_KINDS.filter(([b]) => bits & b).map(([, t]) => t).join("・");
function selectStation(i) {
  const r = stations && stations.rows[i];
  if (!r) return;
  selectedStation = i;
  selected = null;
  selectedCity = null;
  selectedCastle = null;
  selectedWish = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  paint();
  const pref = prefName(r[3]);
  // 路線は事業者ごとにまとめる(東日本旅客鉄道: 山手線・中央線 / 京王電鉄: 京王線)。
  const byOp = new Map();
  for (const li of r[5]) { const [o, n] = stations.lines[li]; byOp.set(o, [...(byOp.get(o) || []), n]); }
  const lines = [...byOp].map(([o, ns]) => `${esc(stations.ops[o])}: ${ns.map(esc).join("・")}`).join(" / ");
  const a = stationAgg.get(i);
  $("info").innerHTML = `<b>${esc(r[0])}駅</b>(<button type="button" class="linkish" data-p="${esc(pref)}">${esc(pref)}</button>、${esc(kindText(r[4]))}) — `
    + (a ? `行った(いちばん近い駅として${a.count}回、初めて ${esc(a.first || "?")})` : "まだ")
    + `<div class="facts">${lines}</div>`;
}
function drawStations() {
  const rows = stations ? stations.rows : [];
  $("statStations").textContent = rows.length ? stationAgg.size.toLocaleString() : "—";
  if (!rows.length) { $("stationSummary").textContent = "駅の表が読めなかった"; return; }
  const done = (bits) => [...stationAgg.keys()].filter((i) => rows[i][4] & bits).length;
  const all = (bits) => rows.filter((r) => r[4] & bits).length;
  $("stationSummary").textContent = `行った ${stationAgg.size.toLocaleString()} / ${rows.length.toLocaleString()}駅`
    + `(訪問ごとに、いちばん近い駅が${STATION_KM * 1000}m以内ならその駅)`;
  $("stationKinds").textContent = STATION_KINDS.map(([b, t]) => `${t} ${done(b).toLocaleString()}/${all(b).toLocaleString()}`).join("・");
  // 地方ごと: 行った駅 / 駅の数。
  $("stationRegions").textContent = REGIONS.map(([rname, ps]) => {
    const codes = new Set(ps.map((p) => PREF_NAMES.indexOf(p) + 1));
    const n = rows.filter((r) => codes.has(r[3])).length;
    const d = [...stationAgg.keys()].filter((i) => codes.has(rows[i][3])).length;
    return `${rname} ${d.toLocaleString()}/${n.toLocaleString()}`;
  }).join("・");
  // 最近はじめて行った駅(初めての日が新しい順に10)。
  const recent = [...stationAgg.values()].filter((a) => a.first).sort((x, y) => y.first.localeCompare(x.first)).slice(0, 10);
  $("stationRecent").innerHTML = recent.length ? "最近はじめて行った駅: " + recent.map((a) =>
    `<button type="button" class="linkish" data-s="${a.i}">${esc(rows[a.i][0])}</button>(${esc(a.first.slice(5))})`).join("・") : "";
  // 新幹線の駅のスタンプ帳(地方ごと、北から)。
  const sk = rows.map((r, i) => [r, i]).filter(([r]) => r[4] & 1);
  $("shinkansenBook").innerHTML = REGIONS.map(([rname, ps]) => {
    const cs = sk.filter(([r]) => ps.includes(prefName(r[3])));
    if (!cs.length) return "";
    return `<div class="stamp-region">${esc(rname)} ${cs.filter(([, i]) => stationAgg.has(i)).length}/${cs.length}</div>` + cs.map(([r, i]) =>
      `<button type="button" class="station-stamp${stationAgg.has(i) ? " done" : ""}" data-s="${i}"><span>${esc(shortName(prefName(r[3])))}</span>${esc(r[0])}</button>`).join("");
  }).join("");
}
["stationRecent", "shinkansenBook"].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-s]");
  if (b) { selectStation(Number(b.dataset.s)); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); }
}));

// ---- 市区町村役場・ドーム(ab-48) ----
// 市区町村の詳細に出す1行(役所の表に無い市区町村は空)。
function officeLine(code) {
  const i = officeByCode.get(code);
  if (i === undefined) return "";
  const a = officeAgg.get(i);
  return `<div class="facts"><button type="button" class="linkish" data-o="${i}">${esc(offices[i][1])}</button>: `
    + (a ? `行った(初めて ${esc(a.first || "?")})` : "まだ") + "</div>";
}
function selectOffice(i) {
  const r = offices[i];
  if (!r) return;
  selected = null;
  selectedCity = null;
  selectedCastle = null;
  selectedWish = null;
  selectedStation = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  selectedOffice = i;
  paint();
  const pref = prefName(r[4]);
  const a = officeAgg.get(i);
  const city = cityAgg.get(r[0]);
  $("info").innerHTML = `<b>${esc(r[1])}</b>(<button type="button" class="linkish" data-p="${esc(pref)}">${esc(pref)}</button>) — `
    + (a ? `行った(${OFFICE_KM * 1000}m以内に${a.count}回、初めて ${esc(a.first || "?")})` : "まだ")
    + (city && !a ? `。${esc(city.name)}には${city.count}回行っている` : "");
}
function drawOffices() {
  if (!offices.length) { $("officeSummary").textContent = "役所の表が読めなかった"; return; }
  $("officeSummary").textContent = `行った ${officeAgg.size.toLocaleString()} / ${offices.length.toLocaleString()}(訪問が役所から${OFFICE_KM * 1000}m以内に入ったら)`;
  $("officeKinds").textContent = OFFICE_KINDS.map(([k, t]) =>
    `${t} ${[...officeAgg.keys()].filter((i) => offices[i][5] === k).length}/${offices.filter((r) => r[5] === k).length}`).join("・");
  // 霧が晴れた(行った)市区町村のうち、役所の前まで行ったところ。まだのところは行った回数の多い順に。
  const visited = [...cityAgg.values()].filter((c) => officeByCode.has(c.code));
  const yet = visited.filter((c) => !officeAgg.has(officeByCode.get(c.code))).sort((x, y) => y.count - x.count);
  $("officeFog").textContent = cityAgg.size
    ? `霧が晴れた市区町村 ${visited.length} のうち、役所まで行ったのは ${visited.length - yet.length}` : "";
  $("officeYet").innerHTML = yet.length ? "行ったのに役所はまだ: " + yet.slice(0, 12).map((c) =>
    `<button type="button" class="linkish" data-o="${officeByCode.get(c.code)}">${esc(offices[officeByCode.get(c.code)][1])}</button>`).join("・")
    + (yet.length > 12 ? ` ほか${yet.length - 12}` : "") : "";
}
function selectDome(num) {
  const d = domeState.find((x) => x.num === num);
  if (!d) return;
  selected = null;
  selectedCity = null;
  selectedCastle = null;
  selectedWish = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = num;
  selectedAeon = null;
  selectedCount = null;
  paint();
  $("info").innerHTML = `<b>${esc(d.name)}</b>(<button type="button" class="linkish" data-p="${esc(d.pref)}">${esc(d.pref)}</button>、ドーム) — `
    + (d.done ? `行った(外から${DOME_KM * 1000}m以内に${d.count}回、初めて ${esc(d.first || "?")})`
      : "まだ。" + (Number.isFinite(d.near) ? `いちばん近づいたのは約${kmText(d.near)}(${esc(d.nearPlace)})` : ""));
}
function drawDomes() {
  $("domeSummary").textContent = domeState.length
    ? `行った ${domeState.filter((d) => d.done).length} / ${domeState.length}(中に入らなくても、訪問が${DOME_KM * 1000}m以内なら)` : "ドームの表が読めなかった";
  $("domeBook").innerHTML = domeState.map((d) =>
    `<button type="button" class="dome-stamp${d.done ? " done" : ""}" data-d="${d.num}"><span>${esc(shortName(d.pref))}${d.done ? "" : Number.isFinite(d.near) ? `・約${kmText(d.near)}` : ""}</span>${esc(d.name)}</button>`).join("");
}
["officeYet", "domeBook"].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-o],[data-d]");
  if (!b) return;
  if (b.dataset.o) selectOffice(Number(b.dataset.o)); else selectDome(Number(b.dataset.d));
  $("map").scrollIntoView({ behavior: "smooth", block: "center" });
}));

// ---- 橋・トンネル(ab-175) ----
function selectBridge(key) {
  const b = BRIDGES.find((x) => x.key === key);
  if (!b) return;
  const cs = bridgeCross.filter((c) => c.key === key);
  const last = cs[cs.length - 1];
  $("info").innerHTML = `<b>${esc(b.name)}</b>(${esc(b.parts)}、本州〜${esc(b.to)}) — `
    + (cs.length ? `渡った ${cs.length}回、初めて ${esc(cs[0].date || "?")}、最後 ${esc(last.date || "?")}(${esc(last.from)} → ${esc(last.to)})` : "まだ渡っていない");
}
function drawBridges() {
  const days = bridgeDays(bridgeCross);
  const done = BRIDGES.filter((b) => bridgeCross.some((c) => c.key === b.key)).length;
  $("bridgeSummary").textContent = `渡った ${done} / ${BRIDGES.length}、渡った日 ${days.length}日(1日${BRIDGE_POINTS}点まで、m2 で保存したときに点が付く)`;
  $("bridgeRule").textContent = `続けて付けた2つの訪問の島(本州・四国・九州・北海道)がちがえば渡ったとみる。どちらもつなぎから${BRIDGE_REACH_KM}km以内で、回り道がまっすぐの${BRIDGE_DETOUR}倍以内のときだけ(飛行機・フェリーは数えない)。`;
  $("bridgeBook").innerHTML = BRIDGES.map((b) => {
    const n = bridgeCross.filter((c) => c.key === b.key).length;
    return `<button type="button" class="dome-stamp bridge-stamp${n ? " done" : ""}" data-b="${b.key}"><span>本州〜${esc(b.to)}${n ? `・${n}回` : ""}</span>${esc(b.name)}</button>`;
  }).join("");
}
$("bridgeBook").addEventListener("click", (e) => {
  const b = e.target.closest("[data-b]");
  if (!b) return;
  selectBridge(b.dataset.b);
  $("map").scrollIntoView({ behavior: "smooth", block: "center" });
});

// ---- お店(ab-48): イオンモールとコメダ ----
function clearPicksForShop() {
  selected = null;
  selectedCity = null;
  selectedCastle = null;
  selectedWish = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
}
function selectAeon(num) {
  const a = aeonState.find((x) => x.num === num);
  if (!a) return;
  clearPicksForShop();
  selectedAeon = num;
  paint();
  const pref = prefName(a.pref);
  $("info").innerHTML = `<b>${esc(a.name)}</b>(<button type="button" class="linkish" data-p="${esc(pref)}">${esc(pref)}</button>) — `
    + (a.done ? `行った(${AEON_KM * 1000}m以内に${a.count}回、初めて ${esc(a.first || "?")})`
      : "まだ。" + (Number.isFinite(a.near) ? `いちばん近づいたのは約${kmText(a.near)}(${esc(a.nearPlace)})` : ""));
}
// m は "key:行の番号"(data-m)。
function selectCount(m) {
  const [key, n] = String(m).split(":"), i = Number(n);
  const kind = COUNT_SHOPS.find((c) => c.key === key), r = kind && (shops[key] || [])[i];
  if (!r) return;
  clearPicksForShop();
  selectedCount = { key, i };
  paint();
  const pref = prefName(r[3]);
  const a = countAgg[key].get(i);
  $("info").innerHTML = `<b>${esc(r[0])}</b>(<button type="button" class="linkish" data-p="${esc(pref)}">${esc(pref)}</button>) — `
    + (a ? `行った(${kind.km * 1000}m以内に${a.count}回、初めて ${esc(a.first || "?")})` : "まだ");
}
function drawShops() {
  if (!shops.aeon.length) { $("aeonSummary").textContent = "お店の表が読めなかった"; return; }
  const done = aeonState.filter((a) => a.done);
  $("aeonSummary").textContent = `イオンモール 行った ${done.length} / ${aeonState.length}(訪問が${AEON_KM * 1000}m以内に入ったら)`;
  const close = aeonState.filter((a) => !a.done && Number.isFinite(a.near)).sort((x, y) => x.near - y.near).slice(0, 3);
  $("aeonClose").innerHTML = close.length ? "あと少し: " + close.map((a) =>
    `<button type="button" class="linkish" data-a="${a.num}">${esc(a.name.replace(/^イオンモール/, ""))}</button>(約${kmText(a.near)}まで近づいた)`).join("・") : "";
  $("aeonBook").innerHTML = REGIONS.map(([rname, ps]) => {
    const as = aeonState.filter((a) => ps.includes(prefName(a.pref)));
    if (!as.length) return "";
    return `<div class="stamp-region">${esc(rname)} ${as.filter((a) => a.done).length}/${as.length}</div>` + as.map((a) =>
      `<button type="button" class="aeon-stamp${a.done ? " done" : a.near <= 10 ? " near" : ""}" data-a="${a.num}"><span>${esc(shortName(prefName(a.pref)))}</span>${esc(a.name.replace(/^イオンモール/, "") || a.name)}</button>`).join("");
  }).join("");
  // コメダ・銭湯・ホテル: 表が全部ではないので「何店のうち」とは言わない。最近はじめて行ったところを10。
  for (const { key, label, unit, km, strip } of COUNT_SHOPS) {
    const rows = shops[key] || [], agg = countAgg[key];
    $(key + "Summary").textContent = rows.length
      ? `${label} 行った ${agg.size}${unit}(訪問が${km * 1000}m以内。表は OpenStreetMap に載っている${rows.length}${unit}で、全部ではない)`
      : `${label}: 表が読めなかった`;
    const recent = [...agg.values()].sort((x, y) => (y.first || "").localeCompare(x.first || "")).slice(0, 10);
    $(key + "List").innerHTML = recent.length ? "最近はじめて行ったところ: " + recent.map((a) => {
      const r = rows[a.i];
      return `<button type="button" class="linkish" data-m="${key}:${a.i}">${esc((strip ? r[0].replace(strip, "") : r[0]) || prefName(r[3]))}</button>(${esc((a.first || "").slice(5))})`;
    }).join("・") : "";
  }
}
["aeonClose", "aeonBook", ...COUNT_SHOPS.map((c) => c.key + "List")].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-a],[data-m]");
  if (!b) return;
  if (b.dataset.a) selectAeon(Number(b.dataset.a)); else selectCount(b.dataset.m);
  $("map").scrollIntoView({ behavior: "smooth", block: "center" });
}));

// ---- 願望マップ(ab-84 の1) ----
// 行きたい場所は Firestore(wishes)。「＋行きたい」を押してから地図をタップすると、そこに置く(名前を付けて「置く」)。
let wishes = [];        // Firestore から読んだもの
let wishState = [];     // wishVisits の結果(かなったか・いちばん近づいた距離)
let wishMode = false;
let pendingWish = null; // 置こうとしている所 {lat, lng, pref}
let selectedWish = null;
const recomputeWishes = () => { wishState = wishVisits(visits, wishes); };
// 書けなかったときの文(firebase.js は書くときだけ読む)。
const errText = async (e) => { try { return (await import("../common/firebase.js")).saveErrorText(e); } catch { return "エラー: " + e; } };

function setWishMode(on) {
  wishMode = on;
  $("btnWish").textContent = on ? "置くのをやめる" : "＋行きたい";
  svg.classList.toggle("placing", on);
  if (on) $("info").textContent = "行きたい場所をタップ(拡大・移動はそのままできる)。";
  else if (pendingWish) { pendingWish = null; $("info").textContent = ""; }
  paint();
}

// 地図をタップした所(画面の座標)を緯度経度にして、名前を付ける欄を出す。
function pickWishAt(cx, cy) {
  const [x, y] = toMap(cx, cy);
  const inOki = x >= OKI_BOX[0] && x <= OKI_BOX[2] && y >= OKI_BOX[1] && y <= OKI_BOX[3];
  const [lng, lat] = (inOki ? OKI : MAIN).inv([x, y]);
  if (!(lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154)) return;
  const pref = prefAt([lng, lat], features);
  const city = cityFeats.find((f) => f.pref === pref && cityVisits([{ lat, lng }], [f]).size);
  pendingWish = { lat, lng, pref };
  paint();
  const where = city ? city.properties.n : pref;
  $("info").innerHTML = `<b>ここに行きたい</b>(${esc(where || "海の上")}、${lat.toFixed(3)}, ${lng.toFixed(3)})`
    + `<div class="wish-form"><input id="wishLabel" maxlength="60" placeholder="${esc(where || "名前")}" aria-label="行きたい場所の名前">`
    + `<button type="button" id="wishSave">置く</button><button type="button" id="wishCancel">やめる</button></div>`;
  $("wishLabel").focus();
}

async function saveWish(src = pendingWish, label) {
  if (!src) return;
  if (label === undefined) {
    const el = $("wishLabel");
    label = ((el && (el.value.trim() || el.placeholder)) || "").slice(0, 60);
  }
  if (!label) return;
  $("wishStatus").textContent = "置いています…";
  try {
    const w = await addWish({ label, lat: src.lat, lng: src.lng, pref: src.pref });
    wishes.push(w);
    recomputeWishes();
    pendingWish = null;
    if (wishMode) setWishMode(false);
    $("wishStatus").textContent = "";
    drawWishes();
    selectWish(w.id);
  } catch (e) {
    $("wishStatus").textContent = await errText(e);
    console.warn("m6: 行きたい場所を置けなかった", e);
  }
}
function wishFromCastle(num) {
  const c = castleState.find((x) => x.num === num);
  if (c) saveWish({ lat: c.lat, lng: c.lng, pref: c.pref }, c.name);
}
async function dropWish(id) {
  const w = wishes.find((x) => x.id === id);
  if (!w || !confirm(`「${w.label}」を行きたい場所から外す?`)) return;
  $("wishStatus").textContent = "外しています…";
  try {
    await removeWish(id);
    wishes = wishes.filter((x) => x.id !== id);
    recomputeWishes();
    selectedWish = null;
    $("wishStatus").textContent = "";
    $("info").textContent = `「${w.label}」を外した。`;
    drawWishes();
    paint();
  } catch (e) {
    $("wishStatus").textContent = await errText(e);
  }
}

function selectWish(id) {
  const w = wishState.find((x) => x.id === id);
  if (!w) return;
  selectedWish = id;
  selected = null;
  selectedCity = null;
  selectedCastle = null;
  selectedStation = null;
  selectedOffice = null;
  selectedDome = null;
  selectedAeon = null;
  selectedCount = null;
  paint();
  const head = `<b>${esc(w.label)}</b>(${w.pref ? `<button type="button" class="linkish" data-p="${esc(w.pref)}">${esc(w.pref)}</button>、` : ""}行きたい場所、${esc(String(w.createdAt || "").slice(0, 10))}に置いた)`;
  $("info").innerHTML = (w.done
    ? `${head} — かなった(${WISH_KM}km以内に${w.count}回、初めて ${esc(w.first || "?")})`
    : `${head} — まだ。` + (Number.isFinite(w.near) ? `いちばん近づいたのは約${kmText(w.near)}(${esc(w.nearPlace)})` : ""))
    + ` <button type="button" class="wish-btn" data-wish-del="${esc(w.id)}">外す</button>`;
}

function drawWishes() {
  const done = wishState.filter((w) => w.done);
  $("wishSummary").textContent = wishState.length
    ? `行きたい ${wishState.length}・かなった ${done.length}(訪問が${WISH_KM}km以内に入ったら)`
    : "まだ無い。「＋行きたい」を押して地図をタップするか、名城を選んで「行きたいに入れる」。";
  const last = [...visits].filter(hasXY).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time))[0];
  const rest = wishState.filter((w) => !w.done);
  if (last && rest.length) {
    const best = [...rest].sort((a, b) => distKm(last, a) - distKm(last, b))[0];
    $("wishNext").innerHTML = `いちばん近い行きたい場所: <button type="button" class="linkish" data-w="${esc(best.id)}">${esc(best.label)}</button>(最後の訪問地 ${esc(last.place || last.pref || "")} から約${kmText(distKm(last, best))})`;
  } else $("wishNext").textContent = "";
  // まだのもの(置いた順)が先、かなったものはあと。
  $("wishList").innerHTML = [...rest, ...done].map((w) =>
    `<button type="button" class="castle-stamp wish-stamp${w.done ? " done" : ""}" data-w="${esc(w.id)}"><span>${esc(w.pref || "")}${w.done ? "・かなった" : ""}</span>${esc(w.label)}</button>`).join("");
}
["wishNext", "wishList"].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-w]");
  if (b) { selectWish(b.dataset.w); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); }
}));
$("btnWish").addEventListener("click", () => setWishMode(!wishMode));

["castleClose", "castleNext", "castleBook"].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-k]");
  if (b) { selectCastle(Number(b.dataset.k)); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); }
}));

function stats() {
  $("statPrefs").textContent = agg.size;
  $("statCities").textContent = cityAgg.size || "—";
  $("statVisits").textContent = visits.length;
  $("statDays").textContent = new Set(visits.map((v) => v.date).filter(Boolean)).size;
}

async function loadData() {
  let privateReadReady = false;
  try {
    const { ensureReadLogin, showReadLoginBanner } = await import("../common/firebase.js");
    privateReadReady = Boolean(await ensureReadLogin());
    if (!privateReadReady) {
      showReadLoginBanner();
      $("err").textContent = "ログイン後に訪問・点数を読み込みます。地図とクイズは使えます。";
    } else {
      const [{ fetchVisits }, { fetchAllScores }] = await Promise.all([
        import("../common/visit-store.js"), import("../common/score-store.js"),
      ]);
      const [vs, ss] = await Promise.all([fetchVisits(), fetchAllScores().catch(() => [])]);
      visits = vs.map((v) => ({ ...v, lat: v.lat == null ? NaN : Number(v.lat), lng: v.lng == null ? NaN : Number(v.lng) }));
      agg = aggregate(visits, ss);
    }
  } catch (e) {
    $("err").textContent = "訪問・点数の読み込みに失敗した(地図とクイズだけ動く): " + (e && e.message ? e.message : e);
  }
  castleState = castleVisits(visits, await castlesReady);
  drawCastles();
  stations = await stationsReady;
  if (stations) stationAgg = stationVisits(visits, stations.rows);
  drawStations();
  offices = await officesReady;
  officeByCode = new Map(offices.map((r, i) => [r[0], i]));
  officeAgg = officeVisits(visits, offices);
  domeState = domeVisits(visits, await domesReady);
  drawDomes();
  bridgeCross = bridgeCrossings(visits);
  drawBridges();
  shops = (await shopsReady) || shops;
  aeonState = aeonVisits(visits, shops.aeon);
  for (const { key, km } of COUNT_SHOPS) countAgg[key] = shopCountVisits(visits, shops[key] || [], km);
  drawShops();
  if (privateReadReady) {
    try {
      wishes = await fetchWishes();
    } catch (e) {
      $("wishStatus").textContent = "行きたい場所の読み込みに失敗した: " + (e && e.message ? e.message : e);
    }
  }
  recomputeWishes();
  drawWishes();
  setFogHoles([...agg.keys()], "pref");
  paint();
  drawStamps();
  stats();
  drawRegions();
  await loadCities();
  drawOffices();
  openAllFog();
  paint();
  stats();
}

["colorBy", "fogOn", "dotsOn", "frontOn", "stationsOn", "officesOn", "domesOn", "bridgesOn", "shopsOn", "castlesOn", "wishesOn"].forEach((id) => $(id).addEventListener("change", paint));
$("zoomIn").addEventListener("change", () => { userView = null; $("btnFit").hidden = true; paint(); });
// 霧の細かさ(県/市区町村)はこの端末に覚える。既定は市区町村(行くと地図が変わる方)。
try { const u = localStorage.getItem(FOG_UNIT_KEY); if (u === "pref" || u === "city") $("fogUnit").value = u; } catch { /* 覚えられなくても動く */ }
$("fogUnit").addEventListener("change", () => {
  try { localStorage.setItem(FOG_UNIT_KEY, fogUnit()); } catch { /* 同上 */ }
  clearInterval(revealTimer);
  openAllFog();
  if (fogUnit() === "pref") selectedCity = null;
  paint();
});
$("btnReveal").addEventListener("click", reveal);
$("btnWalk").addEventListener("click", walk);
$("btnNext").addEventListener("click", nextQuiz);
$("quizKind").addEventListener("change", nextQuiz);
$("quizKind").insertAdjacentHTML("beforeend", QUIZ_KINDS.map(([k, label]) => `<option value="${k}">${label}</option>`).join("")
  + '<option value="review">まちがい直し</option>');
{ const m = loadMissed().length; $("missedCount").textContent = m ? `まちがえた県 ${m}` : ""; }
showBank();
fetchQuizPoints().then((n) => { quizPoints = n; showBank(); });

// キーボード: 1〜4(テンキーも)で答える、Enter で次へ。選択欄などで打っているときは何もしない。
document.addEventListener("keydown", (e) => {
  // 選択肢のボタンにフォーカスがあるとき(マウスで答えた直後)は、ここで受ける。ほかのボタンは自分の Enter に任せる。
  const onChoice = e.target.closest && e.target.closest("#choices");
  if (e.ctrlKey || e.metaKey || e.altKey || (!onChoice && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName))) return;
  const i = "1234".indexOf(e.key);
  const bs = $("choices").querySelectorAll("button");
  if (i >= 0 && bs[i] && !quiz.answered) { e.preventDefault(); answer(bs[i].dataset.n); }
  else if (e.key === "Enter" && quiz.answered) { e.preventDefault(); nextQuiz(); }
});

// 湖(いまは琵琶湖だけ、ab-126)。県・市区町村の上、霧の下に水色で重ねる。読めなくても地図は出す。
let lakeFeatures = [];
const lakesP = fetch("../m5/lakes.geojson").then((r) => r.json()).then((gj) => gj.features).catch(() => []);
fetch("../m5/prefectures.geojson").then((r) => r.json()).then(async (gj) => {
  lakeFeatures = await lakesP;
  features = gj.features;
  names = [...new Set(features.map((f) => f.properties.N03_001))];
  adj = adjacency(features);
  centerOf = centers(features);
  drawMap();
  paint();
  drawStamps();
  nextQuiz();
  loadData();
}).catch(() => { svg.innerHTML = '<text x="380" y="380" fill="#aaa" text-anchor="middle" font-size="16">地図の読み込みに失敗しました</text>'; });
