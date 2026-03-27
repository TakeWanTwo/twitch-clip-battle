FROM node:20-alpine

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy workspace files
COPY package.json pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/realtime/package.json ./apps/realtime/

# Copy source
COPY packages/shared/src ./packages/shared/src
COPY packages/shared/tsconfig.json ./packages/shared/
COPY apps/realtime/src ./apps/realtime/src
COPY apps/realtime/tsconfig.json ./apps/realtime/

RUN pnpm install --frozen-lockfile

WORKDIR /app/apps/realtime

RUN pnpm build

EXPOSE 3001

CMD ["node", "dist/index.js"]
