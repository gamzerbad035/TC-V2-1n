# WhatsApp Cloud API
Deploy only after review and typecheck. The endpoint is https://coovantaos.com.ng/api/whatsapp/webhook (www also accepted). Existing administrative security remains unchanged.

Server-only environment variables:
- WHATSAPP_VERIFY_TOKEN: random 32-byte hex value; enter the identical value in Meta.
- META_APP_SECRET: Meta app secret.
- WHATSAPP_ACCESS_TOKEN: system user token with WhatsApp messaging permission and access to the existing account.
- WHATSAPP_PHONE_NUMBER_ID: existing registered number's ID.
- WHATSAPP_BUSINESS_ACCOUNT_ID: existing WABA ID.
- WHATSAPP_GRAPH_API_VERSION: supported Graph version shown in Meta dashboard (vNN.N).
- WHATSAPP_AUTOMATION_ENABLED: initially false; set true only after database setup and testing.

Run scripts/whatsapp-webhook-receipts.sql in the correct Supabase project. Use Meta Verify and save, subscribe to messages and ensure the app is subscribed to the WABA. Publish the app when requirements are satisfied. Test signed events and an actual inbound message from a separate number. Confirm no duplicate reply on repeated delivery. Never commit credentials. Do not disable Cloudflare administrative controls.

This first phase provides reactive list menus and FAQ responses only. It does not send proactive campaigns, implement a live agent inbox, store conversation content, or use AI. Human support routes to the website/email. Receipt IDs prevent duplicate sends; ambiguous or rejected attempts require manual investigation rather than automatic retry. Review receipt retention and monitoring before production. Disable automation with WHATSAPP_AUTOMATION_ENABLED=false and redeploy if needed.
