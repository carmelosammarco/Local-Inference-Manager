#![cfg_attr(not(debug_assertions),windows_subsystem = "windows")]
use std::{io::{Write,BufReader,BufRead},process::{Child,Command,Stdio,ChildStdout},sync::Mutex};
use tauri::{Manager,menu::{Menu,MenuItem},tray::TrayIconBuilder};
struct Service(Child,BufReader<ChildStdout>);
#[tauri::command]
fn request(service:tauri::State<'_,Mutex<Service>>,body:serde_json::Value)->Result<serde_json::Value,String>{
 let mut svc=service.lock().map_err(|_|"Service unavailable")?;
 let input=svc.0.stdin.as_mut().ok_or("Worker closed")?;
 writeln!(input,"{}",body).map_err(|_|"Restart LIM Worker")?;
 let mut line=String::new();
 svc.1.read_line(&mut line).map_err(|_|"Worker stopped")?;
 serde_json::from_str(&line).map_err(|_|"Worker unavailable. Check runtime files and restart.".into())
}
fn main(){
 tauri::Builder::default().setup(|app|{
 #[cfg(target_os="linux")]
 let dir=std::env::current_exe()?.parent().unwrap().parent().unwrap().join("lib/lim-worker/runtime");
 #[cfg(not(target_os="linux"))]
 let dir=app.path().resource_dir()?.join("runtime");
 let mut cmd=Command::new(dir.join(if cfg!(windows){"node.exe"}else{"node"}));
 #[cfg(windows)] {use std::os::windows::process::CommandExt;cmd.creation_flags(0x08000000);}
 let mut child=cmd.arg(dir.join("app.mjs")).arg(std::env::current_exe()?).current_dir(&dir)
 .env_remove("NODE_OPTIONS").env_remove("NODE_PATH")
 .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn()?;
 let output=BufReader::new(child.stdout.take().unwrap());
 app.manage(Mutex::new(Service(child,output)));
 let show=MenuItem::with_id(app,"show","Open LIM Worker",true,None::<&str>)?;
 let quit=MenuItem::with_id(app,"quit","Quit and stop sharing",true,None::<&str>)?;
 let menu=Menu::with_items(app,&[&show,&quit])?;
 TrayIconBuilder::new().icon(app.default_window_icon().unwrap().clone()).menu(&menu).on_menu_event(|app,event|{
 if let Some(win)=app.get_webview_window("main"){let _=win.show();let _=win.set_focus();}
 if event.id.as_ref()=="quit"{let _=app.get_webview_window("main").unwrap().eval("quitWorker()");}
 }).build(app)?;
 Ok(())
 }).invoke_handler(tauri::generate_handler![request,finish]).on_window_event(|w,e|{
 if let tauri::WindowEvent::CloseRequested{api,..}=e{api.prevent_close(); let _=w.hide();}
 }).run(tauri::generate_context!()).expect("Unable to start LIM Worker");
}
#[tauri::command]
fn finish(app:tauri::AppHandle){app.exit(0);}
