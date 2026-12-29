"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Shield,
  UserPlus,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import useSWR, { mutate } from "swr";

interface SuperAdmin {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone?: string;
  status: string;
  permissions?: {
    manage_cooperatives?: boolean;
    manage_subscriptions?: boolean;
    view_reports?: boolean;
    manage_settings?: boolean;
    create_super_admins?: boolean;
  };
  created_at: string;
  created_by?: string;
}

interface SuperAdminManagementProps {
  currentUserId: string;
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Unable to load administrative accounts");
  return data;
};

export function SuperAdminManagement({
  currentUserId,
}: SuperAdminManagementProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing,setRemoving]=useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    permissions: {
      manage_cooperatives: true,
      manage_subscriptions: true,
      view_reports: true,
      manage_settings: true,
      create_super_admins: false,
    },
  });

  const {
    data,
    isLoading,
    error: loadError,
  } = useSWR<{ superAdmins: SuperAdmin[] }>("/api/admin/super-admins", fetcher);

  const superAdmins = data?.superAdmins || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    setSuccess(null);

    try {
      if (!formData.full_name || !formData.email || !formData.password) {
        throw new Error("Please fill in all required fields");
      }

      if (formData.password.length < 8) {
        throw new Error("Password must be at least 8 characters long");
      }

      const response = await fetch("/api/admin/super-admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create the administrative account.");
      }

      setSuccess(
        result.invitationEmailSent
          ? "Administrative account created. A password setup invitation was sent."
          : "Administrative account created, but the invitation email failed. Contact support to resend the setup link.",
      );
      setShowDialog(false);
      setFormData({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        permissions: {
          manage_cooperatives: true,
          manage_subscriptions: true,
          view_reports: true,
          manage_settings: true,
          create_super_admins: false,
        },
      });
      mutate("/api/admin/super-admins");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (adminId: string) => {
    if(removing)return;
    setRemoving(true);setError(null);setSuccess(null);
    try {
      const response = await fetch(`/api/admin/super-admins?id=${adminId}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to delete the administrative account.");
      }

      setSuccess(result.message || "Administrative access removed.");
      setDeleteConfirmId(null);
      mutate("/api/admin/super-admins");
    } catch (err: any) {
      setError(err.message);
    } finally {setRemoving(false);}
  };

  const generatePassword = () => {
    const groups = [
      "ABCDEFGHJKLMNPQRSTUVWXYZ",
      "abcdefghjkmnpqrstuvwxyz",
      "23456789",
      "!@#$%",
    ];
    const bytes = crypto.getRandomValues(new Uint32Array(16));
    const chars = groups.join("");
    let password = groups.map((g, i) => g[bytes[i] % g.length]).join("");
    for (let i = 4; i < bytes.length; i++)
      password += chars[bytes[i] % chars.length];
    setFormData({ ...formData, password });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Administrator access
            </CardTitle>
            <CardDescription>
              Full platform access · Authenticator MFA required
            </CardDescription>
          </div>
          <Dialog open={showDialog} onOpenChange={v=>{if(!isCreating){setShowDialog(v);setError(null);setShowPassword(false);if(!v)setFormData(f=>({...f,password:""}));}}}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="mr-2 h-4 w-4" />
                Add administrator
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Add an administrator</DialogTitle>
                <DialogDescription>
                  This account will have full administrative access to CoovantaOS.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate}>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="full_name">Full Name *</Label>
                    <Input
                      id="full_name"
                      value={formData.full_name}
                      onChange={(e) =>
                        setFormData({ ...formData, full_name: e.target.value })
                      }
                      placeholder="John Doe"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address *</Label>
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                      }
                      placeholder="admin@example.com"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                      placeholder="+234 xxx xxx xxxx"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password *</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={generatePassword}
                      >
                        Generate
                      </Button>
                    </div>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={formData.password}
                        onChange={(e) =>
                          setFormData({ ...formData, password: e.target.value })
                        }
                        placeholder="Minimum 8 characters"
                        required
                        minLength={8}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                    Platform administrators have full platform access and must
                    use authenticator MFA. Only invite people who should have
                    this level of control.
                  </p>
                </div>

                {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isCreating} onClick={() => {setShowDialog(false);setShowPassword(false);setFormData(f=>({...f,password:""}));}}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isCreating}>
                    {isCreating ? "Creating..." : "Create Account"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {success && (
          <Alert className="border-green-200 bg-green-50">
            <CheckCircle className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-800">
              {success}
            </AlertDescription>
          </Alert>
        )}

        {(error || loadError) && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {error || "Unable to load administrative accounts. Refresh to retry."}
            </AlertDescription>
          </Alert>
        )}

        {isLoading ? <p role="status">Loading administrators…</p> : !loadError && (
          <ul className="divide-y">
            {superAdmins.map(admin=><li key={admin.id} className="flex flex-wrap items-center gap-4 py-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" aria-hidden>{admin.full_name.slice(0,1).toUpperCase()}</span>
              <div className="min-w-0 flex-1 basis-48 text-sm [overflow-wrap:anywhere]">
                <span className="font-semibold">{admin.full_name}</span>
                {admin.user_id===currentUserId&&<Badge variant="secondary" className="ml-2">You</Badge>}
                <p className="mt-1 text-slate-600">{admin.email}</p>
                {admin.phone&&<p className="mt-1 text-xs text-slate-500">{admin.phone}</p>}
              </div>
              <p className="text-xs text-slate-600">Added {new Date(admin.created_at).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</p>
              <Badge variant="secondary" className="capitalize">{admin.status}</Badge>
              {admin.user_id!==currentUserId&&<Button variant="outline" size="sm" className="text-red-700" onClick={()=>{setError(null);setDeleteConfirmId(admin.id)}}>Remove access</Button>}
            </li>)}
          </ul>
        )}
        {/* Delete Confirmation Dialog */}
        <Dialog
          open={!!deleteConfirmId}
          onOpenChange={() => setDeleteConfirmId(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove administrator access?</DialogTitle>
              <DialogDescription>
                This permanently removes platform access for {superAdmins.find(a=>a.id===deleteConfirmId)?.email}. Their sign-in is removed only if no other account uses it.
              </DialogDescription>
            </DialogHeader>
            {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteConfirmId(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive" disabled={removing}
                onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}
              >
                {removing?"Removing…":"Remove access"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
