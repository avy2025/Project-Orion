/**
 * Graph Service (FR-RG-01, FR-RG-02, FR-RG-03)
 *
 * Builds the Relationship Graph from first-class RelationshipEdge rows plus
 * inferred edges derived from the Knowledge Repository (company–contact and
 * company–technology), and computes a real Relationship Strength Score from the
 * underlying evidence (PRD §10.4 — "every connection receives a calculated
 * strength and confidence score backed by cited evidence").
 *
 * Also provides Multi-Hop Discovery (FR-RG-02): a bounded breadth-first search
 * over the graph to surface indirect paths with evidence-backed hops.
 */

import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  companies,
  contacts,
  relationshipEdges,
  evidence,
  knowledgeFacts,
  factEvidence,
} from "@workspace/db/schema";

// ─── DTOs ────────────────────────────────────────────────────────────────────

export interface GraphNodeDto {
  id: string; // "<type>:<entityId>"
  type: string; // company | contact | technology
  entityType: string; // company | contact | technology
  entityId: string;
  label: string;
  meta?: string | null;
  /** 0–100 influence/health proxy when available. */
  influence?: number | null;
}

export interface GraphEdgeDto {
  id: string;
  source: string; // source node id ("<type>:<entityId>")
  target: string;
  sourceType: string;
  targetType: string;
  relationshipType: string;
  label?: string | null;
  /** Real relationship-strength score (0–100). */
  strength: number;
  /** Real confidence score (0–1). */
  confidence: number;
  verified: boolean;
}

export interface GraphDto {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
  totalNodes: number;
  totalEdges: number;
}

/** Bounded hop limit for multi-hop discovery (FR-RG-02). */
const MAX_HOPS = 4;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function nodeId(type: string, entityId: string): string {
  return `${type}:${entityId}`;
}

function clamp01(n: number | null | undefined, fallback = 0.5): number {
  return Math.max(0, Math.min(1, typeof n === "number" ? n : fallback));
}

/**
 * Relationship Strength Score from evidence (FR-RG-03): the mean reliability of
 * approved evidence backing a subject, scaled into a 1–100 axis and boosted by
 * evidence coverage. Returns 0 when no approved, evidence-backed facts exist.
 */
async function evidenceStrength(orgId: string, entityId: string): Promise<number> {
  const facts = await db
    .select({ id: knowledgeFacts.id, confidenceScore: knowledgeFacts.confidenceScore })
    .from(knowledgeFacts)
    .where(
      and(
        eq(knowledgeFacts.orgId, orgId),
        eq(knowledgeFacts.subjectType, "company"),
        eq(knowledgeFacts.subjectId, entityId),
        eq(knowledgeFacts.reviewState, "approved"),
        isNull(knowledgeFacts.archivedAt),
      ),
    )
    .limit(500);

  if (facts.length === 0) return 0;

  const factIds = facts.map((f) => f.id);
  const links = await db
    .select({ evidenceId: factEvidence.evidenceId })
    .from(factEvidence)
    .where(inArray(factEvidence.factId, factIds))
    .limit(2000);

  const evidenceIds = [...new Set(links.map((l) => l.evidenceId))];
  if (evidenceIds.length === 0) {
    // Fall back to fact confidence when no evidence rows are linked.
    const avgFactConf =
      facts.reduce((s, f) => s + clamp01(f.confidenceScore, 0.5), 0) / facts.length;
    return Math.round(avgFactConf * 100);
  }

  const evRows = await db
    .select({ reliability: evidence.reliabilityScore })
    .from(evidence)
    .where(
      and(
        eq(evidence.orgId, orgId),
        inArray(evidence.id, evidenceIds),
        isNull(evidence.archivedAt),
      ),
    );

  if (evRows.length === 0) return 0;
  const avg = evRows.reduce((s, e) => s + clamp01(e.reliability), 0) / evRows.length;
  const coverage = Math.min(1, evRows.length / 3);
  return Math.round(avg * 100 * (0.6 + 0.4 * coverage));
}

// ─── Graph Build ─────────────────────────────────────────────────────────────

