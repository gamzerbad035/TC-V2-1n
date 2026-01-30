"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  PiggyBank,
  Plus,
  Users,
  TrendingUp,
  Calendar,
  Lock,
  Unlock,
  Edit,
  Eye,
  Loader2,
  AlertCircle,
  CheckCircle,
} from "lucide-react"
import { toast } from "sonner"

interface SavingsProgram {
  id: string
  program_name: string
  description?: string
  program_type: string
  min_contribution: number
  max_contribution?: number
  target_amount?: number
  interest_rate: number
  contribution_frequency: string
  duration_months?: number
  maturity_date?: string
  allow_early_withdrawal: boolean
  withdrawal_penalty_percent: number
  lock_until_maturity: boolean
  requires_approval: boolean
  max_participants?: number
  enrollment_deadline?: string
  status: string
  active_enrollments?: number
  total_balance?: number
  created_at: string
}

export function CooperativeSavingsProgramsManager() {
  const [programs, setPrograms] = useState<SavingsProgram[]>([])
  const [loading, setLoading] = useState(true)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false)
  const [selectedProgram, setSelectedProgram] = useState<SavingsProgram | null>(null)
  const [processing, setProcessing] = useState(false)

  const [newProgram, setNewProgram] = useState({
    program_name: "",
    description: "",
    program_type: "voluntary",
    min_contribution: "",
    max_contribution: "",
    target_amount: "",
    interest_rate: "",
    contribution_frequency: "monthly",
    duration_months: "",
    maturity_date: "",
    allow_early_withdrawal: true,
    withdrawal_penalty_percent: "",
    lock_until_maturity: false,
    requires_approval: false,
    max_participants: "",
    enrollment_deadline: "",
  })

  useEffect(() => {
    fetchPrograms()
  }, [])

  const fetchPrograms = async () => {
    try {
      const res = await fetch("/api/cooperative/savings-programs", { credentials: "include" })
      const data = await res.json()

      if (res.ok) {
        setPrograms(data.programs || [])
      }
    } catch (error) {
      console.error("[v0] Error fetching programs:", error)
      toast.error("Failed to load savings programs")
    } finally {
      setLoading(false)
    }
  }

  const handleCreateProgram = async () => {
    if (!newProgram.program_name || !newProgram.contribution_frequency) {
      toast.error("Please provide program name and contribution frequency")
      return
    }

    setProcessing(true)
    try {
      const res = await fetch("/api/cooperative/savings-programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          program_name: newProgram.program_name,
          description: newProgram.description,
          program_type: newProgram.program_type,
          min_contribution: newProgram.min_contribution ? Number(newProgram.min_contribution) : 0,
          max_contribution: newProgram.max_contribution ? Number(newProgram.max_contribution) : null,
          target_amount: newProgram.target_amount ? Number(newProgram.target_amount) : null,
          interest_rate: newProgram.interest_rate ? Number(newProgram.interest_rate) : 0,
          contribution_frequency: newProgram.contribution_frequency,
          duration_months: newProgram.duration_months ? Number(newProgram.duration_months) : null,
          maturity_date: newProgram.maturity_date || null,
          allow_early_withdrawal: newProgram.allow_early_withdrawal,
          withdrawal_penalty_percent: newProgram.withdrawal_penalty_percent
            ? Number(newProgram.withdrawal_penalty_percent)
            : 0,
          lock_until_maturity: newProgram.lock_until_maturity,
          requires_approval: newProgram.requires_approval,
          max_participants: newProgram.max_participants ? Number(newProgram.max_participants) : null,
          enrollment_deadline: newProgram.enrollment_deadline || null,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || "Failed to create program")
        return
      }

      toast.success("Savings program created successfully!")
      setCreateDialogOpen(false)
      setNewProgram({
        program_name: "",
        description: "",
        program_type: "voluntary",
        min_contribution: "",
        max_contribution: "",
        target_amount: "",
        interest_rate: "",
        contribution_frequency: "monthly",
        duration_months: "",
        maturity_date: "",
        allow_early_withdrawal: true,
        withdrawal_penalty_percent: "",
        lock_until_maturity: false,
        requires_approval: false,
        max_participants: "",
        enrollment_deadline: "",
      })
      fetchPrograms()
    } catch (error) {
      toast.error("An error occurred")
    } finally {
      setProcessing(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      active: "default",
      inactive: "secondary",
      closed: "destructive",
      completed: "outline",
    }
    return <Badge variant={variants[status] || "secondary"}>{status}</Badge>
  }

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      voluntary: "Voluntary",
      mandatory: "Mandatory",
      target_based: "Target Based",
    }
    return labels[type] || type
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <PiggyBank className="h-8 w-8 text-primary" />
            Savings Programs
          </h1>
          <p className="text-muted-foreground">Create and manage savings programs for your members</p>
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <Button onClick={() => setCreateDialogOpen(true)} size="lg">
            <Plus className="h-5 w-5 mr-2" />
            Create Program
          </Button>
          <DialogContent className="max-w-2xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle>Create Savings Program</DialogTitle>
              <DialogDescription>Set up a new savings program for members to join</DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[calc(90vh-180px)] pr-4">
              <div className="space-y-6 py-4">
                {/* Basic Information */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Basic Information</h3>
                  <div className="space-y-2">
                    <Label>Program Name *</Label>
                    <Input
                      placeholder="e.g., Christmas Savings 2024"
                      value={newProgram.program_name}
                      onChange={(e) => setNewProgram({ ...newProgram, program_name: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Describe the purpose and benefits of this savings program"
                      value={newProgram.description}
                      onChange={(e) => setNewProgram({ ...newProgram, description: e.target.value })}
                      rows={3}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Program Type *</Label>
                      <Select value={newProgram.program_type} onValueChange={(value) => setNewProgram({ ...newProgram, program_type: value })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="voluntary">Voluntary</SelectItem>
                          <SelectItem value="mandatory">Mandatory</SelectItem>
                          <SelectItem value="target_based">Target Based</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Contribution Frequency *</Label>
                      <Select
                        value={newProgram.contribution_frequency}
                        onValueChange={(value) => setNewProgram({ ...newProgram, contribution_frequency: value })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                          <SelectItem value="quarterly">Quarterly</SelectItem>
                          <SelectItem value="yearly">Yearly</SelectItem>
                          <SelectItem value="flexible">Flexible</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Financial Settings */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Financial Settings</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Minimum Contribution (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="0"
                        value={newProgram.min_contribution}
                        onChange={(e) => setNewProgram({ ...newProgram, min_contribution: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Maximum Contribution (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="No limit"
                        value={newProgram.max_contribution}
                        onChange={(e) => setNewProgram({ ...newProgram, max_contribution: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Target Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Optional"
                        value={newProgram.target_amount}
                        onChange={(e) => setNewProgram({ ...newProgram, target_amount: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Interest Rate (%)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        placeholder="0"
                        value={newProgram.interest_rate}
                        onChange={(e) => setNewProgram({ ...newProgram, interest_rate: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Duration Settings */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Duration & Deadlines</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Duration (Months)</Label>
                      <Input
                        type="number"
                        placeholder="Optional"
                        value={newProgram.duration_months}
                        onChange={(e) => setNewProgram({ ...newProgram, duration_months: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Maturity Date</Label>
                      <Input
                        type="date"
                        value={newProgram.maturity_date}
                        onChange={(e) => setNewProgram({ ...newProgram, maturity_date: e.target.value })}
                        min={new Date().toISOString().split("T")[0]}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Enrollment Deadline</Label>
                      <Input
                        type="date"
                        value={newProgram.enrollment_deadline}
                        onChange={(e) => setNewProgram({ ...newProgram, enrollment_deadline: e.target.value })}
                        min={new Date().toISOString().split("T")[0]}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Max Participants</Label>
                      <Input
                        type="number"
                        placeholder="Unlimited"
                        value={newProgram.max_participants}
                        onChange={(e) => setNewProgram({ ...newProgram, max_participants: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Withdrawal Settings */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Withdrawal Settings</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label>Allow Early Withdrawal</Label>
                        <p className="text-xs text-muted-foreground">Members can request early withdrawal before maturity</p>
                      </div>
                      <Switch
                        checked={newProgram.allow_early_withdrawal}
                        onCheckedChange={(checked) => setNewProgram({ ...newProgram, allow_early_withdrawal: checked })}
                      />
                    </div>

                    {newProgram.allow_early_withdrawal && (
                      <div className="space-y-2">
                        <Label>Withdrawal Penalty (%)</Label>
                        <Input
                          type="number"
                          step="0.1"
                          placeholder="0"
                          value={newProgram.withdrawal_penalty_percent}
                          onChange={(e) => setNewProgram({ ...newProgram, withdrawal_penalty_percent: e.target.value })}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label>Lock Until Maturity</Label>
                        <p className="text-xs text-muted-foreground">Prevent all withdrawals until maturity date</p>
                      </div>
                      <Switch
                        checked={newProgram.lock_until_maturity}
                        onCheckedChange={(checked) => setNewProgram({ ...newProgram, lock_until_maturity: checked })}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Enrollment Settings */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Enrollment Settings</h3>
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Requires Admin Approval</Label>
                      <p className="text-xs text-muted-foreground">Members must wait for approval to join</p>
                    </div>
                    <Switch
                      checked={newProgram.requires_approval}
                      onCheckedChange={(checked) => setNewProgram({ ...newProgram, requires_approval: checked })}
                    />
                  </div>
                </div>
              </div>
            </ScrollArea>
            <DialogFooter className="border-t pt-4">
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={processing}>
                Cancel
              </Button>
              <Button onClick={handleCreateProgram} disabled={processing}>
                {processing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Create Program
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Programs Grid */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : programs.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="text-center py-12">
            <PiggyBank className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No Savings Programs Yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Create your first savings program for members to join and start saving
            </p>
            <Button onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create First Program
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {programs.map((program) => (
            <Card key={program.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      {program.lock_until_maturity ? <Lock className="h-4 w-4 text-yellow-600" /> : <Unlock className="h-4 w-4 text-green-600" />}
                      {program.program_name}
                    </CardTitle>
                    <CardDescription className="mt-1 line-clamp-2">{program.description || "No description"}</CardDescription>
                  </div>
                  {getStatusBadge(program.status)}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-green-50 rounded-lg">
                    <p className="text-xs text-muted-foreground">Total Balance</p>
                    <p className="text-lg font-bold text-green-700">{formatCurrency(program.total_balance || 0)}</p>
                  </div>
                  <div className="p-3 bg-blue-50 rounded-lg">
                    <p className="text-xs text-muted-foreground">Participants</p>
                    <p className="text-lg font-bold text-blue-700 flex items-center gap-1">
                      <Users className="h-4 w-4" />
                      {program.active_enrollments || 0}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Type:</span>
                    <span className="font-medium">{getTypeLabel(program.program_type)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Frequency:</span>
                    <span className="font-medium capitalize">{program.contribution_frequency}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Interest Rate:</span>
                    <span className="font-medium">{program.interest_rate}%</span>
                  </div>
                  {program.maturity_date && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Maturity:</span>
                      <span className="font-medium flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDate(program.maturity_date)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {program.allow_early_withdrawal && (
                    <Badge variant="outline" className="text-xs">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Early Withdrawal
                    </Badge>
                  )}
                  {program.requires_approval && (
                    <Badge variant="outline" className="text-xs">
                      <AlertCircle className="h-3 w-3 mr-1" />
                      Requires Approval
                    </Badge>
                  )}
                  {program.interest_rate > 0 && (
                    <Badge variant="outline" className="text-xs bg-green-50">
                      <TrendingUp className="h-3 w-3 mr-1" />
                      {program.interest_rate}% Interest
                    </Badge>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1">
                  <Eye className="h-4 w-4 mr-1" />
                  View Details
                </Button>
                <Button variant="outline" size="sm" className="flex-1">
                  <Edit className="h-4 w-4 mr-1" />
                  Edit
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
