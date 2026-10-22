"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MessageSquare,
  Send,
  Users,
  History,
  CheckCircle2,
  XCircle,
  Phone,
  UserPlus,
  Trash2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface Member {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  member_id: string;
}

interface SMSHistory {
  id: string;
  title: string;
  message: string;
  created_at: string;
  status: string;
  sender_name: string;
  target_audience: string;
}

interface SMSManagerProps {
  organizationId: string;
  organizationName: string;
  members: Member[];
  smsHistory: SMSHistory[];
  senderName: string;
  disabled?: boolean;
}

function isValidNigerianPhone(phone: string): boolean {
  if (!phone) return false;
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 11 && cleaned.startsWith("0")) return true;
  if (cleaned.length === 13 && cleaned.startsWith("234")) return true;
  if (cleaned.length === 10) return true;
  return false;
}

function formatPhoneDisplay(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("234")) {
    return (
      "+234 " +
      cleaned.substring(3, 6) +
      " " +
      cleaned.substring(6, 9) +
      " " +
      cleaned.substring(9)
    );
  }
  if (cleaned.startsWith("0")) {
    return (
      cleaned.substring(0, 4) +
      " " +
      cleaned.substring(4, 7) +
      " " +
      cleaned.substring(7)
    );
  }
  return phone;
}

