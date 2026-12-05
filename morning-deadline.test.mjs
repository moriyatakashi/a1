import assert from "node:assert/strict";
import test from "node:test";
import { closestDeadline } from "./src/common/morning-deadline.mjs";

const now = new Date("2026-12-31T15:00:00Z");
test("uses Tokyo midnight, ignores closed, past and invalid tickets", () => {
  const tickets = [
    { seq: 1, title: "済【1/1】", state: "済" },
    { seq: 2, title: "昨日【12/31】" },
    { seq: 3, title: "無効【2/30】" },
    { seq: 4, title: "来週【1/7】" },
    { seq: 5, title: "今日【〜１月１日】" },
  ];
  assert.deepEqual(closestDeadline(tickets, now), { seq: 5, title: tickets[4].title, days: 0 });
});
test("matches explicit years and breaks equal dates by ticket number", () => {
  const tickets = [{ seq: 10, title: "票【2027-01-02】" }, { seq: 9, title: "票【締切: 1/2まで】" }];
  assert.equal(closestDeadline(tickets, now).seq, 9);
  assert.equal(closestDeadline(tickets, now).days, 1);
  assert.equal(closestDeadline([{ seq: 1, title: "本文だけ" }], now), null);
});

test("accepts a full-width tilde after normalization", () => {
  const ticket = { seq: 7, title: "票【～１月３日】" };
  assert.deepEqual(closestDeadline([ticket], now), { ...ticket, days: 2 });
});
