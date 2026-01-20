"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import { Plus, Send, Bell, AlertTriangle, Megaphone, Mail } from "lucide-react"

interface Broadcast {
  id: string
  title: string
  message: string
  message_type: "announcement" | "reminder" | "alert" | "newsletter"
  target_audience: string
  send_email: boolean
  status: "draft" | "scheduled" | "sent" | "cancelled"
  sent_at: string | null
  created_at: string
}

interface BroadcastManagementProps {
  broadcasts: Broadcast[]
  organizations: { id: string; name: string; email: string }[]
  userId: string
}

const typeIcons = {
  announcement: Megaphone,
  reminder: Bell,
  alert: AlertTriangle,
  newsletter: Mail,
}

export function BroadcastManagement({
  broadcasts: initialBroadcasts,
  organizations,
  userId,
}: BroadcastManagementProps) {
  const [broadcasts, setBroadcasts] = useState(initialBroadcasts)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [formData, setFormData] = useState({
    title: "",
    message: "",
    message_type: "announcement" as const,
    target_audience: "all",
    send_email: false,
  })

  const handleCreate = async () => {
    if (!formData.title || !formData.message) {
      toast.error("Please fill title and message")
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch("/api/admin/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, sender_id: userId, is_system_wide: true }),
      })

      if (!response.ok) throw new Error("Failed to create broadcast")

      const data = await response.json()
      setBroadcasts([data.broadcast, ...broadcasts])
      setIsCreateOpen(false)
      setFormData({ title: "", message: "", message_type: "announcement", target_audience: "all", send_email: false })
      toast.success("Broadcast created and sent!")
    } catch (error) {
      toast.error("Failed to create broadcast")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Broadcasts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{broadcasts.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {broadcasts.filter((b) => b.status === "sent").length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Cooperatives</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{organizations.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Draft</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {broadcasts.filter((b) => b.status === "draft").length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Broadcasts List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>All Broadcasts</CardTitle>
              <CardDescription>System-wide announcements to cooperatives</CardDescription>
            </div>
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  New Broadcast
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Create Broadcast</DialogTitle>
                  <DialogDescription>Send an announcement to all cooperatives</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Title *</Label>
                    <Input
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Important Announcement"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Message *</Label>
                    <Textarea
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Write your message here..."
                      rows={4}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <Select
                      value={formData.message_type}
                      onValueChange={(value: any) => setFormData({ ...formData, message_type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="announcement">Announcement</SelectItem>
                        <SelectItem value="reminder">Reminder</SelectItem>
                        <SelectItem value="alert">Alert</SelectItem>
                        <SelectItem value="newsletter">Newsletter</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Send Email</Label>
                      <p className="text-xs text-muted-foreground">Also send via email to admins</p>
                    </div>
                    <Switch
                      checked={formData.send_email}
                      onCheckedChange={(checked) => setFormData({ ...formData, send_email: checked })}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreate} disabled={isLoading}>
                    <Send className="mr-2 h-4 w-4" />
                    {isLoading ? "Sending..." : "Send Broadcast"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {broadcasts.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              No broadcasts yet. Create your first announcement.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {broadcasts.map((broadcast) => {
                  const TypeIcon = typeIcons[broadcast.message_type]
                  return (
                    <TableRow key={broadcast.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{broadcast.title}</p>
                          <p className="max-w-xs truncate text-xs text-muted-foreground">{broadcast.message}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="gap-1">
                          <TypeIcon className="h-3 w-3" />
                          {broadcast.message_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={broadcast.status === "sent" ? "default" : "secondary"}>
                          {broadcast.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {broadcast.send_email ? (
                          <Badge variant="outline" className="text-green-600">
                            Yes
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">No</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(broadcast.sent_at || broadcast.created_at).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
