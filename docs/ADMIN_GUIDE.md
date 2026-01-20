# COOPEASY Admin Dashboard Guide

## Overview

The COOPEASY Admin Dashboard provides complete control over the platform, including cooperative management, staff administration, and system configuration.

## Accessing the Dashboard

**URL**: `/coopeasy/admin/dashboard`

**Requirements**:
- CoopEasy admin account with `manager` role
- Active status in `coopeasy_admins` table

## Dashboard Features

### 1. Cooperative Management

#### Approve Pending Cooperatives

**Location**: Approvals Section

**Steps**:
1. Navigate to "Approvals" from the main menu
2. Review pending cooperative applications
3. Click "View Details" to see full application
4. Choose "Approve" or "Reject" with reason
5. System creates initial admin account for approved cooperatives

**Best Practices**:
- Verify registration documents
- Check contact information
- Confirm payment/subscription status
- Review cooperative's stated purpose

#### View All Cooperatives

**Location**: Organizations Section

**Information Displayed**:
- Organization name and ID
- Registration date
- Current status (active, paused, suspended)
- Subscription status
- Member count
- Recent activity

**Actions Available**:
- View detailed profile
- Suspend/activate cooperative
- Assign staff handlers
- Generate reports

### 2. Staff Management

#### Add Platform Staff

**Location**: Staff Management Section

**Steps**:
1. Click "Add Staff Member"
2. Enter staff details:
   - Full name
   - Email address
   - Phone number
   - Role selection:
     - **Registration Handler**: Processes new cooperative registrations
     - **Approval Handler**: Reviews and approves cooperatives
     - **Support Handler**: Provides technical support
     - **Manager**: Full platform access
3. Optionally assign specific cooperatives
4. Set initial status (active/inactive)
5. System generates login credentials

**Permissions by Role**:

| Permission | Registration | Approval | Support | Manager |
|-----------|-------------|----------|---------|---------|
| View Cooperatives | ✓ | ✓ | ✓ | ✓ |
| Approve Registrations | ✓ | ✓ | - | ✓ |
| Manage Staff | - | - | - | ✓ |
| System Settings | - | - | - | ✓ |
| View All Reports | - | ✓ | - | ✓ |
| Broadcast Messages | - | - | - | ✓ |

#### Manage Existing Staff

**Actions**:
- Edit staff details
- Change role assignments
- Suspend/reactivate accounts
- View activity logs
- Reset passwords
- Update assigned cooperatives

### 3. System Reports

#### Available Reports

**Platform Overview**:
- Total cooperatives (active/inactive)
- Total members across all cooperatives
- Monthly growth statistics
- Revenue metrics
- Subscription status breakdown

**Cooperative Performance**:
- Top cooperatives by member count
- Most active cooperatives
- Subscription compliance
- Support ticket statistics

**Financial Overview**:
- Subscription revenue
- Payment success rates
- Outstanding balances

#### Generating Reports

1. Navigate to "Reports" section
2. Select report type
3. Choose date range
4. Apply filters (if needed)
5. Click "Generate Report"
6. Export as PDF or CSV

### 4. Broadcast Messages

#### Send System-Wide Announcements

**Use Cases**:
- Platform maintenance notifications
- Feature announcements
- Policy updates
- Emergency alerts

**Steps**:
1. Go to "Broadcasts" section
2. Click "Create Broadcast"
3. Fill in message details:
   - Title
   - Message content
   - Message type (announcement, alert, reminder)
   - Target audience (all cooperatives, specific ones)
4. Choose delivery method:
   - In-app notification
   - Email notification
   - SMS (if configured)
5. Schedule or send immediately
6. Review and confirm

**Best Practices**:
- Keep messages concise
- Use clear subject lines
- Schedule during business hours
- Test with small group first
- Track read rates

### 5. Platform Settings

#### Configuration Options

**General Settings**:
- Platform name and branding
- Contact information
- Support email/phone
- Terms of service URL
- Privacy policy URL

**Subscription Plans**:
- Plan definitions (monthly/yearly)
- Pricing tiers
- Feature access per plan
- Trial period settings

**Payment Settings**:
- Payment gateway configuration
- Webhook URLs
- Currency settings
- Tax configuration

**Email Settings**:
- SMTP configuration
- Email templates
- Sender information
- Notification preferences

**Security Settings**:
- Password requirements
- Session timeout duration
- Multi-factor authentication
- IP whitelisting
- Login attempt limits

