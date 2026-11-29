#!/usr/bin/env node
/**
 * Planner MCP server entrypoint (ADR-008). Talks to the running planner over HTTP.
 * stdout is the MCP channel: log only to stderr.
 */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server';

const baseUrl = process.env.PLANNER_URL ?? `http://127.0.0.1:${process.env.PORT ?? '4317'}`;
await createServer(baseUrl).connect(new StdioServerTransport());
process.stderr.write(`planner MCP server connected (API: ${baseUrl})\n`);