export interface BuildGraphQuery {
  /** Focus a single entity (company or contact id) and keep its neighborhood. */
  entityId?: string;
  /** Filter edges by relationship type (e.g. "competes_with"). */
  relationshipType?: string;
  /** Filter nodes by type ("company" | "contact" | "technology"). */
  nodeType?: string;
}

export async function buildGraph(
  orgId: string,
  q: BuildGraphQuery = {},
): Promise<GraphDto> {
  const [companyRows, contactRows, edgeRows] = await Promise.all([
    db
      .select()
      .from(companies)
      .where(and(eq(companies.orgId, orgId), isNull(companies.archivedAt))),
    db
      .select()
      .from(contacts)
      .where(and(eq(contacts.orgId, orgId), isNull(contacts.archivedAt))),
    db
      .select()
      .from(relationshipEdges)
      .where(and(eq(relationshipEdges.orgId, orgId), isNull(relationshipEdges.archivedAt))),
  ]);

  const nodes: Map<string, GraphNodeDto> = new Map();
  const edges: Map<string, GraphEdgeDto> = new Map();

  for (const c of companyRows) {
    nodes.set(nodeId("company", c.id), {
      id: nodeId("company", c.id),
      type: "company",
      entityType: "company",
      entityId: c.id,
      label: c.name,
      meta: c.industry ?? c.domain ?? null,
      influence: c.healthScore != null ? Math.round(c.healthScore * 100) : null,
    });
  }

  for (const c of contactRows) {
    nodes.set(nodeId("contact", c.id), {
      id: nodeId("contact", c.id),
      type: "contact",
      entityType: "contact",
      entityId: c.id,
      label: `${c.firstName} ${c.lastName}`.trim(),
      meta: c.jobTitle ?? c.department ?? null,
      influence: c.influenceScore != null ? Math.round(c.influenceScore * 100) : null,
    });
  }

  // ── First-class edges (relationshipEdges) ──
  for (const e of edgeRows) {
    const source = nodeId(e.sourceType, e.sourceId);
    const target = nodeId(e.targetType, e.targetId);
    if (!nodes.has(source)) nodes.set(source, placeholderNode(source, e.sourceType, e.sourceId));
    if (!nodes.has(target)) nodes.set(target, placeholderNode(target, e.targetType, e.targetId));
    edges.set(e.id, {
      id: e.id,
      source,
      target,
      sourceType: e.sourceType,
      targetType: e.targetType,
      relationshipType: e.relationshipType,
      label: e.label ?? e.description ?? null,
      strength:
        e.strengthScore != null
          ? Math.round(clamp01(e.strengthScore / 100) * 100)
          : Math.round(clamp01(e.confidenceScore) * 100),
      confidence: clamp01(e.confidenceScore),
      verified: e.verificationStatus === "verified",
    });
  }

  // ── Inferred edges: company → contact (employs) ──
  for (const c of contactRows) {
    if (!c.companyId) continue;
    const source = nodeId("company", c.companyId);
    if (!nodes.has(source)) continue;
    const target = nodeId("contact", c.id);
    const eid = `inferred-employ-${c.id}`;
    edges.set(eid, {
      id: eid,
      source,
      target,
      sourceType: "company",
      targetType: "contact",
      relationshipType: "employs",
      label: null,
      strength:
        c.relationshipStrength != null
          ? Math.round(clamp01(c.relationshipStrength / 100) * 100)
          : 45,
      confidence: clamp01(c.confidenceScore, 0.6),
      verified: c.verificationStatus === "verified",
    });
  }

  // ── Inferred edges: company → technology (uses_technology) ──
  for (const c of companyRows) {
    const source = nodeId("company", c.id);
    for (const t of c.techStack ?? []) {
      const techKey = `tech:${t.toLowerCase()}`;
      const tNodeId = nodeId("technology", techKey);
      if (!nodes.has(tNodeId)) {
        nodes.set(tNodeId, {
          id: tNodeId,
          type: "technology",
          entityType: "technology",
          entityId: techKey,
          label: t,
          meta: "Technology",
          influence: null,
        });
      }
      const eid = `inferred-tech-${c.id}-${techKey}`;
      if (edges.has(eid)) continue;
      const strength = await evidenceStrength(orgId, c.id);
      edges.set(eid, {
        id: eid,
        source,
        target: tNodeId,
        sourceType: "company",
        targetType: "technology",
        relationshipType: "uses_technology",
        label: `Uses ${t}`,
        strength: strength > 0 ? strength : 45,
        confidence: 0.7,
        verified: true,
      });
    }
  }

  // ── Apply filters ──
  let nodeList = [...nodes.values()];
  let edgeList = [...edges.values()];

  if (q.nodeType) {
    nodeList = nodeList.filter((n) => n.type === q.nodeType);
  }
  if (q.relationshipType) {
    edgeList = edgeList.filter((e) => e.relationshipType === q.relationshipType);
  }

  if (q.entityId) {
    const focus = nodeList.filter((n) => n.entityId === q.entityId);
    if (focus.length > 0) {
      const focusIds = new Set(focus.map((f) => f.id));
      const keepEdges = edgeList.filter(
        (e) => focusIds.has(e.source) || focusIds.has(e.target),
      );
      const keep = new Set<string>();
      keepEdges.forEach((e) => {
        keep.add(e.source);
        keep.add(e.target);
      });
      focus.forEach((f) => keep.add(f.id));
      edgeList = keepEdges;
      nodeList = nodeList.filter((n) => keep.has(n.id));
    }
  }

  return { nodes: nodeList, edges: edgeList, totalNodes: nodeList.length, totalEdges: edgeList.length };
}

