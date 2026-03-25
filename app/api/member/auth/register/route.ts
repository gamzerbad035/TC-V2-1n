import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import bcrypt from "bcryptjs"
import { sendSMS } from "@/lib/sms"
import { sendEmail, emailTemplates } from "@/lib/email"

function generateMemberId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  let result = "MEM"
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

// Generate a 10-digit numeric account number (no prefix)
function generateAccountNumber(organizationId: string): string {
  // Use organization ID hash + timestamp for uniqueness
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

    console.log("[v0] Member registration started for:", email)

    if (!cooperativeId || !organizationId || !firstName || !lastName || !email || !phone || !password) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Check if email already exists in this cooperative
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email.toLowerCase())
      .maybeSingle()

    if (existingMember) {
      return NextResponse.json({ error: "Email already registered in this cooperative" }, { status: 400 })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12)

    // Generate member ID
    const memberId = generateMemberId()

    const accountNumber = generateAccountNumber(organizationId)
    console.log("[v0] Generated account number:", accountNumber)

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
      console.error("[v0] Member creation error:", memberError)
      return NextResponse.json({ error: "Failed to create account" }, { status: 500 })
    }

    console.log("[v0] Member created successfully with account number:", member.id, memberId, accountNumber)

    // Create wallet for member
    await supabase.from("member_wallets").insert({
      member_id: member.id,
      organization_id: organizationId,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    })

    await supabase.from("notifications").insert({
      organization_id: organizationId,
      notification_type: "new_member_registration",
      title: "New Member Registration",
      message: `${firstName} ${lastName} (${email}) has registered and is awaiting approval.`,
      is_read: false,
      related_entity_type: "member",
      related_entity_id: member.id,
    })

    console.log("[v0] Dashboard notification created for new member registration")

    // Get organization details for notifications
    const { data: org } = await supabase
      .from("organizations")
      .select("name, phone, email, notification_email, notification_phone, email_alerts_enabled, sms_alerts_enabled")
      .eq("id", organizationId)
      .single()

    console.log("[v0] Organization notification settings:", {
      name: org?.name,
      smsEnabled: org?.sms_alerts_enabled,
      emailEnabled: org?.email_alerts_enabled,
      notifyPhone: org?.notification_phone || org?.phone,
      notifyEmail: org?.notification_email || org?.email,
    })

    const memberFullName = `${firstName} ${lastName}`

    // Send registration confirmation email to the new member
    try {
      console.log("[v0] Sending registration confirmation email to member:", email)
      const memberConfirmationEmail = emailTemplates.memberRegistrationConfirmation({
        memberName: memberFullName,
        cooperativeName: org?.name || "Your Cooperative",
        memberId: memberId,
        email: email,
      })
      const memberEmailResult = await sendEmail({
        to: email,
        subject: memberConfirmationEmail.subject,
        html: memberConfirmationEmail.html,
      })
      console.log("[v0] Member registration confirmation email result:", memberEmailResult)
    } catch (emailError) {
      console.error("[v0] Failed to send member registration confirmation email:", emailError)
      // Don't fail the registration if email fails
    }

    if (org?.sms_alerts_enabled !== false) {
      const notifyPhone = org?.notification_phone || org?.phone
      if (notifyPhone) {
        console.log("[v0] Sending SMS notification to cooperative at:", notifyPhone)
        const smsResult = await sendSMS({
          to: notifyPhone,
          message: `TrustCoop: New member registration!\n\nName: ${memberFullName}\nEmail: ${email}\nMember ID: ${memberId}\n\nPlease login to review and approve this member.`,
        })
        console.log("[v0] SMS notification result:", smsResult)
      } else {
        console.log("[v0] No notification phone configured for SMS")
      }
    }

    if (org?.email_alerts_enabled !== false) {
      const notifyEmail = org?.notification_email || org?.email
      if (notifyEmail) {
        console.log("[v0] Sending email notification to cooperative at:", notifyEmail)
        const emailContent = emailTemplates.newMemberRegistration({
          cooperativeName: org?.name || "Your Cooperative",
          memberName: memberFullName,
          memberEmail: email,
          memberId: memberId,
          memberPhone: phone,
        })
        const emailResult = await sendEmail({
          to: notifyEmail,
          subject: emailContent.subject,
          html: emailContent.html,
        })
        console.log("[v0] Email notification result:", emailResult)
      } else {
        console.log("[v0] No notification email configured")
      }
    }

    // Also notify all admins
    const { data: admins } = await supabase
      .from("organization_admins")
      .select("phone, email, full_name")
      .eq("organization_id", organizationId)

    console.log("[v0] Found", admins?.length || 0, "organization admins to notify")

    if (admins && admins.length > 0) {
      for (const admin of admins) {
        // Send SMS to admin if they have a phone
        if (admin.phone && org?.sms_alerts_enabled !== false) {
          console.log("[v0] Sending SMS to admin:", admin.full_name, "at", admin.phone)
          const smsResult = await sendSMS({
            to: admin.phone,
            message: `TrustCoop: New member registration for ${org?.name || "your cooperative"}!\n\nName: ${memberFullName}\nMember ID: ${memberId}\n\nLogin to approve.`,
          })
          console.log("[v0] Admin SMS result:", smsResult)
        }
        // Send email to admin if they have an email
        if (admin.email && org?.email_alerts_enabled !== false) {
          console.log("[v0] Sending email to admin:", admin.full_name, "at", admin.email)
          const emailContent = emailTemplates.newMemberRegistration({
            cooperativeName: org?.name || "Your Cooperative",
            memberName: memberFullName,
            memberEmail: email,
            memberId: memberId,
            memberPhone: phone,
          })
          const emailResult = await sendEmail({
            to: admin.email,
            subject: emailContent.subject,
            html: emailContent.html,
          })
          console.log("[v0] Admin email result:", emailResult)
        }
      }
    }

    return NextResponse.json({
      success: true,
      memberId: member.member_id,
      message: "Account created successfully. Please wait for admin approval.",
    })
  } catch (error) {
    console.error("[v0] Registration error:", error)
    return NextResponse.json({ error: "An error occurred during registration" }, { status: 500 })
  }
}
