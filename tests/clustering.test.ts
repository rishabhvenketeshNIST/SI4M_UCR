import { test } from "node:test";
import assert from "node:assert/strict";
import { clusterStatements, CLUSTER_THRESHOLD } from "../src/lib/gapIntelligence";
import { emptyAnswers } from "../src/lib/formDefinition";

type Doc = Parameters<typeof clusterStatements>[0][number];

function doc(id: string, emb: number[] | null): Doc {
  return { id, title: id, a: emptyAnswers(), emb, critical: "dataFormats", categories: ["dataFormats"] };
}

// Unit vectors in a 3-space: x and x' are near each other, y is orthogonal.
const X = [1, 0, 0];
const X2 = [0.96, 0.28, 0]; // cos ≈ 0.96 to X
const Y = [0, 1, 0];
const XY = [0.7071, 0.7071, 0]; // cos ≈ 0.707 to both X and Y

test("near-identical statements fall in one cluster, orthogonal ones in another", () => {
  const clusters = clusterStatements([doc("b", X2), doc("a", X), doc("c", Y)]);
  assert.equal(clusters.length, 2);
  assert.deepEqual(clusters[0].members.map((m) => m.id).sort(), ["a", "b"]);
  assert.deepEqual(clusters[1].members.map((m) => m.id), ["c"]);
});

test("clustering is independent of input order", () => {
  const docs = [doc("a", X), doc("b", X2), doc("c", Y), doc("d", XY)];
  const forward = clusterStatements(docs).map((c) => c.members.map((m) => m.id).sort().join(","));
  const reversed = clusterStatements([...docs].reverse()).map((c) => c.members.map((m) => m.id).sort().join(","));
  assert.deepEqual(forward, reversed);
});

test("threshold is respected", () => {
  // XY is 0.707 from X: joins at the default threshold (0.5), not at 0.9.
  assert.equal(clusterStatements([doc("a", X), doc("d", XY)], CLUSTER_THRESHOLD).length, 1);
  assert.equal(clusterStatements([doc("a", X), doc("d", XY)], 0.9).length, 2);
});

test("documents without an embedding become singleton clusters", () => {
  const clusters = clusterStatements([doc("a", X), doc("z", null), doc("b", X2)]);
  assert.equal(clusters.length, 2);
  assert.ok(clusters.some((c) => c.members.length === 1 && c.members[0].id === "z"));
});

test("medoid is the most central member of a cluster of three or more", () => {
  // XY-ish vector sits between X and X2-rotated; with three members the medoid
  // must be the one with the highest mean similarity to the others.
  const A = [1, 0, 0];
  const B = [0.9, 0.436, 0];
  const C = [0.9, -0.436, 0];
  const clusters = clusterStatements([doc("a", A), doc("b", B), doc("c", C)]);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].medoid.id, "a");
});
