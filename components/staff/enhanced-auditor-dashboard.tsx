"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { 
  Download,
  Search,
  Shield,
  Activity,
  DollarSign,
  Users,
  FileText,
  RefreshCw,
  Filter
} from "lucide-react"

type AuditLog = {
  id: string
  action_type: string
  actor_type: string
  actor_name: string
  target_type: string
  target_id: string
  details: any
  ip_address: string
  created_at: string
}

type LoginHistory = {
  id: string
  user_type: string
  user_email: string
  user_name: string
  ip_address: string
  user_agent: string
  status: string
  created_at: string
}

type Transaction = {
  id: string
  transaction_type: string
  amount: number
  description: string
  status: string
  created_at: string
  created_by_name: string
  member_name: string
}

export function EnhancedAuditorDashboard() {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loginHistory, setLoginHistory] = useState<LoginHistory[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterType, setFilterType] = useState("all")
  const [dateRange, setDateRange] = useState("7days")
  const { toast } = useToast()

  useEffect(() => {
    fetchData()
  }, [dateRange, filterType])

  const fetchData = async () => {
    try {
      const [logsRes, loginRes, transRes] = await Promise.all([
        fetch(`/api/staff/audit-logs?dateRange=${dateRange}&filterType=${filterType}`, { 
          credentials: "include" 
        }),
        fetch(`/api/staff/login-history?dateRange=${dateRange}`, { 
          credentials: "include" 
        }),
        fetch(`/api/staff/audit-transactions?dateRange=${dateRange}`, { 
          credentials: "include" 
        }),
      ])

      if (logsRes.ok) {
        const data = await logsRes.json()
        setAuditLogs(data.logs || [])
      }

      if (loginRes.ok) {
        const data = await loginRes.json()
        setLoginHistory(data.history || [])
      }

      if (transRes.ok) {
        const data = await transRes.json()
        setTransactions(data.transactions || [])
      }
    } catch (error) {
      console.error("[v0] Audit data fetch error:", error)
      toast({
        title: "Error",
        description: "Failed to load audit data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const exportToExcel = async (dataType: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/staff/export/${dataType}?dateRange=${dateRange}&filterType=${filterType}`, {
        credentials: "include",
      })

      if (!response.ok) {
        throw new Error("Export failed")
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${dataType}_${new Date().toISOString().split('T')[0]}.xlsx`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast({
        title: "Success",
        description: `${dataType} data exported successfully`,
      })
    } catch (error) {
      console.error("[v0] Export error:", error)
      toast({
        title: "Error",
        description: "Failed to export data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getActionBadgeColor = (actionType: string) => {
    if (actionType.includes("create") || actionType.includes("approve")) return "default"
    if (actionType.includes("delete") || actionType.includes("reject")) return "destructive"
    if (actionType.includes("update") || actionType.includes("edit")) return "secondary"
    return "outline"
  }

  const filteredLogs = auditLogs.filter(log => {
    const searchLower = searchTerm.toLowerCase()
    return (
      log.action_type.toLowerCase().includes(searchLower) ||
      log.actor_name?.toLowerCase().includes(searchLower) ||
      log.target_type?.toLowerCase().includes(searchLower)
    )
  })

  const filteredLogins = loginHistory.filter(login => {
    const searchLower = searchTerm.toLowerCase()
    return (
      login.user_email?.toLowerCase().includes(searchLower) ||
      login.user_name?.toLowerCase().includes(searchLower) ||
      login.user_type?.toLowerCase().includes(searchLower)
    )
  })

  const filteredTransactions = transactions.filter(trans => {
    const searchLower = searchTerm.toLowerCase()
    return (
      trans.description?.toLowerCase().includes(searchLower) ||
      trans.transaction_type?.toLowerCase().includes(searchLower) ||
      trans.member_name?.toLowerCase().includes(searchLower)
    )
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Audit Dashboard</h2>
          <p className="text-muted-foreground">Comprehensive system logging and monitoring</p>
        </div>
        <Button onClick={() => fetchData()} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search logs..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Action Type</label>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actions</SelectItem>
                  <SelectItem value="loan">Loan Actions</SelectItem>
                  <SelectItem value="member">Member Actions</SelectItem>
                  <SelectItem value="transaction">Transactions</SelectItem>
                  <SelectItem value="auth">Authentication</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Date Range</label>
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="7days">Last 7 Days</SelectItem>
                  <SelectItem value="30days">Last 30 Days</SelectItem>
                  <SelectItem value="90days">Last 90 Days</SelectItem>
                  <SelectItem value="all">All Time</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Actions</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{auditLogs.length}</div>
            <p className="text-xs text-muted-foreground">System activities</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Login Sessions</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loginHistory.length}</div>
            <p className="text-xs text-muted-foreground">Authentication events</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Transactions</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{transactions.length}</div>
            <p className="text-xs text-muted-foreground">Financial operations</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Value</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(transactions.reduce((sum, t) => sum + t.amount, 0))}
            </div>
            <p className="text-xs text-muted-foreground">Transaction volume</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="system-logs" className="w-full">
        <TabsList>
          <TabsTrigger value="system-logs">System Logs</TabsTrigger>
          <TabsTrigger value="login-history">Login History</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
        </TabsList>

        <TabsContent value="system-logs" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => exportToExcel("audit-logs")} disabled={loading}>
              <Download className="w-4 h-4 mr-2" />
              Export to Excel
            </Button>
          </div>

          {filteredLogs.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Shield className="w-12 h-12 text-muted-foreground mb-4" />
                <p className="text-lg font-medium">No audit logs found</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredLogs.map((log) => (
                <Card key={log.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={getActionBadgeColor(log.action_type)}>
                            {log.action_type.replace(/_/g, " ").toUpperCase()}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {formatDate(log.created_at)}
                          </span>
                        </div>

                        <div className="space-y-1 text-sm">
                          <p>
                            <span className="font-medium">Actor:</span> {log.actor_name} ({log.actor_type})
                          </p>
                          <p>
                            <span className="font-medium">Target:</span> {log.target_type} (ID: {log.target_id})
                          </p>
                          {log.ip_address && (
                            <p>
                              <span className="font-medium">IP:</span> {log.ip_address}
                            </p>
                          )}
                          {log.details && (
                            <details className="mt-2">
                              <summary className="cursor-pointer text-blue-600 hover:underline">
                                View Details
                              </summary>
                              <pre className="mt-2 p-2 bg-muted rounded text-xs overflow-auto">
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            </details>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="login-history" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => exportToExcel("login-history")} disabled={loading}>
              <Download className="w-4 h-4 mr-2" />
              Export to Excel
            </Button>
          </div>

          {filteredLogins.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="w-12 h-12 text-muted-foreground mb-4" />
                <p className="text-lg font-medium">No login history found</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredLogins.map((login) => (
                <Card key={login.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={login.status === "success" ? "default" : "destructive"}>
                            {login.status.toUpperCase()}
                          </Badge>
                          <Badge variant="outline">{login.user_type}</Badge>
                          <span className="text-sm text-muted-foreground">
                            {formatDate(login.created_at)}
                          </span>
                        </div>

                        <div className="space-y-1 text-sm">
                          <p>
                            <span className="font-medium">User:</span> {login.user_name || login.user_email}
                          </p>
                          <p>
                            <span className="font-medium">Email:</span> {login.user_email}
                          </p>
                          <p>
                            <span className="font-medium">IP Address:</span> {login.ip_address}
                          </p>
                          {login.user_agent && (
                            <p className="text-xs text-muted-foreground truncate">
                              <span className="font-medium">Device:</span> {login.user_agent}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="transactions" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => exportToExcel("transactions")} disabled={loading}>
              <Download className="w-4 h-4 mr-2" />
              Export to Excel
            </Button>
          </div>

          {filteredTransactions.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <DollarSign className="w-12 h-12 text-muted-foreground mb-4" />
                <p className="text-lg font-medium">No transactions found</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredTransactions.map((trans) => (
                <Card key={trans.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={trans.status === "completed" ? "default" : "secondary"}>
                            {trans.transaction_type.replace(/_/g, " ").toUpperCase()}
                          </Badge>
                          <span className="text-lg font-bold">
                            {formatCurrency(trans.amount)}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {formatDate(trans.created_at)}
                          </span>
                        </div>

                        <div className="space-y-1 text-sm">
                          <p>{trans.description}</p>
                          {trans.member_name && (
                            <p>
                              <span className="font-medium">Member:</span> {trans.member_name}
                            </p>
                          )}
                          {trans.created_by_name && (
                            <p>
                              <span className="font-medium">Processed by:</span> {trans.created_by_name}
                            </p>
                          )}
                          <Badge variant="outline" className="text-xs">
                            {trans.status}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
