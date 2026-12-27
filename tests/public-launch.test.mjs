import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  entryPoints: ["lib/public-launch.ts"],
  write: false,
  bundle: true,
  platform: "node",
  format: "esm",
});
const { beforePublicLaunch, launchAt, clockParts } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
test("production countdown lifts at 11 pm in Lagos and never appears in preview", () => {
  const end = Date.UTC(2027, 0, 10, 22);
  assert.equal(launchAt, end);
  assert.equal(beforePublicLaunch("production", end - 1), true);
  assert.equal(beforePublicLaunch("production", end), false);
  assert.equal(beforePublicLaunch("production", end + 1), false);
  for (const env of ["development", "preview", undefined])
    assert.equal(beforePublicLaunch(env, end - 86400000), false);
});
test("a shared deadline rolls down to zero without wrapping or going negative", () => {
  assert.deepEqual(clockParts(14 * 86400000), ["14", "00", "00", "00"]);
  assert.deepEqual(clockParts(14 * 86400000 - 1000), ["13", "23", "59", "59"]);
  assert.deepEqual(clockParts(200), ["00", "00", "00", "01"]);
  assert.deepEqual(clockParts(-1), ["00", "00", "00", "00"]);
});
