import { z } from "zod";
// Explicit projections keep old media and internal fields out of the loan forms.
export const memberRuleFields =
  "id,name,description,interest_rate,interest_type,min_amount,max_amount,min_duration_months,max_duration_months,processing_fee_percent,requires_guarantor,num_guarantors_required,requires_collateral,min_savings_percent,membership_months,savings_floor,savings_multiple,open_limit,guarantee_limit,grace_days";
export const ownerRuleFields = `${memberRuleFields},independent_review,status,updated_at`;
export const lendingRuleInput = z
  .object({
    name: z.string().trim().min(1).max(160),

    description: z.string().trim().max(5000).optional(),
    interest_rate: z.coerce.number().finite().min(0).max(100).multipleOf(0.01),
    interest_type: z
      .enum(["flat", "fixed", "reducing"])
      .transform((v) => (v === "fixed" ? ("flat" as const) : v))
      .default("flat"),
    min_amount: z.coerce
      .number()
      .finite()
      .positive()
      .max(9999999999999.99)
      .multipleOf(0.01),
    max_amount: z.coerce
      .number()
      .finite()
      .positive()
      .max(9999999999999.99)
      .multipleOf(0.01),
    min_duration_months: z.coerce.number().int().min(1).max(600),
    max_duration_months: z.coerce.number().int().min(1).max(600),
    processing_fee_percent: z.coerce
      .number()
      .min(0)
      .max(100)
      .multipleOf(0.01)
      .default(0),
    requires_guarantor: z.boolean().default(false),
    num_guarantors_required: z.coerce.number().int().min(0).max(2).default(0),
    membership_months: z.coerce.number().int().min(0).max(600).optional(),
    savings_floor: z.coerce
      .number()
      .min(0)
      .max(9999999999999)
      .multipleOf(0.01)
      .optional(),
    savings_multiple: z.coerce
      .number()
      .min(0)
      .max(999999)
      .multipleOf(0.01)
      .optional(),
    guarantee_limit: z.coerce
      .number()
      .min(0)
      .max(9999999999999)
      .multipleOf(0.01)
      .optional(),
    open_limit: z.coerce.number().int().min(1).max(20).optional(),
    grace_days: z.coerce.number().int().min(0).max(90).optional(),
    independent_review: z.boolean().optional(),
    min_savings_percent: z.coerce
      .number()
      .min(0)
      .max(100)
      .multipleOf(0.01)
      .default(0),
    status: z.enum(["active", "inactive"]).default("active"),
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

export type LendingRule = z.output<typeof lendingRuleInput> & {
  id: string;
  requires_collateral?: boolean;
  updated_at: string | null;
};
