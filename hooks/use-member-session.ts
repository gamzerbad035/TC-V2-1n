"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

export interface MemberSession {
  memberId: string
  memberPublicId: string
  organizationId: string
  organizationName: string
  cooperativeId: string
  email: string
  fullName: string
  status: string
  expiresAt: number
}

export function useMemberSession(redirectOnFail = true) {
  const router = useRouter()
  const [session, setSession] = useState<MemberSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/member/session", {
          credentials: "include",
        })

        if (!res.ok) {
          setLoading(false)
          if (redirectOnFail) {
            router.push("/member/login")
          }
          return
        }

        const data = await res.json()
        setSession(data.session)
        setLoading(false)
      } catch {
        setLoading(false)
        if (redirectOnFail) {
          router.push("/member/login")
        }
      }
    }

    checkSession()
  }, [router, redirectOnFail])

  const logout = async () => {
    await fetch("/api/member/logout", { method: "POST", credentials: "include" })
    router.push("/member/login")
  }

  return { session, loading, logout }
}

export function getMemberSessionSync(): MemberSession | null {
  // Cannot read HttpOnly cookies client-side — always returns null.
  // Use useMemberSession() hook or the /api/member/session endpoint instead.
  return null
}
