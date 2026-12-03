import { z } from "zod";

export const flawCategory = z.enum(["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"]);
export type FlawCategory = z.infer<typeof flawCategory>;

const files = z.record(z.string().regex(/^[\w.-]+\.(ts|js)$/), z.string());

/** Where in the software life-cycle a requirement, rubric item or written task sits. */
export const lifecycleStage = z.enum(["requirements", "design", "implementation", "testing", "review", "release", "operations"]);
export type LifecycleStage = z.infer<typeof lifecycleStage>;

/**
 * A rubric item states one idea a good answer contains. Claude judges meaning, so `keywords` are
 * only the offline fallback (no API key, a used-up daily cap or an error).
 */
const rubricItem = z.object({ id: z.string(), label: z.string(), stage: lifecycleStage.optional(), keywords: z.array(z.string()).min(1) });
export type RubricItem = z.infer<typeof rubricItem>;

/**
 * The declarative problem statement: what must be true, never how to make it true.
 * Requirements read as Given / When / Then so each one is a checkable fact about behaviour.
 */
const requirement = z.object({ id: z.string(), stage: lifecycleStage.default("implementation"), given: z.string().optional(), when: z.string(), then: z.string() });
export type Requirement = z.infer<typeof requirement>;
export const specSchema = z.object({
  /** The situation, stated as facts about the system and the people using it. */
  context: z.string(),
  /** Life-cycle stages the mission exercises, in the order the player meets them. */
  stages: z.array(lifecycleStage).min(1),
  requirements: z.array(requirement).min(1),
  /** Invariants and limits any solution must respect. */
  constraints: z.array(z.string()).default([]),
  /** Out of scope, so the player (and Echo) don't over-build. */
  nonGoals: z.array(z.string()).default([]),
});
export type Spec = z.infer<typeof specSchema>;

/** Kinds of document a player can be asked to write. Each is graded by Claude against its rubric. */
export const artifactKind = z.enum(["requirements", "design-note", "test-plan", "review-comment", "rollout-plan", "runbook", "postmortem", "commit-message"]);
export type ArtifactKind = z.infer<typeof artifactKind>;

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
  /** A life-cycle artifact the player writes (requirements, test plan, rollout plan, postmortem...). */
  z.object({
    id: z.string(),
    kind: z.literal("write"),
    artifact: artifactKind,
    prompt: z.string(),
    /** Section headings offered as a starting outline. */
    scaffold: z.array(z.string()).default([]),
    rubric: z.array(rubricItem).min(1),
  }),
]);
export type Question = z.infer<typeof question>;

export const missionSchema = z
  .object({
    id: z.string(),
    district: z.string(),
    sortOrder: z.number().int(),
    type: z.enum(["manual", "assisted", "outage", "hunt"]),
    title: z.string(),
    /** One-line summary for the city map and cards. The full statement lives in `spec`. */
    objective: z.string(),
    spec: specSchema,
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
    ownershipQuestions: z.array(question).min(2).max(4),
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

/**
 * The learning check: the same auto-graded questions before mission 1 and after mission 8, so the
 * change in score measures learning (docs/ANALYTICS.md). Public on purpose: it's graded in the browser.
 */
const checkQuestion = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), topic: z.string(), kind: z.literal("predict-order"), prompt: z.string(), code: z.string(), options: z.array(z.string()).min(2), answer: z.array(z.string()).min(2) }),
  z.object({ id: z.string(), topic: z.string(), kind: z.literal("multiple-choice"), prompt: z.string(), code: z.string().optional(), choices: z.array(z.string()).min(2), answer: z.number().int().min(0) }),
]);
export const learningCheckFile = z
  .object({
    title: z.string(),
    intro: z.string(),
    /** Mission sort orders: shown after `before` is done and `after` is passed. */
    preAfterMission: z.number().int(),
    postAfterMission: z.number().int(),
    questions: z.array(checkQuestion).min(3).max(8),
  })
  .superRefine((f, ctx) => {
    for (const q of f.questions) {
      if (q.kind === "predict-order" && JSON.stringify([...q.answer].sort()) !== JSON.stringify([...q.options].sort()))
        ctx.addIssue({ code: "custom", message: `${q.id}: answer must use every option exactly once` });
      if (q.kind === "multiple-choice" && q.answer >= q.choices.length) ctx.addIssue({ code: "custom", message: `${q.id}: answer out of range` });
    }
  });
export type LearningCheck = z.infer<typeof learningCheckFile>;
export type LearningCheckQuestion = LearningCheck["questions"][number];
