import { z } from "zod";
const field = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[^<>\u0000-\u001f]+$/);
const phone = z
  .string()
  .trim()
  .regex(/^(?:0|\+?234)[789][01]\d{8}$/);
export const applicationForm = z.object({
  firstName: field,
  lastName: field,
  email: z.string().trim().email().max(254).toLowerCase(),
  phone,
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (x) =>
        x >= "1900-01-01" &&
        Number.isFinite(Date.parse(x)) &&
        new Date(x).toISOString().slice(0, 10) === x &&
        x < new Date().toISOString().slice(0, 10),
    ),
  address: z.string().trim().min(5).max(280),
  occupation: field,
  employer: field,
  monthly_income: z
    .string()
    .trim()
    .regex(/^\d{1,13}(\.\d{1,2})?$/),
  bank_name: field,
  bank_code: z.string().regex(/^\d{2,9}$/),
  bank_account_number: z.string().regex(/^\d{10}$/),
  bank_account_name: field,
  next_of_kin_name: field,
  next_of_kin_phone: phone,
  next_of_kin_relationship: field,
});
