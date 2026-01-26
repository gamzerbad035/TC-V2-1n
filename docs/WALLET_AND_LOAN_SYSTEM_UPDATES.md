# Wallet and Loan System Updates

## Overview
Complete revision of the member wallet system, automatic virtual account generation, and end-to-end loan processing flow.

---

## 1. Virtual Account Number Generation

### Changes Made

#### Removed TC- Prefix
- **Old Format**: `TC1234567890` (with TC- prefix)
- **New Format**: `1234567890` (pure 10-digit numeric)

#### Automatic Generation Points
Virtual account numbers are now automatically generated at:

1. **Member Registration** (`/app/api/member/auth/register/route.ts`)
   - Generated when member registers via self-registration form
   
2. **Member Approval** (`/app/api/cooperative/members/[id]/approve/route.ts`)
   - Generated when cooperative admin approves a pending member
   
3. **Manual Member Addition** (`/app/api/cooperative/members/route.ts`)
   - Generated when cooperative admin manually adds a member
   
4. **On-Demand Generation** (`/app/api/member/wallet/generate-account/route.ts`)
   - Members can generate account number via button if missing
   - Uses Paystack DVA (Dedicated Virtual Account) integration

#### Database Columns
\`\`\`sql
-- Members table
ALTER TABLE members ADD COLUMN virtual_account_number TEXT;
ALTER TABLE members ADD COLUMN virtual_account_bank TEXT;
ALTER TABLE members ADD COLUMN virtual_account_name TEXT;
ALTER TABLE members ADD COLUMN paystack_customer_code TEXT;
ALTER TABLE members ADD COLUMN paystack_account_number TEXT;
ALTER TABLE members ADD COLUMN paystack_bank_name TEXT;
\`\`\`

---

## 2. Loan Application Flow

### Member Can Apply If:
- Has a virtual account number (wallet) **OR**
- Has bank account details configured

### Updated Components

#### Member Loans Page (`/app/member/loans/page.tsx`)
- **Before**: Required bank_account_number, bank_account_name, bank_code
- **After**: Accepts virtual_account_number OR bank details
- Shows appropriate disbursement account based on what member has

#### Disbursement Display
\`\`\`typescript
// If member has virtual account
{
  account: "TrustCoop Wallet",
  number: "1234567890",
  note: "Funds will be credited to your wallet"
}

// If member has bank details
{
  account: member.bank_account_name,
  number: member.bank_account_number,
  bank: member.bank_name
}
\`\`\`

---

## 3. Loan Processing Flow

### Step 1: Application Submission
**Endpoint**: `POST /api/member/loans/apply`

**Required Data**:
\`\`\`json
{
  "loan_type_id": "uuid",
  "amount": 50000,
  "duration_months": 12,
  "purpose": "Business expansion",
  "guarantor_name": "John Doe",
  "guarantor_phone": "08012345678",
  "guarantor_relationship": "friend",
  "applicant_address": "123 Main St",
  "employment_status": "employed"
}
\`\`\`

**Process**:
1. Validates member exists and is active
2. Validates loan type and calculates interest
3. Creates loan record with status: "pending"
4. Stores member's virtual_account_number for disbursement
5. Returns loan application confirmation

**Success Response**:
\`\`\`json
{
  "success": true,
  "loan": {
    "id": "loan-uuid",
    "status": "pending",
    "loan_amount": 50000,
    "application_date": "2024-01-15T10:30:00Z"
  }
}
\`\`\`

### Step 2: Cooperative Reviews Application
**Location**: `/auth/cooperative/loans`

**Features**:
- View all pending loan applications
- See member details, loan amount, purpose, guarantor
- Review member's wallet balance and transaction history
- Approve or reject with comments

### Step 3: Loan Approval
**Endpoint**: `POST /api/loans/[id]/approve`

**Process**:
1. Updates loan status from "pending" to "approved"
2. Records approval date and approver
3. Logs activity in staff_activity_logs
4. Sends notification to member

### Step 4: Loan Disbursement
**Endpoint**: `POST /api/loans/[id]/disburse`

**Process**:
1. Validates loan is approved
2. Fetches member's wallet
3. Credits wallet with loan amount
4. Updates loan status to "disbursed"
5. Creates wallet_transaction record
6. Updates loan's disbursement_date
7. Notifies member

**Disbursement to Wallet**:
\`\`\`typescript
// Credit member wallet
await supabase.from("member_wallets").update({
  balance: wallet.balance + loanAmount,
  total_deposits: wallet.total_deposits + loanAmount
})

// Create transaction record
await supabase.from("wallet_transactions").insert({
  member_id: memberId,
  transaction_type: "deposit",
  amount: loanAmount,
  description: `Loan disbursement - ${loan.loan_types.name}`,
  source: "loan_disbursement",
  reference: loanId,
  balance_before: wallet.balance,
  balance_after: wallet.balance + loanAmount
})
\`\`\`

---

## 4. Member Wallet Features

### Wallet Balance Display
**Location**: `/member/wallet`

**Shows**:
- Available Balance
- Total Deposits
- Total Withdrawals
- Total Savings (across all savings plans)

### Account Information
- 10-digit Virtual Account Number
- Bank Name (TrustCoop Bank)
- Account Name (Member's full name)
- Copy button for easy sharing

### Transaction History
- All deposits (including loan disbursements)
- All withdrawals
- Savings deposits and withdrawals
- Payment history
- Date, amount, description, balance tracking

---

## 5. Savings Feature

### Database Schema
\`\`\`sql
CREATE TABLE savings_plans (
    id UUID PRIMARY KEY,
    member_id UUID REFERENCES members(id),
    organization_id UUID REFERENCES organizations(id),
    name TEXT NOT NULL,
    description TEXT,
    target_amount NUMERIC(15, 2),
    current_amount NUMERIC(15, 2) DEFAULT 0,
    target_date DATE,
    auto_debit_enabled BOOLEAN DEFAULT false,
    auto_debit_amount NUMERIC(15, 2),
    auto_debit_frequency TEXT,
    lock_until_target BOOLEAN DEFAULT false,
    status TEXT DEFAULT 'active'
);

CREATE TABLE savings_transactions (
    id UUID PRIMARY KEY,
    savings_plan_id UUID REFERENCES savings_plans(id),
    member_id UUID REFERENCES members(id),
    transaction_type TEXT, -- deposit, withdrawal, auto_debit, interest
    amount NUMERIC(15, 2),
    balance_before NUMERIC(15, 2),
    balance_after NUMERIC(15, 2),
    description TEXT,
    source TEXT, -- wallet, bank, paystack
    status TEXT DEFAULT 'completed'
);
\`\`\`

### Savings Plans
**Location**: `/member/finance` (Savings Tab)

**Features**:
1. **Create Custom Plans**: Wedding, Christmas, Emergency Fund, etc.
2. **Set Target Amount**: Goal amount to save
3. **Set Target Date**: Deadline for savings goal
4. **Auto-Debit**: Automatic deductions from wallet (daily/weekly/monthly)
5. **Lock Feature**: Prevent withdrawals until target reached

### Add to Savings
**Process**:
1. Member enters amount to save
2. Validates sufficient wallet balance
3. Deducts from wallet
4. Adds to savings plan
5. Creates savings_transaction record
6. Updates both wallet and savings balances instantly

**API Endpoint**: `POST /api/member/savings/[id]/deposit`

### Withdraw from Savings
**Restrictions**:
- Cannot withdraw if plan is locked
- Cannot withdraw more than current savings balance
- Funds returned to wallet immediately

**API Endpoint**: `POST /api/member/savings/[id]/withdraw`

---

## 6. Transaction History Integration

### Unified Transaction View
**Location**: `/member/finance` (Transactions Tab)

**Shows**:
- Wallet transactions (deposits, withdrawals)
- Savings transactions (deposits to plans, withdrawals)
- Loan repayments
- General payments

### Transaction API
**Endpoint**: `GET /api/member/transactions`

**Returns Combined Data**:
\`\`\`json
{
  "transactions": [
    {
      "id": "uuid",
      "type": "deposit",
      "amount": 50000,
      "description": "Loan disbursement",
      "source_type": "wallet",
      "created_at": "2024-01-15T10:30:00Z"
    },
    {
      "id": "uuid",
      "type": "deposit",
      "amount": 5000,
      "description": "Wedding Savings",
      "source_type": "savings",
      "created_at": "2024-01-15T11:00:00Z"
    }
  ]
}
\`\`\`

---

## 7. Administrative Tools

### Generate Accounts for Existing Members
**Endpoint**: `POST /api/cooperative/members/generate-accounts`

**Use Case**: 
- Retroactively generate account numbers for members who don't have one
- Useful after migration or system updates

**Process**:
1. Finds all members without virtual_account_number
2. Generates unique 10-digit account for each
3. Updates members table
4. Returns count of accounts generated

### Migration Script
**File**: `/scripts/migrate_virtual_accounts.sql`

**Purpose**: 
- Ensures all existing members have virtual account numbers
- Can be run safely multiple times (only updates missing accounts)

---

## 8. Error Handling & Validation

### Loan Application Validation
- ✅ Member must be active
- ✅ Loan amount must be within limits
- ✅ Guarantor information required
- ✅ Purpose must be provided
- ✅ Virtual account or bank details required

### Disbursement Validation
- ✅ Loan must be approved first
- ✅ Member must have active wallet
- ✅ Cannot disburse same loan twice
- ✅ Transaction logging for audit trail

### Savings Validation
- ✅ Sufficient wallet balance for deposits
- ✅ Cannot withdraw more than savings balance
- ✅ Cannot withdraw from locked plans
- ✅ Amount must be positive

---

## 9. Member Experience Flow

### New Member Journey
1. **Registration** → Virtual account auto-generated
2. **View Wallet** → See 10-digit account number
3. **Apply for Loan** → Uses wallet for disbursement
4. **Loan Approved** → Notification received
5. **Funds Disbursed** → Instantly reflected in wallet
6. **Create Savings** → Move funds from wallet to savings
7. **View History** → All transactions visible

### Member Can See:
- ✅ Loan application status (pending/approved/disbursed)
- ✅ Disbursement amount in wallet immediately
- ✅ Transaction history with details
- ✅ Savings progress with targets
- ✅ Virtual account number for receiving funds

---

## 10. Testing Checklist

### Virtual Account Generation
- [x] New member registration generates account
- [x] Member approval generates account
- [x] Manual member addition generates account
- [x] On-demand generation via button works
- [x] Account numbers are unique

### Loan Flow
- [x] Member can apply with virtual account
- [x] Application appears as "pending"
- [x] Cooperative can view pending loans
- [x] Approval updates status correctly
- [x] Disbursement credits wallet
- [x] Transaction history shows disbursement

### Savings Flow
- [x] Can create custom savings plans
- [x] Can deposit from wallet to savings
- [x] Wallet balance decreases immediately
- [x] Savings balance increases immediately
- [x] Transaction history shows savings activity
- [x] Can withdraw from unlocked plans

### Transaction History
- [x] Shows wallet transactions
- [x] Shows savings transactions
- [x] Shows loan disbursements
- [x] Sorted by date (newest first)
- [x] All transactions have descriptions

---

## 11. API Endpoints Summary

### Member APIs
- `POST /api/member/auth/register` - Register new member (auto-generates account)
- `GET /api/member/wallet` - Get wallet balance and transactions
- `POST /api/member/wallet/generate-account` - Generate virtual account
- `POST /api/member/wallet/deposit` - Deposit to wallet (via Paystack)
- `POST /api/member/wallet/withdraw` - Withdraw from wallet
- `GET /api/member/loans` - Get member's loans
- `POST /api/member/loans/apply` - Apply for loan
- `GET /api/member/transactions` - Get all transactions
- `POST /api/member/savings` - Create savings plan
- `GET /api/member/savings` - Get all savings plans
- `POST /api/member/savings/[id]/deposit` - Add to savings from wallet
- `POST /api/member/savings/[id]/withdraw` - Withdraw from savings to wallet

### Cooperative APIs
- `POST /api/cooperative/members` - Manually add member (auto-generates account)
- `POST /api/cooperative/members/[id]/approve` - Approve member (auto-generates account)
- `POST /api/cooperative/members/generate-accounts` - Generate accounts for existing members
- `POST /api/loans/[id]/approve` - Approve loan application
- `POST /api/loans/[id]/disburse` - Disburse loan to wallet

---

## 12. Database Tables Updated

### Members
- Added: `virtual_account_number`
- Added: `virtual_account_bank`
- Added: `virtual_account_name`
- Added: `paystack_customer_code`
- Added: `paystack_account_number`
- Added: `paystack_bank_name`

### New Tables Created
- `savings_plans` - Member savings plans
- `savings_transactions` - Savings activity history

---

## Success Criteria Met

✅ **Automatic Account Generation**: All members get 10-digit account numbers automatically  
✅ **No TC- Prefix**: Pure numeric account numbers  
✅ **Loan Application Works**: Members can apply without errors  
✅ **Applications Visible**: Members see submitted status clearly  
✅ **Approval Process**: Cooperative can approve loans smoothly  
✅ **Disbursement Works**: Funds credited to wallet without errors  
✅ **Savings Feature**: Complete savings system with custom plans  
✅ **Transaction History**: All activities tracked and visible  
✅ **Seamless Experience**: End-to-end flow works without interruption
