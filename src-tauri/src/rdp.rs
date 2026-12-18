use std::process::Command;
use uuid::Uuid;

pub fn launch_rdp_client(host: &str, port: u16, username: &str) -> Result<(), String> {
    let target = if port == 3389 || port == 0 {
        host.to_string()
    } else {
        format!("{host}:{port}")
    };

    let content = format!(
        "full address:s:{target}\r\n\
         username:s:{username}\r\n\
         prompt for credentials:i:1\r\n\
         smart sizing:i:1\r\n\
         screen mode id:i:2\r\n"
    );

    let rdp_path = std::env::temp_dir().join(format!("blueterm-{}.rdp", Uuid::new_v4()));
    std::fs::write(&rdp_path, content)
        .map_err(|e| format!("创建临时 RDP 文件失败: {e}"))?;

    Command::new("mstsc.exe")
        .arg(&rdp_path)
        .spawn()
        .map_err(|e| format!("启动远程桌面 mstsc.exe 失败: {e}"))?;

    Ok(())
}
