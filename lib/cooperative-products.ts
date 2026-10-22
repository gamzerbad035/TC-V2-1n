import { z } from "zod";
export const loanProductInput = z
  .object({
    name: z.string().trim().min(1).max(160),
    code: z.string().trim().max(30).optional(),
    description: z.string().trim().max(5000).optional(),
    interest_rate: z.coerce.number().finite().min(0).max(100).multipleOf(0.01),
    interest_type: z
      .enum(["flat", "fixed"])
      .transform(() => "flat" as const)
      .default("flat"),
    min_amount: z.coerce.number().finite().positive(),
    max_amount: z.coerce.number().finite().positive(),
    min_duration_months: z.coerce.number().int().min(1).max(600),
    max_duration_months: z.coerce.number().int().min(1).max(600),
    processing_fee_percent: z.coerce.number().min(0).max(100).default(0),
    requires_guarantor: z.boolean().default(false),
    num_guarantors_required: z.coerce.number().int().min(0).max(2).default(0),
    min_savings_percent: z.coerce.number().min(0).max(100).default(0),
    status: z.enum(["active", "inactive"]).default("active"),
    images: z
      .array(
        z
          .string()
          .url()
          .refine((v) => /^https?:\/\//.test(v)),
      )
      .max(4)
      .default([]),
  })
  .refine(
    (v) =>
      v.min_amount <= v.max_amount &&
      v.min_duration_months <= v.max_duration_months,
    { message: "Minimums must not exceed maximums" },
  )
  .refine((v) => !v.requires_guarantor || v.num_guarantors_required > 0, {
    message: "Specify one or two required guarantors",
  })
  .transform((v) => ({
    ...v,
    num_guarantors_required: v.requires_guarantor
      ? v.num_guarantors_required
      : 0,
  }));
