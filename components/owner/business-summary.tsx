import { socialProfile } from "@/lib/cooperative-profile";
import { ExternalLink } from "lucide-react";
export function BusinessSummary({
  organization: o,
}: {
  organization: {
    business_description?: string | null;
    social_links?: string | null;
  };
}) {
  const links = String(o.social_links || "")
    .split("\n")
    .map(socialProfile)
    .filter((u) => u !== null);
  return (
    <section className="min-w-0 space-y-3 rounded-xl border bg-white p-4 text-sm">
      <h3 className="font-semibold">Business description</h3>
      <p className="whitespace-pre-line break-words leading-6 text-slate-600">
        {o.business_description || "No description supplied at registration."}
      </p>
      {!!links.length && (
        <div className="space-y-2 border-t pt-3">
          <h4 className="font-medium">Social profiles</h4>
          {links.map((u) => (
            <a
              key={u.href}
              href={u.href}
              rel="noopener noreferrer"
              target="_blank"
              className="flex items-center gap-1.5 break-all text-indigo-700 hover:underline"
            >
              {u.hostname + u.pathname}
              <ExternalLink className="size-3.5 shrink-0" />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
