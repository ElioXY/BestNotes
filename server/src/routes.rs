//! HTTP handlers and the wire protocol.
//!
//! Two request shapes are accepted for `/api/push` and `/api/pull` so the
//! server works with both documented variants of the protocol:
//!
//! * "kinds" style — rows grouped under a `kinds` map:
//!   `{ "kinds": { "notebooks": { "<id>": {...} } }, "deleted": { "notebooks": { "<id>": 123 } } }`
//! * flat style — what `src/sync/engine.ts` sends today, one object per kind
//!   at the top level: `{ "notebooks": {...}, "pages": {...}, "folders": {...}, "pdfs": {...} }`
//!
//! Both are normalized internally to `kind -> id -> value`.
//!
//! Authentication accepts `Authorization: Bearer <token>` (preferred) or a
//! `?token=<token>` query parameter; every JSON body may also carry a `token`
//! field, used only when neither of the above is present. The client downloads
//! blobs with a bare `fetch` + `?token=`, which is why the query form exists.

use std::collections::BTreeMap;
use std::path::PathBuf;

use axum::body::{to_bytes, Body};
use axum::extract::{Path, Request, State};
use axum::http::request::Parts;
use axum::http::{header, HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use tower_http::services::ServeDir;

use crate::auth;
use crate::db::{self, now_ms};
use crate::AppState;

/// JSON request bodies larger than this are rejected.
const MAX_JSON_BYTES: usize = 2 * 1024 * 1024;
/// Blob uploads larger than this are rejected.
const MAX_BLOB_BYTES: usize = 50 * 1024 * 1024;

/// Kinds understood in the flat request style. Anything under `kinds` is valid.
const FLAT_KINDS: &[&str] = &["notebooks", "pages", "folders", "pdfs"];

type JsonMap = Map<String, Value>;

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

pub fn router(state: AppState, web_dir: Option<PathBuf>) -> Router {
    let api = Router::new()
        .route("/api/health", get(health))
        .route("/api/register", post(register))
        .route("/api/login", post(login))
        .route("/api/logout", post(logout))
        .route("/api/push", post(push))
        .route("/api/pull", post(pull))
        .route("/api/blob/{id}", put(put_blob).get(get_blob))
        .with_state(state);

    // Optional static sync web (sync.html + assets) served from the same origin.
    match web_dir {
        Some(dir) => api
            .route("/", get(|| async { Redirect::to("/sync.html") }))
            .fallback_service(ServeDir::new(dir)),
        None => api,
    }
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct AppError(StatusCode, String);

impl AppError {
    pub fn bad_request(msg: impl Into<String>) -> Self {
        Self(StatusCode::BAD_REQUEST, msg.into())
    }
    pub fn unauthorized() -> Self {
        Self(StatusCode::UNAUTHORIZED, "No autorizado".into())
    }
    pub fn not_found() -> Self {
        Self(StatusCode::NOT_FOUND, "No encontrado".into())
    }
    pub fn payload_too_large() -> Self {
        Self(StatusCode::PAYLOAD_TOO_LARGE, "Cuerpo de la petición demasiado grande".into())
    }
    fn internal() -> Self {
        Self(StatusCode::INTERNAL_SERVER_ERROR, "Error interno del servidor".into())
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        tracing::error!(error = %err, "error de base de datos");
        Self::internal()
    }
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

/// Request context shared by all handlers: headers, URI (for query tokens) and,
/// for JSON endpoints, the parsed body.
struct Ctx {
    headers: HeaderMap,
    uri: Uri,
    body: Option<Value>,
}

impl Ctx {
    fn new(parts: Parts, body: Option<Value>) -> Self {
        Self {
            headers: parts.headers,
            uri: parts.uri,
            body,
        }
    }

    /// Splits a request into context + body stream, without reading the body.
    fn split(req: Request) -> (Self, Body) {
        let (parts, body) = req.into_parts();
        (Self::new(parts, None), body)
    }

    /// Splits a request and parses at most [`MAX_JSON_BYTES`] of an optional body.
    async fn read_json(req: Request) -> Result<Self, AppError> {
        let (ctx, body) = Self::split(req);
        let bytes = to_bytes(body, MAX_JSON_BYTES)
            .await
            .map_err(|_| AppError::payload_too_large())?;
        let value = if bytes.is_empty() {
            None
        } else {
            Some(
                serde_json::from_slice::<Value>(&bytes)
                    .map_err(|e| AppError::bad_request(format!("JSON inválido: {e}")))?,
            )
        };
        Ok(Self { body: value, ..ctx })
    }

    /// Resolves the authenticated user id, or fails with 401.
    fn user_id(&self, state: &AppState) -> Result<String, AppError> {
        let headers = self.with_body_token();
        auth::authenticate(state, &headers, &self.uri).ok_or_else(AppError::unauthorized)
    }

    /// Header map with the body's `token` field promoted to `Authorization`,
    /// so the body token is only a fallback when nothing else is present.
    fn with_body_token(&self) -> HeaderMap {
        let mut headers = self.headers.clone();
        if headers.contains_key(header::AUTHORIZATION) || has_query_token(&self.uri) {
            return headers;
        }
        let token = self.body.as_ref().and_then(|b| b.get("token")).and_then(Value::as_str);
        if let Some(token) = token {
            if let Ok(value) = header::HeaderValue::from_str(&format!("Bearer {token}")) {
                headers.insert(header::AUTHORIZATION, value);
            }
        }
        headers
    }

    fn object(&self) -> Result<&JsonMap, AppError> {
        match self.body.as_ref() {
            Some(Value::Object(map)) => Ok(map),
            _ => Err(AppError::bad_request("Se esperaba un objeto JSON")),
        }
    }

    fn deserialize<T: serde::de::DeserializeOwned>(&self) -> Result<T, AppError> {
        let value = self.body.clone().unwrap_or(Value::Null);
        serde_json::from_value(value).map_err(|e| AppError::bad_request(format!("Cuerpo inválido: {e}")))
    }
}

fn has_query_token(uri: &Uri) -> bool {
    uri.query().map_or(false, |q| {
        q.split('&')
            .any(|pair| matches!(pair.split_once('='), Some((k, v)) if k == "token" && !v.is_empty()))
    })
}

/// Parses a map of `id -> object` (`{ "<id>": {...} }`). Values that are not
/// objects are skipped with a warning rather than failing the whole push.
fn collect_rows(value: &Value, kind: &str, out: &mut BTreeMap<String, Value>) {
    let Some(map) = value.as_object() else { return };
    for (id, row) in map {
        if row.is_object() {
            out.insert(id.clone(), row.clone());
        } else {
            tracing::warn!(kind, %id, "fila ignorada: no es un objeto");
        }
    }
}

/// Parses a map of `id -> updatedAt` tombstones (newest wins if duplicated).
fn collect_deletions(value: &Value, kind: &str, out: &mut BTreeMap<String, i64>) {
    let Some(map) = value.as_object() else { return };
    for (id, ts) in map {
        if let Some(updated_at) = ts.as_i64() {
            let previous = out.get(id).copied().unwrap_or(i64::MIN);
            if updated_at > previous {
                out.insert(id.clone(), updated_at);
            }
        } else {
            tracing::warn!(kind, %id, "tachado ignorado: updatedAt no numérico");
        }
    }
}

fn row_updated_at(row: &Value) -> i64 {
    row.get("updatedAt").and_then(Value::as_i64).unwrap_or_else(now_ms)
}

// ---------------------------------------------------------------------------
// Health & accounts
// ---------------------------------------------------------------------------

async fn health() -> Json<Value> {
    Json(json!({ "ok": true }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Credentials {
    email: String,
    auth_key: String,
    #[serde(default)]
    device_id: Option<String>,
    #[serde(default)]
    device_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LoginBody {
    email: String,
    auth_key: String,
}

/// `POST /api/register` — creates the account or replaces its key.
async fn register(State(state): State<AppState>, req: Request) -> Result<Json<Value>, AppError> {
    let ctx = Ctx::read_json(req).await?;
    let creds: Credentials = ctx.deserialize()?;
    let email = creds.email.trim().to_lowercase();
    let auth_key = creds.auth_key.trim().to_string();
    if !auth::valid_email(&email) {
        return Err(AppError::bad_request("Email no válido"));
    }
    if !(16..=1024).contains(&auth_key.len()) {
        return Err(AppError::bad_request("authKey no válida"));
    }
    let auth_key_hash = auth::sha256_hex(&auth_key);
    let (token, token_hash) = auth::new_session_token();
    {
        let mut conn = state.db.lock().expect("database mutex poisoned");
        let tx = conn.transaction()?;
        let user_id = db::upsert_user(&tx, &email, &auth_key_hash)?;
        db::create_session(&tx, &user_id, &token_hash)?;
        tx.commit()?;
    }
    tracing::info!(%email, device = ?creds.device_name, device_id = ?creds.device_id, "cuenta registrada");
    Ok(Json(json!({ "token": token })))
}

/// `POST /api/login` — 200 `{token}` or 401.
async fn login(State(state): State<AppState>, req: Request) -> Result<Json<Value>, AppError> {
    let ctx = Ctx::read_json(req).await?;
    let creds: LoginBody = ctx.deserialize()?;
    let email = creds.email.trim().to_lowercase();
    let auth_key_hash = auth::sha256_hex(creds.auth_key.trim());
    let (token, token_hash) = auth::new_session_token();
    let ok = {
        let mut conn = state.db.lock().expect("database mutex poisoned");
        let tx = conn.transaction()?;
        let ok = match db::find_user_auth_key(&tx, &email)? {
            Some((user_id, stored)) if stored == auth_key_hash => {
                db::create_session(&tx, &user_id, &token_hash)?;
                true
            }
            _ => false,
        };
        tx.commit()?;
        ok
    };
    if !ok {
        tracing::info!(%email, "inicio de sesión fallido");
        return Err(AppError::unauthorized());
    }
    tracing::info!(%email, "inicio de sesión correcto");
    Ok(Json(json!({ "token": token })))
}

/// `POST /api/logout` — revokes the token used for the request.
async fn logout(State(state): State<AppState>, req: Request) -> Result<Json<Value>, AppError> {
    let ctx = Ctx::read_json(req).await?;
    let headers = ctx.with_body_token();
    if let Some(token) = auth::token_from_request(&headers, &ctx.uri) {
        let token_hash = auth::sha256_hex(&token);
        let conn = state.db.lock().expect("database mutex poisoned");
        db::delete_session(&conn, &token_hash)?;
    }
    Ok(Json(json!({ "ok": true })))
}

// ---------------------------------------------------------------------------
// Sync: push
// ---------------------------------------------------------------------------

/// `POST /api/push` — upserts rows (LWW) and records tombstones.
async fn push(State(state): State<AppState>, req: Request) -> Result<Json<Value>, AppError> {
    let ctx = Ctx::read_json(req).await?;
    let user_id = ctx.user_id(&state)?;
    let body = ctx.object()?;

    let mut rows: BTreeMap<String, BTreeMap<String, Value>> = BTreeMap::new();
    let mut deletions: BTreeMap<String, BTreeMap<String, i64>> = BTreeMap::new();

    if let Some(kinds) = body.get("kinds").and_then(Value::as_object) {
        for (kind, value) in kinds {
            collect_rows(value, kind, rows.entry(kind.clone()).or_default());
        }
    } else {
        for kind in FLAT_KINDS {
            if let Some(value) = body.get(*kind) {
                collect_rows(value, kind, rows.entry((*kind).to_string()).or_default());
            }
        }
    }
    if let Some(deleted) = body.get("deleted").and_then(Value::as_object) {
        for (kind, value) in deleted {
            collect_deletions(value, kind, deletions.entry(kind.clone()).or_default());
        }
    }

    let mut conflicts: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut accepted = 0usize;
    {
        let mut conn = state.db.lock().expect("database mutex poisoned");
        let tx = conn.transaction()?;
        for (kind, kind_rows) in &rows {
            for (id, row) in kind_rows {
                let body = serde_json::to_string(row)
                    .map_err(|e| AppError::bad_request(format!("Fila no serializable: {e}")))?;
                if db::upsert_row(&tx, &user_id, kind, id, &body, row_updated_at(row))? {
                    accepted += 1;
                } else {
                    conflicts.entry(kind.clone()).or_default().push(id.clone());
                }
            }
        }
        for (kind, kind_deleted) in &deletions {
            for (id, updated_at) in kind_deleted {
                db::record_deletion(&tx, &user_id, kind, id, *updated_at)?;
            }
        }
        tx.commit()?;
    }
    for ids in conflicts.values_mut() {
        ids.sort();
    }
    tracing::debug!(accepted, kinds = rows.len(), deleted = deletions.len(), "push");
    Ok(Json(json!({
        "serverTime": now_ms(),
        "conflicts": Value::Object(conflicts.into_iter().map(|(k, v)| (k, json!(v))).collect()),
    })))
}

// ---------------------------------------------------------------------------
// Sync: pull
// ---------------------------------------------------------------------------

/// `POST /api/pull` — rows and tombstones changed strictly after `since`.
///
/// Responds with the result under both `kinds` and the flat `notebooks`,
/// `pages`, `folders`, `pdfs` keys so either client style can read it.
async fn pull(State(state): State<AppState>, req: Request) -> Result<Json<Value>, AppError> {
    let ctx = Ctx::read_json(req).await?;
    let user_id = ctx.user_id(&state)?;
    let body = ctx.object()?;
    let since = body.get("since").and_then(Value::as_i64).unwrap_or(0).max(0);
    let kinds: Option<Vec<String>> = body.get("kinds").and_then(Value::as_array).map(|arr| {
        arr.iter()
            .filter_map(|k| {
                k.as_str()
                    .map(str::to_string)
                    .or_else(|| k.get("kind").and_then(Value::as_str).map(str::to_string))
            })
            .collect()
    });

    let mut out_rows: BTreeMap<String, JsonMap> = BTreeMap::new();
    let mut out_deleted: BTreeMap<String, JsonMap> = BTreeMap::new();
    {
        let conn = state.db.lock().expect("database mutex poisoned");
        for (kind, id, raw, _updated_at) in db::rows_since(&conn, &user_id, since, kinds.as_deref())? {
            match serde_json::from_str::<Value>(&raw) {
                Ok(row) => {
                    out_rows.entry(kind).or_default().insert(id, row);
                }
                Err(e) => tracing::warn!(%kind, %id, error = %e, "fila corrupta ignorada"),
            }
        }
        for (kind, id, updated_at) in db::deletions_since(&conn, &user_id, since, kinds.as_deref())? {
            out_deleted.entry(kind).or_default().insert(id, json!(updated_at));
        }
    }

    let kinds_value = Value::Object(
        out_rows
            .into_iter()
            .map(|(kind, rows)| (kind, Value::Object(rows)))
            .collect(),
    );
    let mut response = JsonMap::new();
    response.insert("serverTime".into(), json!(now_ms()));
    for kind in FLAT_KINDS {
        if let Some(rows) = kinds_value.get(*kind) {
            response.insert((*kind).to_string(), rows.clone());
        }
    }
    response.insert("kinds".into(), kinds_value);
    response.insert(
        "deleted".into(),
        Value::Object(
            out_deleted
                .into_iter()
                .map(|(kind, rows)| (kind, Value::Object(rows)))
                .collect(),
        ),
    );
    tracing::debug!(since, "pull");
    Ok(Json(Value::Object(response)))
}

// ---------------------------------------------------------------------------
// Blobs
// ---------------------------------------------------------------------------

/// `PUT /api/blob/{id}` — stores raw bytes (max 50 MiB) scoped to the user.
async fn put_blob(
    State(state): State<AppState>,
    Path(id): Path<String>,
    req: Request,
) -> Result<Json<Value>, AppError> {
    let (ctx, body) = Ctx::split(req);
    let user_id = ctx.user_id(&state)?;
    if id.is_empty() || id.len() > 128 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(AppError::bad_request("Id de blob no válido"));
    }
    let bytes = to_bytes(body, MAX_BLOB_BYTES)
        .await
        .map_err(|_| AppError::payload_too_large())?;
    let conn = state.db.lock().expect("database mutex poisoned");
    db::put_blob(&conn, &user_id, &id, &bytes)?;
    tracing::debug!(%id, size = bytes.len(), "blob guardado");
    Ok(Json(json!({ "ok": true, "id": id, "size": bytes.len() })))
}

/// `GET /api/blob/{id}` — returns the stored bytes or 404.
async fn get_blob(
    State(state): State<AppState>,
    Path(id): Path<String>,
    req: Request,
) -> Result<Response, AppError> {
    let (ctx, _body) = Ctx::split(req);
    let user_id = ctx.user_id(&state)?;
    let bytes = {
        let conn = state.db.lock().expect("database mutex poisoned");
        db::get_blob(&conn, &user_id, &id)?
    };
    match bytes {
        Some(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "application/octet-stream")
            .header(header::CONTENT_LENGTH, bytes.len())
            .header(header::CACHE_CONTROL, "no-store")
            .body(Body::from(bytes))
            .map_err(|e| {
                tracing::error!(error = %e, "no se pudo construir la respuesta del blob");
                AppError::internal()
            }),
        None => Err(AppError::not_found()),
    }
}
