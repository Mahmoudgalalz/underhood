import { z } from "zod";

export const flawCategory = z.enum(["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"]);
export type FlawCategory = z.infer<typeof flawCategory>;

const files = z.record(z.string().regex(/^[\w.-]+\.(ts|js)$/), z.string());
const rubricItem = z.object({ id: z.string(), label: z.string(), keywords: z.array(z.string()).min(1) });
export type RubricItem = z.infer<typeof rubricItem>;

export const flawSchema = z.object({
  id: z.string(),
  category: flawCategory,
  title: z.string(),
  explanation: z.string(),
  /** What production saw when this flaw fired, shown on the incident screen (no hints about where). */
  incident: z.string().optional(),
  mutation: z.record(z.string(), z.unknown()),
  defaultDelayMissions: z.number().int().min(1).max(3),
  detectorTests: z.array(z.string()).min(1, "every flaw needs a detector test"),
});

const question = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), kind: z.literal("predict-order"), prompt: z.string(), code: z.string(), options: z.array(z.string()), answer: z.array(z.string()) }),
  z.object({ id: z.string(), kind: z.literal("explain"), prompt: z.string(), rubric: z.array(rubricItem).min(1) }),
  z.object({ id: z.string(), kind: z.literal("multiple-choice"), prompt: z.string(), choices: z.array(z.string()).min(2), answer: z.number().int() }),
]);
export type Question = z.infer<typeof question>;

export const missionSchema = z
  .object({
    id: z.string(),
    district: z.string(),
    sortOrder: z.number().int(),
    type: z.enum(["manual", "assisted", "outage", "hunt"]),
    title: z.string(),
    objective: z.string(),
    acceptance: z.array(z.string()).min(1),
    license: z.string().optional(),
    /** Licensed skills this mission exercises (delegation and license loss apply to these). */
    skills: z.array(z.string()).default([]),
    starterFiles: files,
    solutionFiles: files,
    tests: files,
    briefRubric: z.array(rubricItem).default([]),
    hints: z.array(z.string()).default([]),
    /** Echo's (overconfident) answers to "Ask why" on a line. */
    echoWhy: z.array(z.string()).default([]),
    // SPEC-GAP: variants store the full patched files instead of a diff; the client computes the diff.
    patchVariants: z
      .array(z.object({
          id: z.string(),
          tier: z.enum(["low", "mid", "high"]),
          flaws: z.array(z.string()),
          /** Lines (1-based, in the patched file) where the flaw lives; flagging any of them earns the line points. */
          flawLines: z.record(z.string(), z.array(z.number().int().positive())).default({}),
          echoMessage: z.string(),
          files,
        }))
      .default([]),
    ownershipQuestions: z.array(question).min(2).max(3),
  })
  .superRefine((m, ctx) => {
    const lines = Object.values(m.starterFiles).join("\n").split("\n").length;
    if (Object.keys(m.starterFiles).length > 3) ctx.addIssue({ code: "custom", message: "at most 3 starter files" });
    if (lines > 80) ctx.addIssue({ code: "custom", message: `starter files are ${lines} lines (max 80)` });
    if (m.type === "assisted" || m.type === "hunt") {
      for (const tier of ["low", "mid", "high"] as const)
        if (!m.patchVariants.some((v) => v.tier === tier)) ctx.addIssue({ code: "custom", message: `missing a ${tier}-tier patch variant` });
    }
  });

export type Flaw = z.infer<typeof flawSchema>;
export type Mission = z.infer<typeof missionSchema>;

export const districtFile = z.object({
  districts: z.array(z.object({ id: z.string(), name: z.string(), sortOrder: z.number(), isOpen: z.boolean(), subject: z.string() })),
  licenses: z.array(z.object({ id: z.string(), name: z.string(), district: z.string(), proofMission: z.string() })),
});
