// IndexedDB utilities for offline data storage

interface OfflineDataItem {
  id?: number
  url: string
  method: string
  headers: Record<string, string>
  body: string
  timestamp: number
  type: "contribution" | "member" | "loan" | "repayment" | "wallet" | "other"
  retryCount?: number
}

const DB_NAME = "TrustCoopDB"
const DB_VERSION = 2
const STORE_NAME = "offline_data"
const MAX_RETRY_COUNT = 3

export async function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onerror = () => {
      console.error("[v0] Failed to open IndexedDB:", request.error)
      reject(request.error)
    }

    request.onsuccess = () => {
      console.log("[v0] IndexedDB opened successfully")
      resolve(request.result)
    }

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result

      if (db.objectStoreNames.contains(STORE_NAME)) {
        db.deleteObjectStore(STORE_NAME)
      }

      const store = db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true })
      store.createIndex("timestamp", "timestamp", { unique: false })
      store.createIndex("type", "type", { unique: false })
      store.createIndex("retryCount", "retryCount", { unique: false })

      console.log("[v0] IndexedDB schema upgraded")
    }
  })
}

export async function saveOfflineData(data: Omit<OfflineDataItem, "id">): Promise<number> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite")
      const store = transaction.objectStore(STORE_NAME)

      const dataWithRetry = { ...data, retryCount: 0 }
      const request = store.add(dataWithRetry)

      request.onerror = () => {
        console.error("[v0] Failed to save offline data:", request.error)
        reject(request.error)
      }
      request.onsuccess = () => {
        console.log("[v0] Offline data saved, ID:", request.result)
        resolve(request.result as number)
      }
    })
  } catch (error) {
    console.error("[v0] Error in saveOfflineData:", error)
    throw error
  }
}

export async function getAllOfflineData(): Promise<OfflineDataItem[]> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readonly")
      const store = transaction.objectStore(STORE_NAME)
      const request = store.getAll()

      request.onerror = () => {
        console.error("[v0] Failed to get offline data:", request.error)
        reject(request.error)
      }
      request.onsuccess = () => {
        console.log("[v0] Retrieved", request.result.length, "offline items")
        resolve(request.result)
      }
    })
  } catch (error) {
    console.error("[v0] Error in getAllOfflineData:", error)
    return []
  }
}

export async function deleteOfflineData(id: number): Promise<void> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite")
      const store = transaction.objectStore(STORE_NAME)
      const request = store.delete(id)

      request.onerror = () => {
        console.error("[v0] Failed to delete offline data:", request.error)
        reject(request.error)
      }
      request.onsuccess = () => {
        console.log("[v0] Deleted offline data, ID:", id)
        resolve()
      }
    })
  } catch (error) {
    console.error("[v0] Error in deleteOfflineData:", error)
    throw error
  }
}

export async function syncOfflineData(): Promise<{ synced: number; failed: number }> {
  const offlineData = await getAllOfflineData()
  let synced = 0
  let failed = 0

  console.log("[v0] Starting sync for", offlineData.length, "items")

  for (const item of offlineData) {
    try {
      if (item.retryCount && item.retryCount >= MAX_RETRY_COUNT) {
        console.log("[v0] Item", item.id, "exceeded max retries, skipping")
        failed++
        continue
      }

      const response = await fetch(item.url, {
        method: item.method,
        headers: item.headers,
        body: item.body,
      })

      if (response.ok && item.id) {
        await deleteOfflineData(item.id)
        synced++
        console.log("[v0] Synced item", item.id, "successfully")
      } else if (item.id) {
        await updateRetryCount(item.id, (item.retryCount || 0) + 1)
        failed++
        console.log("[v0] Failed to sync item", item.id, "- Status:", response.status)
      }
    } catch (error) {
      if (item.id) {
        await updateRetryCount(item.id, (item.retryCount || 0) + 1)
      }
      failed++
      console.error("[v0] Error syncing item", item.id, ":", error)
    }
  }

  console.log("[v0] Sync complete - Synced:", synced, "Failed:", failed)
  return { synced, failed }
}

async function updateRetryCount(id: number, retryCount: number): Promise<void> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite")
      const store = transaction.objectStore(STORE_NAME)
      const getRequest = store.get(id)

      getRequest.onsuccess = () => {
        const data = getRequest.result
        if (data) {
          data.retryCount = retryCount
          const putRequest = store.put(data)
          putRequest.onsuccess = () => resolve()
          putRequest.onerror = () => reject(putRequest.error)
        } else {
          resolve()
        }
      }

      getRequest.onerror = () => reject(getRequest.error)
    })
  } catch (error) {
    console.error("[v0] Error updating retry count:", error)
  }
}

export function isOnline(): boolean {
  return navigator.onLine
}

export function registerSyncListener(callback: () => void): void {
  window.addEventListener("online", callback)
}

export function unregisterSyncListener(callback: () => void): void {
  window.removeEventListener("online", callback)
}

export async function clearAllOfflineData(): Promise<void> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite")
      const store = transaction.objectStore(STORE_NAME)
      const request = store.clear()

      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        console.log("[v0] All offline data cleared")
        resolve()
      }
    })
  } catch (error) {
    console.error("[v0] Error clearing offline data:", error)
    throw error
  }
}
