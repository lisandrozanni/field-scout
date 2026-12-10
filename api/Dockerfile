FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ARG UPLOADS_DIR=/app/uploads
ENV NODE_ENV=production
ENV UPLOADS_DIR=${UPLOADS_DIR}
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY data ./data
RUN mkdir -p "$UPLOADS_DIR" && chown node:node "$UPLOADS_DIR"
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && npm run seed && exec node dist/main.js"]
