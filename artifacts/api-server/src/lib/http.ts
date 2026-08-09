/**
 * Shared HTTP helper types.
 *
 * `@types/express-serve-static-core` types route params as `string | string[]`
 * (to support wildcard path params). For typed `:id` routes we narrow the
 * request generic so `req.params.id` is a single `string`.
 */

import type { Request } from "express";

/** A Request whose `:id` path param is a single string. */
export type IdRequest = Request<{ id: string }>;

/** A Request with `:id` and `:findingId` path params (Research Center). */
export type IdFindingRequest = Request<{ id: string; findingId: string }>;

/** A Request with `:id` and `:messageId` path params (Campaigns). */
export type CampaignMessageRequest = Request<{ id: string; messageId: string }>;

/** A Request with `:targetType` and `:targetId` path params (Explainability). */
export type ExplainTargetRequest = Request<{ targetType: string; targetId: string }>;