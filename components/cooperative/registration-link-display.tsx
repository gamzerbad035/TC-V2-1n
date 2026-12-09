"use client";

import { portalHref } from "@/lib/portal-domains";
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Copy, Check, QrCode, Share2, ExternalLink, Info } from "lucide-react";
import { toast } from "sonner";

interface RegistrationLinkDisplayProps {
  organizationId: string;
  memberRegistrationId: string;
  cooperativeName: string;
  cooperativeId: string;
}

export function RegistrationLinkDisplay({
  organizationId,
  memberRegistrationId,
  cooperativeName,
  cooperativeId,
}: RegistrationLinkDisplayProps) {
  const [copied, setCopied] = useState(false);

  // The server and first browser render share this relative link.
  const [baseUrl, setBaseUrl] = useState("");
  useEffect(() => setBaseUrl(window.location.origin), []);
  const registrationPath = `/member/signup?reg_id=${encodeURIComponent(memberRegistrationId)}`;
  const registrationLink = baseUrl ? new URL(portalHref(registrationPath, baseUrl), baseUrl).href : registrationPath;
  const shortLink = registrationLink;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(
      new URL(registrationLink, window.location.origin).href,
    );
    setCopied(true);
    toast.success("Registration link copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenLink = () => {
    window.open(registrationLink, "_blank", "noopener,noreferrer");
  };

  const handleShareLink = () => {
    if (navigator.share) {
      navigator
        .share({
          title: `Join ${cooperativeName} on CoovantaOS`,
          text: `Join our cooperative and manage your membership with CoovantaOS`,
          url: new URL(registrationLink, window.location.origin).href,
        })
        .catch((err) => console.error("Share error:", err));
    } else {
      toast.info("Share feature not available on this device");
    }
  };

  return (
    <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Share2 className="h-5 w-5 text-blue-600" />
          Member Registration Link
        </CardTitle>
        <CardDescription>
          Share this link with members to allow them to register with your
          cooperative
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Link Display */}
        <div className="space-y-2">
          <Label htmlFor="registration-link" className="text-sm font-semibold">
            Registration Link
          </Label>
          <div className="flex gap-2">
            <Input
              id="registration-link"
              readOnly
              value={shortLink}
              className="font-mono text-sm bg-white"
              onClick={(e) => e.currentTarget.select()}
            />
            <Button
              onClick={handleCopyLink}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Registration ID Display */}
        <div className="space-y-2">
          <Label className="text-sm font-semibold">Registration ID</Label>
          <div className="p-4 bg-white rounded-lg border border-blue-200 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Share this ID with members
              </p>
              <p className="font-mono font-bold text-lg text-blue-600">
                {memberRegistrationId}
              </p>
            </div>
            <Button
              onClick={() => {
                navigator.clipboard.writeText(memberRegistrationId);
                toast.success("Registration ID copied!");
              }}
              variant="ghost"
              size="sm"
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Cooperative Info */}
        <div className="p-4 bg-white rounded-lg border border-blue-200 space-y-2">
          <p className="text-sm font-semibold text-muted-foreground">
            Your Cooperative
          </p>
          <div className="space-y-1">
            <p className="font-medium">{cooperativeName}</p>
            <p className="text-sm text-muted-foreground">
              Cooperative ID: {cooperativeId}
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex gap-2 flex-wrap">
          <Button
            onClick={handleOpenLink}
            variant="secondary"
            size="sm"
            className="flex items-center gap-2"
          >
            <ExternalLink className="h-4 w-4" />
            Test Link
          </Button>
          <Button
            onClick={handleShareLink}
            variant="secondary"
            size="sm"
            className="flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        </div>

        {/* Instructions */}
        <Alert className="bg-blue-50 border-blue-200">
          <Info className="h-4 w-4 text-blue-600" />
          <AlertDescription className="ml-2 text-sm text-blue-700">
            <strong>How to use:</strong> Share the registration link or
            Registration ID with members. They can paste either the full link in
            their browser or enter the Registration ID on the signup page. Each
            member will create their own account using this link.
          </AlertDescription>
        </Alert>

        {/* URL Format Info */}
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm">
          <p className="font-semibold text-amber-900 mb-1">Full URL Format:</p>
          <p className="font-mono text-xs text-amber-800 break-all">
            {registrationLink}
          </p>
          <p className="text-xs text-amber-700 mt-2">
            This registration ID can be reused. Share a link using your deployed
            site address for members on other devices. Each person who clicks it
            will create their own account.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
