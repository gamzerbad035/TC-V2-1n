// Paystack API integration helper with per-cooperative key support

export interface PaystackInitializeResponse {
  status: boolean
  message: string
  data: {
    authorization_url: string
    access_code: string
    reference: string
  }
}

export interface PaystackVerifyResponse {
  status: boolean
  message: string
  data: {
    id: number
    domain: string
    status: string
    reference: string
    amount: number
    message: string | null
    gateway_response: string
    paid_at: string
    created_at: string
    channel: string
    currency: string
    ip_address: string
    metadata: {
      member_id: string
      organization_id: string
      transaction_type: string
      [key: string]: unknown
    }
    customer: {
      id: number
      email: string
      customer_code: string
      first_name: string | null
      last_name: string | null
    }
    authorization: {
      authorization_code: string
      bin: string
      last4: string
      exp_month: string
      exp_year: string
      channel: string
      card_type: string
      bank: string
      country_code: string
      brand: string
      reusable: boolean
    }
  }
}

export interface PaystackSettings {
  secret_key: string
  public_key: string
  webhook_secret?: string
  is_enabled: boolean
}

export async function getCooperativePaystackKeys(
  organizationId: string,
  adminClient: any,
): Promise<PaystackSettings | null> {
  console.log("[v0] Fetching Paystack settings for organization:", organizationId)

  try {
    const { data, error } = await adminClient
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("is_enabled", true)
      .single()

    if (error) {
      console.log("[v0] No cooperative-specific Paystack settings found:", error.message)
      return null
    }

    console.log("[v0] Found cooperative Paystack settings")
    return {
      secret_key: data.secret_key,
      public_key: data.public_key,
      webhook_secret: data.webhook_secret,
      is_enabled: data.is_enabled,
    }
  } catch (error) {
    console.error("[v0] Error fetching Paystack settings:", error)
    return null
  }
}

export async function initializePaystackPayment({
  email,
  amount,
  reference,
  callbackUrl,
  metadata,
  secretKey,
}: {
  email: string
  amount: number // in kobo (multiply naira by 100)
  reference: string
  callbackUrl: string
  metadata: Record<string, unknown>
  secretKey: string
}): Promise<PaystackInitializeResponse> {
  console.log("[v0] Initializing Paystack payment with reference:", reference)

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount,
      reference,
      callback_url: callbackUrl,
      metadata,
    }),
  })

  const result = await response.json()
  console.log("[v0] Paystack initialize response:", result.status ? "success" : "failed")

  return result
}

export async function verifyPaystackPayment(reference: string, secretKey: string): Promise<PaystackVerifyResponse> {
  console.log("[v0] Verifying Paystack payment:", reference)

  const response = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  })

  const result = await response.json()
  console.log("[v0] Paystack verify response:", result.status ? "success" : "failed")

  return result
}

export function generatePaystackReference(): string {
  const timestamp = Date.now().toString(36)
  const randomStr = Math.random().toString(36).substring(2, 8)
  return `COOP_${timestamp}_${randomStr}`.toUpperCase()
}

// Get Paystack credentials - tries cooperative-specific first, then falls back to global
export async function getPaystackCredentials(
  adminClient: any,
  organizationId: string,
): Promise<{ secretKey: string; publicKey: string } | null> {
  console.log("[v0] Getting Paystack credentials for organization:", organizationId)

  // Try cooperative-specific settings first
  const coopSettings = await getCooperativePaystackKeys(organizationId, adminClient)
  
  if (coopSettings?.secret_key) {
    console.log("[v0] Using cooperative-specific Paystack credentials")
    return {
      secretKey: coopSettings.secret_key,
      publicKey: coopSettings.public_key,
    }
  }

  // Fall back to global environment variables
  const globalSecretKey = process.env.PAYSTACK_SECRET_KEY
  const globalPublicKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY

  if (globalSecretKey) {
    console.log("[v0] Using global Paystack credentials from environment")
    return {
      secretKey: globalSecretKey,
      publicKey: globalPublicKey || "",
    }
  }

  console.log("[v0] No Paystack credentials available")
  return null
}
