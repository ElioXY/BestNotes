# BestNotes sync server — self-hosted cloud sync (Rust + SQLite).
FROM rust:1-bookworm AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
RUN mkdir -p src && echo 'fn main() {}' > src/main.rs && cargo build --release
COPY src ./src
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/bestnotes-server /usr/local/bin/bestnotes-server
ENV PORT=8080 \
    DATABASE_PATH=/data/bestnotes.db
VOLUME ["/data"]
EXPOSE 8080
CMD ["bestnotes-server"]
