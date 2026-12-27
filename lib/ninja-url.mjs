export function ninjaLink(value) {
  if (typeof value !== "string") throw Error("Invalid verification link");
  const u = new URL(value);
  if (
    u.origin !== "https://www.ninja.ng" ||
    u.username ||
    u.password ||
    !/^\/kyc\/?$/.test(u.pathname) ||
    !u.searchParams.get("t") ||
    u.hash ||
    [...u.searchParams.keys()].length !== 1
  )
    throw Error("Invalid verification link");
  return u.href;
}
