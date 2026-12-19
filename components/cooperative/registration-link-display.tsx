"use client";

import { portalHref } from "@/lib/portal-domains";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy, ExternalLink, Share2, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface RegistrationLinkDisplayProps {
  memberRegistrationId: string;
  cooperativeName: string;
  cooperativeId: string;
}
export function RegistrationLinkDisplay({
  memberRegistrationId,
  cooperativeName,
  cooperativeId,
}: RegistrationLinkDisplayProps) {
  const [copied, setCopied] = useState(""),
    [base, setBase] = useState(""),
    [native, setNative] = useState(false);
  useEffect(() => {
    setBase(window.location.origin);
    setNative(typeof navigator.share === "function");
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const path =
    "/member/signup?reg_id=" + encodeURIComponent(memberRegistrationId);
  const link = base ? new URL(portalHref(path, base), base).href : path;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      toast.success(
        value === link ? "Registration link copied" : "Registration ID copied",
      );
    } catch {
      toast.error("Select the text and copy it manually.");
    }
  }
  async function share() {
    try {
      await navigator.share({
        title: "Join " + cooperativeName,
        text: "Register as a member of " + cooperativeName + " on CoovantaOS.",
        url: link,
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        toast.error("Could not share the invitation. Copy the link instead.");
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="fy-primary fy-ghost">
          <UserPlus size={17} />
          Invite members
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-[20px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite members</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            Share the registration link or ID with people joining{" "}
            {cooperativeName} ({cooperativeId}).
          </DialogDescription>
        </DialogHeader>
        {[
          ["Registration link", link],
          ["Registration ID", memberRegistrationId],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <label
              className="mb-1.5 block text-sm font-medium"
              htmlFor={
                label === "Registration link"
                  ? "registration-link"
                  : "registration-id"
              }
            >
              {label}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={
                  label === "Registration link"
                    ? "registration-link"
                    : "registration-id"
                }
                readOnly
                className="min-w-0 flex-1"
                value={value}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button
                variant="outline"
                aria-label={"Copy " + label.toLowerCase()}
                disabled={!base}
                onClick={() => void copy(value)}
              >
                {copied === value ? <Check /> : <Copy />}
                {copied === value ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button asChild variant="outline">
            <a href={link} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              Open signup page
            </a>
          </Button>
          {native && (
            <Button onClick={() => void share()}>
              <Share2 />
              Share
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
