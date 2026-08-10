/**
 * Content Library service (PRD §10.9)
 *
 * Real document store backing the `/repository` UI: folders, tags, grid/list
 * reads, detail + content, manual create, update, archive, view counting, and
 * the "Export to Content Library" path that turns a Research Center session
 * into a stored document (source = research_session).
 */

import { eq, and, or, desc, ilike, isNull, sql, type SQL } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  documents,
  documentFolders,
  users,
  type Document,
  type DocumentFolder,
} from "@workspace/db/schema";
import { NotFoundError } from "../../middlewares/error-handler";
import { createNotification } from "../notifications/service";
import { buildSessionDoc } from "./export";

export interface DocumentListItem {
  id: string;
  folderId: string | null;
  folderName: string | null;
  title: string;
  description: string | null;
  kind: string;
  tags: string[];
  aiGenerated: boolean;
  aiQualityScore: number | null;
  contentType: string;
  source: string;
  authorName: string | null;
  sizeBytes: number;
  views: number;
  createdAt: string;
}

export interface FolderNode {
  id: string;
  name: string;
  count: number;
}

export interface TagChip {
  tag: string;
  count: number;
}

export type DocumentKind = "battle_card" | "playbook" | "brief" | "report" | "template" | "case_study";

export interface ListDocumentsOptions {
  folderId?: string | null;
  kind?: string | null;
  search?: string | null;
  tag?: string | null;
  limit?: number;
  offset?: number;
}

// ─── Folders ────────────────────────────────────────────────────────────────

