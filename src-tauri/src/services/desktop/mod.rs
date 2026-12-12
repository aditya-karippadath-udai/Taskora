pub mod autostart;
pub mod platform;
pub mod tray;
pub mod window_manager;

#[cfg(test)]
mod tests {
    use super::{platform, window_manager};
    use crate::models::SavedWindowGeometry;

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

    #[test]
    fn window_geometry_rescues_offscreen_and_disconnected_monitor_coords() {
        let primary = window_manager::MonitorBounds {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            is_primary: true,
        };
        let disconnected = SavedWindowGeometry {
            x: 2400,
            y: 120,
            width: 1280,
            height: 800,
            is_maximized: false,
            monitor_name: Some("HDMI-2".to_string()),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };

        let validated = window_manager::validate_geometry_against_monitors(&disconnected, &[primary]);
        assert!(validated.x >= 0 && validated.x < 1920);
        assert!(validated.y >= 0 && validated.y < 1080);
        assert_eq!(validated.width, 1280);
        assert_eq!(validated.height, 800);
    }

    #[test]
    fn window_dimensions_clamp_below_minimum_and_above_monitor() {
        let primary = window_manager::MonitorBounds {
            x: 0,
            y: 0,
            width: 1366,
            height: 768,
            is_primary: true,
        };
        let tiny = SavedWindowGeometry {
            x: 100,
            y: 80,
            width: 200,
            height: 150,
            is_maximized: false,
            monitor_name: None,
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };
        let validated = window_manager::validate_geometry_against_monitors(&tiny, &[primary]);
        assert_eq!(validated.width, window_manager::MIN_WINDOW_WIDTH);
        assert_eq!(validated.height, window_manager::MIN_WINDOW_HEIGHT);
    }

    #[test]
    fn single_instance_parses_only_valid_internal_routes() {
        assert_eq!(
            window_manager::parse_single_instance_route(&[
                "taskora".into(),
                "--route=/today".into()
            ]),
            Some("/today".into())
        );
        assert_eq!(
            window_manager::parse_single_instance_route(&[
                "taskora".into(),
                "taskora://inbox".into()
            ]),
            Some("/inbox".into())
        );
        assert_eq!(
            window_manager::parse_single_instance_route(&[
                "taskora".into(),
                "taskora://evil/javascript:alert(1)".into()
            ]),
            None
        );
    }
}
