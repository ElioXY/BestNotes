//! BestNotes sync server.
//!
//! A small self-hosted backend for the BestNotes app: accounts keyed on a
//! client-derived auth key, last-write-wins row sync with tombstones, and
//! per-user binary blobs (PDFs and attachments) stored in SQLite.
//!
//! Environment variables:
//! * `PORT`              — listening port (default `8080`).
//! * `DATABASE_PATH`     — SQLite file (default `data/bestnotes.db`).
//! * `TOKEN_TTL_DAYS`    — session lifetime in days (default `90`).
//! * `WEB_DIR`           — optional folder with the sync web (`sync.html` + assets);
//!   when set, it is served at `/` and `/sync.html` on the same origin as the API.
//! * `RUST_LOG`          — tracing filter (default `info,tower_http=info`).

mod auth;
mod db;
mod routes;

use std::net::{Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use rusqlite::Connection;
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;

/// Shared state handed to every handler by `axum::extract::State`.
#[derive(Clone)]
pub struct AppState {
    /// One connection guarded by a mutex: every query is short.
    pub db: Arc<Mutex<Connection>>,
    /// Session lifetime in milliseconds.
    pub token_ttl_ms: i64,
}

struct Config {
    port: u16,
    database_path: PathBuf,
    token_ttl_ms: i64,
    web_dir: Option<PathBuf>,
}

impl Config {
    fn from_env() -> Self {
        let port = std::env::var("PORT")
            .ok()
            .and_then(|v| v.trim().parse::<u16>().ok())
            .unwrap_or(8080);
        let database_path = std::env::var("DATABASE_PATH")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("data/bestnotes.db"));
        let days: i64 = std::env::var("TOKEN_TTL_DAYS")
            .ok()
            .and_then(|v| v.trim().parse::<i64>().ok())
            .filter(|d| *d > 0)
            .unwrap_or(90);
        let web_dir = std::env::var("WEB_DIR")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
            .map(PathBuf::from);
        Self {
            port,
            database_path,
            token_ttl_ms: days * 24 * 60 * 60 * 1000,
            web_dir,
        }
    }
}

fn init_tracing() {
    let filter = std::env::var("RUST_LOG").unwrap_or_else(|_| "info,tower_http=info".to_string());
    let _ = tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::new(filter))
        .try_init();
}

#[tokio::main]
async fn main() {
    init_tracing();
    if let Err(err) = run().await {
        tracing::error!(error = %err, "no se pudo iniciar el servidor");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env();

    // Create the parent directory of the database if it does not exist yet.
    if let Some(parent) = config.database_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let conn = db::open(&config.database_path)?;
    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
        token_ttl_ms: config.token_ttl_ms,
    };

    let app: Router = routes::router(state, config.web_dir.clone())
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http());

    let addr = SocketAddr::from((Ipv4Addr::UNSPECIFIED, config.port));
    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!(
        %addr,
        database = %config.database_path.display(),
        web = ?config.web_dir,
        token_ttl_days = config.token_ttl_ms / (24 * 60 * 60 * 1000),
        "BestNotes sync server escuchando"
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    tracing::info!("servidor detenido");
    Ok(())
}

/// Resolves on Ctrl+C or SIGTERM (container stop).
async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(err) = tokio::signal::ctrl_c().await {
            tracing::error!(error = %err, "no se pudo instalar el manejador de Ctrl+C");
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(err) => {
                tracing::error!(error = %err, "no se pudo instalar el manejador de SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("señal de apagado recibida, cerrando…");
    // Give in-flight requests a moment to finish.
    tokio::time::sleep(Duration::from_millis(100)).await;
}
