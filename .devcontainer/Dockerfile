# Entorno de desarrollo y pruebas: Node 24 + herramientas. El código se monta desde el host.
FROM node:24-bookworm

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# Los node_modules viven en volúmenes de Docker (binarios Linux, no los del host)
RUN mkdir -p /workspace/backend/node_modules /workspace/frontend/node_modules \
 && chown -R node:node /workspace

USER node
WORKDIR /workspace
