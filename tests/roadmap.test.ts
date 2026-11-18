import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTimeframe } from "../src/lib/roadmap";

test("a reviewer decision wins over votes", () => {
  assert.deepEqual(resolveTimeframe({ decidedTimeframe: "long", votes: { near: 9, mid: 0, long: 0 } }), { timeframe: "long", basis: "decided" });
});

test("plurality of votes, ties to the nearer term", () => {
  assert.deepEqual(resolveTimeframe({ decidedTimeframe: null, votes: { near: 1, mid: 4, long: 2 } }), { timeframe: "mid", basis: "votes" });
  assert.deepEqual(resolveTimeframe({ decidedTimeframe: null, votes: { near: 2, mid: 2, long: 2 } }), { timeframe: "near", basis: "votes" });
  assert.deepEqual(resolveTimeframe({ decidedTimeframe: null, votes: { near: 0, mid: 3, long: 3 } }), { timeframe: "mid", basis: "votes" });
});

test("no votes falls back to mid-term and says so", () => {
  assert.deepEqual(resolveTimeframe({ decidedTimeframe: null, votes: { near: 0, mid: 0, long: 0 } }), { timeframe: "mid", basis: "default" });
});

test("an unknown decided value is ignored", () => {
  assert.equal(resolveTimeframe({ decidedTimeframe: "someday", votes: { near: 1, mid: 0, long: 0 } }).basis, "votes");
});
