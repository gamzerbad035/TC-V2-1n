# Loan Officer Dashboard Guide

## Overview

The Loan Officer Dashboard is designed for efficient loan application processing, approval workflow management, and repayment tracking.

## Accessing the Dashboard

**URL**: `/{cooperative-slug}/loan/dashboard`

**Example**: `https://app.coopeasy.com/sunrise-cu/loan/dashboard`

**Requirements**:
- Cooperative staff account with `loan_officer` role
- Active status
- Assigned to specific cooperative

## Dashboard Features

### 1. Loan Application Queue

#### View Pending Applications

**Dashboard Home**:
- **New Applications**: Unreviewed applications
- **Under Review**: Applications you're currently processing
- **Pending Approval**: Applications awaiting final approval
- **Recently Processed**: Your recent decisions

**Application Cards Show**:
- Member name and ID
- Loan amount requested
- Loan purpose
- Application date
- Days pending
- Priority indicator

### 2. Process Applications

#### Review Application Details

**Member Information**:
- Full name and membership ID
- Membership duration
- Current status and tier
- Contact information
- Employment details
- Monthly income

**Financial Summary**:
- Total savings balance
- Previous loans history
- Repayment track record
- Current outstanding loans
- Debt-to-income ratio

**Loan Details**:
- Amount requested
- Purpose of loan
- Proposed duration
- Loan type/product
- Interest rate (calculated)
- Monthly payment amount
- Total repayment amount

**Guarantor Information** (if required):
- Guarantor 1: Name, relationship, contact
- Guarantor 2: Name, relationship, contact
- Guarantor verification status
- Guarantor consent documents

**Supporting Documents**:
- Valid ID card
- Proof of employment
- Recent pay slips
- Bank statements
- Other required documents

#### Eligibility Verification

**System Performs Automatic Checks**:
- Active membership (yes/no)
- Minimum savings balance (met/not met)
- No defaulted loans (clear/issue)
- Loan limit not exceeded (ok/exceeded)
- Debt-to-income ratio (acceptable/high)

**Manual Verification**:
- Review employment details
- Verify income documentation
- Confirm guarantor eligibility
- Assess repayment capacity
- Check credit history notes

#### Make Decision

**Approve Application**:
1. Verify all eligibility criteria met
2. Confirm supporting documents valid
3. Review and adjust loan terms if needed
4. Add approval notes
5. Click "Approve Loan"
6. System generates:
   - Approval notification to member
   - Loan agreement document
   - Repayment schedule
   - Disbursement instructions

**Request More Information**:
1. Click "Request Information"
2. Specify what's needed
3. Add detailed notes
4. Submit request
5. Application moves to "Pending Info"
6. Member receives notification

**Reject Application**:
1. Click "Reject Loan"
2. Select rejection reason:
   - Insufficient savings
   - Poor repayment history
   - Unverified employment
   - Exceeded debt limit
   - Invalid documentation
   - Other (specify)
3. Add detailed explanation
4. Submit rejection
5. Member receives notification with reason

### 3. Loan Portfolio Management

#### View Active Loans

**List View Shows**:
- Member name
- Loan ID and type
- Principal amount
- Outstanding balance
- Monthly payment
- Next payment due
- Repayment status
- Days overdue (if applicable)

**Filter Options**:
- By loan type
- By repayment status
- By member
- By disbursement date
- By overdue status

#### Loan Details Page

**Information Displayed**:
- Loan summary and terms
- Disbursement details
- Full repayment schedule
- Payment history
- Outstanding balance breakdown
- Late payment penalties
- Contact and notes

**Actions Available**:
- Record manual payment
- Adjust schedule (with approval)
- Add notes
- Send reminder
- Generate statement

### 4. Repayment Tracking

#### Record Payments

**Manual Payment Entry**:
1. Navigate to loan details
2. Click "Record Payment"
3. Enter details:
   - Amount paid
   - Payment date
   - Payment method (cash, transfer, cheque)
   - Reference number
   - Bank/source
4. Add notes (optional)
5. Submit
6. System:
   - Updates outstanding balance
   - Updates schedule
   - Generates receipt
   - Notifies member

**Bulk Payment Upload**:
1. Click "Upload Payments"
2. Download CSV template
3. Fill in payment data
4. Upload file
5. Review preview
6. Confirm import
7. System processes all payments

#### Payment Reminders

**Automatic Reminders**:
- 7 days before due date
- On due date
- 3 days after due date (overdue)
- 7 days after due date (urgent)

**Manual Reminders**:
1. Select overdue loans
2. Click "Send Reminders"
3. Choose method (email, SMS, both)
4. Customize message (optional)
5. Send

### 5. Loan Products Management

#### View Loan Types

**Available Information**:
- Product name and code
- Interest rate and calculation method
- Amount range (min-max)
- Duration range
- Processing fees
- Late payment penalties
- Guarantor requirements
- Eligibility criteria
- Active/inactive status

#### Create New Loan Type

