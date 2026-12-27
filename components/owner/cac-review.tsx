import { ExternalLink, Download } from "lucide-react";
import { CAC_SEARCH, societyType, cacType } from "@/lib/cac-registration";

export function CacReview({
  organization: org,
}: {
  organization: {
    id: string;
    evidence?: {
      phoneVerified?: boolean;
      position: string;
      cvn: string;
    } | null;
    primary_contact_person?: string;
    issuing_authority?: string;

    name: string;
    registration_type?: string;
    registration_number?: string;
    date_of_registration?: string;
  };
}) {
  const society = societyType(org.registration_type);
  const type = society ?? cacType(org.registration_type);
  if (!type && org.registration_type !== "cac") return null;
  return (
    <section className="mb-4 space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{type?.label ?? "CAC registration"}</h3>
        <a
          className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
          href={society ? "https://www.ncsr.gov.ng/" : CAC_SEARCH}
          target="_blank"
          rel="noopener noreferrer"
        >
          {society ? "Open NCSR" : "Search CAC"}{" "}
          <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
      <p className="break-words font-medium">
        {[org.name, org.registration_number, org.date_of_registration]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {type ? (
        <>
          {society ? (
            <div className="space-y-2 text-slate-700">
              <p>{org.issuing_authority}</p>
              {org.evidence ? (
                <>
                  <p>
                    Administrator · {org.primary_contact_person} ·{" "}
                    {org.evidence.position}
                  </p>
                  <p>CVN · {org.evidence.cvn || "Not provided"}</p>
                  <p>
                    {org.evidence.phoneVerified
                      ? "Email and mobile confirmed"
                      : "Email confirmed"}{" "}
                    at signup · Check authority independently
                  </p>
                </>
              ) : (
                <p>
                  Open Background checks to review the administrator details and
                  CVN.
                </p>
              )}
              <p>
                Verify NCSR certificates with the national registry. For other
                records, confirm with the issuing office. Call an independently
                sourced cooperative contact to verify the administrator’s
                appointment and phone number.
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">
              Check the original registration details against the CAC register.
            </p>
          )}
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
