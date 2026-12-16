export { archiveHesitation, archiveNeedsConfirmation, archiveOperation, archiveOperations } from './archive-action.ts';
import { z } from 'zod';

export const capacitySchema = z.union([z.literal(2), z.literal(3), z.literal(4)]);
export const phaseSchema = z.enum(['WAITING', 'COLLECTING', 'RESOLVING', 'ENDED']);
export const loginSchema = z.object({ username: z.string().trim().min(1).max(40), password: z.string().min(1).max(256) }).strict();
export const loginResponseSchema = z.object({ userId: z.string(), token: z.string(), expiresAt: z.number() });
export const handlerModeSchema = z.enum(['preset', 'variable']);
export const storyVersionSchema = z.union([z.literal(2), z.literal(3)]);
export const createRoomSchema = z.object({
  capacity: capacitySchema, storyVersion: storyVersionSchema.optional(), handlerMode: handlerModeSchema.optional(),
}).strict();
export const joinRoomSchema = z.object({ code: z.string().trim().regex(/^[0-9]{4}$/) }).strict();
export const selectRoleSchema = z.object({ roleId: z.string().min(1).max(64) }).strict();
export const selectScriptSchema = z.object({ scriptId: z.string().min(1).max(64) }).strict();
export const roomTitleSchema = z.object({ suffix: z.string().trim().max(24).nullable() }).strict();
export const submitActionSchema = z.object({
  turn: z.number().int().min(1),
  requestId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  text: z.string().trim().min(1).max(500),
  confirmed: z.boolean().optional(),
  quest: z.string().trim().max(300).regex(/^(?:加入支线 #[\w-]{1,48}|(?:调查|追查)支线 #[\w-]{1,48}：\S.*)$/su).optional(),
}).strict();
export const roomIdSchema = z.object({ roomId: z.string().min(1).max(64) }).strict();
export const revisionSchema = roomIdSchema.extend({ revision: z.number().int().nonnegative() });

export const roomSummarySchema = z.object({
  id: z.string(), code: z.string().regex(/^[0-9]{4}$/), capacity: capacitySchema, phase: phaseSchema,
  scenarioTitle: z.string(), playerCount: z.number().int(), updatedAt: z.number(),
  scriptId: z.string(), scriptTitle: z.string(), displayTitle: z.string(),
  titleSuffix: z.string().nullable(), scriptSelected: z.boolean(), canExport: z.boolean(), canDelete: z.boolean(),
});
export const roomsResponseSchema = z.object({ rooms: z.array(roomSummarySchema) });
export const scriptThemeSchema = z.object({
  key: z.string(), background: z.string(), panel: z.string(), text: z.string(),
  muted: z.string(), accent: z.string(), hero: z.string(),
});
export const scriptSummarySchema = z.object({
  id: z.string(), version: z.number().int(), title: z.string(), defaultSubtitle: z.string(),
  description: z.string(), minPlayers: z.number().int(), maxPlayers: z.number().int(),
  acts: z.number().int(), minutesPerAct: z.number().int(), genre:z.string().optional(), duration:z.string().optional(), theme: scriptThemeSchema,
});
export const scriptsResponseSchema = z.object({ scripts: z.array(scriptSummarySchema) });
export const clueSchema = z.object({ id: z.string(), title: z.string(), text: z.string() });
export const outcomeSchema = z.object({ id: z.string(), title: z.string(), text: z.string() });
export const actionFeedbackSchema = z.object({
  kind: z.enum(['applied', 'no_effect', 'skipped']), text: z.string(),
});
export const quickPhraseIds = [
  'agree', 'wait', 'hold', 'here', 'noticed', 'submit', 'ready', 'thanks', 'question', 'disagree',
] as const;
export const stickerIds = [
  'received', 'waiting', 'clue', 'hurry', 'confused', 'agree', 'refuse', 'tired',
  'look', 'quiet', 'warning', 'done',
] as const;
export const quickPhraseIdSchema = z.enum(quickPhraseIds);
export const stickerIdSchema = z.enum(stickerIds);
export const roomCommentSchema = z.object({
  id: z.number().int().positive(),
  turn: z.number().int().nonnegative(),
  userId: z.string(),
  userName: z.string(),
  roleName: z.string().nullable(),
  kind: z.enum(['text', 'quick', 'sticker', 'nudge']),
  text: z.string(),
  quickId: quickPhraseIdSchema.optional(),
  stickerId: stickerIdSchema.optional(),
  targetId: z.string().nullable().optional(),
  targetName: z.string().nullable().optional(),
  createdAt: z.number(),
});
export const createCommentSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('text'), text: z.string().trim().min(1).max(160),
    requestId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  }).strict(),
  z.object({
    kind: z.literal('quick'), quickId: quickPhraseIdSchema,
    requestId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  }).strict(),
  z.object({
    kind: z.literal('sticker'), stickerId: stickerIdSchema,
    requestId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  }).strict(),
  z.object({
    kind: z.literal('nudge'), targetId: z.string().min(1).max(64),
    requestId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  }).strict(),
]);
export const v2ActionResultSchema = z.object({
  kind: z.enum(['accept', 'partial', 'clue', 'blocked', 'defer', 'refuse']),
  text: z.string(), next: z.array(z.string()).optional(), degraded: z.boolean().optional(),
});
export const v2LocationViewSchema = z.object({
  id: z.string(), name: z.string(), description: z.string(), objects: z.array(z.string()),
  examples: z.array(z.string()), occupants: z.array(z.string()),
});
export const v2FactViewSchema = z.object({
  id: z.string(), title: z.string(), text: z.string(), state: z.enum(['isolated', 'reviewable', 'established']),
  visibility: z.enum(['open', 'quiet', 'secret']).optional(),
});
export const v2EvidenceViewSchema = z.object({
  id: z.string(), title: z.string(), description: z.string(), holder: z.string().nullable(),
  owned: z.boolean(), redacted: z.boolean(),
});
export const v2RequestViewSchema = z.object({
  id: z.string(), from: z.string(), to: z.string(), target: z.string(), text: z.string(),
  kind: z.enum(['request', 'question', 'deal']), direction: z.enum(['incoming', 'outgoing']),
  expiresTurn: z.number().int(), status: z.enum(['pending', 'accepted', 'declined', 'expired', 'answered', 'bargained']),
  responses: z.array(z.object({ label: z.string(), text: z.string() })).optional(),
});
export const v2RoomViewSchema = z.object({
  mode: handlerModeSchema, maxTurns: z.number().int(), windowTurn: z.number().int(), locationId: z.string(),
  locations: z.array(v2LocationViewSchema), facts: z.array(v2FactViewSchema),
  evidence: z.array(v2EvidenceViewSchema), requests: z.array(v2RequestViewSchema),
  stance: z.enum(['publish', 'redacted', 'seal', 'destroy']).nullable(),
  role: z.object({ specialty: z.string(), itinerary: z.string(), handlerNote: z.string().optional() }).optional(),
  lastResult: v2ActionResultSchema.optional(),
});
export const v3NoteSchema = z.object({
  id: z.string(), title: z.string(), text: z.string(),
});
export const v3ItemSchema = z.object({
  id: z.string(), title: z.string(), text: z.string(), mine: z.boolean(),
});
export const v3PersonSchema = z.object({
  id: z.string(), name: z.string(), roleName: z.string().nullable(), location: z.string().nullable(),
  submitted: z.boolean(), publicProfile: z.string(), knownDetails: z.array(z.string()),
});
export const v3RelationshipSchema = z.object({ name: z.string(), text: z.string(), revealed: z.boolean() });
export const v3GlossarySchema = z.object({ term: z.string(), meaning: z.string() });
export const v3CastSchema = z.object({ name: z.string(), blurb: z.string() });
export const v3ObjectNoteSchema = z.object({ name: z.string(), note: z.string() });
export const v3NarrativeViewSchema = z.object({
  act: z.number().int().min(1), maxActs: z.number().int().min(1),
  timeLabel: z.string(), locationId: z.string(), locationName: z.string(),
  storyBackground: z.string(), cast: z.array(v3CastSchema), objects: z.array(v3ObjectNoteSchema),
  opening: z.string(), role: z.object({
    background: z.string(), goal: z.string(), specialty: z.string(),
    relationships: z.array(v3RelationshipSchema), secret: z.string(),
  }),
  objectives: z.array(z.string()), openQuestions: z.array(z.string()),
  glossary: z.array(v3GlossarySchema),
  notes: z.array(v3NoteSchema), items: z.array(v3ItemSchema), people: z.array(v3PersonSchema),
  decision: z.enum(['publish', 'redacted', 'seal', 'destroy']).nullable(),
});
export const turnViewSchema = z.object({
  turn: z.number().int(), scene: z.string(), text: z.string(),
  ownAction: z.string().nullable(), ownClues: z.array(clueSchema),
  ownFeedback: actionFeedbackSchema.optional(),
  ownResult: v2ActionResultSchema.optional(),
});
export const worldStatusSchema = z.enum(['proposed', 'active', 'completed', 'failed', 'expired', 'rejected']);
export const dynamicWorldSchema = z.object({
  version: z.literal(1),
  discoveries: z.array(z.object({ turn: z.number().int(), key: z.string(), title: z.string() })),
  events: z.array(z.object({
    id: z.string(), title: z.string(), objective: z.string(), actor: z.string(),
    turn: z.number().int(), expiresAt: z.number().int(), requires: z.array(z.string()),
    status: worldStatusSchema, clues: z.array(z.string()),
    participants: z.array(z.string()).optional(),
    followUp: z.string().optional(),
    history: z.array(z.object({ turn: z.number().int(), status: worldStatusSchema, note: z.string() })),
  })),
});
export type DynamicWorldView = z.infer<typeof dynamicWorldSchema>;

