"use client"

import type React from "react"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Save, Shield, Bell, Database, TrendingUp, Lock, CreditCard, Eye, EyeOff, UserPlus, Users, Loader2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useRouter } from "next/navigation"

interface SuperAdminSettingsFormProps {
  systemSettings: any[]
  paystackSettings?: {
    public_key?: string
    secret_key?: string
    is_enabled?: boolean
  } | null
}

export function SuperAdminSettingsForm({ systemSettings, paystackSettings }: SuperAdminSettingsFormProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [paystackLoading, setPaystackLoading] = useState(false)
  const [showSecretKey, setShowSecretKey] = useState(false)

  const getSetting = (key: string, defaultValue: any) => {
    const setting = systemSettings.find((s) => s.setting_key === key)
    return setting ? setting.setting_value : defaultValue
  }

  const [settings, setSettings] = useState({
    // System-Wide Controls
    offline_sync_enabled: getSetting("offline_sync_enabled", true),
    email_notifications_enabled: getSetting("email_notifications_enabled", true),
    sms_notifications_enabled: getSetting("sms_notifications_enabled", false),
    two_factor_auth_enabled: getSetting("two_factor_auth_enabled", false),
    sso_enabled: getSetting("sso_enabled", false),
    maintenance_mode: getSetting("maintenance_mode", false),
    data_retention_days: getSetting("data_retention_days", 365),
    multi_language_enabled: getSetting("multi_language_enabled", false),

    // Subscription Engine
    auto_renewal_enabled: getSetting("auto_renewal_enabled", true),
    grace_period_days: getSetting("grace_period_days", 7),
    reminder_days_before_expiry: getSetting("reminder_days_before_expiry", 14),

    // Security
    max_login_attempts: getSetting("max_login_attempts", 5),
    session_timeout_minutes: getSetting("session_timeout_minutes", 60),
    password_min_length: getSetting("password_min_length", 8),
    password_require_uppercase: getSetting("password_require_uppercase", true),
    password_require_number: getSetting("password_require_number", true),
    password_require_symbol: getSetting("password_require_symbol", true),

    // Smart Features
    ai_insights_enabled: getSetting("ai_insights_enabled", false),
    predictive_alerts_enabled: getSetting("predictive_alerts_enabled", false),
    compliance_validator_enabled: getSetting("compliance_validator_enabled", true),
    duplicate_detection_enabled: getSetting("duplicate_detection_enabled", true),
  })

  const [paystack, setPaystack] = useState({
    public_key: paystackSettings?.public_key || "",
    secret_key: paystackSettings?.secret_key || "",
    is_enabled: paystackSettings?.is_enabled || false,
  })

  // Super admin management state
  const [adminLoading, setAdminLoading] = useState(false)
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null)
  const [adminError, setAdminError] = useState<string | null>(null)
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false)
  const [superAdmins, setSuperAdmins] = useState<any[]>([])
  const [adminsLoaded, setAdminsLoaded] = useState(false)
  const [newAdmin, setNewAdmin] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "admin",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const response = await fetch("/api/admin/update-system-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      })

      if (!response.ok) throw new Error("Failed to update settings")

      alert("System settings updated successfully!")
      router.refresh()
    } catch (error) {
      console.error(error)
      alert("Failed to update settings. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const handlePaystackSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPaystackLoading(true)

    try {
      const response = await fetch("/api/admin/paystack-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(paystack),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Failed to update Paystack settings")
      }

      alert("Paystack settings updated successfully!")
      router.refresh()
    } catch (error: any) {
      console.error(error)
      alert(error.message || "Failed to update Paystack settings. Please try again.")
    } finally {
      setPaystackLoading(false)
    }
  }

  // Fetch super admins list
  const fetchSuperAdmins = async () => {
    try {
      const response = await fetch("/api/super_admin/create")
      if (response.ok) {
        const data = await response.json()
        setSuperAdmins(data.admins || [])
      }
    } catch (error) {
      console.error("[v0] Failed to fetch super admins:", error)
    } finally {
      setAdminsLoaded(true)
    }
  }

  // Create new super admin
  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    setAdminLoading(true)
    setAdminError(null)
    setAdminSuccess(null)

    try {
      const response = await fetch("/api/super_admin/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAdmin),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to create super admin")
      }

      setAdminSuccess(`Super admin ${data.admin.fullName} created successfully! Credentials have been sent to ${data.admin.email}.`)
      setNewAdmin({ fullName: "", email: "", phone: "", password: "", role: "admin" })
      fetchSuperAdmins()
    } catch (error: any) {
      setAdminError(error.message)
    } finally {
      setAdminLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="system" className="space-y-6">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="system">System</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="subscription">Subscription</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="admins">Admins</TabsTrigger>
          <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
          <TabsTrigger value="smart">Smart Features</TabsTrigger>
        </TabsList>

        {/* System-Wide Controls Tab */}
        <TabsContent value="system" className="space-y-6">
          <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  System-Wide Controls
                </CardTitle>
                <CardDescription>Global feature toggles and system configurations</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Offline Sync</Label>
                      <p className="text-sm text-muted-foreground">Enable offline data synchronization</p>
                    </div>
                    <Switch
                      checked={settings.offline_sync_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, offline_sync_enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Email Notifications</Label>
                      <p className="text-sm text-muted-foreground">Send system emails globally</p>
                    </div>
                    <Switch
                      checked={settings.email_notifications_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, email_notifications_enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>SMS Notifications</Label>
                      <p className="text-sm text-muted-foreground">Send system SMS globally</p>
                    </div>
                    <Switch
                      checked={settings.sms_notifications_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, sms_notifications_enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Two-Factor Authentication (2FA)</Label>
                      <p className="text-sm text-muted-foreground">Require 2FA for all users</p>
                    </div>
                    <Switch
                      checked={settings.two_factor_auth_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, two_factor_auth_enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Single Sign-On (SSO)</Label>
                      <p className="text-sm text-muted-foreground">Enable SSO integration</p>
                    </div>
                    <Switch
                      checked={settings.sso_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, sso_enabled: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Maintenance Mode</Label>
                      <p className="text-sm text-muted-foreground">Put system in maintenance mode</p>
                    </div>
                    <Switch
                      checked={settings.maintenance_mode}
                      onCheckedChange={(checked) => setSettings({ ...settings, maintenance_mode: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Multi-Language Support</Label>
                      <p className="text-sm text-muted-foreground">Enable multiple languages</p>
                    </div>
                    <Switch
                      checked={settings.multi_language_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, multi_language_enabled: checked })}
                    />
                  </div>
                </div>

                <div className="space-y-2 border-t pt-4">
                  <Label htmlFor="data_retention_days">Data Retention Period (Days)</Label>
                  <Input
                    id="data_retention_days"
                    type="number"
                    value={settings.data_retention_days}
                    onChange={(e) => setSettings({ ...settings, data_retention_days: Number.parseInt(e.target.value) })}
                  />
                  <p className="text-sm text-muted-foreground">
                    How long to retain deleted data before permanent removal
                  </p>
                </div>

                <Button type="submit" disabled={loading} className="w-full">
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save System Settings"}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="payments" className="space-y-6">
          <form onSubmit={handlePaystackSubmit}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Paystack Payment Settings
                </CardTitle>
                <CardDescription>
                  Configure Paystack API keys to enable payments for all cooperatives. Get your API keys from{" "}
                  <a
                    href="https://dashboard.paystack.com/#/settings/developers"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    Paystack Dashboard
                  </a>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between rounded-lg border border-border p-4">
                  <div>
                    <Label className="text-base">Enable Payments</Label>
                    <p className="text-sm text-muted-foreground">Allow members to make deposits via Paystack</p>
                  </div>
                  <Switch
                    checked={paystack.is_enabled}
                    onCheckedChange={(checked) => setPaystack({ ...paystack, is_enabled: checked })}
                  />
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="paystack_public_key">Public Key</Label>
                    <Input
                      id="paystack_public_key"
                      type="text"
                      placeholder="pk_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                      value={paystack.public_key}
                      onChange={(e) => setPaystack({ ...paystack, public_key: e.target.value })}
                    />
                    <p className="text-sm text-muted-foreground">
                      Starts with pk_test_ (test) or pk_live_ (production)
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="paystack_secret_key">Secret Key</Label>
                    <div className="relative">
                      <Input
                        id="paystack_secret_key"
                        type={showSecretKey ? "text" : "password"}
                        placeholder="sk_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        value={paystack.secret_key}
                        onChange={(e) => setPaystack({ ...paystack, secret_key: e.target.value })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-1/2 -translate-y-1/2"
                        onClick={() => setShowSecretKey(!showSecretKey)}
                      >
                        {showSecretKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Starts with sk_test_ (test) or sk_live_ (production). Keep this secure!
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950">
                  <h4 className="mb-2 font-semibold text-amber-800 dark:text-amber-200">Important Notes</h4>
                  <ul className="list-inside list-disc space-y-1 text-sm text-amber-700 dark:text-amber-300">
                    <li>Use test keys for development and live keys for production</li>
                    <li>Never share your secret key publicly</li>
                    <li>All cooperative member deposits will use these keys</li>
                    <li>Funds will be deposited to your Paystack account</li>
                  </ul>
                </div>

                <Button type="submit" disabled={paystackLoading} className="w-full">
                  <Save className="mr-2 h-4 w-4" />
                  {paystackLoading ? "Saving..." : "Save Payment Settings"}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        {/* Subscription Engine Tab */}
        <TabsContent value="subscription" className="space-y-6">
          <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Subscription Engine
                </CardTitle>
                <CardDescription>Manage subscription plans and billing automation</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Auto-Renewal</Label>
                      <p className="text-sm text-muted-foreground">Automatically renew subscriptions</p>
                    </div>
                    <Switch
                      checked={settings.auto_renewal_enabled}
                      onCheckedChange={(checked) => setSettings({ ...settings, auto_renewal_enabled: checked })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="grace_period_days">Grace Period (Days)</Label>
                    <Input
                      id="grace_period_days"
                      type="number"
                      value={settings.grace_period_days}
                      onChange={(e) => setSettings({ ...settings, grace_period_days: Number.parseInt(e.target.value) })}
                    />
                    <p className="text-sm text-muted-foreground">Days after expiry before suspension</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="reminder_days_before_expiry">Reminder Days Before Expiry</Label>
                    <Input
                      id="reminder_days_before_expiry"
                      type="number"
                      value={settings.reminder_days_before_expiry}
                      onChange={(e) =>
                        setSettings({ ...settings, reminder_days_before_expiry: Number.parseInt(e.target.value) })
                      }
                    />
                    <p className="text-sm text-muted-foreground">Send renewal reminders this many days before expiry</p>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/50 p-4">
                  <h4 className="mb-2 font-semibold">Current Plan Pricing</h4>
                  <div className="space-y-2 text-sm">
                    <p className="text-lg font-bold text-primary">Annual Plan: ₦3,000,000/year</p>
                    <p className="text-muted-foreground">Fixed annual subscription for all cooperatives</p>
                  </div>
                </div>

                <Button type="submit" disabled={loading} className="w-full">
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save Subscription Settings"}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        {/* Security Tab */}
        <TabsContent value="security" className="space-y-6">
          <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-5 w-5" />
                  Security, Roles & Permissions
                </CardTitle>
                <CardDescription>Configure security policies and access controls</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="max_login_attempts">Max Login Attempts</Label>
                    <Input
                      id="max_login_attempts"
                      type="number"
                      value={settings.max_login_attempts}
                      onChange={(e) =>
                        setSettings({ ...settings, max_login_attempts: Number.parseInt(e.target.value) })
                      }
                    />
                    <p className="text-sm text-muted-foreground">Lock account after this many failed attempts</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="session_timeout_minutes">Session Timeout (Minutes)</Label>
                    <Input
                      id="session_timeout_minutes"
                      type="number"
                      value={settings.session_timeout_minutes}
                      onChange={(e) =>
                        setSettings({ ...settings, session_timeout_minutes: Number.parseInt(e.target.value) })
                      }
                    />
                    <p className="text-sm text-muted-foreground">Auto-logout after inactivity</p>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="mb-4 font-semibold">Password Requirements</h4>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="password_min_length">Minimum Length</Label>
                        <Input
                          id="password_min_length"
                          type="number"
                          value={settings.password_min_length}
                          onChange={(e) =>
                            setSettings({ ...settings, password_min_length: Number.parseInt(e.target.value) })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <Label>Require Uppercase Letter</Label>
                        <Switch
                          checked={settings.password_require_uppercase}
                          onCheckedChange={(checked) =>
                            setSettings({ ...settings, password_require_uppercase: checked })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <Label>Require Number</Label>
                        <Switch
                          checked={settings.password_require_number}
                          onCheckedChange={(checked) => setSettings({ ...settings, password_require_number: checked })}
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <Label>Require Symbol</Label>
                        <Switch
                          checked={settings.password_require_symbol}
                          onCheckedChange={(checked) => setSettings({ ...settings, password_require_symbol: checked })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <Button type="submit" disabled={loading} className="w-full">
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save Security Settings"}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        {/* Admins Management Tab */}
        <TabsContent value="admins" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5" />
                Create New Super Admin
              </CardTitle>
              <CardDescription>Add a new super admin with full system access</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateAdmin} className="space-y-4">
                {adminSuccess && (
                  <Alert className="border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30">
                    <AlertDescription className="text-green-800 dark:text-green-300">{adminSuccess}</AlertDescription>
                  </Alert>
                )}

                {adminError && (
                  <Alert variant="destructive">
                    <AlertDescription>{adminError}</AlertDescription>
                  </Alert>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="admin_fullName">Full Name *</Label>
                    <Input
                      id="admin_fullName"
                      value={newAdmin.fullName}
                      onChange={(e) => setNewAdmin({ ...newAdmin, fullName: e.target.value })}
                      placeholder="John Doe"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin_email">Email Address *</Label>
                    <Input
                      id="admin_email"
                      type="email"
                      value={newAdmin.email}
                      onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                      placeholder="admin@example.com"
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="admin_phone">Phone Number</Label>
                    <Input
                      id="admin_phone"
                      type="tel"
                      value={newAdmin.phone}
                      onChange={(e) => setNewAdmin({ ...newAdmin, phone: e.target.value })}
                      placeholder="+234 XXX XXX XXXX"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin_password">Password *</Label>
                    <div className="relative">
                      <Input
                        id="admin_password"
                        type={showNewAdminPassword ? "text" : "password"}
                        value={newAdmin.password}
                        onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                        placeholder="Min. 8 characters"
                        required
                        minLength={8}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-1/2 -translate-y-1/2"
                        onClick={() => setShowNewAdminPassword(!showNewAdminPassword)}
                      >
                        {showNewAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950">
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    <strong>Note:</strong> The new super admin will receive their login credentials via email. They will have full access to manage cooperatives, subscriptions, and system settings.
                  </p>
                </div>

                <Button type="submit" disabled={adminLoading} className="w-full">
                  {adminLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating Admin...
                    </>
                  ) : (
                    <>
                      <UserPlus className="mr-2 h-4 w-4" />
                      Create Super Admin
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Super Admin List
              </CardTitle>
              <CardDescription>All super administrators with system access</CardDescription>
            </CardHeader>
            <CardContent>
              {!adminsLoaded ? (
                <div className="flex items-center justify-center py-8">
                  <Button variant="outline" onClick={fetchSuperAdmins}>
                    Load Super Admins
                  </Button>
                </div>
              ) : superAdmins.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No super admins found
                </div>
              ) : (
                <div className="space-y-3">
                  {superAdmins.map((admin) => (
                    <div key={admin.id} className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <p className="font-medium">{admin.full_name}</p>
                        <p className="text-sm text-muted-foreground">{admin.email}</p>
                        {admin.phone && <p className="text-sm text-muted-foreground">{admin.phone}</p>}
                      </div>
                      <div className="text-right">
                        <Badge variant={admin.status === "active" ? "default" : "secondary"}>
                          {admin.status}
                        </Badge>
                        <p className="text-xs text-muted-foreground mt-1">
                          {admin.last_login ? `Last login: ${new Date(admin.last_login).toLocaleDateString()}` : "Never logged in"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Monitoring Tab */}
        <TabsContent value="monitoring" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Audit & Monitoring
              </CardTitle>
              <CardDescription>System health metrics and activity tracking</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="rounded-lg border border-border p-4">
                  <h4 className="mb-2 font-semibold">System Health</h4>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <p className="text-sm text-muted-foreground">CPU Usage</p>
                      <p className="text-2xl font-bold">45%</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Memory</p>
                      <p className="text-2xl font-bold">62%</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Uptime</p>
                      <p className="text-2xl font-bold">99.9%</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Button type="button" variant="outline" className="w-full bg-transparent">
                    View Activity Logs
                  </Button>
                  <Button type="button" variant="outline" className="w-full bg-transparent">
                    View Login Audit Trail
                  </Button>
                  <Button type="button" variant="outline" className="w-full bg-transparent">
                    View Sync Status Dashboard
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Smart Features Tab */}
        <TabsContent value="smart" className="space-y-6">
          <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Smart & Technology Enhancements
                </CardTitle>
                <CardDescription>AI-powered insights and automation</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Label>AI-Powered Data Insights</Label>
                    <p className="text-sm text-muted-foreground">Analyze trends in loans, savings, and repayments</p>
                  </div>
                  <Switch
                    checked={settings.ai_insights_enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, ai_insights_enabled: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label>Predictive Alerts</Label>
                    <p className="text-sm text-muted-foreground">Predict likely loan defaults and risks</p>
                  </div>
                  <Switch
                    checked={settings.predictive_alerts_enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, predictive_alerts_enabled: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label>Automated Compliance Validator</Label>
                    <p className="text-sm text-muted-foreground">Automatically validate regulatory compliance</p>
                  </div>
                  <Switch
                    checked={settings.compliance_validator_enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, compliance_validator_enabled: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label>Smart Duplicate Detection</Label>
                    <p className="text-sm text-muted-foreground">Detect duplicate members or cooperatives</p>
                  </div>
                  <Switch
                    checked={settings.duplicate_detection_enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, duplicate_detection_enabled: checked })}
                  />
                </div>

                <div className="border-t pt-4">
                  <Badge variant="outline" className="mb-2">
                    Coming Soon
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    Advanced reporting, export capabilities (CSV, Excel, PDF), and notification scheduler will be
                    available in future updates.
                  </p>
                </div>

                <Button type="submit" disabled={loading} className="w-full">
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save Smart Feature Settings"}
                </Button>
              </CardContent>
            </Card>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
