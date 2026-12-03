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

/**
 * `skill` marks a question a delegation license covers: a player who holds that license has Echo
 * answer it (full credit, shown as delegated), which is the step a license saves. A miss on an
 * incident from that mission costs the license. Every mission keeps at least two untagged
 * questions, so ownership is never fully delegated.
 */
const skill = z.string().optional();
const question = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), skill, kind: z.literal("predict-order"), prompt: z.string(), code: z.string(), options: z.array(z.string()), answer: z.array(z.string()) }),
  z.object({ id: z.string(), skill, kind: z.literal("explain"), prompt: z.string(), rubric: z.array(rubricItem).min(1) }),
  z.object({ id: z.string(), skill, kind: z.literal("multiple-choice"), prompt: z.string(), choices: z.array(z.string()).min(2), answer: z.number().int() }),
  /** A life-cycle artifact the player writes (requirements, test plan, rollout plan, postmortem...). */
  z.object({
    id: z.string(),
    skill,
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
    /**
     * Acceptance tests: the player sees and runs these at Deploy. Every patch variant passes them
     * by design, so Deploy never gives away a flaw; production (an incident) does.
     */
    tests: files,
    /**
     * Detector tests: hidden. They run on whatever ships, never shown; a failure schedules the
     * flaw's incident. Each flaw a variant carries needs one here.
     */
    detectors: files.default({}),
    /** A weak first draft prefilled in the brief (the tutorial), for the player to improve. */
    briefDraft: z.object({ goal: z.string(), constraints: z.string(), edgeCases: z.string(), doneWhen: z.string() }).optional(),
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
          /** Echo's stated confidence (0-100). Deliberately unrelated to correctness. */
          confidence: z.number().int().min(0).max(100).optional(),
          /** Hunt missions: factual claims Echo makes about APIs, which the player verifies against the docs. */
          claims: z.array(z.object({ id: z.string(), text: z.string(), real: z.boolean() })).default([]),
          /** Outage missions: what Echo handed over before it dropped (unfinished). `files` is the finished intent. */
          delivered: files.optional(),
          files,
        }))
      .default([]),
    ownershipQuestions: z.array(question).min(2).max(4),
  })
  .superRefine((m, ctx) => {
    const lines = Object.values(m.starterFiles).join("\n").split("\n").length;
    if (Object.keys(m.starterFiles).length > 3) ctx.addIssue({ code: "custom", message: "at most 3 starter files" });
    if (lines > 80) ctx.addIssue({ code: "custom", message: `starter files are ${lines} lines (max 80)` });
    if (m.type !== "manual") {
      for (const tier of ["low", "mid", "high"] as const)
        if (!m.patchVariants.some((v) => v.tier === tier)) ctx.addIssue({ code: "custom", message: `missing a ${tier}-tier patch variant` });
    }
    if (m.type === "hunt") for (const v of m.patchVariants) if (!v.claims.length) ctx.addIssue({ code: "custom", message: `${v.id}: hunt variants need claims to verify` });
    if (m.type === "outage") for (const v of m.patchVariants) if (!v.delivered) ctx.addIssue({ code: "custom", message: `${v.id}: outage variants need the unfinished \`delivered\` files` });
    if (m.ownershipQuestions.filter((q) => !q.skill).length < 2) ctx.addIssue({ code: "custom", message: "at least 2 ownership questions must not be delegatable (no skill)" });
    for (const q of m.ownershipQuestions) if (q.skill && !m.skills.includes(q.skill)) ctx.addIssue({ code: "custom", message: `${q.id}: skill ${q.skill} is not in the mission's skills` });
  });

export type Flaw = z.infer<typeof flawSchema>;
export type PatchVariant = Mission["patchVariants"][number];

/** The in-game reference (a small MDN) Hunt missions check Echo's claims against. */
export const docsFile = z.object({
  entries: z.array(z.object({
    id: z.string(),
    name: z.string(),
    group: z.enum(["Promise", "Timers", "Language", "api module"]),
    signature: z.string(),
    summary: z.string(),
    example: z.string().optional(),
  })),
});
export type DocEntry = z.infer<typeof docsFile>["entries"][number];
export type Mission = z.infer<typeof missionSchema>;

export const districtFile = z.object({
  districts: z.array(z.object({ id: z.string(), name: z.string(), sortOrder: z.number(), isOpen: z.boolean(), subject: z.string() })),
  licenses: z.array(z.object({ id: z.string(), name: z.string(), district: z.string(), proofMission: z.string() })),
});

/**
 * A Daily Diff / Review Gauntlet puzzle: one short correct snippet and the flaws that can be
 * mutated into it. The flaw's library `mutation` is used unless the puzzle gives its own (for
 * when the library's text doesn't fit this snippet's syntax). The build applies every mutation
 * and fails if one doesn't apply or changes nothing.
 */
export const puzzleSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    file: z.string().regex(/^[\w.-]+\.(ts|js)$/),
    code: z.string(),
    flaws: z
      .array(
        z.object({
          flaw: z.string(),
          mutation: z.record(z.string(), z.unknown()).optional(),
          /** One line, shown after the answer. */
          why: z.string().max(220),
        }),
      )
      .min(1),
  })
  .superRefine((p, ctx) => {
    const n = p.code.replace(/\n$/, "").split("\n").length;
    if (n > 14) ctx.addIssue({ code: "custom", message: `snippet is ${n} lines (max 14)` });
    if (p.flaws.some((f) => f.why.includes("\n"))) ctx.addIssue({ code: "custom", message: "why must be one line" });
  });
export type PuzzleSource = z.infer<typeof puzzleSchema>;

/** A compiled, ready-to-show flawed snippet. `lines` (1-based) are where the flaw sits. */
export type Puzzle = { id: string; base: string; file: string; code: string; flaw: string; category: FlawCategory; title: string; why: string; lines: number[] };
/** A correct snippet, shown as a clean diff in the Gauntlet. */
export type CleanSnippet = { id: string; base: string; file: string; code: string };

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
