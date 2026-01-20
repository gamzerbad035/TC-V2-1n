# TrustCoop Notification System Setup

This document explains how to configure SMS and Email notifications for the TrustCoop platform.

## SMS Notifications (Termii)

### Required Environment Variables

Add the following to your Vercel environment variables (Vars section):

\`\`\`
TERMII_API_KEY=your_termii_api_key_here
TERMII_SENDER_ID=TrustCoop
\`\`\`

### Getting Termii Credentials

1. Sign up at [termii.com](https://termii.com)
2. Navigate to your Dashboard > Settings > API Keys
3. Copy your API Key
4. Create a Sender ID (e.g., "TrustCoop") and get it approved

### SMS Features

- New member registration alerts to cooperative admins
- Loan application notifications
- Payment confirmations
- OTP verification

## Email Notifications (Resend)

### Required Environment Variables

The `RESEND_API_KEY` is already configured in your project.

### Email Features

- Member registration confirmation
- Loan approval/rejection notifications
- Payment receipts
- Cooperative credentials

## Dashboard Notifications

When a new member registers, a notification is automatically created in the database and will appear on the cooperative admin's dashboard. The notifications table stores:

- `notification_type`: Type of notification (e.g., "new_member_registration")
- `title`: Short title
- `message`: Full notification message
- `is_read`: Read status
- `related_entity_type`: Type of related entity (e.g., "member")
- `related_entity_id`: UUID of the related entity

## Cooperative Notification Settings

Each cooperative can configure their notification preferences:

- `notification_email`: Email address for admin notifications
- `notification_phone`: Phone number for SMS alerts
- `email_alerts_enabled`: Enable/disable email notifications
- `sms_alerts_enabled`: Enable/disable SMS notifications

These can be configured in the cooperative settings page.

## Troubleshooting

### SMS Not Sending

1. Check that `TERMII_API_KEY` is set correctly
2. Verify your Sender ID is approved
3. Check the server logs for `[v0] Termii API response` messages
4. Ensure phone numbers are in the correct format (234XXXXXXXXXX for Nigeria)

### Email Not Sending

1. Verify `RESEND_API_KEY` is configured
2. Check the domain is verified in Resend dashboard
3. Look for `[v0] Email send error` in server logs

### Dashboard Notifications Not Appearing

1. Check that the notifications are being created in the database
2. Verify the cooperative admin is viewing the correct organization's dashboard
3. Ensure the notification component is properly fetching notifications
