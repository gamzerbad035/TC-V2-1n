import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const root = new URL("../", import.meta.url).pathname;
const result = await build({
  stdin: {
    contents:
      'export * from "./lib/savings-release";export * from "./lib/loan-steps";export * from "./lib/cooperative-work-queue";export * from "./lib/portal-domains";',
    resolveDir: root,
  },
  platform: "node",
  bundle: true,
  write: false,
  format: "esm",
});
const {
  withdrawalView,
  withdrawalLabel,
  goalFunds,
  loanFilter,
  loanNextStep,
  savingsQueue,
  loanQueue,
  portalHref,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
const plan = {
  id: "g",
  status: "active",
  current_amount: 100.11,
  lock_until_target: false,
  target_amount: 200,
};
const held = (status, amount, savings_plan_id = "g") => ({
  status,
  amount,
  savings_plan_id,
});
test("pending and approved personal requests reserve funds once, down to the kobo", () => {
  const requests = [
    held("pending", 0.1),
    held("approved", "33.23"),
    held("rejected", 20),
    held("completed", 20),
    held("pending", 40, "other"),
  ];
  assert.deepEqual(goalFunds(plan, requests), {
    available: 66.78,
    unreserved: 66.78,
    reserved: 33.33,
    locked: false,
  });
  assert.equal(goalFunds(plan, null), null);
  assert.equal(goalFunds(plan, [held("approved", "invalid")]), null);
  assert.equal(goalFunds(plan, [held("pending", 250)]).available, 0);
});
test("combined date and target locks allow a review request without offering direct release", () => {
  const locked = {
    ...plan,
    lock_until_target: true,
    target_date: "2026-12-15",
  };
  assert.equal(goalFunds(locked, [], "2026-12-15").available, 0);
  assert.equal(goalFunds(locked, [], "2026-12-15").unreserved, 100.11);
  const reached = { ...locked, current_amount: 200 };
  assert.equal(goalFunds(reached, [], "2026-12-14").available, 0);
  assert.equal(goalFunds(reached, [], "2026-12-15").available, 200);
  assert.equal(
    goalFunds({ ...reached, status: "cancelled" }, [], "2026-12-16").available,
    0,
  );
});
test("only approved wallet requests can appear in the release queue", () => {
  for (const status of ["pending", "approved"]) {
    for (const release_destination of [null, "bank", undefined])
      assert.equal(
        withdrawalView({ status, release_destination }),
        "reconcile",
      );
  }
  const r = { status: "approved", release_destination: "wallet" };
  assert.equal(withdrawalView(r), "release");
  assert.match(withdrawalLabel(r), /awaiting wallet/);
  assert.equal(withdrawalView({ ...r, status: "pending" }), "review");
  assert.equal(withdrawalView({ ...r, status: "completed" }), "history");
  assert.equal(
    withdrawalLabel({ ...r, status: "completed" }),
    "Released to wallet",
  );
  assert.doesNotMatch(
    withdrawalLabel({ status: "completed", release_destination: "bank" }),
    /wallet/,
  );
});
test("cooperative queue scopes every count, separates ledgers and shows a failed read as unavailable", async () => {
  const calls = [];
  const db = {
    from(table) {
      const row = { table };
      calls.push(row);
      const q = {
        select(k, v) {
          assert.equal(k, "id");
          assert.deepEqual(v, { head: true, count: "exact" });
          return q;
        },
        eq(k, v) {
          row[k] = v;
          return q;
        },
        in(k, v) {
          row[k] = v;
          return q;
        },
        or(v) {
          row.or = v;
          return q;
        },
        then(resolve) {
          resolve(
            row.status === "approved" ? { error: "offline" } : { count: 3 },
          );
        },
      };
      return q;
    },
  };
  assert.deepEqual(await savingsQueue(db, "own", "test"), {
    personal: 3,
    releases: null,
    programme: 3,
    legacy: 3,
  });
  assert.ok(
    calls.every(
      (x) => x.organization_id === "own" && x.financial_mode === "test",
    ),
  );
  assert.equal(calls[0].release_destination, "wallet");
  assert.equal(calls[2].request_type, "withdrawal");
  assert.match(calls[3].or, /is.null/);
  assert.deepEqual(calls[3].status, ["pending", "approved"]);
  assert.deepEqual(await savingsQueue(db, "own", null), {
    personal: null,
    releases: null,
    programme: null,
    legacy: null,
  });
  assert.equal(calls.length, 4);
  assert.deepEqual(await loanQueue(db, "own"), {
    applications: 3,
    offers: null,
  });
  assert.ok(
    calls
      .slice(4)
      .every((x) => x.organization_id === "own" && x.table === "loans"),
  );
});
test("loan links only select supported views and distinguish member acceptance from funding", () => {
  assert.equal(loanFilter("applications"), "Applications");
  assert.equal(loanFilter("funding"), "Offers & funding");
  assert.equal(loanFilter("approve"), "All");
  assert.match(loanNextStep("Offer", false), /Accept or decline/);
  assert.match(loanNextStep("Authorisation", true), /does not transfer funds/);
  assert.match(
    loanNextStep("Ready to fund", false),
    /once the cooperative releases/,
  );
  assert.match(loanNextStep("Needs review", true), /Verify/);
});
test("tenant dashboard links preserve each destination and its query", () => {
  const origin = "https://kabytetech.coovantaos.com.ng";
  for (const path of [
    "/loans?stage=applications",
    "/loans?stage=funding",
    "/withdrawal-requests?view=release",
    "/withdrawal-requests?view=reconcile",
    "/member-savings",
    "/savings-programs",
    "/savings-requests",
    "/enrollments",
  ]) {
    assert.equal(portalHref("/auth/cooperative" + path, origin), path);
  }
  assert.equal(
    portalHref("/member/savings?tab=explore", origin),
    "/member/savings?tab=explore",
  );
});
