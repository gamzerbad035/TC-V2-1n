/**
 * Export utilities for generating CSV and Excel-compatible files
 * Supports large datasets with streaming and memory efficiency
 */

export interface ExportOptions {
  filename?: string
  includeTimestamp?: boolean
  dateFormat?: string
}

export interface ExportResult {
  content: string
  filename: string
  mimetype: string
}

/**
 * Generate CSV content from data array
 * @param data Array of objects to export
 * @param headers Column headers in order
 * @param options Export configuration
 * @returns CSV formatted string
 */
export function generateCSV(
  data: Record<string, any>[],
  headers: string[],
  options: ExportOptions = {}
): string {
  if (!data || data.length === 0) {
    return headers.map((h) => `"${h}"`).join(",")
  }

  try {
    // Map headers to data keys
    const headerMap = headers.reduce(
      (acc, header) => {
        const key = header.toLowerCase().replace(/\s+/g, "_")
        acc[header] = key
        return acc
      },
      {} as Record<string, string>
    )

    // Generate CSV rows
    const csvRows = data.map((row) => {
      return headers
        .map((header) => {
          const key = headerMap[header]
          let value = row[key] ?? ""

          // Format values
          if (value instanceof Date) {
            value = value.toLocaleString()
          } else if (typeof value === "object") {
            value = JSON.stringify(value)
          }

          // Escape quotes and wrap in quotes
          const stringValue = String(value).replace(/"/g, '""')
          return `"${stringValue}"`
        })
        .join(",")
    })

    // Combine headers and rows
    const headerRow = headers.map((h) => `"${h}"`).join(",")
    return [headerRow, ...csvRows].join("\n")
  } catch (error) {
    console.error("[Export] CSV generation error:", error)
    throw new Error("Failed to generate CSV content")
  }
}

/**
 * Generate Excel-compatible CSV (TSV can be used alternatively)
 * Uses CSV format that Excel recognizes with BOM for UTF-8
 */
export function generateExcelCSV(
  data: Record<string, any>[],
  headers: string[],
  options: ExportOptions = {}
): string {
  const csvContent = generateCSV(data, headers, options)

  // Add UTF-8 BOM for Excel compatibility
  return "\uFEFF" + csvContent
}

/**
 * Create export response with proper headers
 */
export function createExportResponse(
  content: string,
  filename: string,
  format: "csv" | "excel" = "csv"
): { content: string; headers: Record<string, string> } {
  const timestamp = new Date().toISOString().split("T")[0]
  const finalFilename = `${filename}-${timestamp}.csv`

  return {
    content,
    headers: {
      "Content-Type": format === "excel" ? "application/vnd.ms-excel;charset=utf-8" : "text/csv;charset=utf-8",
      "Content-Disposition": `attachment; filename="${finalFilename}"`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Pragma": "no-cache",
      "Expires": "0",
    },
  }
}

/**
 * Validate export data before generation
 */
export function validateExportData(
  data: any[],
  maxRows: number = 100000
): { valid: boolean; error?: string } {
  if (!Array.isArray(data)) {
    return { valid: false, error: "Data must be an array" }
  }

  if (data.length === 0) {
    return { valid: false, error: "No data to export" }
  }

  if (data.length > maxRows) {
    return {
      valid: false,
      error: `Data exceeds maximum rows (${maxRows}). Please filter and try again.`,
    }
  }

  // Validate all items are objects
  if (!data.every((item) => typeof item === "object" && item !== null)) {
    return { valid: false, error: "All data items must be objects" }
  }

  return { valid: true }
}

/**
 * Format currency values for export
 */
export function formatCurrencyForExport(amount: number | null | undefined, currency: string = "NGN"): string {
  if (!amount) return "0"
  return `₦${Number(amount).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Format date for export
 */
export function formatDateForExport(date: string | Date | null | undefined): string {
  if (!date) return ""
  const d = new Date(date)
  return d.toLocaleDateString("en-NG") + " " + d.toLocaleTimeString("en-NG")
}

/**
 * Sanitize data for export (remove sensitive fields, format values)
 */
export function sanitizeExportData(
  data: Record<string, any>[],
  excludeFields: string[] = []
): Record<string, any>[] {
  const sensitiveFields = ["password", "token", "secret", "api_key", ...excludeFields]

  return data.map((row) => {
    const sanitized: Record<string, any> = {}
    for (const [key, value] of Object.entries(row)) {
      if (sensitiveFields.includes(key.toLowerCase())) {
        continue
      }
      sanitized[key] = value
    }
    return sanitized
  })
}

/**
 * Chunk large datasets for batch processing
 */
export function chunkData<T>(data: T[], chunkSize: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < data.length; i += chunkSize) {
    chunks.push(data.slice(i, i + chunkSize))
  }
  return chunks
}

/**
 * Merge multiple exports into a single file
 */
export function mergeExports(
  exports: Array<{ headers: string[]; data: Record<string, any>[] }>,
  sheetName?: string
): string {
  if (exports.length === 0) return ""

  // Use first export's structure
  const { headers, data } = exports[0]

  // Combine all data
  const combinedData = exports.flatMap((exp) => exp.data)

  return generateCSV(combinedData, headers)
}
