# Savings Management System - Technical Specifications

## Version 1.0 | TrustCoop Portal

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Architecture](#2-system-architecture)
3. [Database Schema](#3-database-schema)
4. [Cooperative Administrator Features](#4-cooperative-administrator-features)
5. [Member Portal Features](#5-member-portal-features)
6. [Approval Workflows](#6-approval-workflows)
7. [API Specifications](#7-api-specifications)
8. [User Interface Specifications](#8-user-interface-specifications)
9. [Security Requirements](#9-security-requirements)
10. [Known Issues & Resolutions](#10-known-issues--resolutions)
11. [Testing Requirements](#11-testing-requirements)

---

## 1. Executive Summary

### 1.1 Purpose
The Savings Management System enables cooperative organizations to create and manage savings programs while allowing members to view, join, and contribute to these programs through an intuitive, responsive interface.

### 1.2 Scope
- Cooperative administrators can define multiple savings programs
- Programs automatically appear on member dashboards
- Members can set personal savings goals
- Direct wallet-to-savings fund transfers
- Request-based contribution workflow with approval
- Full mobile responsiveness with scrollable forms

### 1.3 Key Stakeholders
| Role | Responsibilities |
|------|-----------------|
| Cooperative Admin | Create/manage programs, approve requests, monitor savings |
| Member | View programs, enroll, contribute, track progress |
| System | Process transactions, calculate interest, enforce limits |

---

## 2. System Architecture

### 2.1 High-Level Architecture

\`\`\`
┌─────────────────────────────────────────────────────────────────┐
│                      FRONTEND (Next.js 16)                       │
├─────────────────────────────────────────────────────────────────┤
│  Cooperative Dashboard        │        Member Portal            │
│  ┌─────────────────────┐     │     ┌─────────────────────┐     │
│  │ Savings Programs    │     │     │ Savings Dashboard   │     │
│  │ Manager             │     │     │                     │     │
│  ├─────────────────────┤     │     ├─────────────────────┤     │
│  │ Requests Manager    │     │     │ Program Browser     │     │
│  ├─────────────────────┤     │     ├─────────────────────┤     │
│  │ Reports & Analytics │     │     │ My Enrollments      │     │
│  └─────────────────────┘     │     └─────────────────────┘     │
└─────────────────────────────────────────────────────────────────┘
                                │
                    ┌───────────┴───────────┐
                    │    API Layer (REST)   │
                    │    /api/cooperative/* │
                    │    /api/member/*      │
                    └───────────┬───────────┘
                                │
                    ┌───────────┴───────────┐
                    │   Supabase (Backend)  │
                    │   - PostgreSQL DB     │
                    │   - RLS Policies      │
                    │   - Auth              │
                    └───────────────────────┘
\`\`\`

### 2.2 Component Structure

\`\`\`
/components
├── cooperative/
│   ├── savings-programs-manager.tsx    # Admin program management
│   ├── savings-requests-manager.tsx    # Approval workflow UI
│   └── savings-analytics.tsx           # Reporting dashboard
│
├── member/
│   ├── member-savings-dashboard.tsx    # Main savings view
│   ├── program-enrollment-dialog.tsx   # Join program flow
│   └── contribution-dialog.tsx         # Add funds flow
│
/app
├── auth/cooperative/
│   ├── savings-programs/page.tsx       # Admin programs page
│   └── savings-requests/page.tsx       # Admin requests page
│
├── member/
│   └── savings/page.tsx                # Member savings page
│
/app/api
├── cooperative/
│   ├── savings-programs/route.ts       # CRUD programs
│   ├── savings-programs/[id]/route.ts  # Single program ops
│   └── savings-requests/route.ts       # Request management
│
└── member/
    ├── savings-programs/route.ts       # List available programs
    ├── savings-enrollments/route.ts    # Member enrollments
    └── savings-contributions/route.ts  # Add contributions
\`\`\`

---

## 3. Database Schema

### 3.1 Entity Relationship Diagram

\`\`\`
┌─────────────────────┐       ┌─────────────────────────────┐
│   organizations     │       │      savings_programs       │
├─────────────────────┤       ├─────────────────────────────┤
│ id (PK)             │◄──────│ organization_id (FK)        │
│ name                │       │ id (PK)                     │
│ subscription_plan   │       │ program_name                │
└─────────────────────┘       │ program_type                │
                              │ minimum_contribution        │
┌─────────────────────┐       │ maximum_contribution        │
│      members        │       │ interest_rate               │
├─────────────────────┤       │ lock_in_period_days         │
│ id (PK)             │       │ contribution_frequency      │
│ organization_id     │       │ is_active                   │
│ user_id             │       │ enrollment_open             │
└────────┬────────────┘       └──────────────┬──────────────┘
         │                                    │
         │    ┌───────────────────────────────┘
         │    │
         ▼    ▼
┌─────────────────────────────────┐
│  member_program_enrollments     │
├─────────────────────────────────┤
│ id (PK)                         │
│ program_id (FK)                 │
│ member_id (FK)                  │
│ organization_id (FK)            │
│ enrolled_amount                 │
│ target_amount                   │
│ enrollment_status               │
│ auto_deduct_enabled             │
└────────────────┬────────────────┘
                 │
         ┌───────┴───────┐
         ▼               ▼
┌─────────────────┐  ┌─────────────────────────┐
│ savings_        │  │ savings_withdrawal_     │
│ contributions   │  │ requests                │
├─────────────────┤  ├─────────────────────────┤
│ id (PK)         │  │ id (PK)                 │
│ enrollment_id   │  │ enrollment_id (FK)      │
│ amount          │  │ requested_amount        │
│ contribution_   │  │ status                  │
│ type            │  │ reviewed_by             │
│ status          │  │ reviewed_at             │
└─────────────────┘  └─────────────────────────┘
\`\`\`

### 3.2 Table Definitions

#### 3.2.1 savings_programs

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Unique identifier |
| organization_id | UUID | FK, NOT NULL | Parent organization |
| program_name | TEXT | NOT NULL | Display name |
| description | TEXT | | Program details |
| program_type | TEXT | CHECK IN ('fixed', 'flexible', 'target', 'thrift', 'investment') | Savings type |
| minimum_contribution | DECIMAL(15,2) | DEFAULT 0, CHECK >= 0 | Min per contribution |
| maximum_contribution | DECIMAL(15,2) | CHECK >= minimum | Max per contribution |
| interest_rate | DECIMAL(5,2) | DEFAULT 0, CHECK 0-100 | Annual rate % |
| interest_calculation_method | TEXT | CHECK IN ('simple', 'compound', 'none') | Interest type |
| interest_period | TEXT | CHECK IN ('daily', 'monthly', 'quarterly', 'annually') | Calculation frequency |
| lock_in_period_days | INTEGER | DEFAULT 0 | Days before withdrawal |
| program_duration_months | INTEGER | | NULL for indefinite |
| maturity_date | DATE | | Fixed end date |
| contribution_frequency | TEXT | CHECK IN ('daily', 'weekly', 'monthly', 'quarterly', 'one-time', 'flexible') | Expected frequency |
| auto_deduct_enabled | BOOLEAN | DEFAULT false | Allow auto-debit |
| max_participants | INTEGER | | NULL for unlimited |
| current_participants | INTEGER | DEFAULT 0 | Active enrollments |
| is_active | BOOLEAN | DEFAULT true | Program status |
| enrollment_open | BOOLEAN | DEFAULT true | Can join now |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation time |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last modified |
| created_by | UUID | FK auth.users | Creator admin |

#### 3.2.2 member_program_enrollments

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Unique identifier |
| program_id | UUID | FK, NOT NULL | Parent program |
| member_id | UUID | FK, NOT NULL | Enrolled member |
| organization_id | UUID | FK, NOT NULL | Organization |
| enrolled_amount | DECIMAL(15,2) | DEFAULT 0, CHECK >= 0 | Total saved |
| target_amount | DECIMAL(15,2) | | Personal goal |
| auto_deduct_enabled | BOOLEAN | DEFAULT false | Auto-contribution |
| auto_deduct_amount | DECIMAL(15,2) | | Amount per cycle |
| auto_deduct_frequency | TEXT | | Deduction schedule |
| enrollment_status | TEXT | CHECK IN ('active', 'paused', 'completed', 'withdrawn') | Current state |
| enrollment_date | TIMESTAMPTZ | DEFAULT NOW() | Join date |
| maturity_date | DATE | | Calculated end date |
| UNIQUE | | (program_id, member_id) | One enrollment per member |

#### 3.2.3 savings_contributions

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Unique identifier |
| enrollment_id | UUID | FK, NOT NULL | Parent enrollment |
| member_id | UUID | FK, NOT NULL | Contributing member |
| program_id | UUID | FK, NOT NULL | Target program |
| organization_id | UUID | FK, NOT NULL | Organization |
| amount | DECIMAL(15,2) | NOT NULL, CHECK > 0 | Contribution amount |
| contribution_type | TEXT | CHECK IN ('manual', 'auto-deduct', 'interest', 'bonus', 'transfer') | Source type |
| payment_method | TEXT | CHECK IN ('wallet', 'bank_transfer', 'cash', 'card', 'system') | Payment source |
| transaction_reference | TEXT | | External ref |
| status | TEXT | CHECK IN ('pending', 'completed', 'failed', 'reversed') | Process state |
| contribution_date | TIMESTAMPTZ | DEFAULT NOW() | When added |
| processed_by | UUID | FK auth.users | Approver |
| notes | TEXT | | Admin notes |

#### 3.2.4 savings_withdrawal_requests

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | Unique identifier |
| enrollment_id | UUID | FK, NOT NULL | Source enrollment |
| member_id | UUID | FK, NOT NULL | Requesting member |
| program_id | UUID | FK, NOT NULL | From program |
| organization_id | UUID | FK, NOT NULL | Organization |
| requested_amount | DECIMAL(15,2) | NOT NULL, CHECK > 0 | Withdrawal amount |
| available_balance | DECIMAL(15,2) | NOT NULL | Balance at request |
| withdrawal_reason | TEXT | | Member's reason |
| status | TEXT | CHECK IN ('pending', 'approved', 'rejected', 'completed') | Approval state |
| reviewed_by | UUID | FK auth.users | Reviewing admin |
| reviewed_at | TIMESTAMPTZ | | Review timestamp |
| review_notes | TEXT | | Admin feedback |
| penalty_amount | DECIMAL(15,2) | DEFAULT 0 | Early withdrawal fee |
| penalty_reason | TEXT | | Fee explanation |
| payment_method | TEXT | | Disbursement method |
| transaction_reference | TEXT | | Payment ref |
| disbursed_at | TIMESTAMPTZ | | Payment date |

---

## 4. Cooperative Administrator Features

### 4.1 Savings Programs Management

#### 4.1.1 Create New Program
**Location:** `/auth/cooperative/savings-programs`
**Component:** `SavingsProgramsManager`

**Form Fields:**
| Field | Type | Validation | Required |
|-------|------|------------|----------|
| Program Name | Text | Max 100 chars | Yes |
| Description | Textarea | Max 500 chars | No |
| Program Type | Select | fixed/flexible/target/thrift/investment | Yes |
| Minimum Contribution | Number | >= 0 | Yes |
| Maximum Contribution | Number | >= minimum or empty | No |
| Interest Rate (%) | Number | 0-100 | No |
| Interest Method | Select | simple/compound/none | Yes |
| Interest Period | Select | daily/monthly/quarterly/annually | Yes |
| Lock-in Period (Days) | Number | >= 0 | Yes |
| Duration (Months) | Number | >= 1 or empty | No |
| Contribution Frequency | Select | daily/weekly/monthly/quarterly/one-time/flexible | Yes |
| Max Participants | Number | >= 1 or empty | No |
| Auto-Deduct Enabled | Toggle | boolean | No |
| Active | Toggle | boolean | Yes |
| Enrollment Open | Toggle | boolean | Yes |

**Program Types:**
| Type | Description | Use Case |
|------|-------------|----------|
| Fixed | Fixed amount, fixed duration | Christmas savings |
| Flexible | Variable amounts, no deadline | Emergency fund |
| Target | Goal-based with deadline | Education savings |
| Thrift | Regular small deposits | Daily/weekly savings |
| Investment | Higher returns, longer lock-in | Long-term growth |

#### 4.1.2 Program List View
- Card-based layout showing all programs
- Quick stats: participants, total saved, status
- Filter by: status, type, enrollment status
- Actions: Edit, Toggle Status, View Details

#### 4.1.3 Program Analytics
- Total enrolled members
- Total contributions this period
- Average contribution amount
- Growth trends (chart)
- Top contributors

### 4.2 Savings Requests Management

#### 4.2.1 Request Queue
**Location:** `/auth/cooperative/savings-requests`
**Component:** `SavingsRequestsManager`

**Request Types:**
1. **Contribution Requests** - Member wants to add funds (requires approval if > threshold)
2. **Withdrawal Requests** - Member wants to withdraw (always requires approval)

**Queue Features:**
- Filter by: status (pending/approved/rejected), type, date range
- Sort by: date, amount, member name
- Bulk actions: Approve selected, Reject selected

#### 4.2.2 Request Review Interface
| Element | Description |
|---------|-------------|
| Member Info | Name, ID, contact, enrollment date |
| Request Details | Amount, type, reason, date submitted |
| Savings Context | Current balance, total contributed, lock-in status |
| Lock-in Warning | Alert if early withdrawal with penalty |
| Action Buttons | Approve, Reject, Request More Info |
| Notes Field | Admin comments (required for rejection) |

#### 4.2.3 Approval Actions

**Approve Contribution:**
1. Verify member wallet has sufficient balance
2. Deduct from member wallet
3. Add to savings enrollment
4. Create contribution record
5. Update enrollment total
6. Send member notification

**Approve Withdrawal:**
1. Calculate any penalties
2. Deduct from enrollment balance
3. Credit member wallet (or process bank transfer)
4. Create withdrawal record
5. Update enrollment total
6. Send member notification

**Reject Request:**
1. Require rejection reason
2. Update request status
3. Send member notification with reason

---

## 5. Member Portal Features

### 5.1 Savings Dashboard

#### 5.1.1 Overview Section
**Component:** `MemberSavingsDashboard`

**Stats Cards:**
| Card | Data | Format |
|------|------|--------|
| Total Savings | Sum of all enrollments | Currency |
| This Month | Contributions this month | Currency |
| Programs Joined | Active enrollment count | Number |
| Interest Earned | Total interest (if applicable) | Currency |

#### 5.1.2 My Enrollments List
For each enrollment:
- Program name and type badge
- Current balance with progress bar (if target set)
- Last contribution date and amount
- Status indicator (active/paused)
- Quick actions: Add Funds, View Details, Request Withdrawal

### 5.2 Program Browser

#### 5.2.1 Available Programs Grid
**Location:** Tabbed view in Savings Dashboard

**Program Card Display:**
\`\`\`
┌─────────────────────────────────────┐
│ [Type Badge]        [Interest: 5%] │
│                                     │
│ Program Name                        │
│ Short description text here...      │
│                                     │
│ Min: ₦5,000    Freq: Monthly       │
│ Lock-in: 90 days                   │
│                                     │
│ [Participants: 45] [Join Program]  │
└─────────────────────────────────────┘
\`\`\`

#### 5.2.2 Program Detail Modal
Full program information:
- Complete description
- All terms and conditions
- Interest calculation explanation
- Lock-in period implications
- Current enrollment statistics

### 5.3 Enrollment Flow

#### 5.3.1 Join Program Dialog
**Trigger:** "Join Program" button

**Form Fields:**
| Field | Type | Validation |
|-------|------|------------|
| Initial Contribution | Number | >= program minimum, <= maximum, <= wallet balance |
| Target Amount | Number | Optional, >= initial contribution |
| Enable Auto-Deduct | Toggle | Optional |
| Auto-Deduct Amount | Number | If auto-deduct enabled, >= minimum |
| Auto-Deduct Frequency | Select | If auto-deduct enabled |

**Pre-enrollment Checks:**
1. ✓ Program is active and enrollment open
2. ✓ Max participants not reached
3. ✓ Member not already enrolled
4. ✓ Member wallet has sufficient balance
5. ✓ Amount within program limits

**Enrollment Process:**
1. Display confirmation with breakdown
2. Create enrollment record
3. Create initial contribution
4. Deduct from wallet
5. Update program participant count
6. Show success with enrollment details

### 5.4 Contribution Flow

#### 5.4.1 Add Contribution Dialog
**Trigger:** "Add Funds" button on enrollment card

**Payment Options:**
1. **Direct from Wallet** (instant, if balance sufficient)
2. **Request Contribution** (requires approval)

**Direct Contribution Process:**
1. Verify wallet balance
2. Create contribution record
3. Update enrollment amount
4. Deduct from wallet
5. Show success confirmation

**Request Contribution Process:**
1. Create pending contribution request
2. Notify admin
3. Show "Request Submitted" status
4. Member tracks in request history

### 5.5 Withdrawal Flow

#### 5.5.1 Request Withdrawal Dialog
**Pre-withdrawal Information:**
- Current balance
- Lock-in status and remaining days
- Potential penalty (if early withdrawal)
- Estimated net amount

**Form Fields:**
| Field | Type | Validation |
|-------|------|------------|
| Withdrawal Amount | Number | > 0, <= available balance |
| Reason | Textarea | Required, min 10 chars |
| Withdrawal Method | Select | Wallet / Bank Transfer |

**Submission Process:**
1. Calculate potential penalty
2. Create withdrawal request (pending)
3. Notify admin
4. Show tracking reference
5. Member monitors status

---

## 6. Approval Workflows

### 6.1 Contribution Request Workflow

\`\`\`
┌─────────────────┐
│ Member submits  │
│ contribution    │
│ request         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│ Request created │────►│ Admin notified  │
│ Status: PENDING │     │ via dashboard   │
└────────┬────────┘     └─────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│            Admin Reviews                 │
│  • Check wallet balance                 │
│  • Verify amount within limits          │
│  • Review member history                │
└────────────────┬────────────────────────┘
                 │
         ┌───────┴───────┐
         │               │
         ▼               ▼
┌─────────────┐   ┌─────────────┐
│  APPROVED   │   │  REJECTED   │
└──────┬──────┘   └──────┬──────┘
       │                 │
       ▼                 ▼
┌─────────────┐   ┌─────────────┐
│ Deduct from │   │ Notify      │
│ wallet      │   │ member with │
├─────────────┤   │ reason      │
│ Add to      │   └─────────────┘
│ savings     │
├─────────────┤
│ Notify      │
│ member      │
└─────────────┘
\`\`\`

### 6.2 Withdrawal Request Workflow

\`\`\`
┌─────────────────┐
│ Member requests │
│ withdrawal      │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│         System Calculates               │
│  • Lock-in status                       │
│  • Days remaining in lock-in            │
│  • Applicable penalty (if early)        │
│  • Net withdrawal amount                │
└────────────────┬────────────────────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│ Request created │────►│ Admin notified  │
│ Status: PENDING │     └─────────────────┘
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│            Admin Reviews                 │
│  • Review withdrawal reason             │
│  • Confirm penalty calculation          │
│  • Check organizational rules           │
└────────────────┬────────────────────────┘
                 │
         ┌───────┴───────┐
         │               │
         ▼               ▼
┌─────────────┐   ┌─────────────┐
│  APPROVED   │   │  REJECTED   │
└──────┬──────┘   └──────┬──────┘
       │                 │
       ▼                 ▼
┌─────────────────┐ ┌─────────────┐
│ Deduct penalty  │ │ Notify      │
│ (if applicable) │ │ member with │
├─────────────────┤ │ reason      │
│ Deduct from     │ └─────────────┘
│ savings         │
├─────────────────┤
│ Credit to       │
│ wallet/bank     │
├─────────────────┤
│ Status:         │
│ COMPLETED       │
├─────────────────┤
│ Notify member   │
└─────────────────┘
\`\`\`

---

## 7. API Specifications

### 7.1 Cooperative APIs

#### GET /api/cooperative/savings-programs
Fetch all programs for organization.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| org_id | UUID | Required. Organization ID |
| status | string | Filter: active/inactive/all |

**Response:** `SavingsProgram[]`

#### POST /api/cooperative/savings-programs
Create new savings program.

**Body:** `SavingsProgramCreateInput`
\`\`\`typescript
{
  organization_id: string;
  program_name: string;
  description?: string;
  program_type: 'fixed' | 'flexible' | 'target' | 'thrift' | 'investment';
  minimum_contribution: number;
  maximum_contribution?: number;
  interest_rate?: number;
  interest_calculation_method: 'simple' | 'compound' | 'none';
  interest_period: 'daily' | 'monthly' | 'quarterly' | 'annually';
  lock_in_period_days?: number;
  program_duration_months?: number;
  contribution_frequency: string;
  auto_deduct_enabled?: boolean;
  max_participants?: number;
  is_active?: boolean;
  enrollment_open?: boolean;
}
\`\`\`

#### PATCH /api/cooperative/savings-programs/[id]
Update existing program.

#### DELETE /api/cooperative/savings-programs/[id]
Delete program (only if no enrollments).

#### GET /api/cooperative/savings-requests
Fetch pending requests.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| org_id | UUID | Required |
| status | string | pending/approved/rejected/all |
| type | string | contribution/withdrawal |

#### PATCH /api/cooperative/savings-requests/[id]
Approve or reject request.

**Body:**
\`\`\`typescript
{
  action: 'approve' | 'reject';
  review_notes?: string;  // Required for rejection
  penalty_amount?: number; // For early withdrawals
}
\`\`\`

### 7.2 Member APIs

#### GET /api/member/savings-programs
Fetch available programs for member's organization.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| org_id | UUID | Required |

**Response:** Active programs with `enrollment_open: true`

#### GET /api/member/savings-enrollments
Fetch member's enrollments.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| member_id | UUID | Required |

**Response:** Enrollments with nested program details

#### POST /api/member/savings-enrollments
Create new enrollment.

**Body:**
\`\`\`typescript
{
  program_id: string;
  member_id: string;
  organization_id: string;
  enrolled_amount: number;
  target_amount?: number;
  auto_deduct_enabled?: boolean;
  auto_deduct_amount?: number;
  auto_deduct_frequency?: string;
}
\`\`\`

#### POST /api/member/savings-contributions
Add contribution to enrollment.

**Body:**
\`\`\`typescript
{
  enrollment_id: string;
  member_id: string;
  program_id: string;
  organization_id: string;
  amount: number;
  payment_method: 'wallet' | 'bank_transfer' | 'card';
}
\`\`\`

---

## 8. User Interface Specifications

### 8.1 Responsive Design Requirements

#### 8.1.1 Breakpoints
| Breakpoint | Width | Layout |
|------------|-------|--------|
| Mobile | < 640px | Single column, stacked cards |
| Tablet | 640px - 1024px | 2 columns |
| Desktop | > 1024px | 3-4 columns |

#### 8.1.2 Form Scrolling (Critical Fix)
**Problem:** Forms not scrollable on small screens
**Solution:** Apply these styles to all Dialog components:

\`\`\`tsx
<DialogContent className="max-h-[90vh] overflow-y-auto">
  {/* Form content */}
</DialogContent>
\`\`\`

**Implementation Checklist:**
- [x] `SavingsProgramsManager` - Create/Edit program dialog
- [x] `MemberSavingsDashboard` - Enrollment dialog
- [x] `MemberSavingsDashboard` - Contribution dialog
- [x] `SavingsRequestsManager` - Review request dialog

#### 8.1.3 Mobile-Specific Adaptations
1. **Card Layouts:**
   \`\`\`tsx
   <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
   \`\`\`

2. **Button Groups:**
   \`\`\`tsx
   <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
   \`\`\`

3. **Form Fields:**
   \`\`\`tsx
   <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
   \`\`\`

4. **Stats Grid:**
   \`\`\`tsx
   <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
   \`\`\`

### 8.2 Component Specifications

#### 8.2.1 Program Card
\`\`\`
Mobile (< 640px):
┌─────────────────────────────────┐
│ [Type] Christmas Savings [5%]   │
│                                 │
│ Save for the holiday season     │
│                                 │
│ Min: ₦10,000 | Monthly          │
│ Lock-in: 6 months               │
│                                 │
│ 👥 45 members                   │
│                                 │
│ [─────── Join Program ────────] │
└─────────────────────────────────┘

Desktop (> 1024px):
┌─────────────────────────────────────────┐
│ [Fixed]              Interest: 5%/yr   │
│                                         │
│ Christmas Savings Program               │
│ Save for the holiday season with        │
│ guaranteed returns.                     │
│                                         │
│ ₦10,000 min | Monthly | 6mo lock-in    │
│                                         │
│ 👥 45/100 members    [Join Program]    │
└─────────────────────────────────────────┘
\`\`\`

#### 8.2.2 Enrollment Card
\`\`\`
┌─────────────────────────────────────────┐
│ Christmas Savings          [Active ●]  │
│ Fixed | 5% interest                     │
├─────────────────────────────────────────┤
│ Current Balance                         │
│ ₦125,000.00                             │
│ ████████████░░░░░░░░ 62.5%             │
│ Target: ₦200,000                        │
├─────────────────────────────────────────┤
│ Last contribution: ₦10,000 (Jan 15)    │
│                                         │
│ [Add Funds]  [Withdraw]  [Details]     │
└─────────────────────────────────────────┘
\`\`\`

### 8.3 Color Scheme
| Element | Color | Tailwind Class |
|---------|-------|----------------|
| Primary Action | Blue | `bg-primary` |
| Success/Approved | Green | `text-green-600` |
| Warning/Pending | Amber | `text-amber-600` |
| Error/Rejected | Red | `text-red-600` |
| Info/Locked | Blue | `text-blue-600` |
| Program Type Badge | Varies by type | See below |

**Program Type Colors:**
| Type | Background | Text |
|------|------------|------|
| Fixed | `bg-blue-100` | `text-blue-700` |
| Flexible | `bg-green-100` | `text-green-700` |
| Target | `bg-purple-100` | `text-purple-700` |
| Thrift | `bg-amber-100` | `text-amber-700` |
| Investment | `bg-emerald-100` | `text-emerald-700` |

---

## 9. Security Requirements

### 9.1 Row Level Security (RLS) Policies

#### 9.1.1 savings_programs
\`\`\`sql
-- Admins: Full access to org's programs
CREATE POLICY "Organizations can manage their programs"
  ON savings_programs FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

-- Members: Read-only for active programs
CREATE POLICY "Members can view active programs in their organization"
  ON savings_programs FOR SELECT
  USING (
    is_active = true AND
    organization_id IN (
      SELECT organization_id FROM members WHERE user_id = auth.uid()
    )
  );
\`\`\`

#### 9.1.2 member_program_enrollments
\`\`\`sql
-- Admins: Full access
-- Members: Own enrollments only (SELECT, INSERT)
\`\`\`

#### 9.1.3 savings_contributions
\`\`\`sql
-- Admins: Full access
-- Members: Own contributions only (SELECT, INSERT)
\`\`\`

### 9.2 API Security

1. **Authentication:** All endpoints require valid Supabase session
2. **Authorization:** 
   - Admin endpoints verify `organization_admins` membership
   - Member endpoints verify `members` ownership
3. **Input Validation:**
   - Amount fields: Positive numbers only
   - Balance checks before deductions
   - Enrollment limits enforcement

### 9.3 Transaction Integrity

All fund transfers use transactional patterns:
\`\`\`typescript
// Pseudo-code for enrollment
try {
  // 1. Verify wallet balance
  // 2. Create enrollment record
  // 3. Create contribution record  
  // 4. Deduct from wallet
  // 5. Update participant count
  // All or nothing - rollback on any failure
} catch (error) {
  // Rollback and return error
}
\`\`\`

---

## 10. Known Issues & Resolutions

### 10.1 Issue: Creating New Savings Fails

**Symptoms:**
- Form submission results in error
- No new record created in database
- Error: "Failed to create savings program"

**Root Causes & Fixes:**

| Cause | Fix |
|-------|-----|
| Missing required fields | Validate all required fields before submission |
| Invalid data types | Ensure numbers are parsed: `Number.parseFloat(value)` |
| Empty strings for nullable numbers | Convert empty strings to `null` |
| RLS policy blocking insert | Verify admin permission check |

**Fixed Code Pattern:**
\`\`\`typescript
const handleSubmit = async () => {
  const payload = {
    ...formData,
    organization_id: organizationId,
    // Convert empty strings to null for optional numbers
    maximum_contribution: formData.maximum_contribution 
      ? Number.parseFloat(formData.maximum_contribution) 
      : null,
    max_participants: formData.max_participants 
      ? Number.parseInt(formData.max_participants) 
      : null,
    // Ensure required numbers are parsed
    minimum_contribution: Number.parseFloat(formData.minimum_contribution) || 0,
    interest_rate: Number.parseFloat(formData.interest_rate) || 0,
  };
  
  // Submit payload
};
\`\`\`

### 10.2 Issue: Forms Not Scrollable on Mobile

**Symptoms:**
- Long forms cut off on small screens
- Cannot access submit button
- Content overflows viewport

**Root Cause:**
Dialog components missing overflow handling

**Fix Applied:**
\`\`\`tsx
// Before (broken)
<DialogContent>
  {/* Long form content */}
</DialogContent>

// After (fixed)
<DialogContent className="max-h-[90vh] overflow-y-auto">
  {/* Long form content - now scrollable */}
</DialogContent>
\`\`\`

**Files Updated:**
- `/components/cooperative/savings-programs-manager.tsx`
- `/components/member/member-savings-dashboard.tsx`
- `/components/cooperative/savings-requests-manager.tsx`

### 10.3 Issue: Wallet Balance Not Updating

**Symptoms:**
- Contribution successful but wallet shows old balance
- Member sees incorrect available balance

**Root Cause:**
Missing wallet balance refresh after transaction

**Fix:**
\`\`\`typescript
// After successful contribution
await supabase
  .from("wallets")
  .update({ 
    balance: wallet.balance - amount,
    updated_at: new Date().toISOString()
  })
  .eq("member_id", memberId);

// Refresh displayed balance
fetchData(); // Re-fetch all data including wallet
\`\`\`

---

## 11. Testing Requirements

### 11.1 Unit Tests

| Component | Test Cases |
|-----------|------------|
| Program Creation | Valid data, missing fields, invalid ranges |
| Enrollment | Sufficient balance, duplicate check, limit check |
| Contribution | Balance verification, amount validation |
| Withdrawal | Lock-in calculation, penalty calculation |

### 11.2 Integration Tests

| Flow | Steps |
|------|-------|
| Complete Enrollment | Create program → Join → Verify balance changes |
| Contribution Approval | Submit request → Admin approve → Verify transfer |
| Early Withdrawal | Submit withdrawal → Verify penalty → Complete |

### 11.3 UI Tests

| Test | Validation |
|------|------------|
| Mobile Scroll | All forms scrollable on 375px viewport |
| Responsive Grid | Cards reflow correctly at breakpoints |
| Form Validation | Error messages display correctly |
| Loading States | Skeletons show during data fetch |

---

## Appendix A: TypeScript Interfaces

\`\`\`typescript
interface SavingsProgram {
  id: string;
  organization_id: string;
  program_name: string;
  description: string | null;
  program_type: 'fixed' | 'flexible' | 'target' | 'thrift' | 'investment';
  minimum_contribution: number;
  maximum_contribution: number | null;
  interest_rate: number;
  interest_calculation_method: 'simple' | 'compound' | 'none';
  interest_period: 'daily' | 'monthly' | 'quarterly' | 'annually';
  lock_in_period_days: number;
  program_duration_months: number | null;
  maturity_date: string | null;
  contribution_frequency: string;
  auto_deduct_enabled: boolean;
  max_participants: number | null;
  current_participants: number;
  is_active: boolean;
  enrollment_open: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

interface MemberEnrollment {
  id: string;
  program_id: string;
  member_id: string;
  organization_id: string;
  enrolled_amount: number;
  target_amount: number | null;
  auto_deduct_enabled: boolean;
  auto_deduct_amount: number | null;
  auto_deduct_frequency: string | null;
  enrollment_status: 'active' | 'paused' | 'completed' | 'withdrawn';
  enrollment_date: string;
  maturity_date: string | null;
  savings_programs?: SavingsProgram;
}

interface SavingsContribution {
  id: string;
  enrollment_id: string;
  member_id: string;
  program_id: string;
  organization_id: string;
  amount: number;
  contribution_type: 'manual' | 'auto-deduct' | 'interest' | 'bonus' | 'transfer';
  payment_method: 'wallet' | 'bank_transfer' | 'cash' | 'card' | 'system';
  transaction_reference: string | null;
  status: 'pending' | 'completed' | 'failed' | 'reversed';
  contribution_date: string;
  processed_by: string | null;
  notes: string | null;
}

interface WithdrawalRequest {
  id: string;
  enrollment_id: string;
  member_id: string;
  program_id: string;
  organization_id: string;
  requested_amount: number;
  available_balance: number;
  withdrawal_reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  penalty_amount: number;
  penalty_reason: string | null;
  payment_method: string | null;
  transaction_reference: string | null;
  disbursed_at: string | null;
}
\`\`\`

---

## Appendix B: Error Codes

| Code | Message | Resolution |
|------|---------|------------|
| INSUFFICIENT_BALANCE | Wallet balance is less than contribution amount | Top up wallet first |
| ALREADY_ENROLLED | Member is already enrolled in this program | Cannot duplicate enrollment |
| ENROLLMENT_CLOSED | Program enrollment is currently closed | Contact admin |
| MAX_PARTICIPANTS | Program has reached maximum participants | Join waitlist or try later |
| BELOW_MINIMUM | Amount is below program minimum | Increase amount |
| ABOVE_MAXIMUM | Amount exceeds program maximum | Reduce amount |
| LOCK_IN_ACTIVE | Cannot withdraw during lock-in period | Wait for lock-in to expire |
| PROGRAM_INACTIVE | Program is no longer active | Choose different program |

---

*Document Version: 1.0*
*Last Updated: January 2026*
*Author: TrustCoop Development Team*
