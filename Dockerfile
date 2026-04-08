# ─── Build stage ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS build

WORKDIR /app

# Copy dependency manifests first (layer-cache friendly)
COPY package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# ─── Runtime stage ────────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

# Add non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copy installed modules from build stage
COPY --from=build /app/node_modules ./node_modules

# Copy application source
COPY src/    ./src/
COPY index.js ./

# Ensure the non-root user owns the working directory
RUN chown -R appuser:appgroup /app

USER appuser

# Expose the application port (override with PORT env var if needed)
EXPOSE 3000

# Health check so orchestrators know when the container is ready
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "index.js"]
