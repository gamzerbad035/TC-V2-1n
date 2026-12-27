export type DirectoryMember = {
  id: string;
  member_id: string | null;
  full_name: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
  status: string | null;
};

export function memberName(m: DirectoryMember) {
  return (
    m.full_name?.trim() ||
    [m.first_name, m.last_name].filter(Boolean).join(" ").trim() ||
    m.member_id ||
    "Unnamed member"
  );
}
export function initials(m: DirectoryMember) {
  const parts = memberName(m).split(/\s+/);
  return (
    parts[0][0] + (parts.length > 1 ? parts.at(-1)![0] : "")
  ).toUpperCase();
}
export function membership(m: DirectoryMember) {
  const value = m.status?.trim().toLowerCase();
  return value === "approved" ? "active" : value || "unknown";
}
export function memberDate(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Unavailable";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
}
export function directoryCounts(members: DirectoryMember[]) {
  const counts = new Map<string, number>([
    ["active", 0],
    ["pending", 0],
    ["suspended", 0],
    ["inactive", 0],
  ]);
  for (const m of members) {
    const s = membership(m);
    counts.set(s, (counts.get(s) || 0) + 1);
  }
  return counts;
}
function phoneDigits(value: string) {
  return value.replace(/\D/g, "").replace(/^(?:234|0)(?=\d{4})/, "");
}
export function directoryResults(
  members: DirectoryMember[],
  query: string,
  status: string,
  order: string,
) {
  const q = query.toLowerCase().trim().replace(/\s+/g, " ");
  const phone = /^\+?[\d ()-]+$/.test(q) ? phoneDigits(q) : "";
  return members
    .filter((m) => {
      if (status !== "all" && membership(m) !== status) return false;
      return (
        !q ||
        [memberName(m), m.email, m.member_id, m.phone].some((v) =>
          v?.toLowerCase().replace(/\s+/g, " ").includes(q),
        ) ||
        (phone && phoneDigits(m.phone || "").includes(phone))
      );
    })
    .sort((a, b) => {
      if (order === "name")
        return memberName(a).localeCompare(memberName(b), "en", {
          sensitivity: "base",
        });
      const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
      return (order === "oldest" ? -diff : diff) || a.id.localeCompare(b.id);
    });
}
