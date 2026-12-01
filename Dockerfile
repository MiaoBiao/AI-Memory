FROM node:22-alpine

WORKDIR /app

# Bundle starter template so MCP introspection works out-of-the-box with zero mount
COPY template ./template
COPY mcp-server/package.json mcp-server/package-lock.json ./mcp-server/

WORKDIR /app/mcp-server
RUN npm ci

COPY mcp-server/tsconfig.json ./
COPY mcp-server/src ./src
RUN npm run build && npm prune --omit=dev

ENV AGENT_MEMORY_ROOT=/app/template

ENTRYPOINT ["node", "/app/mcp-server/dist/src/index.js"]
