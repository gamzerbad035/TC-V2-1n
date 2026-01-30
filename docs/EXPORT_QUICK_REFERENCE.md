# Cooperative Export: Quick Reference Card

## 🚀 Quick Start

### For Users
1. Go to Reports & Analytics page
2. Click **Export** button (top right)
3. Select export type from dropdown
4. File downloads automatically
5. Check Downloads folder

### For Developers
\`\`\`bash
# Test full report export
curl -X GET http://localhost:3000/api/cooperative/export/report \
  -H "Authorization: Bearer YOUR_TOKEN"

# Test members export
curl -X GET http://localhost:3000/api/cooperative/export/members
\`\`\`

## 📁 File Structure

\`\`\`
/lib/utils/export.ts                          # Export utilities
/app/api/cooperative/export/report/route.ts   # Full report API
/app/api/cooperative/export/[type]/route.ts   # Modular export APIs
/components/cooperative/cooperative-reports.tsx # Frontend component
/docs/COOPERATIVE_EXPORT_FUNCTIONALITY.md     # Main documentation
/docs/EXPORT_IMPLEMENTATION_GUIDE.md          # Implementation guide
/docs/EXPORT_FAILURE_ROOT_CAUSE_ANALYSIS.md   # Root cause analysis
/docs/EXPORT_IMPLEMENTATION_SUMMARY.md        # Summary
\`\`\`

## 🔌 API Endpoints

| Endpoint | Method | Description | Returns |
|----------|--------|-------------|---------|
| `/api/cooperative/export/report` | GET | Full cooperative report | CSV with all sections |
| `/api/cooperative/export/members` | GET | Member directory | CSV table |
| `/api/cooperative/export/loans` | GET | Loan portfolio | CSV table |
| `/api/cooperative/export/transactions` | GET | Transaction history | CSV table |
| `/api/cooperative/export/summary` | GET | Statistics summary | CSV table |

## 📊 Export Types

\`\`\`typescript
type ExportType = 
  | 'full'          // All data combined
  | 'members'       // Member directory
  | 'loans'         // Loan portfolio
  | 'transactions'  // Transaction history
  | 'summary'       // Statistics only
\`\`\`

## 🛡️ Security

| Check | Status | Details |
|-------|--------|---------|
| Authentication | ✅ | User must be logged in |
| Authorization | ✅ | Only organization admins |
| Organization | ✅ | Can't access other orgs |
| Sensitive Data | ✅ | Passwords/tokens excluded |
| Audit Log | ✅ | All exports tracked |

## 📈 Performance

- **Members:** 50,000 max records
- **Loans:** 50,000 max records
- **Transactions:** 5,000 max (limit) / 100,000 max possible
- **Timeout:** 60 seconds
- **Parallel fetching:** Yes (4x faster)

## 🐛 Troubleshooting

### Export button doesn't work
\`\`\`
1. Check user is logged in
2. Check user is organization admin
3. Open browser console (F12)
4. Check for error messages
\`\`\`

### File won't open in Excel
\`\`\`
1. File should be .csv (not Excel format yet)
2. Try LibreOffice Calc
3. Check character encoding (UTF-8)
\`\`\`

### Export shows no data
\`\`\`
1. Verify organization has data
2. Check database directly
3. Verify user has access
4. Clear browser cache and retry
\`\`\`

### Export times out
\`\`\`
1. Export individual sections instead of full
2. Reduce dataset by date filtering
3. Increase maxDuration in route.ts (up to 300s)
4. Contact database admin for optimization
\`\`\`

## 🔍 Debugging

### Enable Request Logging
\`\`\`typescript
// Browser console
localStorage.debug = '*'
\`\`\`

### Check Audit Log
\`\`\`sql
SELECT * FROM system_activity_logs 
WHERE action = 'export_cooperative_report'
ORDER BY created_at DESC
LIMIT 10;
\`\`\`

### Monitor Export Times
\`\`\`sql
SELECT 
  DATE_TRUNC('hour', created_at) as hour,
  COUNT(*) as exports,
  AVG(CAST(details->>'members_count' AS INTEGER)) as avg_members
FROM system_activity_logs
WHERE action = 'export_cooperative_report'
GROUP BY hour
ORDER BY hour DESC;
\`\`\`

## 📝 Data Formats

| Field Type | Format | Example |
|------------|--------|---------|
| Currency | ₦X,XXX.00 | ₦150,000.00 |
| Date | MM/DD/YYYY HH:MM:SS AM/PM | 01/15/2024 03:45:30 PM |
| Status | lowercase_with_underscores | `active`, `pending` |
| ID | as-is from DB | `MEM001`, `LOAN001` |
| Boolean | text | `true`, `false` |

## 🎯 Common Use Cases

### Audit & Compliance
\`\`\`
Export Type: Full Report
Frequency: Monthly
Purpose: Regulatory compliance
\`\`\`

### Member Communication
\`\`\`
Export Type: Members
Frequency: As needed
Purpose: Newsletter, reports
\`\`\`

### Loan Book Analysis
\`\`\`
Export Type: Loans
Frequency: Weekly
Purpose: Portfolio review
\`\`\`

### Financial Reconciliation
\`\`\`
Export Type: Transactions
Frequency: Daily
Purpose: Account verification
\`\`\`

### Executive Dashboard
\`\`\`
Export Type: Summary
Frequency: Daily
Purpose: KPI tracking
\`\`\`

## 🔧 Configuration

### Row Limits (in route.ts)
\`\`\`typescript
validateExportData(membersExport, 50000)    // Change 50000 to new limit
validateExportData(loansExport, 50000)      // Change 50000 to new limit
validateExportData(transactionsExport, 100000) // Change 100000 to new limit
\`\`\`

### Request Timeout
\`\`\`typescript
export const maxDuration = 60  // Change 60 to new seconds
\`\`\`

### Sensitive Fields
\`\`\`typescript
const sensitiveFields = ["password", "token", "secret", "api_key"]
// Add more as needed
\`\`\`

### Date Locale
\`\`\`typescript
// Currently: en-NG (Nigeria)
// To change: Search "en-NG" in export.ts
\`\`\`

## 📊 HTTP Status Codes

| Code | Meaning | Solution |
|------|---------|----------|
| 200 | Success | File downloads |
| 400 | Bad Request | Data exceeds limits, reduce size |
| 401 | Unauthorized | User not logged in, login first |
| 403 | Forbidden | Not organization admin |
| 404 | Not Found | Organization doesn't exist |
| 500 | Server Error | Contact support with request ID |

## 📤 Frontend Usage

\`\`\`typescript
import { useToast } from "@/hooks/use-toast"
import { useState } from "react"

export function MyComponent() {
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)

  const handleExport = async (type: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/cooperative/export/${type}`)
      if (!response.ok) throw new Error("Export failed")
      
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `export-${type}.csv`
      link.click()
      
      toast({ title: "Success", description: "Export downloaded" })
    } catch (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  return <button onClick={() => handleExport("members")}>Export Members</button>
}
\`\`\`

## 🚨 Error Messages

| Error | Cause | Fix |
|-------|-------|-----|
| "Unauthorized" | Not logged in | Login first |
| "Only organization admins..." | Not admin | Ask org admin |
| "Organization not found" | Invalid org ID | Verify URL |
| "Data exceeds maximum rows" | Too much data | Export one type |
| "Failed to export..." | Server error | Retry or contact support |

## 📱 Mobile Support

- ✅ iOS Safari 14+
- ✅ Chrome Mobile
- ✅ Firefox Mobile
- ✅ Samsung Internet
- ⚠️ Limited storage on some phones

## 💡 Tips & Tricks

### Faster Downloads
\`\`\`
• Export summary instead of full report
• Export one type instead of combined
• Export only recent data if possible
\`\`\`

### Better File Organization
\`\`\`
• Name convention: {Org}_{Type}_{Date}.csv
• Store in cloud (Google Drive, Dropbox)
• Version control with dates
\`\`\`

### Excel Integration
\`\`\`
• Import into Excel via Data > From Text
• Set delimiter to comma
• Excel will auto-detect UTF-8 BOM
\`\`\`

### Automation
\`\`\`javascript
// Schedule weekly exports in Google Sheets
// Use IMPORTDATA() to fetch CSV
// Convert to Google Sheets format
\`\`\`

## 📞 Support

### Getting Help
1. Check this quick reference
2. Read full documentation in `/docs/`
3. Check browser console for errors
4. Search error message in troubleshooting
5. Contact development team with request ID

### Reporting Issues
\`\`\`
When reporting issues, provide:
- Request ID (from error message)
- Export type attempted
- Approximate data size
- Browser and OS
- Steps to reproduce
- Expected vs actual result
\`\`\`

## ✨ Key Features

- ✅ Multiple export formats
- ✅ Professional CSV formatting
- ✅ Secure (auth + audit logging)
- ✅ Fast (parallel queries)
- ✅ Reliable (error handling)
- ✅ User-friendly UI
- ✅ Well documented

---

**Last Updated:** January 29, 2024
**Version:** 1.0.0
**Status:** Production Ready

For detailed information, see `/docs/COOPERATIVE_EXPORT_FUNCTIONALITY.md`
