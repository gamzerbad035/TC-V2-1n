/** Render only the application snapshot, never the member's private account fields. */
export function ServiceApplicationDetails({ details }: { details: any }) {
  if (!details) return null;
  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm">
      {details.preferred_date && (
        <p>
          <span className="font-medium">Preferred service date:</span>{" "}
          {details.preferred_date}
        </p>
      )}
      {details.contact && (
        <div>
          <p className="font-medium">Contact details at submission</p>
          <p>{details.contact.phone}</p>
          <p>{details.contact.address}</p>
        </div>
      )}
      {Array.isArray(details.answers) &&
        details.answers.map((entry: any, index: number) => (
          <div key={index}>
            <p className="font-medium">{entry.question}</p>
            <p className="whitespace-pre-wrap break-words">{entry.answer}</p>
          </div>
        ))}
      {details.confirmed_at && (
        <p className="text-xs text-muted-foreground">
          Details and service requirements confirmed at submission.
        </p>
      )}
    </div>
  );
}
