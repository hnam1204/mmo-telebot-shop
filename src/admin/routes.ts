import { Hono } from 'hono';
import type { Env } from '../types';
import { accountRouter, authRouter, createJwtAuthMiddleware } from './auth';
import { catalogRouter } from './catalog';
import { dashboardRouter } from './dashboard';
import { marketingRouter } from './marketing';
import { menuRouter } from './menu';
import { operationsRouter } from './operations';
import { settingsRouter } from './settings';
import { ticketsRouter } from './tickets';

export const adminApp = new Hono<{ Bindings: Env }>();

// Public Login / Logout
adminApp.route('/', authRouter);

// JWT Protection Middleware for all admin endpoints below
adminApp.use('/*', createJwtAuthMiddleware() as never);

// Feature-Separated Admin Sub-Routers
adminApp.route('/', accountRouter);
adminApp.route('/', dashboardRouter);
adminApp.route('/', catalogRouter);
adminApp.route('/', marketingRouter);
adminApp.route('/', menuRouter);
adminApp.route('/', operationsRouter);
adminApp.route('/', ticketsRouter);
adminApp.route('/', settingsRouter);