**Steps**:
1. Click "Create Loan Type"
2. Enter basic details:
   - Product name
   - Product code
   - Description
3. Set financial terms:
   - Interest rate (%)
   - Interest calculation method
   - Minimum amount
   - Maximum amount
   - Minimum duration (months)
   - Maximum duration (months)
   - Processing fee (%)
   - Late payment penalty (%)
4. Set requirements:
   - Minimum savings (%)
   - Minimum membership duration (months)
   - Requires guarantor (yes/no)
   - Number of guarantors
   - Required documents list
5. Define eligibility criteria:
   - Maximum debt-to-income ratio
   - Minimum credit score (if tracked)
   - Special conditions
6. Activate product
7. Save

### 6. Reports & Analytics

#### Available Reports

**Loan Portfolio Reports**:
- Total loans disbursed
- Outstanding portfolio value
- Repayment performance
- Default analysis
- Interest income

**Performance Reports**:
- Applications processed
- Approval rate
- Average processing time
- Member satisfaction
- Loan demand trends

**Risk Reports**:
- Overdue loans
- High-risk loans
- Default probability
- Portfolio at risk (PAR)

#### Generate Reports

1. Select report type
2. Set date range
3. Apply filters
4. Click "Generate"
5. Review results
6. Export (PDF, Excel, CSV)

### 7. Member Communication

#### Send Notifications

**Templates Available**:
- Application received
- More information needed
- Application approved
- Loan disbursed
- Payment reminder
- Payment received
- Loan completed

**Custom Messages**:
1. Click "Send Message"
2. Select member(s)
3. Choose template or write custom
4. Select delivery method
5. Preview message
6. Send

## Common Tasks

### Task 1: Process Standard Loan Application

**Steps**:
1. Open application from queue (2 min)
2. Review member eligibility (5 min)
3. Verify documents (5 min)
4. Check guarantors (3 min)
5. Make decision (2 min)
6. Add notes and submit (3 min)

**Total Time**: ~20 minutes

### Task 2: Handle Overdue Loans

**Daily Routine**:
1. Check overdue loans report (5 min)
2. Send automated reminders (2 min)
3. Call high-value debtors (30 min)
4. Update notes with outcomes (10 min)
5. Escalate serious cases (as needed)

**Total Time**: ~45 minutes daily

### Task 3: Month-End Reconciliation

**Steps**:
1. Generate repayment report (5 min)
2. Compare with recorded payments (30 min)
3. Investigate discrepancies (varies)
4. Update records (15 min)
5. Generate performance summary (10 min)
6. Submit to admin (5 min)

**Total Time**: ~1-2 hours monthly

## Best Practices

### Loan Processing

1. **Review applications within 48 hours**
2. **Verify all documents thoroughly**
3. **Check guarantor eligibility**
4. **Document decision rationale**
5. **Communicate clearly with members**
6. **Follow up on pending information promptly**

### Risk Management

1. **Never bypass eligibility checks**
2. **Flag suspicious applications**
3. **Monitor repayment patterns**
4. **Escalate high-risk cases**
5. **Document all waivers and exceptions**

### Member Relations

1. **Be professional and courteous**
2. **Explain rejection reasons clearly**
3. **Offer guidance on improving eligibility**
4. **Respond to inquiries within 24 hours**
5. **Maintain confidentiality**

## Tips for Efficiency

### Quick Actions

- Use keyboard shortcuts
- Set up custom filters
- Save common search queries
- Use bulk actions for similar tasks
- Schedule dedicated processing time

### Daily Workflow

**Morning** (9 AM - 12 PM):
- Review new applications
- Process high-priority loans
- Follow up on pending info

**Afternoon** (2 PM - 5 PM):
- Record payments
- Send reminders
- Handle member inquiries
- Update loan notes

**End of Day**:
- Check overdue loans
- Review tomorrow's schedule
- Update work log

## Troubleshooting

### Application Won't Submit

**Check**:
- All required fields filled
- Documents uploaded properly
- Internet connection stable
- No system errors displayed

**Solutions**:
- Save as draft
- Try different browser
- Contact tech support

### Payment Not Updating Balance

**Check**:
- Payment amount correct
- Loan ID correct
- Date format valid
- Internet connection

**Solutions**:
- Refresh page
- Re-enter payment
- Contact support if persists

## Activity Logging

**All Your Actions Are Logged**:
- Application reviews
- Approval/rejection decisions
- Payment recordings
- Notes added
- Report generations
- Messages sent

**Why It Matters**:
- Accountability
- Audit trail
- Performance tracking
- Dispute resolution

## Support & Training

**Need Help?**
- Click "?" icon for help
- Access video tutorials
- Email: loanofficer@coopeasy.com
- Phone support: Check Settings
- Submit support ticket

**Training Resources**:
- Loan processing guide
- Risk assessment checklist
- Communication templates
- Best practices handbook
- Quarterly training sessions

---

**Remember**: Your role is critical to member satisfaction and cooperative financial health. Process loans fairly, thoroughly, and promptly.
