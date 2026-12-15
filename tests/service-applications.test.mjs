import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;
async function bundle(entry, mocks = {}) {
  const r = await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    tsconfig: root + "tsconfig.json",
    plugins: [
      {
        name: "mocks",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            a.path in mocks ? { path: a.path, namespace: "mock" } : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
            resolveDir: root,
          }));
        },
      },
    ],
  });
  return import(
    "data:text/javascript;base64," +
      Buffer.from(r.outputFiles[0].text).toString("base64")
  );
}
const org = crypto.randomUUID(),
  member = crypto.randomUUID(),
  serviceId = crypto.randomUUID();
const profile = {
  id: member,
  organization_id: org,
  member_id: "MEMTEST",
  full_name: "Member Example",
  status: "active",
  phone: "08012345678",
  address: "Saved address",
  occupation: null,
  date_of_birth: null,
};
const offer = {
  id: serviceId,
  organization_id: org,
  service_name: "Equipment support",
  status: "active",
  requires_approval: true,
  application_questions: ["Which equipment do you need?"],
  min_amount: 100,
  max_amount: 1000,
};
const body = () => ({
  serviceId,
  requestId: crypto.randomUUID(),
  purpose: "Equipment for my business",
  preferredDate: "2099-12-01",
  confirmed: true,
  questions: offer.application_questions,
  answers: ["Sewing machine"],
  requestedAmount: 500,
});
function database(tables) {
  const calls = [];
  return {
    calls,
    from(table) {
      const filters = [];
      let operation = "read",
        values;
      const q = {
        select() {
          return q;
        },
        eq(k, v) {
          filters.push([k, v]);
          return q;
        },
        order() {
          return q;
        },
        insert(v) {
          operation = "insert";
          values = v;
          return q;
        },
        update(v) {
          operation = "update";
          values = v;
          return q;
        },
        maybeSingle() {
          return Promise.resolve(run(true));
        },
        single() {
          return Promise.resolve(run(true));
        },
        then(resolve, reject) {
          return Promise.resolve(run(false)).then(resolve, reject);
        },
      };
      function run(one) {
        calls.push({ table, operation, filters, values });
        let rows = tables[table] || [];
        const matched = rows.filter((r) =>
          filters.every(([k, v]) => r[k] === v),
        );
        if (operation === "insert") {
          const row = { id: crypto.randomUUID(), ...values };
          rows.push(row);
          tables[table] = rows;
          return { data: one ? row : [row], error: null };
        }
        if (operation === "update")
          matched.forEach((r) => Object.assign(r, values));
        return { data: one ? matched[0] || null : matched, error: null };
      }
      return q;
    },
  };
}
const mocks = {
  "next/server": `export const NextResponse={json:(data,init)=>Response.json(data,init)};`,
  "@/lib/supabase/server": `export function createAdminClient(){return globalThis.__serviceDB}`,
  "@/lib/member-auth": `export async function getMemberSession(){return globalThis.__serviceSession}`,
  "@/lib/staff-owner": `export async function staffOwner(){return globalThis.__serviceOwner}`,
};
function request(data) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}
test("service forms accept saved profile without optional occupation, validate real Lagos dates and bind answers to current questions", async () => {
  const m = await bundle(`export * from './lib/service-application'`);
  assert.deepEqual(m.serviceProfileGaps(profile), []);
  assert.deepEqual(m.serviceProfileGaps({ ...profile, phone: "  " }), [
    "phone",
  ]);
  assert.equal(m.serviceDay(new Date("2026-10-24T23:30:00Z")), "2026-10-25");
  const input = body();
  const details = m.serviceApplicationDetails(input, offer, profile);
  assert.equal(details.application_details.contact.address, profile.address);
  assert.deepEqual(details.application_details.answers, [
    { question: offer.application_questions[0], answer: "Sewing machine" },
  ]);
  for (const patch of [
    { confirmed: false },
    { purpose: "" },
    { preferredDate: "2027-02-30" },
    { preferredDate: "2020-01-01" },
    { answers: [""] },
    { questions: ["Forged question"] },
    { answers: [] },
    { additionalNotes: 123 },
  ])
    assert.throws(() =>
      m.serviceApplicationDetails({ ...input, ...patch }, offer, profile),
    );
  assert.throws(() => m.serviceQuestions(["One", " one "]));
  assert.throws(() => m.serviceQuestions(Array(11).fill("question")));
});
test("member submission preserves saved contact, tenant identity, answers, pending status and safe replay", async () => {
  globalThis.__serviceSession = { memberId: member, organizationId: org };
  const db = database({
    members: [{ ...profile }],
    cooperative_services: [{ ...offer }],
    service_applications: [],
  });
  globalThis.__serviceDB = db;
  const { POST } = await bundle(
    `export {POST} from './app/api/member/services/apply/route'`,
    mocks,
  );
  const input = {
    ...body(),
    organizationId: crypto.randomUUID(),
    memberId: crypto.randomUUID(),
    application_details: { contact: { address: "forged" } },
  };
  let response = await POST(request(input));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.application.organization_id, org);
  assert.equal(result.application.member_id, member);
  assert.equal(result.application.status, "pending");
  assert.equal(
    result.application.application_details.contact.address,
    "Saved address",
  );
  response = await POST(request(input));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).application.id, result.application.id);
  assert.equal(
    db.calls.filter(
      (c) => c.table === "service_applications" && c.operation === "insert",
    ).length,
    1,
  );
  assert.ok(
    db.calls
      .filter(
        (c) =>
          c.operation === "read" &&
          ["members", "cooperative_services", "service_applications"].includes(
            c.table,
          ),
      )
      .every((c) =>
        c.filters.some(([k, v]) => k === "organization_id" && v === org),
      ),
  );
  assert.equal((await POST(request(body()))).status, 400); // separate pending request
  globalThis.__serviceSession = null;
  assert.equal((await POST(request(body()))).status, 401);
});
test("missing profile gaps are exact; cross-cooperative and incomplete service forms never create applications", async () => {
  const { POST } = await bundle(
    `export {POST} from './app/api/member/services/apply/route'`,
    mocks,
  );
  globalThis.__serviceSession = { memberId: member, organizationId: org };
  let db = database({
    members: [{ ...profile, address: null }],
    cooperative_services: [offer],
  });
  globalThis.__serviceDB = db;
  let response = await POST(request(body()));
  assert.equal(response.status, 400);
  assert.deepEqual((await response.json()).missingFields, ["address"]);
  db = database({
    members: [profile],
    cooperative_services: [{ ...offer, organization_id: crypto.randomUUID() }],
  });
  globalThis.__serviceDB = db;
  assert.equal((await POST(request(body()))).status, 404);
  for (const patch of [
    { confirmed: false },
    { answers: [""] },
    { questions: [] },
    { requestedAmount: -1 },
    { requestedAmount: 1001 },
    { purpose: "" },
  ]) {
    globalThis.__serviceDB = database({
      members: [profile],
      cooperative_services: [offer],
    });
    assert.equal((await POST(request({ ...body(), ...patch }))).status, 400);
    assert.equal(
      globalThis.__serviceDB.calls.filter(
        (c) => c.table === "service_applications" && c.operation === "insert",
      ).length,
      0,
    );
  }
});
test("cooperative service editor authenticates owner, scopes updates and whitelists actual schema fields", async () => {
  const routes = await bundle(
    `export {POST,PUT,GET} from './app/api/cooperative/services/route'`,
    mocks,
  );
  globalThis.__serviceOwner = null;
  assert.equal(
    (await routes.POST(request({ service_name: "Offer" }))).status,
    403,
  );
  globalThis.__serviceOwner = {
    organizationId: org,
    userId: crypto.randomUUID(),
  };
  globalThis.__serviceDB = database({ cooperative_services: [offer] });
  assert.equal(
    (
      await routes.POST(
        request({ service_name: "Offer", organizationId: crypto.randomUUID() }),
      )
    ).status,
    403,
  );
  const response = await routes.PUT(
    request({
      serviceId,
      organizationId: org,
      service_name: "Updated service",
      application_questions: ["Delivery location?"],
      id: crypto.randomUUID(),
      approved_by: "forged",
      status: "active",
    }),
  );
  assert.equal(response.status, 200);
  const call = globalThis.__serviceDB.calls.find(
    (c) => c.operation === "update",
  );
  assert.equal(call.values.id, undefined);
  assert.equal(call.values.organization_id, undefined);
  assert.equal(call.values.approved_by, undefined);
  assert.ok(
    call.filters.some(([k, v]) => k === "organization_id" && v === org),
  );
  const { cooperativeServiceInput } = await bundle(
    `export * from './lib/cooperative-service-input'`,
  );
  assert.deepEqual(
    cooperativeServiceInput({
      service_name: "Other service",
      service_type: "other",
      requirements: ["Proof of membership"],
    }),
    {
      service_name: "Other service",
      category: "other",
      required_documents: ["Proof of membership"],
    },
  );
  assert.throws(() => cooperativeServiceInput({ price: "invalid" }));
  assert.throws(() => cooperativeServiceInput({ application_questions: [{}] }));
});
test("migration preserves historical applications, defaults question arrays and prevents duplicate submission keys", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create table cooperative_services(id uuid primary key); create table service_applications(id uuid primary key,organization_id uuid,member_id uuid); insert into cooperative_services values ('${serviceId}'); insert into service_applications values ('${crypto.randomUUID()}','${org}','${member}');`,
    );
    await db.exec(
      readFileSync(
        root +
          "supabase/migrations/20261024121348_service_application_requirements.sql",
        "utf8",
      ),
    );
    assert.deepEqual(
      (await db.query("select application_questions from cooperative_services"))
        .rows[0].application_questions,
      [],
    );
    assert.equal(
      (await db.query("select application_details from service_applications"))
        .rows[0].application_details,
      null,
    );
    const key = crypto.randomUUID();
    await db.query(
      "insert into service_applications(id,organization_id,member_id,request_id,application_details) values($1,$2,$3,$4,$5)",
      [crypto.randomUUID(), org, member, key, { answers: [] }],
    );
    await assert.rejects(() =>
      db.query(
        "insert into service_applications(id,organization_id,member_id,request_id) values($1,$2,$3,$4)",
        [crypto.randomUUID(), org, member, key],
      ),
    );
    await assert.rejects(() =>
      db.query(
        "update cooperative_services set application_questions='{}'::jsonb",
      ),
    );
  } finally {
    await db.close();
  }
});
test("cooperative review records member-visible reasons and only changes its own pending applications; archives preserve history", async () => {
  const reviewMocks = {
    ...mocks,
    "@/lib/activity-sms":
      "export async function sendActivitySMS(event){globalThis.__serviceDB.alert=event}",
    "@/lib/console/server": `export async function recordAdminEvent(){return true}`,
  };
  const { POST } = await bundle(
    `export {POST} from './app/api/cooperative/review-application/route'`,
    reviewMocks,
  );
  const appId = crypto.randomUUID();
  const row = {
    id: appId,
    organization_id: org,
    member_id: member,
    status: "pending",
    application_details: {
      answers: [{ question: "Existing question", answer: "Original answer" }],
    },
  };
  globalThis.__serviceDB = database({
    service_applications: [row],
    cooperative_services: [{ ...offer }],
  });
  globalThis.__serviceOwner = null;
  assert.equal(
    (
      await POST(
        request({
          applicationId: appId,
          status: "rejected",
          adminNotes: "Missing supporting details",
        }),
      )
    ).status,
    401,
  );
  globalThis.__serviceOwner = {
    organizationId: org,
    userId: crypto.randomUUID(),
  };
  assert.equal(
    (
      await POST(
        request({ applicationId: appId, status: "rejected", adminNotes: "" }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await POST(
        request({
          applicationId: appId,
          organizationId: crypto.randomUUID(),
          status: "approved",
        }),
      )
    ).status,
    400,
  );
  const response = await POST(
    request({
      applicationId: appId,
      status: "rejected",
      adminNotes: "Please clarify the equipment specification.",
    }),
  );
  assert.equal(response.status, 200);
  const saved = (await response.json()).application;
  assert.equal(
    saved.rejection_reason,
    "Please clarify the equipment specification.",
  );
  assert.equal(saved.application_details.answers[0].answer, "Original answer");
  assert.equal(
    (await POST(request({ applicationId: appId, status: "approved" }))).status,
    409,
  );
  assert.equal(
    globalThis.__serviceDB.calls.some((c) => c.table === "notifications"),
    false,
  );
  assert.deepEqual(globalThis.__serviceDB.alert, {
    event: "service.rejected",
    org,
    member,
    reference: appId,
  });
  const { DELETE } = await bundle(
    `export {DELETE} from './app/api/cooperative/services/[id]/route'`,
    reviewMocks,
  );
  assert.equal(
    (await DELETE(request({}), { params: Promise.resolve({ id: serviceId }) }))
      .status,
    200,
  );
  const update = globalThis.__serviceDB.calls.find(
    (c) => c.table === "cooperative_services" && c.operation === "update",
  );
  assert.equal(update.values.status, "inactive");
  assert.ok(
    update.filters.some(([k, v]) => k === "organization_id" && v === org),
  );
  assert.equal(row.status, "rejected");
});
