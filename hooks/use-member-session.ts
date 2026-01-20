"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

export interface MemberSession {
  memberId: string
  memberDbId: string
  organizationId: string
  organizationName: string
  email: string
  fullName: string
  expiresAt: number
}

export function useMemberSession(redirectOnFail = true) {
  const router = useRouter()
  const [session, setSession] = useState<MemberSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const checkSession = () => {
      const sessionStr = localStorage.getItem("member_session")

      if (!sessionStr) {
        setLoading(false)
        if (redirectOnFail) {
          router.push("/member/login")
        }
        return
      }

      try {
        const parsed: MemberSession = JSON.parse(sessionStr)

        if (parsed.expiresAt < Date.now()) {
          localStorage.removeItem("member_session")
          setLoading(false)
          if (redirectOnFail) {
            router.push("/member/login")
          }
          return
        }

        setSession(parsed)
        setLoading(false)
      } catch (error) {
        console.error("Failed to parse session:", error)
        localStorage.removeItem("member_session")
        setLoading(false)
        if (redirectOnFail) {
          router.push("/member/login")
        }
      }
    }

    checkSession()
  }, [router, redirectOnFail])

  const logout = () => {
    localStorage.removeItem("member_session")
    router.push("/member/login")
  }

  return { session, loading, logout }
}

export function getMemberSessionSync(): MemberSession | null {
  if (typeof window === "undefined") return null

  const sessionStr = localStorage.getItem("member_session")
  if (!sessionStr) return null

  try {
    const parsed: MemberSession = JSON.parse(sessionStr)
    if (parsed.expiresAt < Date.now()) {
      localStorage.removeItem("member_session")
      return null
    }
    return parsed
  } catch {
    return null
  }
}
