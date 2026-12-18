use chrono::Utc;
use rand::RngCore;
use russh::keys::ssh_key::{
    rand_core::{TryCryptoRng, TryRng},
    LineEnding,
};
use russh::keys::{Algorithm, PrivateKey};
use std::convert::Infallible;
use uuid::Uuid;

use crate::models::SshKeyEntry;

struct SysRng;

impl TryRng for SysRng {
    type Error = Infallible;

    fn try_next_u32(&mut self) -> Result<u32, Self::Error> {
        Ok(rand::rngs::OsRng.next_u32())
    }

    fn try_next_u64(&mut self) -> Result<u64, Self::Error> {
        Ok(rand::rngs::OsRng.next_u64())
    }

    fn try_fill_bytes(&mut self, dst: &mut [u8]) -> Result<(), Self::Error> {
        rand::rngs::OsRng.fill_bytes(dst);
        Ok(())
    }
}

impl TryCryptoRng for SysRng {}

pub fn generate_ed25519_keypair(
    name: &str,
    comment: Option<&str>,
) -> Result<SshKeyEntry, String> {
    let mut rng = SysRng;
    let mut key = PrivateKey::random(&mut rng, Algorithm::Ed25519)
        .map_err(|e| format!("生成 Ed25519 密钥失败: {e}"))?;

    if let Some(c) = comment {
        if !c.trim().is_empty() {
            key.set_comment(c.trim());
        }
    }

    let private_key = key
        .to_openssh(LineEnding::LF)
        .map_err(|e| format!("导出私钥 PEM 失败: {e}"))?
        .to_string();

    let public_key = key
        .public_key()
        .to_openssh()
        .map_err(|e| format!("导出公钥失败: {e}"))?;

    let fingerprint = key
        .fingerprint(russh::keys::ssh_key::HashAlg::Sha256)
        .to_string();

    Ok(SshKeyEntry {
        id: Uuid::new_v4().to_string(),
        name: name.to_string(),
        key_type: "ed25519".to_string(),
        private_key,
        public_key,
        passphrase: None,
        fingerprint,
        created_at: Utc::now().to_rfc3339(),
    })
}
