import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { PlannerClient } from './client';
import { registerTools } from './tools';

export const SERVER_INFO = { name: 'planner', version: '0.1.0' };

export function createServer(baseUrl: string) {
  const server = new McpServer(SERVER_INFO, {
    instructions:
      "Tools for the user's local Jira-style planner. Issues are addressed by key (e.g. HOME-12) and statuses/labels/sprints by name. " +
      'Read and comment freely; create issues for bugs/TODOs you discover; change status when the user asks or after finishing and verifying work. There are no delete tools by design.',
  });
  registerTools(server, new PlannerClient(baseUrl));
  return server;
}
