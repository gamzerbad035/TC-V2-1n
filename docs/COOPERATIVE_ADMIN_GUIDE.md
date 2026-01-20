# Cooperative Admin Dashboard Guide

## Overview

The Cooperative Admin Dashboard provides complete control over your cooperative organization, including member management, loan processing, financial reporting, and staff administration.

## Accessing the Dashboard

**URL**: `/{your-cooperative-slug}/admin/dashboard`

**Example**: If your cooperative is "Sunrise Credit Union" with slug `sunrise-cu`, your dashboard URL is:
\`\`\`
https://app.coopeasy.com/sunrise-cu/admin/dashboard
\`\`\`

**Requirements**:
- Cooperative user account with `admin` role
- Active status in `cooperative_users` table
- Organization must be approved and active

## Dashboard Overview

### Key Metrics (Dashboard Home)

- **Total Members** - Active member count
- **Total Contributions** - Sum of all member contributions
- **Active Loans** - Number and value of outstanding loans
- **Loan Portfolio** - Total loans disbursed
- **This Month's Activity** - New members, contributions, applications

### Quick Actions

- Add new member
- Process loan application
- Record contribution
- Generate report
- Send announcement

## Feature Guide

### 1. Member Management

#### Add New Members

**Steps**:
1. Click "Members" in navigation
2. Click "Add Member" button
3. Fill in member details:
   - **Personal Info**: Full name, email, phone, address
   - **Membership ID**: Auto-generated or custom
   - **Employment Info**: Status, employer, monthly income
   - **Bank Details**: Account information for disbursements
   - **Next of Kin**: Emergency contact details
4. Set initial contribution (if applicable)
5. Choose member status:
   - `pending` - Awaiting verification
   - `active` - Full member access
6. Click "Save Member"

**System Actions**:
- Creates member record
- Generates temporary password
- Sends welcome email with login credentials
- Logs activity

#### View Member Details

**Information Available**:
- Personal and contact information
- Membership status and tier
- Contribution history
- Active and past loans
- Repayment schedule
- Service applications
- Activity log

**Actions Available**:
- Edit member details
- Reset password
- Suspend/reactivate account
- View financial summary
- Generate member report

#### Bulk Member Import

**Format**: CSV or Excel
**Required Fields**:
- Full name
- Email address
- Phone number
- Member ID (optional)

**Steps**:
1. Download template
2. Fill in member data
3. Click "Import Members"
4. Upload file
5. Review preview
6. Confirm import
7. System processes and sends welcome emails

### 2. Loan Management

#### View Loan Applications

**Location**: Loans → Applications

**Application Details**:
- Member information
- Loan amount requested
- Purpose of loan
- Proposed duration
- Interest rate (calculated)
- Monthly payment amount
- Required repayment total
- Guarantor information (if required)
- Supporting documents

#### Approve/Reject Loans

**Approval Process**:
1. Review application details
2. Verify member eligibility:
   - Active membership
   - Minimum savings balance
   - No defaulted loans
   - Employment verification
3. Check guarantor details (if required)
4. Calculate loan terms
5. Click "Approve" or "Reject"
6. Add review notes
7. Confirm decision

**System Actions (Approval)**:
- Updates loan status to `approved`
- Creates disbursement record
- Generates repayment schedule
- Notifies member via email/SMS
- Logs approval

**System Actions (Rejection)**:
- Updates loan status to `rejected`
- Records rejection reason
- Notifies member
- Allows member to appeal

#### Loan Types & Products

**Configuration**:
1. Navigate to "Loan Types"
2. Click "Create Loan Type"
3. Define parameters:
   - Product name (e.g., "Personal Loan", "Emergency Loan")
   - Interest rate and calculation method
   - Minimum/maximum amount
   - Duration range (months)
   - Processing fees
   - Late payment penalties
   - Guarantor requirements
   - Eligibility criteria
4. Set required documents
5. Activate product

**Interest Calculation Methods**:
- **Flat Rate**: Interest on original principal
- **Reducing Balance**: Interest on outstanding balance
- **Compound**: Interest on interest

#### Track Repayments

**View Repayment Schedule**:
- Expected payment dates
- Payment amounts
- Principal vs. interest breakdown
- Outstanding balance
- Payment status (on-time, late, missed)

**Record Manual Payments**:
1. Navigate to loan details
2. Click "Record Payment"
3. Enter amount and date
4. Select payment method
5. Add reference number
6. Submit
7. System updates balance and schedule

### 3. Contribution Management

#### Record Contributions

**Types**:
- **Savings**: Regular member savings
- **Share Capital**: Equity contributions
- **Entrance Fee**: New member fee
- **Special Levies**: One-time contributions

**Steps**:
1. Go to "Contributions"
2. Click "Record Contribution"
3. Select member
4. Choose contribution type
5. Enter amount and date
6. Select payment method
7. Add reference number (optional)
8. Submit

**Bulk Contribution Upload**:
- Upload CSV file
- Map columns to fields
- Review and import
- System updates all member balances

### 4. Staff Management

#### Add Cooperative Staff

**Available Roles**:
- **Loan Officer**: Process and approve loans
- **Auditor**: Review financial records
- **Accountant**: Manage finances
- **General Staff**: Limited access

**Steps**:
1. Navigate to "Staff"
2. Click "Add Staff Member"
3. Fill in details:
   - Full name, email, phone
   - Select role
   - Set permissions (role-based defaults)
4. Choose to link existing member or create new user
5. Set status (active/inactive)
6. Click "Create Staff"

**System Generates**:
- Unique login URL
- Staff credentials
- Role-specific dashboard access

**Permissions by Role**:

| Feature | Loan Officer | Auditor | Accountant | General Staff |
|---------|-------------|---------|------------|--------------|
| View Members | ✓ | ✓ | ✓ | ✓ |
| Add Members | - | - | - | - |
| Process Loans | ✓ | - | - | - |
| View Financials | ✓ | ✓ | ✓ | ✓ |
| Edit Settings | - | - | - | - |
| Generate Reports | ✓ | ✓ | ✓ | - |

#### Generate Login URLs

**Purpose**: Create unique access links for staff members

**Steps**:
1. Go to staff member details
2. Click "Generate Login URL"
3. Copy secure URL
4. Share via secure channel (email, SMS)
5. URL contains encrypted token
6. Staff uses URL to access their dashboard

**Security**:
- URL contains authentication token
- Single-use or time-limited
- Logged in activity logs

### 5. Financial Reports

#### Available Reports

**Member Reports**:
- Member list with balances
- New members by period
- Member activity summary
- Inactive members

**Loan Reports**:
- Loan portfolio summary
- Repayment performance
- Default analysis
- Loan approval rates
- Disbursement schedule

**Financial Reports**:
- Income statement
- Balance sheet
- Cash flow statement
- Contribution summary
- Fee income analysis

**Audit Reports**:
- Activity logs by user
- Transaction history
- Account changes
- Compliance checklist

#### Generate Reports

**Steps**:
1. Navigate to "Reports"
2. Select report type
3. Set parameters:
   - Date range
   - Specific members (optional)
   - Filters
4. Click "Generate"
5. Review on-screen
6. Export options:
   - PDF (formatted)
   - Excel (data analysis)
   - CSV (raw data)

**Scheduled Reports**:
- Set up automatic generation
- Choose frequency (daily, weekly, monthly)
- Select recipients
- Configure delivery method

### 6. Services Management

#### Create Cooperative Services

**Service Types**:
- Products for sale
- Member benefits
- Financial services
- Educational programs
- Insurance packages

**Setup Steps**:
1. Go to "Services"
2. Click "Create Service"
3. Enter service details:
   - Name and category
   - Description
   - Pricing/fees
   - Eligibility rules
   - Application instructions
   - Required documents
4. Upload images
5. Set status (active/inactive)
6. Publish

#### Manage Applications

**Process Service Applications**:
1. View pending applications
2. Review member eligibility
3. Check required documents
4. Approve or reject
5. Add notes
6. Notify member

### 7. Settings & Configuration

#### Organization Profile

**Editable Information**:
- Cooperative name
- Contact details
- Physical address
- Registration number
- Logo and branding
- Operating hours
- Social media links

#### Subscription Management

**View Subscription**:
- Current plan (monthly/yearly)
- Expiration date
- Payment status
- Available features
- Member limit

**Upgrade/Downgrade**:
- Compare plans
- Select new plan
- Process payment
- Instant activation

#### Notification Settings

**Configure Notifications**:
- Email templates
- SMS alerts
- In-app notifications
- Member communication preferences
- Staff notification routing

### 8. Activity Logs

#### View Cooperative Activity

**Logged Actions**:
- Member additions/updates
- Loan approvals/rejections
- Contribution recordings
- Staff account changes
- Settings modifications
- Report generations

**Filter Options**:
- By date range
- By staff member
- By action category
- By target (member, loan, etc.)

**Use Cases**:
- Audit compliance
- Track staff performance
- Investigate issues
- Generate audit reports

## Common Workflows

### Workflow 1: Onboard New Member

1. Collect member information
2. Add member to system
3. Record initial contribution
4. Send welcome email with login details
5. Schedule orientation

**Estimated Time**: 10 minutes

### Workflow 2: Process Loan Application

1. Review application from dashboard
2. Verify member eligibility
3. Check savings balance
4. Verify guarantors
5. Calculate loan terms
6. Approve and generate schedule
7. Notify member
8. Arrange disbursement

**Estimated Time**: 15-20 minutes

### Workflow 3: Monthly Reconciliation

1. Generate contribution report
2. Generate loan repayment report
3. Compare with bank statements
4. Record any manual adjustments
5. Generate financial statements
6. Share with board/committee

**Estimated Time**: 2-3 hours

## Mobile Access

The dashboard is fully responsive and works on:
- Desktop computers
- Tablets
- Smartphones

**Mobile Tips**:
- Use landscape mode for reports
- Pull down to refresh data
- Swipe for quick actions
- Use quick filters

## Best Practices

### Security

1. **Never share login credentials**
2. **Use strong passwords** (12+ characters)
3. **Change passwords quarterly**
4. **Log out on shared devices**
5. **Review activity logs weekly**
6. **Limit staff access** to needed features only

### Data Management

1. **Back up data regularly** (use export feature)
2. **Archive old records** annually
3. **Verify data accuracy** before reports
4. **Document important decisions** in notes
5. **Keep member information current**

### Member Communication

1. **Respond to applications within 48 hours**
2. **Send monthly statements**
3. **Notify of policy changes**
4. **Use professional language**
5. **Document all communications**

## Troubleshooting

### Common Issues

**Cannot Add Member**:
- Check required fields are filled
- Verify email is unique
- Ensure member ID is unique

**Loan Not Calculating Correctly**:
- Verify loan type settings
- Check interest rate configuration
- Review duration input

**Report Not Generating**:
- Check date range is valid
- Verify data exists for period
- Try smaller date range

### Support

- **Email**: support@coopeasy.com
- **Phone**: Available in Settings
- **Help Center**: Click "?" icon
- **Submit Ticket**: Via Help menu

## Updates & Training

### Stay Updated

- Check "What's New" section regularly
- Subscribe to product updates
- Join admin community forum
- Attend monthly webinars

### Training Resources

- Video tutorials library
- Step-by-step guides
- Interactive demos
- Best practices documentation

---

**Questions?** Contact COOPEASY Support or refer to the complete documentation at docs.coopeasy.com
