import { ExternalLink, Download } from "lucide-react";
import { CAC_SEARCH, cacType } from "@/lib/cac-registration";

export function CacReview({
  organization: org,
}: {
  organization: {
    id: string;
    name: string;
    registration_type?: string;
    registration_number?: string;
    date_of_registration?: string;
  };
}) {
  const type = cacType(org.registration_type);
  if (!type && org.registration_type !== "cac") return null;
  return (
    <section className="mb-4 space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{type?.label ?? "CAC registration"}</h3>
        <a
          className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
          href={CAC_SEARCH}
          target="_blank"
          rel="noopener noreferrer"
        >
          Search CAC <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
      <p className="break-words font-medium">
        {[org.name, org.registration_number, org.date_of_registration]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {type ? (
        <>
          <p className="text-muted-foreground">
            Check the registered name, number and date against the documents and
            CAC register. Record any discrepancies in your review. Only the
            number format was checked at signup.
          </p>
          <ul className="space-y-2">
            {type.documents.map(({ kind, label }) => (
              <li key={kind}>
                <a
                  className="inline-flex items-center gap-2 font-medium text-primary hover:underline"
                  href={`/api/super_admin/organizations/${org.id}/documents/${kind}`}
                  download
                >
                  <Download className="size-4 shrink-0" aria-hidden />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground">
          Registered before CAC document uploads were introduced.
        </p>
      )}
    </section>
  );
}
