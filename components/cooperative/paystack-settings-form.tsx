"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { CreditCard, Eye, EyeOff, Loader2, CheckCircle, AlertCircle, ExternalLink } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

interface PaystackSettingsFormProps {
  organizationId: string
  existingSettings: any
}

export function PaystackSettingsForm({ organizationId, existingSettings }: PaystackSettingsFormProps) {
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState("")
  const [showSecretKey, setShowSecretKey] = useState(false)

  const [settings, setSettings] = useState({
    publicKey: existingSettings?.public_key || "",
    secretKey: existingSettings?.secret_key || "",
    isEnabled: existingSettings?.is_enabled || false,
  })

  async function handleSave() {
    setLoading(true)
    setError("")
    setSuccess(false)

    try {
      const supabase = createClient()

      if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await supabase
          .from("paystack_settings")
          .update({
            public_key: settings.publicKey,
            secret_key: settings.secretKey,
            is_enabled: settings.isEnabled,
            updated_at: new Date().toISOString(),
          })
          .eq("organization_id", organizationId)

        if (updateError) throw updateError
      } else {
        // Insert new settings
        const { error: insertError } = await supabase.from("paystack_settings").insert({
          organization_id: organizationId,
          public_key: settings.publicKey,
          secret_key: settings.secretKey,
          is_enabled: settings.isEnabled,
        })

        if (insertError) throw insertError
      }

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err: any) {
      setError(err.message || "Failed to save settings")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <CreditCard className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <CardTitle>Paystack Integration</CardTitle>
              <CardDescription>Accept payments from your members via Paystack</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Enable Toggle */}
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <p className="font-medium">Enable Paystack Payments</p>
              <p className="text-sm text-gray-500">Allow members to deposit funds via Paystack</p>
            </div>
            <Switch
              checked={settings.isEnabled}
              onCheckedChange={(checked) => setSettings({ ...settings, isEnabled: checked })}
            />
          </div>

          {/* API Keys */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="publicKey">Public Key</Label>
              <Input
                id="publicKey"
                placeholder="pk_test_xxxxxxxxxxxxxxxxxxxxxxxx"
                value={settings.publicKey}
                onChange={(e) => setSettings({ ...settings, publicKey: e.target.value })}
              />
              <p className="text-xs text-gray-500">Found in your Paystack dashboard under Settings &gt; API Keys</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="secretKey">Secret Key</Label>
              <div className="relative">
                <Input
                  id="secretKey"
                  type={showSecretKey ? "text" : "password"}
                  placeholder="sk_test_xxxxxxxxxxxxxxxxxxxxxxxx"
                  value={settings.secretKey}
                  onChange={(e) => setSettings({ ...settings, secretKey: e.target.value })}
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
              <p className="text-xs text-gray-500">Keep this secret! Never share it publicly.</p>
            </div>
          </div>

          {/* Messages */}
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 p-3 bg-green-50 text-green-600 rounded-lg">
              <CheckCircle className="h-4 w-4" />
              Settings saved successfully!
            </div>
          )}

          {/* Save Button */}
          <Button onClick={handleSave} disabled={loading} className="w-full">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Settings"
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Help Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Need Help?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <h4 className="font-medium">How to get your Paystack API keys:</h4>
            <ol className="list-decimal list-inside space-y-1 text-sm text-gray-600">
              <li>Log in to your Paystack dashboard</li>
              <li>Go to Settings &gt; API Keys & Webhooks</li>
              <li>Copy your Test or Live keys</li>
              <li>Paste them above and save</li>
            </ol>
          </div>
          <Button variant="outline" asChild className="w-full bg-transparent">
            <a href="https://dashboard.paystack.com/#/settings/developer" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-2" />
              Go to Paystack Dashboard
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
