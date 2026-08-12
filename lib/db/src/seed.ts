/**
 * Database Seed Script — Project Orion
 *
 * Populates realistic initial enterprise company profiles, key contact decision-makers,
 * knowledge facts, evidence records, timeline events, graph relationship edges,
 * users, and audit logs.
 *
 * Run with: npx tsx lib/db/src/seed.ts
 */

import { db } from "./index";
import {
  organizations,
  users,
  companies,
  contacts,
  evidence,
  knowledgeFacts,
  factEvidence,
  relationshipEdges,
  timelineEvents,
  auditLogs,
} from "./schema";

async function seed() {
  console.log("🌱 Starting Project Orion DB seed...");

  // 1. Create Organization
  const [org] = await db
    .insert(organizations)
    .values({
      id: "acme-org-id",
      name: "Acme Enterprise Corp",
      slug: "acme-enterprise",
      domain: "acme.com",
      aiConfig: {
        enabledAgents: [
          "company_intelligence",
          "relationship_mapping",
          "outreach_generator",
          "fact_verifier",
        ],
        autoSendPolicy: "manual",
        autoApproveKnowledgeCategories: ["tech_stack", "employee_count"],
      },
    })
    .onConflictDoNothing()
    .returning();

  const orgId = org ? org.id : "acme-org-id";

  // 2. Create Users
  const [adminUser] = await db
    .insert(users)
    .values({
      orgId,
      id: "admin-user-id",
      email: "admin@acme.com",
      displayName: "Sarah Jenkins",
      role: "admin",
    })
    .onConflictDoNothing()
    .returning();

  const userId = adminUser ? adminUser.id : "admin-user-id";

  // 2b. Additional team members across roles (FR-ADM-01 — admin UI needs real role data)
  await db
    .insert(users)
    .values([
      {
        orgId,
        id: "sales-manager-user-id",
        email: "daniel.kim@acme.com",
        displayName: "Daniel Kim",
        role: "sales_manager",
      },
      {
        orgId,
        id: "sdr-user-id",
        email: "maya.patel@acme.com",
        displayName: "Maya Patel",
        role: "sdr",
      },
      {
        orgId,
        id: "research-analyst-user-id",
        email: "alex.chen@acme.com",
        displayName: "Alex Chen",
        role: "research_analyst",
      },
      {
        orgId,
        id: "viewer-user-id",
        email: "jordan.lee@acme.com",
        displayName: "Jordan Lee",
        role: "viewer",
      },
    ])
    .onConflictDoNothing()
    .returning();

  // 3. Create Companies (Digital Twins)
  const [snowflake] = await db
    .insert(companies)
    .values({
      orgId,
      id: "acme-snowflake",
      name: "Snowflake Inc.",
      domain: "snowflake.com",
      industry: "Data Cloud & Analytics",
      employeeCount: 7000,
      annualRevenue: "$3.4B",
      foundedYear: 2012,
      headquarters: "Bozeman, MT, USA",
      website: "https://snowflake.com",
      techStack: ["AWS", "Azure", "GCP", "Kubernetes", "React", "TypeScript"],
      healthScore: 92.4,
      lifecycleState: "enriched",
      verificationStatus: "verified",
      confidenceScore: 0.96,
    })
    .returning();

  const [databricks] = await db
    .insert(companies)
    .values({
      orgId,
      id: "acme-databricks",
      name: "Databricks",
      domain: "databricks.com",
      industry: "AI & Data Intelligence Platform",
      employeeCount: 6500,
      annualRevenue: "$2.6B",
      foundedYear: 2013,
      headquarters: "San Francisco, CA, USA",
      website: "https://databricks.com",
      techStack: ["Apache Spark", "Delta Lake", "MLflow", "AWS", "Python"],
      healthScore: 88.7,
      lifecycleState: "enriched",
      verificationStatus: "verified",
      confidenceScore: 0.94,
    })
    .returning();

  const [stripe] = await db
    .insert(companies)
    .values({
      orgId,
      id: "acme-stripe",
      name: "Stripe",
      domain: "stripe.com",
      industry: "Financial Infrastructure",
      employeeCount: 8000,
      annualRevenue: "$14B",
      foundedYear: 2010,
      headquarters: "San Francisco & Dublin",
      website: "https://stripe.com",
      techStack: ["Ruby", "Go", "React", "AWS", "Kafka", "PostgreSQL"],
      healthScore: 95.0,
      lifecycleState: "enriched",
      verificationStatus: "verified",
      confidenceScore: 0.98,
    })
    .returning();

  console.log(`✅ Inserted 3 core companies: Snowflake, Databricks, Stripe.`);

  // 4. Create Key Decision Maker Contacts — Snowflake (FR-CI-03, FR-RG-03)
  const snowflakeContacts = [
    {
      firstName: "Sridhar",
      lastName: "Ramaswamy",
      email: "sridhar.ramaswamy@snowflake.com",
      jobTitle: "Chief Executive Officer",
      department: "Executive",
      seniority: "C-Level",
      influenceScore: 99.0,
      relationshipStrength: 88.0,
      verificationStatus: "verified" as const,
      confidenceScore: 0.99,
    },
    {
      firstName: "Michael",
      lastName: "Scarpelli",
      email: "michael.scarpelli@snowflake.com",
      jobTitle: "Chief Financial Officer",
      department: "Executive",
      seniority: "C-Level",
      influenceScore: 93.0,
      relationshipStrength: 82.0,
      verificationStatus: "verified" as const,
      confidenceScore: 0.97,
    },
    {
      firstName: "Chris",
      lastName: "Degnan",
      email: "chris.degnan@snowflake.com",
      jobTitle: "Chief Revenue Officer",
      department: "Sales",
      seniority: "C-Level",
      influenceScore: 91.0,
      relationshipStrength: 79.0,
      verificationStatus: "verified" as const,
      confidenceScore: 0.95,
    },
    {
      firstName: "Benoit",
      lastName: "Dageville",
      email: "benoit.dageville@snowflake.com",
      jobTitle: "Co-Founder & President of Products",
      department: "Product & Engineering",
      seniority: "C-Level",
      influenceScore: 98.0,
      relationshipStrength: 85.0,
      verificationStatus: "verified" as const,
      confidenceScore: 0.99,
    },
    {
      firstName: "Torsten",
      lastName: "Grabs",
      email: "torsten.grabs@snowflake.com",
      jobTitle: "VP of Engineering",
      department: "Engineering",
      seniority: "VP",
      influenceScore: 85.0,
      relationshipStrength: 74.0,
      verificationStatus: "verified" as const,
      confidenceScore: 0.94,
    },
  ];
  const snowflakeContactRows = await db
    .insert(contacts)
    .values(
      snowflakeContacts.map((c) => ({
        orgId,
        companyId: snowflake.id,
        ...c,
        preferredChannels: ["email", "linkedin"],
      })),
    )
    .returning();
  console.log(`✅ Inserted ${snowflakeContactRows.length} Snowflake contacts.`);

  // Databricks contact
  const [contact2] = await db
    .insert(contacts)
    .values({
      orgId,
      companyId: databricks.id,
      firstName: "Ali",
      lastName: "Ghodsi",
      email: "ali.ghodsi@databricks.com",
      jobTitle: "Co-Founder & CEO",
      department: "Executive",
      seniority: "C-Level",
      influenceScore: 99.0,
      relationshipStrength: 72.0,
      verificationStatus: "verified",
      confidenceScore: 0.97,
    })
    .returning();

  // 5. Create Evidence records (FR-RC-02, BR-SW-03)
  const evidenceRows = await db
    .insert(evidence)
    .values([
      {
        orgId,
        sourceType: "public_filing",
        sourceUrl: "https://sec.gov/snowflake-q4-2025",
        sourceName: "SEC Form 10-K Filing",
        content: "Snowflake reported Q4 annual recurring revenue exceeding $3.4B with 32% YoY growth.",
        reliabilityScore: 0.99,
        verificationStatus: "verified",
        collectedBy: "company_intelligence_agent",
      },
      {
        orgId,
        sourceType: "public_filing",
        sourceUrl: "https://sec.gov/edgar/snowflake-s1",
        sourceName: "SEC Form S-1",
        content: "Snowflake IPO raised $3.36B, valuation eclipsing $33B on NYSE: SNOW.",
        reliabilityScore: 0.99,
        verificationStatus: "verified",
        collectedBy: "company_intelligence_agent",
      },
      {
        orgId,
        sourceType: "api_provider",
        sourceUrl: "https://crunchbase.com/organization/snowflake",
        sourceName: "Crunchbase Pro",
        content: "Funding history: Series G $479M, Series F $450M, Series E $263M.",
        reliabilityScore: 0.9,
        verificationStatus: "verified",
        collectedBy: "company_intelligence_agent",
      },
      {
        orgId,
        sourceType: "web_scrape",
        sourceUrl: "https://linkedin.com/company/snowflake/jobs",
        sourceName: "LinkedIn Jobs",
        content: "289 active job postings, cloud engineering headcount up 34% YoY.",
        reliabilityScore: 0.82,
        verificationStatus: "verified",
        collectedBy: "company_intelligence_agent",
      },
      {
        orgId,
        sourceType: "web_scrape",
        sourceUrl: "https://snowflake.com/press/ai-data-cloud",
        sourceName: "Snowflake Press Release",
        content: "Launched AI Data Cloud platform with native LLM integrations and vector search.",
        reliabilityScore: 0.88,
        verificationStatus: "verified",
        collectedBy: "company_intelligence_agent",
      },
      {
        orgId,
        sourceType: "ai_research",
        sourceUrl: "https://sec.gov/edgar/databricks-10k",
        sourceName: "SEC EDGAR — Databricks 10-K",
        content: "Our flagship product cited as a primary competitive risk factor in Databricks 10-K.",
        reliabilityScore: 0.78,
        verificationStatus: "verified",
        collectedBy: "fact_verifier_agent",
      },
    ])
    .returning();
  const [evidence1, evidence2, evidence3, evidence4, evidence5, evidence6] = evidenceRows;

  // 6. Create Knowledge Facts (FR-KR-01) — Snowflake
  const [factRevenue] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "annual_revenue",
      label: "FY2025 Annual Recurring Revenue",
      value: "$3,400,000,000",
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.99,
    })
    .returning();

  const [factIpo] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "funding_round",
      label: "IPO",
      value: "Raised $3.36B at $33B valuation",
      structuredValue: JSON.stringify({
        date: "2020-09-16",
        round: "IPO",
        amount: "$3,360,000,000",
        investors: "NYSE: SNOW",
        valuation: "$33,300,000,000",
        status: "Public",
      }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.99,
    })
    .returning();

  const [factSeriesG] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "funding_round",
      label: "Series G",
      value: "Raised $479M at $12.4B valuation",
      structuredValue: JSON.stringify({
        date: "2020-02-13",
        round: "Series G",
        amount: "$479,000,000",
        investors: "Dragoneer, Salesforce Ventures",
        valuation: "$12,400,000,000",
        status: "Complete",
      }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.98,
    })
    .returning();

  const [factSeriesF] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "funding_round",
      label: "Series F",
      value: "Raised $450M at $3.9B valuation",
      structuredValue: JSON.stringify({
        date: "2018-10-11",
        round: "Series F",
        amount: "$450,000,000",
        investors: "Sequoia, Altimeter Capital",
        valuation: "$3,900,000,000",
        status: "Complete",
      }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.97,
    })
    .returning();

  const [factHiring] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "hiring_activity",
      label: "Cloud Engineering Hiring Surge",
      value: "289 active postings, cloud engineering headcount +34% YoY",
      structuredValue: JSON.stringify({
        activePostings: 289,
        yoyGrowth: 34,
        roles: [
          { title: "Senior Cloud Architect", count: 14, dept: "Engineering", trend: "up" },
          { title: "Data Platform Engineer", count: 11, dept: "Engineering", trend: "up" },
          { title: "Enterprise Account Executive", count: 8, dept: "Sales", trend: "up" },
          { title: "ML Platform Engineer", count: 6, dept: "Engineering", trend: "up" },
          { title: "Product Manager, AI", count: 4, dept: "Product", trend: "stable" },
        ],
      }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.91,
    })
    .returning();

  const [factTech] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "technology_adoption",
      label: "Modern Infrastructure Adoption",
      value: "Expanding Kubernetes + dbt rollout across data workloads",
      structuredValue: JSON.stringify({ severity: "medium", category: "technology" }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.88,
    })
    .returning();

  const [factLeadership] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "leadership_move",
      label: "CEO Transition",
      value: "Sridhar Ramaswamy named CEO (Jan 2024)",
      structuredValue: JSON.stringify({ severity: "high", category: "leadership" }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.95,
    })
    .returning();

  const [factProduct] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "product_launch",
      label: "AI Data Cloud Launch",
      value: "Launched native LLM integrations and vector search",
      structuredValue: JSON.stringify({ severity: "medium", category: "product" }),
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.9,
    })
    .returning();

  // Pending fact — exercises the Knowledge Approval Workflow (FR-KR-03) in the UI.
  const [factCompetitive] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "competitive_intelligence",
      label: "Competitor Contract Expiry",
      value: "Incumbent competitor contract expiring Q4 with ~$2.8M displacement opportunity",
      structuredValue: JSON.stringify({ severity: "medium", category: "competitive" }),
      reviewState: "discovered",
      verificationStatus: "pending",
      confidenceScore: 0.6,
      freshnessDecayDays: 60,
    })
    .returning();

  await db.insert(factEvidence).values([
    { factId: factRevenue.id, evidenceId: evidence1.id },
    { factId: factIpo.id, evidenceId: evidence2.id },
    { factId: factIpo.id, evidenceId: evidence3.id },
    { factId: factSeriesG.id, evidenceId: evidence3.id },
    { factId: factSeriesF.id, evidenceId: evidence3.id },
    { factId: factHiring.id, evidenceId: evidence4.id },
    { factId: factTech.id, evidenceId: evidence5.id },
    { factId: factProduct.id, evidenceId: evidence5.id },
    { factId: factLeadership.id, evidenceId: evidence1.id },
    { factId: factCompetitive.id, evidenceId: evidence6.id },
  ]);
  console.log(`✅ Linked ${10} fact↔evidence records.`);

  // 7. Create Timeline Events (FR-OT-01 — append-only)
  await db.insert(timelineEvents).values([
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "financial",
      title: "Q4 Earnings Release Exceeds Growth Target",
      description: "Snowflake posted 32% YoY ARR growth driven by increased AI workload consumption.",
      eventDate: new Date("2026-02-15T00:00:00Z"),
      confidenceScore: 0.98,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "leadership",
      title: "CEO Transition to Sridhar Ramaswamy",
      description: "Sridhar Ramaswamy succeeded Frank Slootman as CEO, signaling a product-led strategy shift.",
      eventDate: new Date("2024-01-01T00:00:00Z"),
      confidenceScore: 0.97,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "workforce",
      title: "Cloud Engineering Hiring Surge",
      description: "289 active postings with cloud engineering headcount up 34% YoY across EMEA.",
      eventDate: new Date("2026-01-25T00:00:00Z"),
      confidenceScore: 0.9,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "product",
      title: "AI Data Cloud Platform Launch",
      description: "Native LLM integrations and vector search shipped for enterprise workloads.",
      eventDate: new Date("2025-11-10T00:00:00Z"),
      confidenceScore: 0.93,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "technology",
      title: "Expanded Kubernetes + dbt Adoption",
      description: "Modern data infrastructure rollout across data platform workloads.",
      eventDate: new Date("2025-09-02T00:00:00Z"),
      confidenceScore: 0.89,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: snowflake.id,
      category: "corporate",
      title: "Cited as Competitor in Databricks 10-K",
      description: "Our flagship product cited as a primary competitive risk factor in Databricks SEC filing.",
      eventDate: new Date("2025-08-18T00:00:00Z"),
      confidenceScore: 0.82,
      verificationStatus: "verified",
      discoveredBy: "fact_verifier_agent",
    },
    {
      orgId,
      subjectType: "company",
      subjectId: databricks.id,
      category: "technology",
      title: "Announced Launch of Lakehouse AI v4.0",
      description: "Databricks released updated generative AI model serving capabilities natively built into Delta Lake.",
      eventDate: new Date("2026-01-20T00:00:00Z"),
      confidenceScore: 0.95,
      verificationStatus: "verified",
      discoveredBy: "company_intelligence_agent",
    },
  ]);

  // 8. Create Graph Relationship Edges
  await db.insert(relationshipEdges).values({
    orgId,
    sourceType: "company",
    sourceId: snowflake.id,
    targetType: "company",
    targetId: databricks.id,
    relationshipType: "competes_with",
    label: "Direct Competitor in Enterprise Data Warehousing & AI",
    strengthScore: 95.0,
    confidenceScore: 0.98,
    verificationStatus: "verified",
  });

  // 9. Audit Log
  await db.insert(auditLogs).values({
    orgId,
    actorId: userId,
    actorType: "system",
    action: "create",
    resourceType: "database",
    resourceId: orgId,
    summary: "Database seeded with initial enterprise company intelligence dataset.",
  });

  console.log("🎉 Seed finished successfully!");
}

seed()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
