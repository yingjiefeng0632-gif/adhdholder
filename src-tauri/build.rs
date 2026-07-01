// 前端资产构建 — 修改此文件会强制重新嵌入 dist 文件
//
// 不声明 rerun-if-changed，让 cargo 每次都重新运行 build.rs
// 确保 tauri-codegen 始终使用最新的 dist 内容

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../dist/index.html");
    tauri_build::build()
}