### 6. Activity Monitoring

#### View Platform Activity Logs

**Information Captured**:
- User authentication events
- Cooperative approvals/rejections
- Staff account changes
- System configuration updates
- Report generations
- Broadcast message sends

**Filtering Options**:
- By date range
- By action type
- By staff member
- By cooperative
- By success/failure

**Use Cases**:
- Security audits
- Compliance reporting
- Issue troubleshooting
- Performance analysis

## Dashboard Navigation

### Main Menu Items

1. **Dashboard Home** - Overview and quick stats
2. **Approvals** - Pending cooperative applications
3. **Organizations** - All cooperatives list
4. **Staff** - Platform staff management
5. **Reports** - Analytics and insights
6. **Broadcasts** - System announcements
7. **Settings** - Platform configuration
8. **Activity** - Audit logs
9. **Profile** - Your admin profile

### Quick Actions

- Approve pending cooperative (from dashboard home)
- Add new staff member (from dashboard home)
- Send urgent broadcast (from dashboard home)
- View recent activity (from dashboard home)

## Common Tasks

### Task 1: Approve a New Cooperative

1. Check "Pending Approvals" widget on dashboard
2. Click on cooperative name
3. Review registration details
4. Verify payment information
5. Click "Approve"
6. System creates admin account
7. Welcome email sent to cooperative

**Time**: ~5 minutes

### Task 2: Add Platform Staff

1. Navigate to Staff section
2. Click "Add Staff Member"
3. Enter details and select role
4. Assign cooperatives (optional)
5. Click "Create Staff"
6. Share login credentials securely

**Time**: ~3 minutes

### Task 3: Send Platform Announcement

1. Go to Broadcasts section
2. Click "Create Broadcast"
3. Write message
4. Select all cooperatives
5. Choose delivery: email + in-app
6. Preview message
7. Send

**Time**: ~10 minutes

### Task 4: Generate Monthly Report

1. Open Reports section
2. Select "Monthly Overview"
3. Set date range (last month)
4. Click "Generate"
5. Review metrics
6. Export as PDF
7. Share with stakeholders

**Time**: ~5 minutes

## Keyboard Shortcuts

- `Ctrl/Cmd + K` - Quick search
- `Ctrl/Cmd + /` - Help menu
- `Esc` - Close modal/dialog
- `Tab` - Navigate form fields

## Tips & Best Practices

### Efficiency Tips

1. **Use bulk actions** for managing multiple cooperatives
2. **Set up saved filters** for frequent queries
3. **Schedule reports** to run automatically
4. **Create broadcast templates** for common messages
5. **Use activity logs** to track your own actions

### Security Best Practices

1. **Never share admin credentials**
2. **Rotate passwords regularly** (every 90 days)
3. **Review activity logs weekly**
4. **Enable 2FA** if available
5. **Log out when leaving workstation**
6. **Be cautious with suspension actions**

### Communication Best Practices

1. **Respond to support tickets within 24 hours**
2. **Keep cooperatives informed** of maintenance
3. **Document decisions** in cooperative notes
4. **Use professional language** in all communications
5. **Follow up on critical actions**

## Troubleshooting

### Cannot Access Dashboard

**Check**:
- Are you logged in?
- Is your role set to "manager"?
- Is your account status "active"?
- Clear browser cache and cookies

### Changes Not Saving

**Solutions**:
- Check internet connection
- Verify you have permission
- Try refreshing the page
- Contact technical support

### Reports Not Generating

**Solutions**:
- Verify date range is valid
- Check if data exists for period
- Try smaller date range
- Export to CSV instead of PDF

## Support

For administrative support:
- Email: admin@coopeasy.com
- Phone: +234-XXX-XXX-XXXX
- Emergency: admin-emergency@coopeasy.com

## Appendix

### Activity Log Action Categories

- `authentication` - Login/logout events
- `cooperative_management` - Cooperative CRUD operations
- `staff_management` - Staff account changes
- `settings` - Configuration updates
- `report_access` - Report generations
- `broadcast` - Message sends

### Status Values

**Cooperative Status**:
- `pending` - Awaiting approval
- `active` - Fully operational
- `paused` - Temporarily inactive
- `suspended` - Administratively blocked
- `rejected` - Application denied

**Staff Status**:
- `active` - Can log in and work
- `suspended` - Temporarily blocked
- `inactive` - Permanently disabled
