/*
 * A suite's checks (Q1): each is a node:test test, named by its label, that
 * passes when the check held, and otherwise fails with its detail (what was
 * found instead) and where in the suite it is. Whether it held is worked out
 * when check() is called, so a suite reads top to bottom, each step's checks
 * right after it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

export function check(label, ok, detail = "") {
  const where = new Error().stack?.split("\n")[2]?.trim() ?? "";

  test(label, () => assert.ok(ok, `${detail === "" ? "It didn't hold" : String(detail)}\n    ${where}`));
}
