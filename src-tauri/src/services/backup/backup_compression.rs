use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::Argon2;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncryptedPayloadEnvelope {
    pub format: String,
    pub kdf: String,
    pub salt_b64: String,
    pub nonce_b64: String,
    pub ciphertext_b64: String,
}

pub fn encrypt_bytes_with_password(plaintext: &[u8], password: &str) -> Result<Vec<u8>, String> {
    if password.is_empty() {
        return Err("Encryption password cannot be empty.".to_string());
    }

    let mut salt = [0u8; 16];
    let mut nonce_bytes = [0u8; 12];
    rand::rngs::OsRng.fill_bytes(&mut salt);
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);

    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), &salt, &mut key)
        .map_err(|e| format!("Key derivation failed: {e}"))?;

    let cipher =
        Aes256Gcm::new_from_slice(&key).map_err(|e| format!("Cipher initialization failed: {e}"))?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| format!("Encryption failed: {e}"))?;

    let envelope = EncryptedPayloadEnvelope {
        format: "taskora-enc-v1".to_string(),
        kdf: "argon2id".to_string(),
        salt_b64: BASE64.encode(salt),
        nonce_b64: BASE64.encode(nonce_bytes),
        ciphertext_b64: BASE64.encode(ciphertext),
    };

    serde_json::to_vec_pretty(&envelope)
        .map_err(|e| format!("Failed to serialize encrypted payload: {e}"))
}

pub fn decrypt_bytes_with_password(payload: &[u8], password: &str) -> Result<Vec<u8>, String> {
    let envelope: EncryptedPayloadEnvelope = serde_json::from_slice(payload)
        .map_err(|_| "Corrupted encrypted backup payload.".to_string())?;

    if envelope.format != "taskora-enc-v1" || envelope.kdf != "argon2id" {
        return Err("Unsupported backup encryption format.".to_string());
    }

    let salt = BASE64
        .decode(envelope.salt_b64.as_bytes())
        .map_err(|_| "Invalid encrypted backup salt.".to_string())?;
    let nonce_bytes = BASE64
        .decode(envelope.nonce_b64.as_bytes())
        .map_err(|_| "Invalid encrypted backup nonce.".to_string())?;
    let ciphertext = BASE64
        .decode(envelope.ciphertext_b64.as_bytes())
        .map_err(|_| "Invalid encrypted backup ciphertext.".to_string())?;

    if nonce_bytes.len() != 12 {
        return Err("Invalid encrypted backup nonce length.".to_string());
    }

    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), &salt, &mut key)
        .map_err(|e| format!("Key derivation failed: {e}"))?;

    let cipher =
        Aes256Gcm::new_from_slice(&key).map_err(|e| format!("Cipher initialization failed: {e}"))?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    cipher
        .decrypt(nonce, ciphertext.as_ref())
        .map_err(|_| "Incorrect backup password or corrupted encrypted data.".to_string())
}

/// Validates ZIP entry names strictly to prevent path traversal or OS-unsafe paths.
pub fn validate_archive_entry_name(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("Archive contains an empty entry path.".to_string());
    }
    if name.contains('\0') {
        return Err("Archive entry path contains null bytes.".to_string());
    }
    if name.starts_with('/') || name.starts_with('\\') || name.contains('\\') {
        return Err(format!("Unsafe archive entry path rejected: {name}"));
    }
    if name.len() >= 2 && name.as_bytes()[1] == b':' {
        return Err(format!("Drive-prefixed archive path rejected: {name}"));
    }
    for segment in name.split('/') {
        if segment == ".." || segment == "." {
            return Err(format!("Path traversal segment rejected in archive: {name}"));
        }
    }
    Ok(())
}

pub fn write_backup_archive(
    dest_path: &Path,
    entries: &BTreeMap<String, Vec<u8>>,
) -> Result<(), String> {
    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating parent directory: {e}"))?;
    }

    let temp_path = dest_path.with_extension("taskora-backup.tmp");
    let file = File::create(&temp_path)
        .map_err(|e| format!("Failed creating backup archive {}: {e}", temp_path.display()))?;
    let mut writer = ZipWriter::new(file);
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .unix_permissions(0o644);

    for (name, data) in entries {
        validate_archive_entry_name(name)?;
        writer
            .start_file(name, options)
            .map_err(|e| format!("Failed adding archive entry {name}: {e}"))?;
        writer
            .write_all(data)
            .map_err(|e| format!("Failed writing archive entry {name}: {e}"))?;
    }

    let finished = writer
        .finish()
        .map_err(|e| format!("Failed finalizing backup archive: {e}"))?;
    finished
        .sync_all()
        .map_err(|e| format!("Failed syncing backup archive to disk: {e}"))?;

    if dest_path.exists() {
        let _ = fs::remove_file(dest_path);
    }
    if let Err(rename_err) = fs::rename(&temp_path, dest_path) {
        fs::copy(&temp_path, dest_path)
            .map_err(|copy_err| format!("Failed writing final backup file ({rename_err}; {copy_err})"))?;
        let _ = fs::remove_file(&temp_path);
    }
    Ok(())
}

pub fn read_backup_archive_entries(archive_path: &Path) -> Result<BTreeMap<String, Vec<u8>>, String> {
    let file = File::open(archive_path)
        .map_err(|e| format!("Unable to open backup file {}: {e}", archive_path.display()))?;
    let mut archive =
        ZipArchive::new(file).map_err(|_| "File is not a valid Taskora backup ZIP archive.".to_string())?;

    let mut entries = BTreeMap::new();
    for idx in 0..archive.len() {
        let mut entry = archive
            .by_index(idx)
            .map_err(|e| format!("Failed reading archive entry #{idx}: {e}"))?;
        let name = entry.name().to_string();
        if name.ends_with('/') {
            continue;
        }
        validate_archive_entry_name(&name)?;
        if entry.is_symlink() {
            return Err(format!("Archive symlink entry rejected: {name}"));
        }
        let mut buf = Vec::with_capacity(entry.size().min(64 * 1024 * 1024) as usize);
        entry
            .read_to_end(&mut buf)
            .map_err(|e| format!("Failed reading entry {name}: {e}"))?;
        entries.insert(name, buf);
    }
    Ok(entries)
}
