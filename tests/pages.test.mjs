import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = process.env.DASHBOARD_BASE_URL;

test("dashboard renders core and integration routes", { skip: !baseUrl && "Set DASHBOARD_BASE_URL to run live route checks." }, async (t) => {
  for (const [path, title] of [
    ["/", "Security Operations Overview"],
    ["/driver-evidence", "Driver Evidence"],
    ["/risk-assessment", "Risk Assessment"],
    ["/integrations", "Integrations"],
  ]) {
    await t.test(`${path} renders its heading and shared navigation`, async () => {
      const response = await fetch(new URL(path, baseUrl));
      assert.equal(response.status, 200, `${path} should return HTTP 200`);
      const html = await response.text();
      assert.match(html, new RegExp(title));
      assert.match(html, /Driver Inventory/);
      assert.ok(html.includes("NVD / CVE Analysis"));
    });
  }
});
