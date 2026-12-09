"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import {
  Dialog,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  PiggyBank,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Pause,
  Play,
  X,
  TrendingUp,
  Calendar,
} from "lucide-react"
import { toast } from "sonner"
import { SavingsProgramEnrollmentForm } from "./savings-program-enrollment-form"

interface SavingsProgram {
  id: string
  name: string
  description: string
  target_amount: number
  minimum_contribution: number
  status: string
  isEnrolled: boolean
  enrollment?: {
    id: string
    contribution_amount: number
    contribution_frequency: string
    total_contributed: number
    status: string
    next_contribution_date: string
  }
}

export function MemberSavingsPrograms() {
  const [programs, setPrograms] = useState<SavingsProgram[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProgram, setSelectedProgram] = useState<SavingsProgram | null>(null)
  const [showEnrollDialog, setShowEnrollDialog] = useState(false)

  useEffect(() => {
    fetchPrograms()
  }, [])

  const fetchPrograms = async () => {
    try {
      const res = await fetch("/api/member/savings-programs", { credentials: "include" })
      const data = await res.json()

      if (res.ok) {
        setPrograms(data.programs || [])
      } else {
        toast.error(data.error || "Failed to load programs")
      }
    } catch (error) {
      console.error("Error fetching programs:", error)
      toast.error("Failed to load savings programs")
    } finally {
      setLoading(false)
    }
  }

  const handleEnrollClick = (program: SavingsProgram) => {
    setSelectedProgram(program)
    setShowEnrollDialog(true)
  }

  const handleUpdateEnrollment = async (enrollmentId: string, action: "pause" | "resume" | "cancel") => {
    try {
      const res = await fetch(`/api/member/savings-programs/${enrollmentId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })

      const data = await res.json()

      if (res.ok) {
        toast.success(data.message || `Enrollment ${action}ed`)
        fetchPrograms()
      } else {
        toast.error(data.error || "Failed to update enrollment")
      }
    } catch (error) {
      console.error("Error updating enrollment:", error)
      toast.error("Failed to update enrollment")
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-[#0055E7]" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {programs.length === 0 && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No Programs Available</AlertTitle>
          <AlertDescription>
            Your cooperative hasn&apos;t created any savings programs yet.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4">
        {programs.map((program) => (
          <Card key={program.id} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <CardTitle className="flex items-center gap-2">
                    <PiggyBank className="h-5 w-5 text-[#0055E7]" />
                    {program.name}
                  </CardTitle>
                  <CardDescription className="mt-2">{program.description}</CardDescription>
                </div>
                {program.isEnrolled && (
                  <div className="bg-green-100 px-3 py-1 rounded-full">
                    <p className="text-xs font-semibold text-green-700">Enrolled</p>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <p className="text-sm text-gray-600">Target Amount</p>
                  <p className="text-lg font-semibold">₦{program.target_amount?.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Minimum Contribution</p>
                  <p className="text-lg font-semibold">₦{program.minimum_contribution?.toLocaleString() || "N/A"}</p>
                </div>
              </div>

              {program.isEnrolled && program.enrollment ? (
                <div className="space-y-3 bg-blue-50 p-4 rounded-lg">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-600">Contribution Amount</p>
                      <p className="font-semibold">₦{program.enrollment.contribution_amount.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Frequency</p>
                      <p className="font-semibold capitalize">{program.enrollment.contribution_frequency}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Total Contributed</p>
                      <p className="font-semibold">₦{program.enrollment.total_contributed.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Next Contribution</p>
                      <p className="font-semibold flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        {new Date(program.enrollment.next_contribution_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {program.enrollment.status === "active" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleUpdateEnrollment(program.enrollment!.id, "pause")}
                      >
                        <Pause className="h-4 w-4 mr-2" />
                        Pause
                      </Button>
                    ) : program.enrollment.status === "paused" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleUpdateEnrollment(program.enrollment!.id, "resume")}
                      >
                        <Play className="h-4 w-4 mr-2" />
                        Resume
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleUpdateEnrollment(program.enrollment!.id, "cancel")}
                    >
                      <X className="h-4 w-4 mr-2" />
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  className="w-full bg-[#0055E7] hover:bg-[#0044B8]"
                  onClick={() => handleEnrollClick(program)}
                >
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Enroll Now
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Enrollment Dialog */}
      <Dialog open={showEnrollDialog} onOpenChange={setShowEnrollDialog}>
        <DialogTrigger asChild>
          {/* Hidden trigger - we use direct state control instead */}
        </DialogTrigger>
        {selectedProgram && (
          <SavingsProgramEnrollmentForm
            program={selectedProgram}
            onClose={() => setShowEnrollDialog(false)}
            onSuccess={() => {
              setShowEnrollDialog(false)
              fetchPrograms()
            }}
          />
        )}
      </Dialog>
    </div>
  )
}

