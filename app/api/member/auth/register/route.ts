import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"
import { sendSMS } from "@/lib/sms"
import { sendEmail, emailTemplates } from "@/lib/email"

// Generate a unique member ID with format: MEM + 6 alphanumeric characters
async function generateUniqueMemberId(supabase: ReturnType<typeof createAdminClient>): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // Removed confusing chars: I, O, 0, 1
  let attempts = 0
  const maxAttempts = 10
  
  while (attempts < maxAttempts) {
    let memberId = "MEM"
    for (let i = 0; i < 6; i++) {
      memberId += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    
    // Check if this member ID already exists
    const { data: existing } = await supabase
      .from("members")
      .select("id")
      .eq("member_id", memberId)
      .maybeSingle()
    
    if (!existing) {
      return memberId
    }
    attempts++
  }
  
  // Fallback: use timestamp-based ID
  const timestamp = Date.now().toString(36).toUpperCase()
  return `MEM${timestamp}`.slice(0, 9)
}

// Generate a 10-digit numeric account number
function generateAccountNumber(organizationId: string): string {
  const orgHash = organizationId
    .replace(/-/g, "")
    .split("")
    .map((c) => c.charCodeAt(0) % 10)
    .slice(0, 4)
    .join("")
  const timestamp = Date.now().toString().slice(-6)
  return (orgHash + timestamp).padStart(10, "0").slice(0, 10)
}

export async function POST(request: NextRequest) {
  try {
    const { cooperativeId, organizationId, firstName, lastName, email, phone, password } = await request.json()

    if (!cooperativeId || !organizationId || !firstName || !lastName || !email || !phone || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Verify organization exists and is active
    const { data: org } = await supabase
      .from("organizations")
      .select("id, name, cooperative_id, status, phone, email, notification_email, notification_phone, email_alerts_enabled, sms_alerts_enabled")
      .eq("id", organizationId)
      .maybeSingle()

    if (!org) {
      return NextResponse.json({ error: "Invalid cooperative. Please use a valid registration link." }, { status: 400 })
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json({ error: "This cooperative is not currently accepting new members." }, { status: 400 })
    }

    // Check if email already exists in this cooperative
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email.toLowerCase())
      .maybeSingle()

    if (existingMember) {
      return NextResponse.json({ error: "This email is already registered with this cooperative." }, { status: 400 })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12)

    // Generate unique member ID
    const memberId = await generateUniqueMemberId(supabase)
    const accountNumber = generateAccountNumber(organizationId)

    // Create member with account number already assigned
    const { data: member, error: memberError } = await supabase
      .from("members")
      .insert({
        organization_id: organizationId,
        member_id: memberId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        full_name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.toLowerCase().trim(),
        phone: phone.trim(),
        password_hash: passwordHash,
        password_changed: true,
        status: "pending",
        join_date: new Date().toISOString(),
        virtual_account_number: accountNumber,
        virtual_account_bank: "TrustCoop Bank",
        virtual_account_name: `${firstName.trim()} ${lastName.trim()}`,
      })
      .select()
      .single()

    if (memberError) {
      return NextResponse.json({ error: "Failed to create account. Please try again." }, { status: 500 })
    }

    // Create wallet for member
    await supabase.from("member_wallets").insert({
      member_id: member.id,
      organization_id: organizationId,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    })

    // Create notification for admins
    await supabase.from("notifications").insert({
      organization_id: organizationId,
      notification_type: "new_member_registration",
      title: "New Member Registration",
      message: `${firstName} ${lastName} (${email}) has registered and is awaiting approval.`,
      is_read: false,
      related_entity_type: "member",
      related_entity_id: member.id,
    })

    const memberFullName = `${firstName} ${lastName}`

    // Send registration confirmation email to the new member
    try {
      const memberConfirmationEmail = emailTemplates.memberRegistrationConfirmation({
        memberName: memberFullName,
        cooperativeName: org.name,
        memberId: memberId,
        email: email,
      })
      await sendEmail({
        to: email,
        subject: memberConfirmationEmail.subject,
        html: memberConfirmationEmail.html,
      })
    } catch {
      // Don't fail the registration if email fails
    }

    // Notify cooperative via SMS if enabled
    if (org.sms_alerts_enabled !== false) {
      const notifyPhone = org.notification_phone || org.phone
      if (notifyPhone) {
        try {
          await sendSMS({
            to: notifyPhone,
            message: `TrustCoop: New member registration!\n\nName: ${memberFullName}\nMember ID: ${memberId}\n\nPlease login to review and approve.`,
          })
        } catch {
          // Non-fatal
        }
      }
    }

    // Notify cooperative via email if enabled
    if (org.email_alerts_enabled !== false) {
      const notifyEmail = org.notification_email || org.email
      if (notifyEmail) {
        try {
          const emailContent = emailTemplates.newMemberRegistration({
            cooperativeName: org.name,
            memberName: memberFullName,
            memberEmail: email,
            memberId: memberId,
            memberPhone: phone,
          })
          await sendEmail({
            to: notifyEmail,
            subject: emailContent.subject,
            html: emailContent.html,
          })
        } catch {
          // Non-fatal
        }
      }
    }

    // Also notify all admins
    const { data: admins } = await supabase
      .from("organization_admins")
      .select("phone, email, full_name")
      .eq("organization_id", organizationId)

    if (admins && admins.length > 0) {
      for (const admin of admins) {
        if (admin.phone && org.sms_alerts_enabled !== false) {
          try {
            await sendSMS({
              to: admin.phone,
              message: `TrustCoop: New member ${memberFullName} (${memberId}) registered for ${org.name}. Login to approve.`,
            })
          } catch {
            // Non-fatal
          }
        }
        if (admin.email && org.email_alerts_enabled !== false) {
          try {
            const emailContent = emailTemplates.newMemberRegistration({
              cooperativeName: org.name,
              memberName: memberFullName,
              memberEmail: email,
              memberId: memberId,
              memberPhone: phone,
            })
            await sendEmail({
              to: admin.email,
              subject: emailContent.subject,
              html: emailContent.html,
            })
          } catch {
            // Non-fatal
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      memberId: member.member_id,
      message: "Account created successfully. Please wait for admin approval.",
    })
  } catch (error) {
    console.error("Registration error:", error)
    return NextResponse.json({ error: "An error occurred during registration" }, { status: 500 })
  }
}
