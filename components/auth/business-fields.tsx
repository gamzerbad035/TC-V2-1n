import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
export function BusinessFields({
  description,
  links,
  onDescription,
  onLinks,
  required = true,
}: {
  description: string;
  links: string;
  onDescription: (s: string) => void;
  onLinks: (s: string) => void;
  required?: boolean;
}) {
  return (
    <div className="col-span-full min-w-0 space-y-5">
      <div className="grid gap-2">
        <Label htmlFor="businessDescription">
          Business description{!required && " (optional)"}
        </Label>
        <p id="descriptionHint" className="text-xs leading-5 text-slate-600">
          Tell us who you serve and what your cooperative does for its members.
        </p>
        <Textarea
          id="businessDescription"
          required={required}
          rows={4}
          maxLength={1000}
          aria-describedby="descriptionHint"
          className="min-h-28 resize-y bg-white leading-6"
          placeholder="We help teachers save monthly and access loans for school fees and housing."
          value={description}
          onChange={(e) => onDescription(e.target.value)}
        />
        <span className="text-right text-xs tabular-nums text-muted-foreground">
          {description.length} / 1,000
        </span>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="socialLinks">Social profiles (optional)</Label>
        <p id="socialHint" className="text-xs leading-5 text-slate-600">
          Add up to five public links, one per line. Include https:// for each
          Facebook, Instagram, LinkedIn, X or other social profile.
        </p>
        <Textarea
          id="socialLinks"
          rows={2}
          maxLength={2600}
          aria-describedby="socialHint"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://www.instagram.com/yourcoop"
          className="min-h-20 resize-y bg-white"
          value={links}
          onChange={(e) => onLinks(e.target.value)}
        />
      </div>
    </div>
  );
}
