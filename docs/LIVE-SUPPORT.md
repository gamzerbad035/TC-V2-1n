# Live support

## Workspaces

- Cooperative → TrustCoop: floating **Live help** button on cooperative pages. A greeting opens the conversation. General questions go to the clearly labelled AI assistant; **Speak to an agent**, sensitive questions, unanswered questions or AI outages place it in the waiting queue.
- Platform: `/auth/super_admin/live-support` with waiting/active/assistant/resolved filters, named assignment, join, replies and resolution. The dashboard launcher shows waiting count and a new-waiting toast while the browser is open.
- Member → cooperative: floating **Live help** button and `/member/live-support`. The conversation goes directly to their cooperative team.
- Cooperative inbox: `/auth/cooperative/live-support`. Owners can join, assign active eligible Operations administrators or another owner, reply and resolve.
- Operations administrator: `/staff/live-support`, included in their navigation. Other staff roles have no chat access. Existing staff subscription/session checks remain in force.

Only the assigned agent sends agent replies. A second agent cannot claim someone else's assigned conversation; an owner or platform administrator can explicitly reassign it. System messages preserve assignment and resolution events. Requesters can start a new conversation after resolution; previous transcripts remain available.

## AI configuration

Add server-only `OPENAI_API_KEY` and `SUPPORT_AI_MODEL` to the environments that should answer general cooperative questions, then redeploy. Set these locally as well when testing locally. The model value must be a Responses API text model available to your OpenAI account. Neither variable is public or delivered to the browser. No AI credentials were present in the inspected Vercel configuration; without both variables the chat works with human handover.

The assistant uses approved help content in `lib/support-policy.ts`. It is not connected to payment tools, private account records or external search. Only the current support question and approved instructions are submitted; response storage is disabled. It must defer account-specific outcomes and unsupported questions. Do not send secrets through chat. Responses are labelled AI; greetings/fallbacks are system messages, not a pretend human agent. AI answers should be reviewed for accuracy as the product evolves.

## Delivery and retention

Messages persist in Supabase and are delivered through authenticated, no-store polling: open conversation every 3 seconds, inbox every 5 seconds, dashboard waiting notice every 10 seconds. Polling pauses in hidden tabs. These are browser notices, not push notifications or email alerts, and there is no claim of agent online presence or guaranteed response time.

Latest 100 conversations per status view; status filters keep waiting conversations discoverable. Transcript loads latest 100 messages and can page backwards. No attachments or automatic transcript deletion. Organization deletion cascades support records. Define retention before storing long-lived sensitive support content.

## Security and verification

`support_conversations`, `support_messages` and the action RPC are service-role only with RLS enabled and public grants revoked. The API verifies current portal sessions, MFA where applicable, staff role/subscription and requester/tenant scope. The browser cannot select an organization, impersonate an agent or invoke assistant writes. Platform support cannot read cooperative/member conversations through these endpoints. Mutations require same-origin requests, bounded text and persistent per-actor throttling. Identity and sender names come from verified server records.

The locked RPC serializes assignment, preserves idempotent message retries and suppresses delayed AI responses after takeover or later messages. Assignment/resolution history is persisted as system events in the transcript. Schema is additive; no existing account or financial data is changed.

Run `node --test tests/live-support.test.mjs`, full `node --test tests/*.test.mjs`, TypeScript and the production build. Tests cover tenant/channel boundaries, private database grants, retry safety, double claims, reassignment restrictions, closed conversations, AI failures and stale assistant responses. Signed-in multi-browser acceptance and a real model response require configured deployment credentials.
