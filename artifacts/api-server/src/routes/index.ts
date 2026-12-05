import { Router, type IRouter } from "express";
import healthRouter from "./health";
import companiesRouter from "./companies";
import contactsRouter from "./contacts";
import knowledgeRouter from "./knowledge";
import timelineRouter from "./timeline";
import graphRouter from "./graph";
import auditRouter from "./audit";
import researchRouter from "./research";
import agentsRouter from "./agents";
import explainRouter from "./explain";
import campaignsRouter from "./campaigns";
import analyticsRouter from "./analytics";
import notificationsRouter from "./notifications";
import integrationsRouter from "./integrations";
import documentsRouter from "./documents";
import adminRouter from "./admin";
import authRouter from "./auth";
import { authenticate } from "../middlewares/auth";

const router: IRouter = Router();

// Public health check route
router.use(healthRouter);

// Auth endpoints choose their own public/session-auth requirements.
router.use(authRouter);

// Authenticated API routes
router.use(authenticate);
router.use(companiesRouter);
router.use(contactsRouter);
router.use(knowledgeRouter);
router.use(timelineRouter);
router.use(graphRouter);
router.use(auditRouter);
router.use(researchRouter);
router.use(agentsRouter);
router.use(explainRouter);
router.use(campaignsRouter);
router.use(analyticsRouter);
router.use(notificationsRouter);
router.use(integrationsRouter);
router.use(documentsRouter);
router.use(adminRouter);

export default router;
