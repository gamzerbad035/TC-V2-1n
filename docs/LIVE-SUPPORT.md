# Live support

## Workspaces

- Cooperative → CoovantaOS: floating **Live help** button on cooperative pages. A greeting opens the conversation. General questions go to the preset Quick help replies; **Speak to an agent**, sensitive questions, unanswered questions or requests for an agent place it in the waiting queue.
- Platform: `/auth/super_admin/live-support` with waiting/active/assistant/resolved filters, named assignment, join, replies and resolution. The dashboard launcher shows waiting count and a new-waiting toast while the browser is open.
- Member → cooperative: floating **Live help** button and `/member/live-support`. The conversation goes directly to their cooperative team.
- Cooperative inbox: `/auth/cooperative/live-support`. Owners can join, assign active eligible Operations administrators or another owner, reply and resolve.
- Operations administrator: `/staff/live-support`, included in their navigation. Other staff roles have no chat access. Existing staff subscription/session checks remain in force.

Only the assigned agent sends agent replies. A second agent cannot claim someone else's assigned conversation; an owner or platform administrator can explicitly reassign it. System messages preserve assignment and resolution events. Requesters can start a new conversation after resolution; previous transcripts remain available.

## Preset questions and answers

No OpenAI key, model configuration or external AI service is required. `SUPPORT_QUESTIONS` in `lib/support-policy.ts` defines the questions shown as buttons and the approved answers. `supportAnswer` matches those questions, including case/punctuation variations. Unrecognized messages and requests for an agent enter the human queue. Replies are labelled automated, not AI. Preset help applies to cooperative → CoovantaOS chats; member chats still go directly to their cooperative team.

Super administrators use `/auth/super_admin/live-support` to view the waiting queue, select an active platform agent by name, join, reply and resolve. Their dashboard launcher shows waiting notices. They do not need any AI configuration to operate support.

## Delivery and retention

Messages persist in Supabase and are delivered through authenticated, no-store polling: open conversation every 3 seconds, inbox every 5 seconds, dashboard waiting notice every 10 seconds. Hidden tabs pause polling except for the Administrative waiting notice. Browsers can throttle background tabs.

On Administrative → Live support, select **Test sound** once to enable audio in that tab. The sound setting is saved in this browser. The first check establishes a silent baseline. Later checks chime for new waiting conversations and keep the visual notice available when muted. Keep the portal open. These are browser notices, not push notifications or email alerts, and there is no claim of agent online presence or guaranteed response time.

Latest 100 conversations per status view; status filters keep waiting conversations discoverable. Transcript loads latest 100 messages and can page backwards. No attachments or automatic transcript deletion. Organization deletion cascades support records. Define retention before storing long-lived sensitive support content.

## Security and verification

`support_conversations`, `support_messages` and the action RPC are service-role only with RLS enabled and public grants revoked. The API verifies current portal sessions, MFA where applicable, staff role/subscription and requester/tenant scope. The browser cannot select an organization, impersonate an agent or invoke assistant writes. Platform support cannot read cooperative/member conversations through these endpoints. Mutations require same-origin requests, bounded text and persistent per-actor throttling. Identity and sender names come from verified server records.

The locked RPC serializes assignment, preserves idempotent message retries and suppresses delayed AI responses after takeover or later messages. Assignment/resolution history is persisted as system events in the transcript. Schema is additive; no existing account or financial data is changed.

Run `node --test tests/live-support.test.mjs`, full `node --test tests/*.test.mjs`, TypeScript and the production build. Tests cover tenant/channel boundaries, private database grants, retry safety, double claims, reassignment restrictions, closed conversations, preset answers and stale assistant responses. Signed-in multi-browser acceptance requires deployment/account testing.

## Visitor help

Public, login and registration pages show a Live help button with preset answers. The accessible popover supports Escape, keyboard focus and collapsible questions, with a Contact link for further help. Visitor help does not fetch private conversations or create anonymous support sessions. Authenticated portal conversations retain their existing access controls. No AI provider key is needed.