export const snapshotSchema = roomSummarySchema.extend({
  dynamicWorld: dynamicWorldSchema.optional(),
  revision: z.number().int(), serverTime: z.number(), hostId: z.string(), viewerId: z.string(),
  turn: z.number().int(), deadline: z.number().nullable(),
  scene: z.object({ title: z.string(), description: z.string(), hints: z.array(z.string().max(60)).max(3).optional() }),
  players: z.array(z.object({ id: z.string(), name: z.string(), roleId: z.string().nullable(), submitted: z.boolean() })),
  roles: z.array(z.object({ id: z.string(), name: z.string(), description: z.string() })),
  roleBrief: z.object({ background: z.string(), goal: z.string() }).nullable(),
  myAction: z.string().nullable(), clues: z.array(clueSchema), history: z.array(turnViewSchema),
  outcome: outcomeSchema.nullable(), v2: v2RoomViewSchema.optional(),
  v3: v3NarrativeViewSchema.optional(), comments: z.array(roomCommentSchema).optional(),
  storyVersion: z.number().int().optional(), handlerMode: handlerModeSchema.optional(),
});
export const sharedActionSchema = z.object({
  userId: z.string(), userName: z.string(), roleName: z.string().nullable(),
  action: z.string(), outcome: z.enum(['applied', 'partial', 'blocked', 'refuse', 'defer', 'skipped']),
});
export const actArchiveSchema = z.object({
  dynamicWorld: dynamicWorldSchema.optional(),
  act: z.number().int().min(1), scene: z.string(), timeLabel: z.string(), locationName: z.string(),
  publicText: z.string(), role: v3NarrativeViewSchema.shape.role,
  objectives: z.array(z.string()), openQuestions: z.array(z.string()),
  notes: z.array(v3NoteSchema), items: z.array(v3ItemSchema), people: z.array(v3PersonSchema),
  actions: z.array(sharedActionSchema),
});
export const truthSchema = z.object({
  summary: z.string(),
  timeline: z.array(z.object({ time: z.string(), title: z.string(), text: z.string() })),
  facts: z.array(z.object({ title: z.string(), text: z.string() })),
  secrets: z.array(z.object({ person: z.string(), title: z.string(), text: z.string() })),
  relationships: z.array(z.object({ from: z.string(), to: z.string(), text: z.string() })),
  endingReason: z.string(), unresolved: z.array(z.string()),
});
export const recapSchema = z.object({
  dynamicWorld: dynamicWorldSchema.optional(),
  roomId: z.string(), scenarioTitle: z.string(), displayTitle: z.string(), scriptId: z.string(),
  ending: outcomeSchema, truth: truthSchema, actions: z.array(z.array(sharedActionSchema)),
  turns: z.array(turnViewSchema), reveals: z.array(clueSchema), epilogue: z.string().optional(),
  role: v3NarrativeViewSchema.shape.role.optional(), people: z.array(v3PersonSchema).optional(),
  comments: z.array(roomCommentSchema).optional(), storyVersion: z.number().int().optional(),
});
export const actionResponseSchema = z.object({ turn: z.number().int(), requestId: z.string() });
export const errorSchema = z.object({ code: z.string(), message: z.string() });

