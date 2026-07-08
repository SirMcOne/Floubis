# Stage 1: Build stage
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Build React frontend
RUN npm run build

# Compile TS backend
RUN npx tsc -p tsconfig.server.json

# Stage 2: Production runtime stage
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled files, built frontend, and seed data
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/src/seedData.json ./src/seedData.json

# Set dynamic PORT environment variable (default for GCP Cloud Run is 8080)
ENV PORT=8080
EXPOSE 8080

CMD ["node", "dist-server/server.js"]
