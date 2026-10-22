import { z } from "zod";
const requiredText = z
  .string()
  .trim()
  .min(1, "Complete every cooperative profile field")
  .max(200);
const phone = requiredText.regex(
  /^\+?[0-9 ()-]{10,30}$/,
  "Enter a valid phone number",
);
const date = requiredText
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid registration date")
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value &&
      value <= new Date().toISOString().slice(0, 10),
    "Registration date cannot be invalid or in the future",
  );
export const cooperativeProfileSchema = z.object({
  name: requiredText,
  organization_type: requiredText,
  year_established: z.coerce
    .number()
    .int()
    .min(1800)
    .max(new Date().getUTCFullYear()),
  primary_sector: requiredText,
  registration_type: requiredText,
  registration_number: requiredText,
  issuing_authority: requiredText,
  date_of_registration: date,
  official_phone: phone,
  official_email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  office_street: requiredText,
  office_city: requiredText,
  office_lga: requiredText,
  office_state: requiredText,
  office_country: requiredText,
  primary_contact_person: requiredText,
});
export const cooperativeProfileFields = Object.keys(
  cooperativeProfileSchema.shape,
);
export const lockedCooperativeFields = [
  ...cooperativeProfileFields,
  "email",
  "phone",
  "address",
];
export const profileLabels: Record<string, string> = {
  name: "Cooperative name",
  organization_type: "Organization type",
  year_established: "Year established",
  primary_sector: "Primary sector",
  registration_type: "Registration type",
  registration_number: "Registration number",
  issuing_authority: "Issuing authority",
  date_of_registration: "Registration date",
  official_phone: "Official phone",
  official_email: "Official email",
  office_street: "Street address",
  office_city: "City",
  office_lga: "LGA",
  office_state: "State",
  office_country: "Country",
  primary_contact_person: "Primary contact person",
};
export function registrationProfile(body: Record<string, unknown>) {
  return cooperativeProfileSchema.safeParse({
    name: body.orgName,
    organization_type: body.orgType,
    year_established: body.yearEstablished,
    primary_sector: body.primarySector,
    registration_type: body.registrationType,
    registration_number: body.registrationNumber,
    issuing_authority: body.issuingAuthority,
    date_of_registration: body.dateOfRegistration,
    official_phone: body.officialPhone,
    official_email: body.officialEmail,
    office_street: body.street,
    office_city: body.city,
    office_lga: body.lga,
    office_state: body.state,
    office_country: body.country,
    primary_contact_person: body.adminName,
  });
}
export function profileAliases(
  profile: z.infer<typeof cooperativeProfileSchema>,
) {
  return {
    ...profile,
    email: profile.official_email,
    phone: profile.official_phone,
    address: [
      profile.office_street,
      profile.office_city,
      profile.office_lga,
      profile.office_state,
      profile.office_country,
    ].join(", "),
  };
}
export function cooperativeLanding(org: {
  subscription_status?: string;
  subscription_end_date?: string | null;
}) {
  return ["active", "trial"].includes(org.subscription_status || "") &&
    Date.parse(org.subscription_end_date || "") > Date.now()
    ? "/auth/cooperative"
    : "/auth/cooperative/subscription";
}
