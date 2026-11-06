/** Shared service requirements. Loans use their dedicated lending application. */
export function serviceQuestions(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length > 10 ||
    value.some((q) => typeof q !== "string" || !q.trim() || q.length > 200)
  )
    throw Error(
      "Add up to 10 questions, with no more than 200 characters each.",
    );
  const questions = value.map((q) => q.trim());
  if (new Set(questions.map((q) => q.toLowerCase())).size !== questions.length)
    throw Error("Each application question must be different.");
  return questions;
}
export function serviceProfileGaps(member: Record<string, unknown>) {
  // Occupation is optional in account setup; bank details are collected for payouts.
  return ["phone", "address"].filter(
    (key) => typeof member[key] !== "string" || !String(member[key]).trim(),
  );
}
export function serviceDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((k) => parts.find((p) => p.type === k)?.value)
    .join("-");
}
export function serviceApplicationDetails(
  body: any,
  service: any,
  member: any,
  now = new Date(),
) {
  const purpose = typeof body.purpose === "string" ? body.purpose.trim() : "";
  if (purpose.length < 10 || purpose.length > 2000)
    throw Error("Describe your request in 10–2,000 characters.");
  const preferredDate = body.preferredDate;
  if (
    typeof preferredDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ||
    !Number.isFinite(Date.parse(preferredDate)) ||
    new Date(preferredDate).toISOString().slice(0, 10) !== preferredDate ||
    preferredDate < serviceDay(now)
  )
    throw Error("Choose a valid preferred service date from today onwards.");
  if (body.confirmed !== true)
    throw Error(
      "Confirm your details and the service requirements before submitting.",
    );
  const questions = serviceQuestions(service.application_questions || []);
  if (JSON.stringify(body.questions) !== JSON.stringify(questions))
    throw Error(
      "The application questions have changed. Refresh this page before applying.",
    );
  if (!Array.isArray(body.answers) || body.answers.length !== questions.length)
    throw Error(
      "Complete all service questions. Refresh if the requirements have changed.",
    );
  const answers = questions.map((question, i) => {
    const answer = body.answers[i];
    if (typeof answer !== "string" || !answer.trim() || answer.length > 2000)
      throw Error(`Complete: ${question}`);
    return { question, answer: answer.trim() };
  });
  const notes = body.additionalNotes ?? body.notes ?? "";
  if (typeof notes !== "string" || notes.length > 4000)
    throw Error("Additional notes must be no more than 4,000 characters.");
  return {
    purpose,
    additional_notes: notes.trim() || null,
    application_details: {
      preferred_date: preferredDate,
      answers,
      confirmed_at: now.toISOString(),
      contact: {
        full_name: member.full_name,
        member_id: member.member_id,
        phone: member.phone,
        address: member.address,
      },
      terms: {
        service_name: service.service_name,
        price: service.price,
        eligibility_rules: service.eligibility_rules,
        application_instructions: service.application_instructions,
        required_documents: service.required_documents || [],
      },
    },
  };
}
