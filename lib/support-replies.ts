// Staff-only drafting aid. Use the message for ranking, never interpolate it into a reply.
export type ReplyAudience = "whatsapp" | "cooperative" | "member";
type Reply = { title: string; body: string; match?: RegExp };

export function suggestedReplies(
  audience: ReplyAudience,
  incoming: string,
  search = "",
) {
  const member = audience === "member";
  const whatsapp = audience === "whatsapp";
  const replies: Reply[] = [
    {
      title: "Protect the account",
      match:
        /\b(fraud\w*|scam\w*|hack\w*|unauthori[sz]ed|suspicious|stolen|compromised|not me|not mine|didn.t (make|authori[sz]e))\b/i,
      body: "Thank you for flagging this. Please pause any further transactions and tell me what you noticed and when. Keep your password, PIN and verification codes private.",
    },
    {
      title: "Trace a missing payment",
      match:
        /\b(debited|charged|paid twice|missing (payment|deposit)|double (debit|charge)|pending (payment|transfer)|payment (pending|failed)|transfer (pending|failed)|not (yet )?(credited|reflecting|showing)|haven.t received (my |the )?(money|funds|deposit|payment|transfer)|refund\w*|reversal)\b/i,
      body: "I’m sorry about the trouble with your payment. Please share the transaction reference, amount and date so I can check. If you were debited, please don’t pay again while we review it.",
    },
    {
      title: "Sign-in help",
      match:
        /\b(log ?in|logging in|sign ?in|signing in|access|password|locked out|otp|2fa|verification code)\b/i,
      body: "Which step is giving you trouble when you sign in? Please share the error message only. Never send your password, PIN or verification code.",
    },
    {
      title: "Welcome",
      match:
        /^(hi|hello|hey|good (morning|afternoon|evening)|salaam|assalamu\S*|help)[.! ,?]*$/i,
      body: member
        ? "Hello, thank you for contacting your cooperative. How can I help you today?"
        : whatsapp
          ? "Hello, welcome to CoovantaOS. Are you enquiring about our services or do you need help with an existing account?"
          : "Hello, thank you for contacting CoovantaOS support. How can I help your cooperative today?",
    },
    {
      title: "Acknowledge a delay",
      match:
        /\b(still waiting|delay\w*|taking too long|no (response|reply)|frustrat\w*|how long|any update)\b/i,
      body: "I’m sorry you’ve had to wait. Let me check where things stand so I can give you an accurate update.",
    },
    {
      title: "Check the details",
      body: "Thank you for explaining. Please give me a moment to review the details you’ve shared.",
    },
    {
      title: "Clarify the issue",
      match: /\b(error|failed|broken|issue|problem|not working|can.t open)\b/i,
      body: "Could you tell me what you were trying to do and what happened instead? If you saw an error, please share the wording without any private details.",
    },
    {
      title: "Wallet enquiry",
      match:
        /\b(wallet|deposits?|transfers?|payments?|balances?|funding|top[ -]?up)\b/i,
      body: member
        ? "Are you trying to add money to your wallet or check a transfer you’ve already made?"
        : whatsapp
          ? "Is this about a cooperative wallet or a member wallet? Please let me know whether you’re making a deposit or checking an earlier transfer."
          : "Does this concern your cooperative’s operating balance or a member’s wallet? That will help me check the right record.",
    },
    {
      title: "Withdrawal status",
      match: /\b(withdraw\w*|payouts?|cash out)\b/i,
      body: "Please tell me when you requested the withdrawal and what status is showing. There’s no need to share your bank account details.",
    },
    {
      title: "Savings and contributions",
      match: /\b(savings?|contribut\w*|thrift|ajo|esusu)\b/i,
      body: member
        ? "Is this about a personal savings goal or a cooperative savings programme? Please tell me which contribution you’d like me to check."
        : "Is this about a member’s personal savings or a cooperative savings programme? Please tell me which entry you’re checking.",
    },
    {
      title: "Loan enquiry",
      match: /\b(loans?|borrow\w*|repay\w*|instal+ments?)\b/i,
      body: member
        ? "Are you asking about applying for a loan, checking an application or making a repayment? I can guide you through the next step."
        : "Is the issue with a loan application, disbursement or repayment? Please tell me what status is currently displayed.",
    },
    {
      title: member ? "Membership application" : "Cooperative registration",
      match:
        /\b(register\w*(?! (a )?(new )?members?\b)|registration|sign ?up|onboard\w*|membership|approv\w*|activat\w*)\b/i,
      body: member
        ? "Have you received an invitation to join the cooperative, or have you already submitted your membership application?"
        : "Have you started registering your cooperative or already submitted the application? Please tell me the last step you completed.",
    },
  ];
  if (!member)
    replies.push(
      {
        title: "Invite a member",
        match:
          /\b(invit(e\w*|ing|ations?)|(add|register|enrol\w*) (a |new )*members?)\b/i,
        body: "Open Members in your cooperative dashboard and select Add member. Enter the required details and follow the invitation steps. Let me know if you get stuck.",
      },
      {
        title: "Plans and pricing",
        match:
          /\b(plans?|subscription\w*|renew\w*|pric\w*|costs?|fees?|how much|upgrad\w*|trial|demo)\b/i,
        body: whatsapp
          ? "I’d be happy to help you choose a CoovantaOS plan. Roughly how many members does your cooperative have, and which features matter most to you?"
          : "Open Subscription in your dashboard to see your current plan and renewal options. Which plan or feature would you like to discuss?",
      },
      {
        title: "Reports and exports",
        match: /\b(report\w*|export\w*|csv|statement\w*|download\w*)\b/i,
        body: "Which records do you need and what period should they cover? I can help you find the right report for your cooperative.",
      },
    );
  replies.push(
    {
      title: "Offer a referral",
      match: /\b(escalat\w*|manager|supervisor|specialist)\b/i,
      body: "Would you like me to refer this to a colleague for further review? I can include a summary so you won’t have to explain everything again.",
    },
    {
      title: "Confirm the outcome",
      match: /\b(tried|done|completed|followed|checked)\b/i,
      body: "Thank you for trying that. Can you confirm whether the issue is resolved or tell me what you see now?",
    },
    {
      title: "Close the conversation",
      match:
        /\b(thanks|thank you|resolved|sorted|fixed|working now|all good)\b/i,
      body: member
        ? "You’re welcome. Is there anything else I can help you with before we close this chat?"
        : "Thank you for contacting CoovantaOS. Is there anything else I can help you with today?",
    },
  );
  const terms = search.trim().toLowerCase().split(/\s+/);
  const matches = replies.filter((r) =>
    terms.every((t) => (r.title + " " + r.body).toLowerCase().includes(t)),
  );
  // Specific problems take priority over generic words such as “issue”.
  const score = (r: Reply) => {
    if (r.match?.test(incoming.trim())) {
      if (r.title === "Protect the account") return 5;
      if (r.title === "Trace a missing payment" || r.title === "Sign-in help")
        return 4;
      if (
        ["Clarify the issue", "Wallet enquiry", "Acknowledge a delay"].includes(
          r.title,
        )
      )
        return 2;
      return 3;
    }
    return ["Welcome", "Check the details", "Clarify the issue"].includes(
      r.title,
    )
      ? 1
      : 0;
  };
  return matches.sort((a, b) => score(b) - score(a));
}

export function appendReply(draft: string, text: string, limit: number) {
  const next = draft.trim() ? draft.trimEnd() + "\n\n" + text : text;
  return next.length <= limit ? next : null;
}
