# Quick Reference: Authorization & Savings System

## 🚨 Critical Rules

### When to Use Admin Client

✅ **ALWAYS use `createAdminClient()` for:**
- Wallet balance updates
- Transaction creation
- System-level operations
- Operations that modify financial data

❌ **NEVER use `createClient()` for:**
- Wallet updates
- Transaction inserts
- Any operation that RLS might block

---

## Code Patterns

### ✅ Correct: Wallet Update
\`\`\`typescript
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  const supabase = await createClient()
  
  // Use regular client for auth check
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  
  // Verify member
  const { data: member } = await supabase
    .from("members")
    .select("*")
    .eq("user_id", user.id)
    .single()
  
  if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 })
  
  // Use admin client for wallet operations
  const adminClient = createAdminClient()
  
  const { error } = await adminClient
    .from("member_wallets")
    .update({ balance: newBalance })
    .eq("member_id", member.id)
  
  if (error) {
    return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
  }
  
  return NextResponse.json({ success: true })
}
\`\`\`

### ❌ Incorrect: Using Regular Client
\`\`\`typescript
// DON'T DO THIS - Will fail with RLS
const { error } = await supabase
  .from("member_wallets")
  .update({ balance: newBalance })
  .eq("member_id", member.id)
\`\`\`

---

## Database Tables

### member_wallets
- **Access**: Members can view/update own, Admins can view all
- **Modify Via**: Admin client only
- **Columns**: id, member_id, organization_id, balance, total_deposits, total_withdrawals

### transactions
- **Access**: Members can view/insert own, Admins can view all
- **Modify Via**: Admin client only
- **Columns**: id, wallet_id, member_id, organization_id, transaction_type, amount, status

### members
- **Access**: Members can view/update own profile
- **Modify Via**: Regular client (profile reads) or Admin client (system updates)
- **Columns**: id, user_id, full_name, phone, address, profile_completed

### savings_programs
- **Access**: Members can view active, Admins can manage
- **Modify Via**: Regular client (cooperative context)
- **Columns**: id, organization_id, program_name, minimum_contribution, interest_rate

### member_program_enrollments
- **Access**: Members can view/insert own, Admins can manage
- **Modify Via**: Admin client for wallet operations
- **Columns**: id, program_id, member_id, enrolled_amount, target_amount

---

## Common Operations

### Enroll Member in Savings
\`\`\`typescript
// 1. Validate with regular client
const { data: member } = await supabase.from("members").select("*").eq("user_id", user.id).single()

// 2. Get wallet
const { data: wallet } = await supabase.from("member_wallets").select("*").eq("member_id", member.id).single()

// 3. Validate balance
if (wallet.balance < amount) {
  return NextResponse.json({ error: "Insufficient balance" }, { status: 400 })
}

// 4. Use admin client for modifications
const adminClient = createAdminClient()

// 5. Create enrollment
const { data: enrollment } = await supabase.from("member_program_enrollments").insert({...}).select().single()

// 6. Update wallet (admin client)
await adminClient.from("member_wallets").update({
  balance: wallet.balance - amount
}).eq("id", wallet.id)

// 7. Record transaction (admin client)
await adminClient.from("transactions").insert({
  wallet_id: wallet.id,
  member_id: member.id,
  transaction_type: "savings_contribution",
  amount: amount,
  status: "completed"
})
\`\`\`

### Update Member Profile
\`\`\`typescript
// Use admin client for reliable updates
const supabase = createAdminClient()

const { error } = await supabase
  .from("members")
  .update({
    full_name: fullName,
    phone: phone,
    address: address
  })
  .eq("id", memberId)

if (error) {
  return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
}
\`\`\`

---

## Error Messages

| Message | Meaning | Fix |
|---------|---------|-----|
| "Unauthorized" | RLS blocking operation | Use admin client |
| "Insufficient wallet balance" | Not enough funds | Check balance before operation |
| "Failed to update wallet" | Wallet update failed | Check admin client usage |
| "Wallet not found" | No wallet for member | Create wallet first |
| "Failed to update profile" | Profile update blocked | Use admin client |

---

## Testing Checklist

Before deploying changes:

- [ ] Test savings enrollment with sufficient balance
- [ ] Test savings enrollment with insufficient balance
- [ ] Test adding contribution to existing savings
- [ ] Test profile update (complete profile)
- [ ] Test profile update (edit existing)
- [ ] Verify wallet balance updates correctly
- [ ] Verify transactions are recorded
- [ ] Check RLS policies are active
- [ ] Verify error messages are user-friendly

---

## RLS Policy Status

Check if policies are active:
\`\`\`sql
SELECT tablename, policyname 
FROM pg_policies 
WHERE tablename IN ('member_wallets', 'transactions')
ORDER BY tablename;
\`\`\`

Expected: 7+ policies (4 for member_wallets, 4 for transactions)

---

## Common Mistakes

### ❌ Mistake 1: Using Regular Client for Wallet Ops
\`\`\`typescript
// WRONG
await supabase.from("member_wallets").update({ balance: newBalance })
\`\`\`

### ✅ Correct
\`\`\`typescript
// RIGHT
const adminClient = createAdminClient()
await adminClient.from("member_wallets").update({ balance: newBalance })
\`\`\`

### ❌ Mistake 2: Not Checking Auth Before Admin Operations
\`\`\`typescript
// WRONG - Using admin client without auth check
const adminClient = createAdminClient()
await adminClient.from("member_wallets").update(...)
\`\`\`

### ✅ Correct
\`\`\`typescript
// RIGHT - Check auth first, then use admin client
const supabase = await createClient()
const { data: { user } } = await supabase.auth.getUser()
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

// Now safe to use admin client
const adminClient = createAdminClient()
await adminClient.from("member_wallets").update(...)
\`\`\`

### ❌ Mistake 3: Not Handling Errors
\`\`\`typescript
// WRONG - Silent failure
await adminClient.from("member_wallets").update({ balance: newBalance })
\`\`\`

### ✅ Correct
\`\`\`typescript
// RIGHT - Check and handle errors
const { error } = await adminClient.from("member_wallets").update({ balance: newBalance })
if (error) {
  console.error("Wallet update failed:", error)
  return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
}
\`\`\`

---

## Need Help?

1. **Check**: [Troubleshooting Guide](./TROUBLESHOOTING_GUIDE.md)
2. **Review**: [Authorization Fixes](./AUTHORIZATION_FIXES.md)
3. **Reference**: [System Specifications](./SAVINGS_MANAGEMENT_SYSTEM_SPECIFICATIONS.md)
