# INTENTIONALLY VULNERABLE DEMO DOCKERFILE (vulnerable-demo branch only!)
# - Uses outdated EOL base image (node:14) containing many CRITICAL/HIGH CVEs
# - Single-stage build running as root user
FROM node:14
WORKDIR /app

COPY package.json ./
RUN npm install --only=production --no-audit --no-fund

COPY server.js ./
COPY config ./config

EXPOSE 3000
CMD ["node", "server.js"]
