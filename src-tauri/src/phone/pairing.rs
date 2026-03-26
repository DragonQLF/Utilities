use qrcode::QrCode;
use qrcode::render::svg;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use std::sync::{Arc, Mutex};
use std::collections::HashMap;
use chrono::Utc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairingCode {
    pub code: String,
    pub expires_at: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairingRequest {
    pub pairing_code: String,
    pub device_name: String,
    pub device_type: String,
    pub device_id: String,
}

#[derive(Default, Clone)]
pub struct PairingManager {
    pub pending_codes: Arc<Mutex<HashMap<String, PairingCode>>>,
}

impl PairingManager {
    pub fn new() -> Self {
        Self {
            pending_codes: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Generate a new pairing code that expires in 5 minutes
    pub fn generate_pairing_code(&self) -> PairingCode {
        let code = Uuid::new_v4().to_string()[..8].to_string(); // Short code
        let now = Utc::now().timestamp_millis();
        let expires_at = now + (5 * 60 * 1000); // 5 minutes

        let pairing_code = PairingCode {
            code: code.clone(),
            expires_at,
            created_at: now,
        };

        let mut codes = self.pending_codes.lock().unwrap();
        codes.insert(code.clone(), pairing_code.clone());

        pairing_code
    }

    /// Verify a pairing code is valid and not expired
    pub fn verify_code(&self, code: &str) -> bool {
        let codes = self.pending_codes.lock().unwrap();
        if let Some(pairing_code) = codes.get(code) {
            let now = Utc::now().timestamp_millis();
            pairing_code.expires_at > now
        } else {
            false
        }
    }

    /// Consume a pairing code (remove it after use)
    pub fn consume_code(&self, code: &str) -> Option<PairingCode> {
        let mut codes = self.pending_codes.lock().unwrap();
        codes.remove(code)
    }

    /// Clean up expired codes
    /// Future feature: Will be used with periodic cleanup task
    #[allow(dead_code)]
    pub fn cleanup_expired(&self) {
        let mut codes = self.pending_codes.lock().unwrap();
        let now = Utc::now().timestamp_millis();
        codes.retain(|_, code| code.expires_at > now);
    }
}

/// Generate QR code SVG for pairing
pub fn generate_qr_code(url: &str) -> Result<String, String> {
    let code = QrCode::new(url.as_bytes())
        .map_err(|e| format!("Failed to generate QR code: {}", e))?;

    let svg = code
        .render::<svg::Color>()
        .min_dimensions(200, 200)
        .build();

    Ok(svg)
}

/// Generate pairing URL for QR code
pub fn generate_pairing_url(ip: &str, port: u16, pairing_code: &str) -> String {
    format!("http://{}:{}/?pair={}", ip, port, pairing_code)
}
