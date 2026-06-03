# ==========================================
# Stage 1: Build / Node Compiler
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ==========================================
# Stage 2: Web Server Runtime
# ==========================================
FROM nginx:alpine

# Copy custom Nginx configuration for single-page routing
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy build output from Stage 1 into Nginx default public directory
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
