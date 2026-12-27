# Webseite (Astro). Adressen stehen erst beim Start fest, darum passt ein Image für alle.
FROM node:24-alpine AS bau
WORKDIR /bau/ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui/ ./
COPY store/tagset.json ../store/
RUN npm run build

FROM node:24-alpine
WORKDIR /seite
ENV HOST=0.0.0.0 PORT=4321 NODE_ENV=production
COPY --from=bau /bau/ui/dist ./
USER node
EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s CMD wget -qO /dev/null http://127.0.0.1:4321/robots.txt || exit 1
CMD ["node", "server/entry.mjs"]
