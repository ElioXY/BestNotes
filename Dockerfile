# BestNotes Sync — web (sync.html) + servidor Rust en un solo contenedor.
#
#   docker build -t bestnotes-sync .
#   docker run -p 8080:8080 -v bestnotes-data:/data bestnotes-sync
#   -> http://localhost:8080/sync.html  (la web y la API comparten origen)
#
# En Deplexo se usa este Dockerfile de la raíz (ver deplexo.yaml): el puerto es
# el de la variable PORT (3000 por defecto) y SQLite vive en el volumen /data.

FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html sync.html ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM rust:1-bookworm AS server
WORKDIR /app
COPY server/Cargo.toml server/Cargo.lock ./
RUN mkdir -p src && echo 'fn main() {}' > src/main.rs && cargo build --release
COPY server/src ./src
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin bestnotes \
    && mkdir -p /app/web /data \
    && chown bestnotes:bestnotes /data
WORKDIR /app
COPY --from=server /app/target/release/bestnotes-server /usr/local/bin/bestnotes-server
COPY --from=web /web/dist/sync.html /app/web/sync.html
COPY --from=web /web/dist/assets /app/web/assets
COPY --from=web /web/dist/icon.svg /web/dist/icon-192.png /web/dist/icon-512.png /app/web/
ENV PORT=3000 \
    DATABASE_PATH=/data/bestnotes.db \
    WEB_DIR=/app/web \
    RUST_LOG=info,tower_http=info
EXPOSE 3000
USER bestnotes
CMD ["bestnotes-server"]
