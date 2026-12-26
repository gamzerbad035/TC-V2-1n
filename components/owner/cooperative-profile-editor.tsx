"use client";
import { BusinessFields } from "@/components/auth/business-fields";
import { societyType, cacType } from "@/lib/cac-registration";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  cooperativeProfileFields,
  profileLabels,
} from "@/lib/cooperative-profile";
export function CooperativeProfileEditor({
  organization,
}: {
  organization: Record<string, any>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reason, setReason] = useState("");
  const [profile, setProfile] = useState<Record<string, string>>({});
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/super_admin/organizations/${organization.id}/profile`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile, reason }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Unable to save profile");
      if (data.warning) toast.warning(data.warning);
      else toast.success("Cooperative profile updated");
      setOpen(false);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setProfile(
            Object.fromEntries(
              cooperativeProfileFields.map((key) => [
                key,
                String(organization[key] ?? ""),
              ]),
            ),
          );
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        Edit profile
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Correct cooperative profile</DialogTitle>
            <DialogDescription>
              Update {organization.name}’s registered details. Include a reason
              for the correction. Sign-in credentials and subscription settings
              are managed separately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-5">
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <BusinessFields
                description={profile.business_description || ""}
                links={profile.social_links || ""}
                required={!!organization.business_description}
                onDescription={(v) =>
                  setProfile((p) => ({ ...p, business_description: v }))
                }
                onLinks={(v) => setProfile((p) => ({ ...p, social_links: v }))}
              />
              {cooperativeProfileFields
                .filter(
                  (k) => !["business_description", "social_links"].includes(k),
                )
                .map((key) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={`edit-${key}`}>{profileLabels[key]}</Label>
                    <Input
                      id={`edit-${key}`}
                      required
                      type={
                        key === "year_established"
                          ? "number"
                          : key === "date_of_registration"
                            ? "date"
                            : key === "official_email"
                              ? "email"
                              : "text"
                      }
                      readOnly={
                        (!!societyType(organization.registration_type) &&
                          key === "registration_type") ||
                        (!!cacType(organization.registration_type) &&
                          ["registration_type", "issuing_authority"].includes(
                            key,
                          ))
                      }
                      value={
                        (key === "registration_type" &&
                          (
                            societyType(organization.registration_type) ??
                            cacType(organization.registration_type)
                          )?.label) ||
                        profile[key] ||
                        ""
                      }
                      onChange={(event) =>
                        setProfile((previous) => ({
                          ...previous,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="profile-reason">Reason for correction</Label>
              <Textarea
                id="profile-reason"
                required
                minLength={10}
                maxLength={1000}
                disabled={busy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button disabled={busy}>
                {busy ? "Saving…" : "Save correction"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
