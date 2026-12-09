pub mod autostart;
pub mod platform;
pub mod tray;

#[cfg(test)]
mod tests {
    use super::platform;

    #[test]
    fn platform_capabilities_report_supported_desktop_metadata() {
        let caps = platform::current_platform_capabilities();
        assert!(!caps.platform.is_empty());
        assert!(caps.tray_supported);
        assert!(caps.close_to_tray_supported);
        assert!(caps.autostart_supported);
        assert!(caps.single_instance_supported);
        assert!(!caps.notes.is_empty());
    }
}
