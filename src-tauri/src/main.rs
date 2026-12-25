#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;
use tauri::Manager;

#[derive(Serialize)]
struct FileNode {
    name: String,
    path: String,
    is_dir: bool,
    children: Vec<FileNode>,
}

#[derive(Serialize)]
struct CompileResult {
    success: bool,
    pdf_bytes: Vec<u8>,
    log: String,
    elapsed_secs: f64,
}

fn read_dir_recursive(path: &Path) -> Vec<FileNode> {
    let mut nodes = Vec::new();
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let entry_path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let is_dir = entry_path.is_dir();
            let children = if is_dir {
                read_dir_recursive(&entry_path)
            } else {
                Vec::new()
            };
            nodes.push(FileNode {
                name,
                path: entry_path.to_string_lossy().to_string(),
                is_dir,
                children,
            });
        }
    }
    nodes.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.cmp(&b.name)));
    nodes
}

#[tauri::command]
fn list_project_files(dir_path: String) -> Vec<FileNode> {
    read_dir_recursive(Path::new(&dir_path))
}

#[tauri::command]
fn read_text_file(file_path: String) -> Result<String, String> {
    fs::read_to_string(&file_path).map_err(|e| format!("Không thể đọc file: {}", e))
}

#[tauri::command]
fn save_text_file(file_path: String, content: String) -> Result<(), String> {
    fs::write(&file_path, content).map_err(|e| format!("Không thể lưu file: {}", e))
}

#[tauri::command]
fn compile_latex(app: tauri::AppHandle, tex_path: String) -> Result<CompileResult, String> {
    let start = Instant::now();
    let tex_file = PathBuf::from(&tex_path);
    let parent_dir = tex_file
        .parent()
        .ok_or("Không xác định được thư mục chứa file .tex")?;

    let mut tectonic_bin = app
        .path()
        .resource_dir()
        .unwrap_or_default()
        .join("binaries")
        .join("tectonic-x86_64-pc-windows-msvc.exe");

    if !tectonic_bin.exists() {
        tectonic_bin = PathBuf::from("binaries/tectonic-x86_64-pc-windows-msvc.exe");
    }

    let output = Command::new(&tectonic_bin)
        .args(["-X", "compile", &tex_path, "--outdir", &parent_dir.to_string_lossy()])
        .output()
        .map_err(|e| format!("Lỗi gọi Tectonic ({:?}): {}", tectonic_bin, e))?;

    let elapsed_secs = start.elapsed().as_secs_f64();
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    let log = format!("{}\n{}", stdout, stderr);

    if output.status.success() {
        let pdf_path = tex_file.with_extension("pdf");
        let pdf_bytes = fs::read(&pdf_path)
            .map_err(|e| format!("Biên dịch xong nhưng không đọc được PDF: {}", e))?;
        Ok(CompileResult {
            success: true,
            pdf_bytes,
            log,
            elapsed_secs,
        })
    } else {
        Ok(CompileResult {
            success: false,
            pdf_bytes: Vec::new(),
            log,
            elapsed_secs,
        })
    }
}

#[tauri::command]
fn export_pdf(source_tex_path: String, dest_pdf_path: String) -> Result<(), String> {
    let source_pdf = PathBuf::from(&source_tex_path).with_extension("pdf");
    fs::copy(&source_pdf, &dest_pdf_path).map_err(|e| format!("Lỗi xuất PDF: {}", e))?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            list_project_files,
            read_text_file,
            save_text_file,
            compile_latex,
            export_pdf
        ])
        .run(tauri::generate_context!())
        .expect("Lỗi khởi chạy ứng dụng");
}