export function SMSManager({
  organizationId,
  organizationName,
  members,
  smsHistory,
  senderName,
  disabled = false,
}: SMSManagerProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sendResult, setSendResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const [recipientMode, setRecipientMode] = useState<
    "all" | "select" | "manual"
  >("manual");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  const [manualPhone, setManualPhone] = useState("");
  const [manualPhones, setManualPhones] = useState<string[]>([]);

  const membersWithValidPhone = members.filter(
    (m) => m.phone && isValidNigerianPhone(m.phone),
  );

  const handleAddManualPhone = () => {
    if (!manualPhone.trim()) return;

    if (!isValidNigerianPhone(manualPhone)) {
      toast({
        title: "Invalid phone number",
        description:
          "Please enter a valid Nigerian phone number (e.g., 08012345678 or +2348012345678)",
        variant: "destructive",
      });
      return;
    }

    const cleaned = manualPhone.replace(/\D/g, "");
    if (manualPhones.includes(cleaned)) {
      toast({
        title: "Duplicate number",
        description: "This phone number has already been added",
        variant: "destructive",
      });
      return;
    }

    setManualPhones([...manualPhones, cleaned]);
    setManualPhone("");
  };

  const handleRemoveManualPhone = (phone: string) => {
    setManualPhones(manualPhones.filter((p) => p !== phone));
  };

  const handleSendSMS = async () => {
    if (disabled) return;
    setSendResult(null);

    if (!message.trim()) {
      toast({
        title: "Message required",
        description: "Please enter a message to send",
        variant: "destructive",
      });
      return;
    }

    if (recipientMode === "all" && membersWithValidPhone.length === 0) {
      toast({
        title: "No recipients",
        description:
          "No members have valid phone numbers. Try entering a phone number manually.",
        variant: "destructive",
      });
      return;
    }

    if (recipientMode === "select" && selectedMembers.length === 0) {
      toast({
        title: "No recipients",
        description: "Please select at least one member",
        variant: "destructive",
      });
      return;
    }

    if (recipientMode === "manual" && manualPhones.length === 0) {
      toast({
        title: "No recipients",
        description: "Please add at least one phone number",
        variant: "destructive",
      });
      return;
    }

    setSending(true);

    try {
      const response = await fetch("/api/cooperative/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          title: title || "Notification",
          message,
          sendToAll: recipientMode === "all",
          memberIds: recipientMode === "select" ? selectedMembers : [],
          manualPhones: recipientMode === "manual" ? manualPhones : [],
          senderName,
        }),
      });

      const data = await response.json();
      if (data.warning)
        toast({
          title: "Activity history unavailable",
          description: data.warning,
          variant: "destructive",
        });
      if (response.ok) router.refresh();

      if (response.ok && data.success) {
        setSendResult({
          success: true,
          message:
            data.message || `SMS sent to ${data.recipientCount} recipient(s)`,
        });
        toast({
          title: "SMS request accepted",
          description:
            data.message ||
            `Message sent to ${data.recipientCount} recipient(s)`,
        });
        setTitle("");
        setMessage("");
        setSelectedMembers([]);
        setManualPhones([]);
      } else {
        const errorMsg = data.error || data.message || "Failed to send SMS";
        setSendResult({ success: false, message: errorMsg });
        toast({
          title: "Failed to send SMS",
          description: errorMsg,
          variant: "destructive",
        });
      }
    } catch (error) {
      const errorMsg =
        error instanceof Error
          ? error.message
          : "Network error. Please try again.";
      setSendResult({ success: false, message: errorMsg });
      toast({
        title: "Error",
        description: errorMsg,
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const toggleMember = (memberId: string) => {
    setSelectedMembers((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    );
  };

  const characterCount = message.length;
  const smsCount = Math.ceil(characterCount / 160) || 1;

  const getRecipientCount = () => {
    if (recipientMode === "all") return membersWithValidPhone.length;
    if (recipientMode === "select") return selectedMembers.length;
    if (recipientMode === "manual") return manualPhones.length;
    return 0;
  };

  const isButtonDisabled = sending || !message.trim();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Send SMS to Members</h1>
        <p className="text-muted-foreground">
          Send custom messages to your cooperative members
        </p>
      </div>

      {/* Send Result Alert */}
      {sendResult && (
        <Alert variant={sendResult.success ? "default" : "destructive"}>
          {sendResult.success ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          <AlertTitle>{sendResult.success ? "Success" : "Error"}</AlertTitle>
          <AlertDescription>{sendResult.message}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="send" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="send">
            <MessageSquare className="mr-2 h-4 w-4" />
            Send SMS
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="mr-2 h-4 w-4" />
            SMS History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="send" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Compose Message</CardTitle>
              <CardDescription>
                Create and send SMS messages to your members
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Message Title (Optional)</Label>
                <Input
                  id="title"
                  placeholder="e.g., Monthly Meeting Reminder"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="message">Message *</Label>
                <Textarea
                  id="message"
                  placeholder="Enter your message here..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={6}
                  className="resize-none"
                />
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>{characterCount} characters</span>
                  <span>
                    {smsCount} SMS unit{smsCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>

              <div className="space-y-4 rounded-lg border p-4">
                <Label className="text-base font-semibold">
                  Select Recipients
                </Label>

                <RadioGroup
                  value={recipientMode}
                  onValueChange={(v) =>
                    setRecipientMode(v as "all" | "select" | "manual")
                  }
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="manual" id="manual" />
                    <Label
                      htmlFor="manual"
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <Phone className="h-4 w-4" />
                      Enter phone numbers manually
                    </Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="select" id="select" />
                    <Label
                      htmlFor="select"
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Select specific members ({
                        membersWithValidPhone.length
                      }{" "}
                      available)
                    </Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="all" id="all" />
                    <Label
                      htmlFor="all"
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <Users className="h-4 w-4" />
                      Send to all members with valid phone (
                      {membersWithValidPhone.length})
                    </Label>
                  </div>
                </RadioGroup>

                {recipientMode === "manual" && (
                  <div className="space-y-3 mt-4 p-3 bg-muted/50 rounded-lg">
                    <Label className="text-sm font-medium">
                      Enter phone numbers (e.g., 08012345678)
                    </Label>

                    <div className="flex gap-2">
                      <Input
                        placeholder="08012345678"
                        value={manualPhone}
                        onChange={(e) => setManualPhone(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleAddManualPhone())
                        }
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        onClick={handleAddManualPhone}
                        size="default"
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        Add
                      </Button>
                    </div>

                    {manualPhones.length > 0 ? (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {manualPhones.map((phone) => (
                          <Badge
                            key={phone}
                            variant="secondary"
                            className="flex items-center gap-1 py-1.5 px-3"
                          >
                            <Phone className="h-3 w-3" />
                            {formatPhoneDisplay(phone)}
                            <button
                              onClick={() => handleRemoveManualPhone(phone)}
                              className="ml-1 hover:text-destructive"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">
                        No phone numbers added yet. Add at least one to send.
                      </p>
                    )}
                    <p className="text-sm font-medium text-primary">
                      {manualPhones.length} phone number(s) added
                    </p>
                  </div>
                )}

                {recipientMode === "select" && (
                  <div className="space-y-2 mt-4">
                    <Label className="text-sm text-muted-foreground">
                      Select Members ({membersWithValidPhone.length} with valid
                      phone)
                    </Label>
                    <div className="max-h-64 space-y-2 overflow-y-auto rounded border p-3">
                      {membersWithValidPhone.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-4 text-center">
                          No members with valid phone numbers. Try entering
                          phone numbers manually.
                        </p>
                      ) : (
                        membersWithValidPhone.map((member) => (
                          <div
                            key={member.id}
                            className="flex items-center space-x-2 hover:bg-muted/50 p-1 rounded"
                          >
                            <Checkbox
                              id={member.id}
                              checked={selectedMembers.includes(member.id)}
                              onCheckedChange={() => toggleMember(member.id)}
                            />
                            <Label
                              htmlFor={member.id}
                              className="cursor-pointer flex-1 flex justify-between"
                            >
                              <span className="font-medium">
                                {member.full_name}
                              </span>
                              <span className="text-sm text-muted-foreground">
                                {formatPhoneDisplay(member.phone)}
                              </span>
                            </Label>
                          </div>
                        ))
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {selectedMembers.length} member(s) selected
                    </p>
                  </div>
                )}

                {recipientMode === "all" &&
                  membersWithValidPhone.length === 0 && (
                    <Alert className="mt-4" variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        No members have valid phone numbers. Switch to "Enter
                        phone numbers manually" to send SMS.
                      </AlertDescription>
                    </Alert>
                  )}
              </div>

              {/* Summary and send button */}
              <div className="rounded-lg bg-primary/5 border border-primary/20 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-center">
                  <div className="flex-1">
                    <p className="font-medium">Ready to send</p>
                    <p className="text-sm text-muted-foreground">
                      {getRecipientCount()} recipient(s) | {smsCount} SMS
                      unit(s)
                    </p>
                    {getRecipientCount() === 0 && (
                      <p className="text-sm text-destructive mt-1">
                        Add recipients to enable sending
                      </p>
                    )}
                  </div>
                  <Button
                    onClick={handleSendSMS}
                    disabled={
                      disabled || isButtonDisabled || getRecipientCount() === 0
                    }
                    size="lg"
                    className="w-full sm:w-auto sm:min-w-[140px]"
                    type="button"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Send SMS
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>SMS History</CardTitle>
              <CardDescription>
                View your previously sent messages
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-xs text-muted-foreground">
                Accepted means the provider received the request; it does not
                confirm handset delivery.
              </p>
              {smsHistory.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground">
                  <MessageSquare className="mx-auto mb-2 h-12 w-12 opacity-50" />
                  <p>No SMS dispatches recorded yet</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {smsHistory.map((sms) => (
                    <div
                      key={sms.id}
                      className="rounded-lg border p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-semibold">{sms.title}</h4>
                          <p className="text-sm text-muted-foreground">
                            {new Intl.DateTimeFormat("en-GB", {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: "Africa/Lagos",
                            }).format(new Date(sms.created_at))}{" "}
                            · WAT
                          </p>
                        </div>
                        <Badge
                          variant={
                            ["sent", "accepted", "partial"].includes(sms.status)
                              ? "default"
                              : "secondary"
                          }
                        >
                          {["sent", "accepted", "partial"].includes(
                            sms.status,
                          ) ? (
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                          ) : (
                            <XCircle className="mr-1 h-3 w-3" />
                          )}
                          {sms.status}
                        </Badge>
                      </div>
                      <p className="text-sm">{sms.message}</p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {sms.target_audience}
                        </span>
                        <span>Sent by: {sms.sender_name}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
