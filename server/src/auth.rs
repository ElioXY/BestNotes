//! Authentication helpers.
//!
//! The client never sends the password: it derives a PBKDF2-SHA256 "auth key"
//! and the server stores `sha256_hex(auth_key)`. Session tokens are 32 random
//! bytes (hex) handed to the client; only their SHA-256 is stored server-side.

use axum::http::{header, HeaderMap, Uri};
use rand::RngCore;
use sha2::{Digest, Sha256};

use crate::db;
use crate::AppState;

/// Hex-encoded SHA-256 of `input`.
pub fn sha256_hex(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    hex::encode(digest)
}

/// Generates a fresh session token (64 hex chars) and returns `(token, token_hash)`.
pub fn new_session_token() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let token = hex::encode(bytes);
    let hash = sha256_hex(&token);
    (token, hash)
}

/// Loose email validation: non-empty local part, a single `@`, a dotted domain.
pub fn valid_email(email: &str) -> bool {
    if email.len() > 254 || email.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return false;
    }
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty()
        && local.len() <= 64
        && !domain.is_empty()
        && !domain.contains('@')
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
        && domain
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
}

/// Extracts a bearer token from the `Authorization` header, falling back to a
/// `?token=` query parameter (used by the client for blob downloads, which are
/// plain `fetch` calls without headers).
pub fn token_from_request(headers: &HeaderMap, uri: &Uri) -> Option<String> {
    if let Some(value) = headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()) {
        let value = value.trim();
        let token = value
            .strip_prefix("Bearer ")
            .or_else(|| value.strip_prefix("bearer "))
            .unwrap_or(value)
            .trim();
        if !token.is_empty() {
            return Some(token.to_string());
        }
    }
    uri.query().and_then(|query| {
        query.split('&').find_map(|pair| {
            let (key, value) = pair.split_once('=')?;
            if key == "token" && !value.is_empty() {
                Some(percent_decode(value))
            } else {
                None
            }
        })
    })
}

/// Resolves the authenticated user id for a request, or `None` if the token is
/// missing, unknown or expired.
pub fn authenticate(state: &AppState, headers: &HeaderMap, uri: &Uri) -> Option<String> {
    let token = token_from_request(headers, uri)?;
    let token_hash = sha256_hex(&token);
    let conn = state.db.lock().expect("database mutex poisoned");
    db::session_user(&conn, &token_hash, state.token_ttl_ms).ok().flatten()
}

/// Minimal percent-decoding (`%XX` and `+`) for query-string values.
fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok();
                match hex.and_then(|h| u8::from_str_radix(h, 16).ok()) {
                    Some(byte) => {
                        out.push(byte);
                        i += 3;
                    }
                    None => {
                        out.push(bytes[i]);
                        i += 1;
                    }
                }
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            byte => {
                out.push(byte);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}
