import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["lib/support-replies.ts"],
  platform: "node",
  format: "esm",
  bundle: true,
  write: false,
});
const { suggestedReplies, appendReply } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
test("incoming text prioritises the most specific reply and never becomes draft text", () => {
  for (const [message, expected] of [
    ["Hi, I have an issue with my withdrawal", "Withdrawal status"],
    ["My wallet was debited but it is not showing", "Trace a missing payment"],
    ["I haven't received the OTP", "Sign-in help"],
    ["My account was hacked and I was debited", "Protect the account"],
    ["How do I register a new member?", "Invite a member"],
    ["Good afternoon, how much do your plans cost?", "Plans and pricing"],
    ["How do I export our records?", "Reports and exports"],
    ["thank you, that worked", "Close the conversation"],
    ["Hello!", "Welcome"],
  ])
    assert.equal(
      suggestedReplies("whatsapp", message)[0].title,
      expected,
      message,
    );
  const sensitive = "my OTP is 112233 and my private ID is ZCX001";
  for (const r of suggestedReplies("member", sensitive))
    assert.doesNotMatch(r.body, /112233|ZCX001/);
});
test("member and cooperative conversations have distinct guidance and searchable replies", () => {
  assert.match(
    suggestedReplies("cooperative", "renewal")[0].body,
    /Subscription/,
  );
  assert.match(
    suggestedReplies("whatsapp", "renewal")[0].body,
    /how many members/,
  );
  assert.equal(suggestedReplies("member", "", "subscription").length, 0);
  assert.match(
    suggestedReplies("member", "loan")[0].body,
    /applying for a loan/,
  );
  assert.match(
    suggestedReplies("member", "savings")[0].body,
    /personal savings goal/,
  );
  assert.equal(
    suggestedReplies("cooperative", "", "refeRENce payment")[0].title,
    "Trace a missing payment",
  );
  assert.deepEqual(suggestedReplies("member", "", "xxxyyy"), []);
});
test("add a new paragraph without overwriting the draft or exceeding channel limits", () => {
  assert.equal(appendReply("", "Welcome", 4000), "Welcome");
  assert.equal(
    appendReply("Hello!", "Thank you.", 4000),
    "Hello!\n\nThank you.",
  );
  for (const limit of [4000, 4096]) {
    assert.equal(appendReply("A".repeat(limit - 4), "OK", limit).length, limit);
    assert.equal(appendReply("A".repeat(limit - 3), "OK", limit), null);
  }
});
