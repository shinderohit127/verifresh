import { z } from 'zod';

// Must run before any schema is built. Zod otherwise tests for eval, which the web app's security policy blocks and reports as an error.
z.config({ jitless: true });

export { ACCURACY } from './accuracy.ts';

export const PRODUCE = [
  'apple', 'banana', 'bell pepper', 'carrot', 'cucumber', 'grape',
  'mango', 'orange', 'potato', 'strawberry', 'tomato', 'other',
] as const;
export const Produce = z.enum(PRODUCE);
export type Produce = z.infer<typeof Produce>;

export const Grade = z.enum(['good', 'fair', 'poor', 'cannot_grade']);
export type Grade = z.infer<typeof Grade>;

export const Defect = z.object({
  type: z.enum([
    'bruising', 'mold', 'discoloration', 'shriveling', 'soft_or_sunken', 'cuts_or_cracks', 'leaking_or_decay', 'other',
  ]),
  severity: z.enum(['minor', 'major']),
});
export type Defect = z.infer<typeof Defect>;

export const GradeResult = z.object({
  grade: Grade,
  summary: z.string().max(400),
  defects: z.array(Defect).max(8),
  produceSeen: z.string().max(60),
  matchesDeclaredProduce: z.boolean(),
});
export type GradeResult = z.infer<typeof GradeResult>;

export const NewInspection = z.object({
  supplier: z.string().trim().min(1, 'Enter the supplier name.').max(80),
  lot: z.string().trim().max(60).default(''),
  produce: Produce,
  sampleId: z.string().max(60).optional(),
});

export const DecisionInput = z
  .object({
    decision: z.enum(['accepted', 'rejected']),
    note: z.string().trim().max(500).default(''),
  })
  .refine((d) => d.decision === 'accepted' || d.note.length > 0, {
    message: 'Add a reason when rejecting a delivery.',
    path: ['note'],
  });
export type DecisionInput = z.input<typeof DecisionInput>;

/** What gets hashed when a photo is graded. */
export const GradedPayload = z.object({
  supplier: z.string(),
  lot: z.string(),
  produce: Produce,
  photoSha256: z.string(),
  result: GradeResult,
  model: z.string(),
  promptVersion: z.string(),
});
export type GradedPayload = z.infer<typeof GradedPayload>;

/** What gets hashed when a person decides. */
export const DecisionPayload = z.object({
  decision: z.enum(['accepted', 'rejected']),
  note: z.string(),
  differsFromGrade: z.boolean(),
});
export type DecisionPayload = z.infer<typeof DecisionPayload>;

/** Who took a sample photo. It is shown wherever the photo is, as its license asks. */
export const Credit = z.object({
  text: z.string(),
  source: z.url(),
  license: z.string(),
  licenseUrl: z.url(),
});
export type Credit = z.infer<typeof Credit>;

export const Inspection = z.object({
  id: z.uuid(),
  gradedAt: z.string(),
  graded: GradedPayload,
  decidedAt: z.string().nullable(),
  decision: DecisionPayload.nullable(),
  /** Hash of the decision record. It travels in the share link. */
  fingerprint: z.string().nullable(),
  /** Set when the photo is one of the demo's samples. Not part of the hashed record. */
  photoCredit: Credit.nullable(),
});
export type Inspection = z.infer<typeof Inspection>;

export const Report = z.object({
  inspection: Inspection,
  check: z.object({
    recordsIntact: z.boolean(),
    photoIntact: z.boolean(),
    /** null when the link carried no fingerprint to compare. */
    fingerprintMatches: z.boolean().nullable(),
  }),
});
export type Report = z.infer<typeof Report>;

export const Sample = z.object({
  id: z.string(),
  title: z.string(),
  produce: Produce,
  supplier: z.string(),
  lot: z.string(),
  credit: Credit,
});
export type Sample = z.infer<typeof Sample>;

export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
