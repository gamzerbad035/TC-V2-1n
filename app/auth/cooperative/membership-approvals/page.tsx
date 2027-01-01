import { MembershipDesk } from "@/components/cooperative/membership-desk";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; view?: string }>;
}) {
  const query = await searchParams;
  return (
    <MembershipDesk
      area="membership-approvals"
      page={Math.min(100000, Math.max(1, parseInt(query.page || "1", 10) || 1))}
      issued={query.view === "issued"}
    />
  );
}
