import { redirect } from "next/navigation";

// Existing cooperative bookmarks should always enter the loan register.
export default function LegacyLoanTypes() {
  redirect("/loans");
}