export type Capacity = z.infer<typeof capacitySchema>;
export type RoomSummary = z.infer<typeof roomSummarySchema>;
export type ScriptSummary = z.infer<typeof scriptSummarySchema>;
export type ScriptTheme = z.infer<typeof scriptThemeSchema>;
export type RoomSnapshot = z.infer<typeof snapshotSchema>;
export type TurnView = z.infer<typeof turnViewSchema>;
export type Clue = z.infer<typeof clueSchema>;
export type Outcome = z.infer<typeof outcomeSchema>;
export type ActionFeedback = z.infer<typeof actionFeedbackSchema>;
export type HandlerMode = z.infer<typeof handlerModeSchema>;
export type V2ActionResult = z.infer<typeof v2ActionResultSchema>;
export type V2LocationView = z.infer<typeof v2LocationViewSchema>;
export type V2FactView = z.infer<typeof v2FactViewSchema>;
export type V2EvidenceView = z.infer<typeof v2EvidenceViewSchema>;
export type V2RequestView = z.infer<typeof v2RequestViewSchema>;
export type V2RoomView = z.infer<typeof v2RoomViewSchema>;
export type V3NarrativeView = z.infer<typeof v3NarrativeViewSchema>;
export type V3Relationship = z.infer<typeof v3RelationshipSchema>;
export type SharedAction = z.infer<typeof sharedActionSchema>;
export type ActArchive = z.infer<typeof actArchiveSchema>;
export type TruthView = z.infer<typeof truthSchema>;
export type RoomComment = z.infer<typeof roomCommentSchema>;
export type QuickPhraseId = z.infer<typeof quickPhraseIdSchema>;
export type StickerId = z.infer<typeof stickerIdSchema>;
export type Recap = z.infer<typeof recapSchema>;
export type RoomRevision = z.infer<typeof revisionSchema>;
