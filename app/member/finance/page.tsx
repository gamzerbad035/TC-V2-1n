import { redirect } from "next/navigation";

/** Compatibility for old bookmarks; each service now has one maintained page. */
export default async function MemberFinancePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  if (tab === "loans") redirect("/member/loans");
  if (tab === "programs" || tab === "programmes") redirect("/member/savings?tab=programmes");
  if (tab === "transactions" || tab === "wallet") redirect("/member/wallet");
  redirect("/member/savings");
}
