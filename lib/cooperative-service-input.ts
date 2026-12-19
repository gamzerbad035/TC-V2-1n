import { validPhotoUrl } from "@/lib/product-photo";
import { serviceQuestions } from "@/lib/service-application";
export function cooperativeServiceInput(body: any) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw Error("Enter valid service details.");
  const output: Record<string, unknown> = {};
  for (const field of [
    "service_name",
    "description",
    "category",
    "eligibility_rules",
    "application_instructions",
  ] as const) {
    if (body[field] === undefined) continue;
    if (
      typeof body[field] !== "string" ||
      body[field].length > (field === "service_name" ? 150 : 4000)
    )
      throw Error("Enter valid service details.");
    output[field] = body[field].trim();
  }
  if (output.service_name === "") throw Error("Service name is required.");
  if (body.category === undefined && typeof body.service_type === "string")
    output.category = body.service_type;
  if (body.status !== undefined) {
    if (!["active", "inactive"].includes(body.status))
      throw Error("Choose an active or inactive status.");
    output.status = body.status;
  }
  for (const field of [
    "price",
    "interest_rate",
    "min_amount",
    "max_amount",
    "repayment_period_months",
    "auto_approve_limit",
  ] as const) {
    if (body[field] === undefined) continue;
    if (body[field] === null || body[field] === "") {
      output[field] = null;
      continue;
    }
    const value = Number(body[field]);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1e12 ||
      (field === "interest_rate" && value > 100) ||
      (field === "repayment_period_months" && !Number.isSafeInteger(value))
    )
      throw Error("Enter valid service amounts and terms.");
    output[field] = value;
  }
  if (body.requires_approval !== undefined) {
    if (typeof body.requires_approval !== "boolean")
      throw Error("Invalid approval setting.");
    output.requires_approval = body.requires_approval;
  }
  if (body.application_questions !== undefined)
    output.application_questions = serviceQuestions(body.application_questions);
  if (body.required_documents !== undefined || body.requirements !== undefined)
    output.required_documents = serviceQuestions(
      body.required_documents ?? body.requirements,
    );
  if (body.images !== undefined || body.image_url !== undefined) {
    const photos =
      body.images !== undefined
        ? body.images
        : body.image_url
          ? [body.image_url]
          : [];
    if (
      !Array.isArray(photos) ||
      photos.length > 4 ||
      !photos.every(validPhotoUrl)
    )
      throw Error("Select up to four valid product images.");
    output.images = photos;
    output.image_url = photos[0] || null;
  }
  return output;
}
