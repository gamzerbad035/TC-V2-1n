import { address, contact, phone, phoneHref } from "@/lib/platform-contact";

export function PlatformContact() {
  return (
    <address className="space-y-1 break-words not-italic text-muted-foreground">
      <p>
        <a className="hover:underline" href={`mailto:${contact}`}>
          {contact}
        </a>
        {" · "}
        <a className="whitespace-nowrap hover:underline" href={phoneHref}>
          {phone}
        </a>
      </p>
      <p>{address}</p>
    </address>
  );
}
