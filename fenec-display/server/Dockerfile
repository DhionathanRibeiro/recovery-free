# Servidor de sinalização do Fenec Display em um contêiner.
#   docker build -t fenec-display-server -f server/Dockerfile .
#   docker run -d --name fenec -p 21118:21118 -v fenec-dados:/dados fenec-display-server
# Para usar wss:// (recomendado na internet), ponha um proxy com HTTPS na frente (Caddy, Nginx…).
FROM node:22-alpine
WORKDIR /app
RUN npm install --omit=dev --no-audit --no-fund ws@8
COPY server/relay.js ./relay.js
ENV PORT=21118 DATA_FILE=/dados/ids.json
RUN mkdir -p /dados && chown node:node /dados
VOLUME /dados
EXPOSE 21118
USER node
CMD ["node", "relay.js"]