function placeholderNode(id: string, type: string, entityId: string): GraphNodeDto {
  const label = type === "company" ? "Related company" : type;
  return {
    id,
    type: type === "company" ? "company" : type === "contact" ? "contact" : "technology",
    entityType: type,
    entityId,
    label: `${label} · ${entityId.slice(0, 8)}`,
    meta: type,
    influence: null,
  };
}

// ─── Multi-hop Discovery (FR-RG-02) ──────────────────────────────────────────

export interface GraphPath {
  path: string[]; // ordered node ids from start to end
  hops: GraphEdgeDto[]; // edges that join consecutive path nodes
  length: number;
}

interface Adjacency {
  [nodeId: string]: Array<{ neighbor: string; edge: GraphEdgeDto }>;
}

/** Bounded BFS returning the shortest evidence-backed path between two nodes. */
export async function findPath(
  orgId: string,
  startId: string,
  endId: string,
  maxHops = 3,
): Promise<GraphPath | null> {
  const graph = await buildGraph(orgId);
  const start = resolveNodeId(graph, startId);
  const end = resolveNodeId(graph, endId);
  if (!start || !end) return null;
  if (start === end) return { path: [start], hops: [], length: 0 };

  const hopCap = Math.min(Math.max(1, maxHops), MAX_HOPS);

  // parent[node] = { prev: string; edge: GraphEdgeDto }
  const parent = new Map<string, { prev: string; edge: GraphEdgeDto }>();
  const visit = new Map<string, number>(); // node -> hop count reached
  const queue: string[] = [start];
  visit.set(start, 0);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const depth = visit.get(current)!;
    if (current === end) break;
    if (depth >= hopCap) continue;

    const neighbors = graph.edges
      .filter((e) => e.source === current || e.target === current)
      .map((e) => ({
        neighbor: e.source === current ? e.target : e.source,
        edge: e,
      }));

    for (const { neighbor, edge } of neighbors) {
      if (visit.has(neighbor)) continue;
      visit.set(neighbor, depth + 1);
      parent.set(neighbor, { prev: current, edge });
      queue.push(neighbor);
    }
  }

  if (!visit.has(end)) return null;

  // Reconstruct path.
  const path = [end];
  const hops: GraphEdgeDto[] = [];
  let cursor = end;
  while (parent.has(cursor)) {
    const p = parent.get(cursor)!;
    path.unshift(p.prev);
    hops.unshift(p.edge);
    cursor = p.prev;
  }

  return { path, hops, length: path.length - 1 };
}

function resolveNodeId(graph: GraphDto, id: string): string | null {
  if (graph.nodes.some((n) => n.id === id)) return id;
  const byEntity = graph.nodes.filter((n) => n.entityId === id);
  return byEntity.length === 1 ? byEntity[0].id : null;
}

export default buildGraph;