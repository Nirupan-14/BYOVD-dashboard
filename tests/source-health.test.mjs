import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const sourcePath = new URL("../lib/source-health.ts", import.meta.url);
const source = await readFile(sourcePath, "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const sourceHealth = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("source health presentation distinguishes every backend health state", async (t) => {
  const cases = [
    ["AVAILABLE_WITH_RECORDS", true, 3, "Available with records", "green", "Available · 3 records"],
    ["AVAILABLE_EMPTY", true, 0, "Available · 0 records", "gray", "Available · 0 records"],
    ["MISSING", false, 0, "Source file missing", "red", "Source file missing."],
    ["UNREADABLE", false, 0, "Unable to read source", "red", "Unable to read source."],
    ["INVALID_FORMAT", false, 0, "Invalid source format", "red", "Invalid source format."],
    ["STALE", true, 3, "Source data may be stale", "yellow", "Source data may be stale."],
    ["INCOMPLETE", false, 0, "Previous scan incomplete", "yellow", "Previous scan incomplete."],
  ];

  for (const [health_state, available, row_count, label, tone, message] of cases) {
    await t.test(health_state, () => {
      assert.deepEqual(
        sourceHealth.sourceHealthPresentation({ health_state, available, row_count }),
        { label, tone, message },
      );
    });
  }
});

test("valid empty duplicate-pair source displays its explanatory message", () => {
  assert.deepEqual(
    sourceHealth.sourceHealthPresentation({
      health_state: "AVAILABLE_EMPTY",
      status_message: "No duplicate driver-CVE pairs were recorded.",
      available: true,
      row_count: 0,
    }),
    {
      label: "Available · 0 records",
      tone: "gray",
      message: "No duplicate driver-CVE pairs were recorded.",
    },
  );
});
