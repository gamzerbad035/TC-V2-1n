export function generateMemberPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return (
    "Tc7!" +
    Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("")
  );
}
