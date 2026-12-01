import { z } from 'zod';
import {
  GIVING_ACCOUNT_NAME_MAX,
  GIVING_ACCOUNT_NUMBER_MAX,
  GIVING_ACCOUNT_NUMBER_MIN,
  GIVING_BANK_NAME_MAX,
  GIVING_BRANCH_MAX,
  GIVING_CATEGORY_DESCRIPTION_MAX,
  GIVING_CATEGORY_NAME_MAX,
  GIVING_NOTE_MAX,
  GIVING_PAY_NUMBER_MAX,
  GIVING_PAY_NUMBER_MIN,
  GIVING_RECIPIENT_NAME_MAX,
  GIVING_REFERENCE_CODE_MAX,
  GIVING_REFERENCE_CODE_MIN,
  dialPatternProblem,
  normaliseDigits,
  referenceFormatProblem,
} from '../constants/giving';

/**
 * Giving validators (spec 0028, AC-15 to AC-17, AC-20). The portal runs them
 * before a save and Convex runs them again inside the mutation, so the two
 * reject with the same words. Each schema returns the cleaned value Convex
 * stores: trimmed text, an absent value for an empty optional, numbers with
 * their spaces removed, codes uppercased.
 */

const requiredText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `The ${label} can be at most ${max} characters.`);

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `The ${label} can be at most ${max} characters.`)
    .optional()
    .transform((value) => (value ? value : undefined));

const digitsField = (label: string, min: number, max: number) =>
  z
    .string()
    .transform(normaliseDigits)
    .refine((value) => /^\d+$/.test(value), { message: `The ${label} may only contain digits.` })
    .refine((value) => value.length >= min && value.length <= max, {
      message: `The ${label} must be ${min} to ${max} digits.`,
    });

export const givingCategorySchema = z.object({
  name: requiredText('category name', GIVING_CATEGORY_NAME_MAX),
  description: optionalText('description', GIVING_CATEGORY_DESCRIPTION_MAX),
  referenceCode: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine(
      (value) =>
        new RegExp(`^[A-Z0-9]{${GIVING_REFERENCE_CODE_MIN},${GIVING_REFERENCE_CODE_MAX}}$`).test(value),
      {
        message: `The reference code must be ${GIVING_REFERENCE_CODE_MIN} to ${GIVING_REFERENCE_CODE_MAX} letters or digits, with no spaces.`,
      },
    ),
});
export type GivingCategoryInput = z.input<typeof givingCategorySchema>;

export const bankDetailsSchema = z.object({
  kind: z.literal('bank'),
  bankName: requiredText('bank name', GIVING_BANK_NAME_MAX),
  accountName: requiredText('account name', GIVING_ACCOUNT_NAME_MAX),
  accountNumber: digitsField('account number', GIVING_ACCOUNT_NUMBER_MIN, GIVING_ACCOUNT_NUMBER_MAX),
  branch: requiredText('branch', GIVING_BRANCH_MAX),
  note: optionalText('note', GIVING_NOTE_MAX),
});

export const mobileMoneyDetailsSchema = z.object({
  kind: z.enum(['mtn', 'airtel']),
  dialPattern: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const problem = dialPatternProblem(value);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
  payNumber: digitsField('pay number', GIVING_PAY_NUMBER_MIN, GIVING_PAY_NUMBER_MAX),
  recipientName: requiredText('recipient name', GIVING_RECIPIENT_NAME_MAX),
});

export const givingMethodDetailsSchema = z.discriminatedUnion('kind', [
  bankDetailsSchema,
  mobileMoneyDetailsSchema,
]);

export const referenceFormatSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const problem = referenceFormatProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

/** The first problem a Zod error reports, in plain words, for a single line message. */
export function firstGivingIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Check the details and try again.';
}
