// Exact hosted origins only. Prembly's sandbox session API currently returns
// a hosted workflow on Cloud Run. Never allow arbitrary *.run.app links.
export function premblyLink(value: unknown) {
  if (typeof value !== "string") throw Error("Missing Prembly link");
  const url = new URL(value);
  if (
    url.origin !==
      "https://prembly-compliance-workflow-sdk-git-25185905210.us-west1.run.app" ||
    url.protocol !== "https:" ||
    url.username ||
    url.password
  )
    throw Error("Unexpected verification host");
  return url.href;
}
