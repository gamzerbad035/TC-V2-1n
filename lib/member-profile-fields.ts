export const profileSections = {
  personal: ["first_name", "last_name", "phone", "date_of_birth", "address"],
  bank: ["bank_account_number", "bank_account_name", "bank_code", "bank_name"],
  employment: ["occupation", "employer", "monthly_income"],
  kin: ["next_of_kin_name", "next_of_kin_phone", "next_of_kin_relationship"],
};
export const profileFields = Object.values(profileSections).flat();
export function filled(value: unknown) {
  return value != null && String(value).trim() !== "";
}
export function additions(
  current: Record<string, unknown>,
  form: Record<string, unknown>,
  fields: string[],
) {
  return Object.fromEntries(
    fields
      .filter((k) => !filled(current[k]) && filled(form[k]))
      .map((k) => [k, String(form[k]).trim()]),
  );
}
