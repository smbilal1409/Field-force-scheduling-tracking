# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Retry and fewer parallel downloads: survives slow or unstable connections
RUN npm ci --no-audit --no-fund --fetch-retries=6 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=180000 --maxsockets=6
COPY . .
RUN npx ng build --configuration production

# ---- serve ----
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/fieldforce-web/browser /usr/share/nginx/html
EXPOSE 80
