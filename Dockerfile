FROM node:24-bookworm-slim AS build
# The README patch tests use Git as an independent check.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm test

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
COPY --from=build /app /app
RUN install -d -o node -g node /app/data
USER node
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node","server.mjs"]
