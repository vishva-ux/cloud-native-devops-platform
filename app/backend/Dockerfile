# ==========================================
# Stage 1: Build / Dependency Builder
# ==========================================
FROM python:3.11-slim AS builder

WORKDIR /app

# Install build tools required for any compiled requirements (like psycopg2)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies to a local folder to easily copy them over
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt


# ==========================================
# Stage 2: Minimal Runtime Image
# ==========================================
FROM python:3.11-slim AS runner

WORKDIR /app

# Install runtime system libraries (e.g. libpq for PostgreSQL connectivity)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy installed python dependencies from builder stage
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin
COPY . /app

# Ensure standard python settings
ENV PYTHONUNBUFFERED=1

# Security Best Practice: Run application as non-root user
RUN useradd -u 10001 devopsuser && \
    chown -R devopsuser:devopsuser /app
USER devopsuser

# Healthcheck for container status tracking
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
