// Small, closed-set nearest-neighbour model. Only the topic leaves this module.
// Never train on customer messages or interpolate their text into a reply.
const examples = {
  pricing: [
    "pricing",
    "pricing plan",
    "pricing plan monthly",
    "pricing plan annual",
    "pricing monthly",
    "pricing annual",
    "pricing subscription",
    "pricing monthly subscription",
    "pricing annual subscription",
    "plan",
    "plan available",
    "compare plan",
    "subscription plan",
    "monthly subscription",
    "annual subscription",
  ],
  trial: [
    "free trial",
    "trial",
    "start trial",
    "start free trial",
    "long free trial",
    "long trial",
    "register",
    "register cooperative",
    "register free trial",
    "start cooperative",
    "get started",
    "join cooperative platform",
  ],
  demo: [
    "demo",
    "book demo",
    "book demo team",
    "demo team",
    "see demo",
    "get demo",
    "request demo",
    "request demo cooperative",
    "book demo cooperative",
  ],
  login: [
    "login",
    "login cooperative",
    "find cooperative",
    "reset password",
    "forgot password",
    "password reset link",
  ],
  office: [
    "office",
    "address",
    "office address",
    "location",
    "office location",
    "where located",
    "where office",
    "where office address",
    "where office located",
    "hours",
    "office hours",
    "opening hours",
    "working hours",
    "when open",
    "when office open",
  ],
  contact: [
    "email",
    "email address",
    "contact",
    "contact details",
    "contact email",
    "phone number",
    "contact number",
    "support email",
    "support email address",
    "enquiry email",
  ],
};
type Topic = keyof typeof examples;
const aliases: Record<string, string> = {
  price: "pricing",
  prices: "pricing",
  cost: "pricing",
  costs: "pricing",
  fees: "pricing",
  fee: "pricing",
  charges: "pricing",
  rates: "pricing",
  plans: "plan",
  packages: "plan",
  package: "plan",
  premium: "plan",
  basic: "plan",
  standard: "plan",
  annually: "annual",
  yearly: "annual",
  year: "annual",
  month: "monthly",
  registration: "register",
  signup: "register",
  subscriptions: "subscription",
  walkthrough: "demo",
  demonstration: "demo",
  arrange: "book",
  schedule: "book",
  company: "cooperative",
  organisation: "cooperative",
  organization: "cooperative",
  mail: "email",
  enquiries: "enquiry",
  telephone: "phone",
  forgotten: "forgot",
};
function words(s: string) {
  return new Set(s.split(/ +/).filter(Boolean));
}
const training = Object.entries(examples).flatMap(([topic, lines]) =>
  lines.map((line) => ({ topic: topic as Topic, terms: words(line) })),
);
const weights = new Map<string, number>();
for (const row of training)
  for (const term of row.terms) weights.set(term, 1 + (weights.get(term) ?? 0));
for (const [term, count] of weights)
  weights.set(term, Math.log(1 + training.length / count) ** 2);

// Precompute each topic's vocabulary so mixed requests are never answered
// by simply choosing the most common term in the message.
const vocabulary = new Map<Topic, Set<string>>();
for (const { topic, terms } of training) {
  const set = vocabulary.get(topic) ?? new Set<string>();
  for (const term of terms) set.add(term);
  vocabulary.set(topic, set);
}

function score(a: Set<string>, b: Set<string>) {
  let overlap = 0,
    sizeA = 0,
    sizeB = 0;
  for (const t of a) {
    const weight = weights.get(t)!;
    sizeA += weight;
    if (b.has(t)) overlap += weight;
  }
  for (const t of b) sizeB += weights.get(t)!;
  return overlap / Math.sqrt(sizeA * sizeB);
}

export function classify(key: string): Topic | "overview" | "human" {
  // Only answer short public FAQs. Numbers, links, attachments, personal issues
  // and out-of-vocabulary requests always go to the team.
  if (
    key.length > 180 ||
    /[^a-z ,.'’?!-]/.test(key) ||
    /\b(agent|person|human|staff|representative|help|complaint|problem|failed|error|account|otp|pin|bvn|invoice|payment|refund|transfer|balance|locked|urgent|not|cannot|stop|unsubscribe)\b/.test(
      key,
    )
  )
    return "human";
  const normalized = key
    .replace(/\bwhat['’]s\b/g, "what is")
    .replace(/[,?!]/g, " ")
    .replace(/\bhow much\b/g, "pricing")
    .replace(/\bsign[ -]?up\b/g, "register")
    .replace(/\b(?:log|sign)[ -]?in\b/g, "login")
    .replace(/\be-mail\b/g, "email")
    .replace(
      /\b(?:good (?:morning|afternoon|evening)|hello|hi|hey|please|kindly|thanks|thank you|i would like|i want|i need|can you tell me|could you tell me|let me know)\b/g,
      " ",
    )
    .replace(
      /\b(i|we|my|our|your|you|can|could|do|does|the|is|are|a|an|for|me|to|of|on|in|per|it)\b/g,
      " ",
    )
    .trim()
    .replace(/ +/g, " ");
  if (
    /^(what coovantaos|tell about coovantaos|how coovantaos work|what platform|features|what features)$/.test(
      normalized,
    )
  )
    return "overview";
  const terms = new Set(
    [...words(normalized)]
      .filter((w) => !["how", "what", "coovantaos"].includes(w))
      .map((w) => (Object.hasOwn(aliases, w) ? aliases[w] : w)),
  );
  if (!terms.size || [...terms].some((w) => !weights.has(w))) return "human";
  const ranks = new Map<Topic, number>();
  for (const row of training) {
    if ([...terms].some((t) => !vocabulary.get(row.topic)!.has(t))) continue;
    ranks.set(
      row.topic,
      Math.max(ranks.get(row.topic) ?? 0, score(terms, row.terms)),
    );
  }
  const [first, second] = [...ranks.entries()].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 0.8 || first[1] - (second?.[1] ?? 0) < 0.15)
    return "human";
  return first[0];
}