export async function listFolders(orgId: string): Promise<FolderNode[]> {
  const rows = await db
    .select({
      folder: documentFolders,
      count: sql<number>`count(${documents.id})`,
    })
    .from(documentFolders)
    .leftJoin(documents, eq(documents.folderId, documentFolders.id))
    .where(
      and(
        eq(documentFolders.orgId, orgId),
        isNull(documentFolders.archivedAt),
        isNull(documents.archivedAt),
      ),
    )
    .groupBy(documentFolders.id);

  return rows
    .map((r) => ({
      id: r.folder.id,
      name: r.folder.name,
      count: Number(r.count ?? 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ─── Tags ───────────────────────────────────────────────────────────────────

export async function listTags(orgId: string): Promise<TagChip[]> {
  const rows = await db
    .select({ tags: documents.tags })
    .from(documents)
    .where(and(eq(documents.orgId, orgId), isNull(documents.archivedAt)), )
    .limit(2000);

  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const tag of r.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

// ─── Documents ──────────────────────────────────────────────────────────────

export async function listDocuments(
  orgId: string,
  opts: ListDocumentsOptions = {},
): Promise<{ data: DocumentListItem[]; total: number }> {
  const conditions: SQL[] = [
    eq(documents.orgId, orgId),
    isNull(documents.archivedAt),
  ];
  if (opts.folderId) conditions.push(eq(documents.folderId, opts.folderId));
  if (opts.kind) conditions.push(eq(documents.kind, opts.kind as DocumentKind));
  if (opts.search) conditions.push(ilike(documents.title, `%${opts.search}%`));
  if (opts.tag) conditions.push(sql`${documents.tags}::text ILIKE ${"%" + opts.tag + "%"}`);

  const limit = Math.min(opts.limit ?? 100, 200);
  const offset = opts.offset ?? 0;

  const [rows, countRow] = await Promise.all([
    db
      .select({
        doc: documents,
        folder: documentFolders,
        author: users,
      })
      .from(documents)
      .leftJoin(documentFolders, eq(documentFolders.id, documents.folderId))
      .leftJoin(users, eq(users.id, documents.authorId))
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ n: sql<number>`count(*)` })
      .from(documents)
      .where(and(...conditions)),
  ]);

  return {
    data: rows.map(toListItem),
    total: Number(countRow[0]?.n ?? 0),
  };
}

export async function getDocument(orgId: string, id: string): Promise<DocumentListItem & { content: string }> {
  const [row] = await db
    .select({ doc: documents, folder: documentFolders, author: users })
    .from(documents)
    .leftJoin(documentFolders, eq(documentFolders.id, documents.folderId))
    .leftJoin(users, eq(users.id, documents.authorId))
    .where(and(eq(documents.orgId, orgId), eq(documents.id, id), isNull(documents.archivedAt)))
    .limit(1);
  if (!row) throw new NotFoundError("Document", id);
  const item = toListItem(row);
  return { ...item, content: row.doc.content };
}

export interface CreateDocumentInput {
  orgId: string;
  userId: string | null;
  folderId?: string | null;
  title: string;
  description?: string | null;
  kind?: DocumentKind;
  tags?: string[];
  aiGenerated?: boolean;
  aiQualityScore?: number | null;
  contentType?: string;
  content: string;
  source?: string;
  sourceId?: string | null;
}

export async function createDocument(input: CreateDocumentInput): Promise<Document> {
  const [row] = await db
    .insert(documents)
    .values({
      orgId: input.orgId,
      authorId: input.userId,
      folderId: input.folderId ?? null,
      title: input.title,
      description: input.description ?? null,
      kind: input.kind ?? "brief",
      tags: input.tags ?? [],
      aiGenerated: input.aiGenerated ?? false,
      aiQualityScore: input.aiQualityScore ?? null,
      contentType: input.contentType ?? "markdown",
      content: input.content,
      source: input.source ?? "manual",
      sourceId: input.sourceId ?? null,
      sizeBytes: Buffer.byteLength(input.content, "utf8"),
    })
    .returning();
  return row;
}

export async function updateDocument(
  orgId: string,
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    folderId: string | null;
    kind: DocumentKind;
    tags: string[];
    content: string;
  }>,
): Promise<Document> {
  await getDocument(orgId, id);
  const set: Record<string, unknown> = {};
  if (patch.title !== undefined) set["title"] = patch.title;
  if (patch.description !== undefined) set["description"] = patch.description;
  if (patch.folderId !== undefined) set["folderId"] = patch.folderId;
  if (patch.kind !== undefined) set["kind"] = patch.kind;
  if (patch.tags !== undefined) set["tags"] = patch.tags;
  if (patch.content !== undefined) {
    set["content"] = patch.content;
    set["sizeBytes"] = Buffer.byteLength(patch.content, "utf8");
  }
  const [row] = await db.update(documents).set(set).where(eq(documents.id, id)).returning();
  return row;
}

export async function archiveDocument(orgId: string, id: string): Promise<void> {
  await getDocument(orgId, id);
  await db.update(documents).set({ archivedAt: new Date() }).where(eq(documents.id, id));
}

export async function incrementViews(orgId: string, id: string): Promise<void> {
  await getDocument(orgId, id);
  await db
    .update(documents)
    .set({ views: sql`${documents.views} + 1` })
    .where(eq(documents.id, id));
}

export async function createFolder(
  orgId: string,
  userId: string | null,
  name: string,
): Promise<DocumentFolder> {
  const [row] = await db
    .insert(documentFolders)
    .values({ orgId, createdBy: userId, name })
    .returning();
  return row;
}

// ─── Research → Content Library export ───────────────────────────────────────

export async function exportResearchSession(
  orgId: string,
  userId: string | null,
  sessionId: string,
  opts: { folderId?: string | null } = {},
): Promise<Document> {
  const [session] = await db
    .select()
    .from(researchSessions)
    .where(
      and(
        eq(researchSessions.orgId, orgId),
        eq(researchSessions.id, sessionId),
        isNull(researchSessions.archivedAt),
      ),
    )
    .limit(1);
  if (!session) throw new NotFoundError("Research session", sessionId);

  const info = buildSessionDoc(session);
  const doc = await createDocument({
    orgId,
    userId,
    folderId: opts.folderId ?? null,
    title: info.title,
    description: info.description,
    kind: info.kind,
    tags: info.tags,
    aiGenerated: true,
    aiQualityScore: info.quality,
    contentType: "markdown",
    content: info.content,
    source: "research_session",
    sourceId: sessionId,
  });

  await createNotification({
    orgId,
    userId,
    type: "research_complete",
    title: "Report exported to Content Library",
    body: `"${info.title}" was added to the Repository from a Research Agent session.`,
    suggestedAction: "Open in the Repository",
    priority: "medium",
    entityType: "document",
    entityId: doc.id,
    link: "/repository",
  });

  return doc;
}

import { researchSessions } from "@workspace/db/schema";

// ─── Helpers ────────────────────────────────────────────────────────────────

function toListItem(row: {
  doc: Document;
  folder: DocumentFolder | null;
  author: { displayName: string } | null;
}): DocumentListItem {
  return {
    id: row.doc.id,
    folderId: row.doc.folderId,
    folderName: row.folder?.name ?? null,
    title: row.doc.title,
    description: row.doc.description,
    kind: row.doc.kind,
    tags: row.doc.tags ?? [],
    aiGenerated: row.doc.aiGenerated,
    aiQualityScore: row.doc.aiQualityScore,
    contentType: row.doc.contentType,
    source: row.doc.source,
    authorName: row.author?.displayName ?? null,
    sizeBytes: row.doc.sizeBytes,
    views: row.doc.views,
    createdAt: row.doc.createdAt.toISOString(),
  };
}

/** Org-wide doc stats for the Repository stat strip. */
export async function getRepositoryStats(orgId: string) {
  const [totalRow, aiRow, kindsRow] = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(documents).where(
      and(eq(documents.orgId, orgId), isNull(documents.archivedAt)),
    ),
    db.select({ n: sql<number>`count(*)` }).from(documents).where(
      and(
        eq(documents.orgId, orgId),
        isNull(documents.archivedAt),
        eq(documents.aiGenerated, true),
      ),
    ),
    db.select({ kind: documents.kind }).from(documents).where(
      and(eq(documents.orgId, orgId), isNull(documents.archivedAt)),
    ),
  ]);

  const countByKind = new Map<string, number>();
  for (const r of kindsRow) {
    countByKind.set(r.kind, (countByKind.get(r.kind) ?? 0) + 1);
  }

  const [score] = await db
    .select({ avg: sql<number>`avg(${documents.aiQualityScore})` })
    .from(documents)
    .where(
      and(
        eq(documents.orgId, orgId),
        isNull(documents.archivedAt),
        eq(documents.aiGenerated, true),
      ),
    );

  const total = Number(totalRow[0]?.n ?? 0);
  const ai = Number(aiRow[0]?.n ?? 0);

  return {
    totalDocuments: total,
    aiGenerated: ai,
    aiGeneratedPct: total > 0 ? Math.round((ai / total) * 100) : 0,
    battleCards: countByKind.get("battle_card") ?? 0,
    playbooks: countByKind.get("playbook") ?? 0,
    playbookTypes: new Set(["playbook", "brief", "case_study"].filter((k) => (countByKind.get(k) ?? 0) > 0)).size,
    avgAiScore: ai > 0 ? Math.round(Number(score?.avg ?? 0)) : 0,
  };
}