import { SUPPORT_QUESTIONS, needsHuman } from "@/lib/support-policy";
// Preset help only. No external model, credentials or network calls.
export async function supportAnswer(
  question: string,
): Promise<{ body: string; handoff: boolean }> {
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const match = SUPPORT_QUESTIONS.find(
    (item) => normalize(item.question) === normalize(question),
  );
  if (match) return { body: match.answer, handoff: false };
  return {
    body: needsHuman(question)
      ? "I'll pass this to the support team so they can review it with you."
      : "A support agent can help with this question. Your message has been added to the support queue.",
    handoff: true,
  };
}
