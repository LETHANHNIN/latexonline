import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import Editor from "@monaco-editor/react";
import "./App.css";

interface FileNode {
  name: string;
  path: string;
  is_dir: boolean;
  children: FileNode[];
}

interface CompileResult {
  success: boolean;
  pdf_bytes: number[];
  log: string;
  elapsed_secs: number;
}

const DEFAULT_TEMPLATE = `\\documentclass[12pt,a4paper]{article}
\\usepackage[utf8]{vietnam}
\\usepackage[margin=2cm]{geometry}
\\usepackage{amsmath,amssymb,graphicx}

\\begin{document}
\\begin{center}
  {\\large \\textbf{SỞ GIÁO DỤC VÀ ĐÀO TẠO}}\\\\
  {\\Large \\textbf{ĐỀ KIỂM TRA GIỮA KỲ - MÔN TOÁN}}\\\\
  \\textit{Thời gian làm bài: 90 phút}
\\end{center}

\\textbf{PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.}

\\textbf{Câu 1.} Cho hàm số $y = x^3 - 3x^2 + 2$. Hàm số nghịch biến trên khoảng nào?
\\begin{enumerate}
  \\item $(0;2)$
  \\item $(-\\infty;0)$
  \\item $(2;+\\infty)$
  \\item $(-1;1)$
\\end{enumerate}

\\begin{center}
  \\textbf{--- HẾT ---}
\\end{center}
\\end{document}`;

export default function App() {
  const [projectDir, setProjectDir] = useState<string>("");
  const [files, setFiles] = useState<FileNode[]>([]);
  const [activeFile, setActiveFile] = useState<string>("");
  const [code, setCode] = useState<string>(DEFAULT_TEMPLATE);
  const [pdfUrl, setPdfUrl] = useState<string>("");
  const [status, setStatus] = useState<string>("Sẵn sàng");
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [errorLog, setErrorLog] = useState<string>("");

  const handleOpenFolder = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") {
      setProjectDir(selected);
      const tree = await invoke<FileNode[]>("list_project_files", {
        dirPath: selected,
      });
      setFiles(tree);
    }
  };

  const handleSelectFile = async (node: FileNode) => {
    if (node.is_dir) return;
    if (
      node.name.endsWith(".tex") ||
      node.name.endsWith(".sty") ||
      node.name.endsWith(".txt")
    ) {
      const content = await invoke<string>("read_text_file", {
        filePath: node.path,
      });
      setActiveFile(node.path);
      setCode(content);
      setErrorLog("");
    }
  };

  const handleSave = async () => {
    if (!activeFile) {
      const target = await save({
        filters: [{ name: "LaTeX", extensions: ["tex"] }],
        defaultPath: "main.tex",
      });
      if (!target) return null;
      await invoke("save_text_file", { filePath: target, content: code });
      setActiveFile(target);
      setStatus("Đã lưu file mới");
      return target;
    }
    await invoke("save_text_file", { filePath: activeFile, content: code });
    setStatus("Đã lưu");
    return activeFile;
  };

  const handleCompile = async () => {
    setIsCompiling(true);
    setStatus("Đang biên dịch...");
    setErrorLog("");
    try {
      const targetFile = await handleSave();
      if (!targetFile) {
        setIsCompiling(false);
        return;
      }
      const res = await invoke<CompileResult>("compile_latex", {
        texPath: targetFile,
      });
      setElapsed(res.elapsed_secs);
      if (res.success) {
        const blob = new Blob([new Uint8Array(res.pdf_bytes)], {
          type: "application/pdf",
        });
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        setPdfUrl(URL.createObjectURL(blob));
        setStatus("Biên dịch thành công");
      } else {
        setStatus("Lỗi biên dịch");
        setErrorLog(res.log);
      }
    } catch (err) {
      setStatus("Lỗi hệ thống");
      setErrorLog(String(err));
    } finally {
      setIsCompiling(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeFile) return;
    const dest = await save({
      filters: [{ name: "PDF", extensions: ["pdf"] }],
      defaultPath: "de-thi.pdf",
    });
    if (dest) {
      await invoke("export_pdf", {
        sourceTexPath: activeFile,
        destPdfPath: dest,
      });
      setStatus("Đã xuất PDF");
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleCompile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const renderTree = (nodes: FileNode[], level = 0) =>
    nodes.map((node) => (
      <div key={node.path}>
        <div
          className={`file-item ${activeFile === node.path ? "active" : ""}`}
          style={{ paddingLeft: `${12 + level * 14}px` }}
          onClick={() => handleSelectFile(node)}
        >
          <span>{node.is_dir ? "📁" : "📄"}</span> {node.name}
        </div>
        {node.is_dir &&
          node.children.length > 0 &&
          renderTree(node.children, level + 1)}
      </div>
    ));

  return (
    <div className="app-container">
      <header className="toolbar">
        <div className="toolbar-left">
          <button className="btn" onClick={handleOpenFolder}>
            📂 Mở thư mục
          </button>
          <button className="btn" onClick={handleSave}>
            💾 Lưu
          </button>
          <button
            className="btn btn-compile"
            onClick={handleCompile}
            disabled={isCompiling}
          >
            {isCompiling ? "⏳ Đang chạy..." : "▶ Biên dịch (Ctrl+S)"}
          </button>
        </div>

        <div className="toolbar-center">
          <span className="project-name">
            {activeFile ? activeFile.split(/[\\/]/).pop() : "Chưa mở file"}
          </span>
        </div>

        <div className="toolbar-right">
          {elapsed !== null && (
            <span className="compile-time">✓ {elapsed.toFixed(2)} giây</span>
          )}
          <span className="status-text">{status}</span>
          <button
            className="btn btn-export"
            onClick={handleExportPdf}
            disabled={!pdfUrl}
          >
            ⬇ Xuất PDF
          </button>
        </div>
      </header>

      <main className="workspace">
        <aside className="sidebar">
          <div className="sidebar-header">
            {projectDir ? projectDir.split(/[\\/]/).pop() : "Dự án"}
          </div>
          <div className="file-tree">
            {files.length > 0 ? (
              renderTree(files)
            ) : (
              <div className="empty-hint">
                Bấm "Mở thư mục" để duyệt các file câu hỏi, hình ảnh và file
                main `.tex`.
              </div>
            )}
          </div>
        </aside>

        <section className="editor-pane">
          <Editor
            height="100%"
            defaultLanguage="latex"
            value={code}
            onChange={(val) => setCode(val || "")}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              wordWrap: "on",
              automaticLayout: true,
            }}
          />
        </section>

        <section className="preview-pane">
          {errorLog ? (
            <pre className="error-log">{errorLog}</pre>
          ) : pdfUrl ? (
            <iframe src={pdfUrl} title="PDF Preview" className="pdf-frame" />
          ) : (
            <div className="empty-preview">
              Bấm <b>Biên dịch (Ctrl+S)</b> để xem bản PDF tại đây.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
