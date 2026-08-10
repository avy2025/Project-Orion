/**
 * Integrations module barrel (PRD §10.8, SRS §5.8 FR-CRM / UC-03)
 */

export * from "./connections";
export * from "./engine";
export * from "./scheduler";
export * from "./types";
export { mutateMockRecord, resetMockPortal } from "./mock";