// Windows desktop host. Build with Build_Windows.cmd (no NuGet packages).
using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.Net;
using System.Text;
using Microsoft.Win32;

static class RoleScout {
    static string root = AppDomain.CurrentDomain.BaseDirectory;
    static string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RoleScout");
    static string address = "http://127.0.0.1:8790/";
    static Process service;
    static NotifyIcon tray;
    static volatile bool quitting;
    static string error = "";
    const string StartupKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static ToolStripMenuItem StartupOption() {
        var item = new ToolStripMenuItem("Start at sign-in");
        var command = "\"" + Application.ExecutablePath + "\" --tray";
        var value = Registry.GetValue(@"HKEY_CURRENT_USER\" + StartupKey,"RoleScout",null);
        item.Checked = String.Equals(value as string,command,StringComparison.OrdinalIgnoreCase);
        item.Click += (s,e)=>{
            try {
                using (var key = Registry.CurrentUser.CreateSubKey(StartupKey)) {
                    if (item.Checked) key.DeleteValue("RoleScout",false);
                    else key.SetValue("RoleScout",command);
                }
                item.Checked = !item.Checked;
            } catch (Exception ex) { MessageBox.Show(ex.Message,"Start at sign-in"); }
        };
        return item;
    }

    static string Browser() {
        foreach (string exe in new [] { @"Google\Chrome\Application\chrome.exe", @"Microsoft\Edge\Application\msedge.exe" })
            foreach (string parent in new [] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) }) {
                string path = Path.Combine(parent, exe);
                if (File.Exists(path)) return path;
            }
        return null;
    }
    static void Open() {
        string browser = Browser();
        if (browser == null) Process.Start(address);
        else Process.Start(browser, "--app=" + address + " --window-size=1280,860");
    }
    static string Get(string route) {
        var req = (HttpWebRequest)WebRequest.Create(address + route);
        req.Proxy = null;
        req.Timeout = 1200;
        req.AllowAutoRedirect = false;
        using (var res = req.GetResponse())
        using (var reader = new StreamReader(res.GetResponseStream())) return reader.ReadToEnd();
    }
    static void Start(bool test) {
        Directory.CreateDirectory(data);
        var exe = Path.Combine(root, "runtime", "node.exe");
        if (!File.Exists(exe)) {
            exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            if (!File.Exists(exe)) throw new Exception("Run RoleScout Setup again to restore the bundled runtime.");
        }
        string token = Guid.NewGuid().ToString("N");
        var si = new ProcessStartInfo(exe, "server.mjs");
        si.UseShellExecute = false;
        si.CreateNoWindow = true;
        si.WorkingDirectory = root;
        si.RedirectStandardInput = si.RedirectStandardOutput = si.RedirectStandardError = true;
        si.EnvironmentVariables["ROLESCOUT_STORE"] = Path.Combine(data,"data.json");
        si.EnvironmentVariables["ROLESCOUT_DESKTOP"] = token;
        si.EnvironmentVariables["ROLESCOUT_TEST"] = "0";
        si.EnvironmentVariables["PORT"] = test ? "18790" : "8790";
        service = Process.Start(si);
        service.ErrorDataReceived += (s,e) => { if (e.Data != null && error.Length < 1400) error += e.Data + Environment.NewLine; };
        service.BeginErrorReadLine();
        service.BeginOutputReadLine();
        for (int n=0; n<80 && !service.HasExited; n++) {
            Thread.Sleep(150);
            try {
                if (Get("api/health") == token) return;
            } catch (WebException) {}
        }
        throw new Exception("RoleScout could not start. Check for another server using " + address + " and check your data folder.\n" + error);
    }
    static void Stop() {
        quitting = true;
        if (service == null) return;
        try {
            if (!service.HasExited) {
                service.StandardInput.Close();
                if (!service.WaitForExit(8000)) service.Kill();
            }
        } catch (InvalidOperationException) {}
        service.Dispose();
    }
    public static void RemoveFiles(string dir) {
        if (!File.Exists(Path.Combine(dir,".rolescout-install")) ||
            (File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0) throw new IOException("Unknown installation folder.");
        using(var stream=System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream("files"))
        using(var reader=new StreamReader(stream)){
            string file;
            while((file=reader.ReadLine())!=null){
                var target=Path.Combine(dir,file);
                var parent=Path.GetDirectoryName(target);
                if(Directory.Exists(parent)&&(File.GetAttributes(parent)&FileAttributes.ReparsePoint)!=0)
                    throw new IOException("Unexpected link: "+parent);
                File.Delete(target);
            }
        }
        foreach(string name in new[]{"public","runtime","chrome-extension","docs"}){
            string sub=Path.Combine(dir,name);
            if(Directory.Exists(sub)&&Directory.GetFileSystemEntries(sub).Length==0)Directory.Delete(sub);
        }
        File.Delete(Path.Combine(dir,"Uninstall.exe"));
        File.Delete(Path.Combine(dir,".rolescout-install"));
        if(Directory.GetFileSystemEntries(dir).Length==0)Directory.Delete(dir);
    }
    static int Uninstall(bool worker){
        try{
            var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","RoleScout");
            var target=Path.Combine(dir,"RoleScout.exe");
            if(!worker){
                if(MessageBox.Show("Remove RoleScout and its shortcuts? Your profile and jobs will be kept.","RoleScout",MessageBoxButtons.YesNo)!=DialogResult.Yes)return 0;
                string copy=Path.Combine(Path.GetTempPath(),"RoleScout-remove-"+Guid.NewGuid().ToString("N")+".exe");
                File.Copy(Application.ExecutablePath,copy);
                Process.Start(copy,"--finish-remove");
                return 0;
            }
            System.Threading.Thread.Sleep(800);
            bool first;
            using(var guard=new Mutex(true,@"Local\RoleScoutSetup",out first)){
                Mutex running;
                if(!first || Mutex.TryOpenExisting(@"Local\RoleScoutHost",out running))
                    throw new Exception("Exit RoleScout and setup before uninstalling.");
                const string key=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\RoleScout";
                if((string)Registry.GetValue(@"HKEY_CURRENT_USER\"+key,"InstallLocation",null)!=dir)throw new Exception("Installation not registered.");
                RemoveFiles(dir);
                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                foreach(var folder in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}){
                    var path=Path.Combine(Environment.GetFolderPath(folder),"RoleScout.lnk");
                    if(File.Exists(path)&&String.Equals((string)shell.CreateShortcut(path).TargetPath,target,StringComparison.OrdinalIgnoreCase))File.Delete(path);
                }
                using(var k=Registry.CurrentUser.OpenSubKey(StartupKey,true)){
                    if(k!=null&&(string)k.GetValue("RoleScout")=="\""+target+"\" --tray")k.DeleteValue("RoleScout");
                }
                Registry.CurrentUser.DeleteSubKey(key,false);
            }
            return 0;
        }catch(Exception ex){MessageBox.Show(ex.Message,"Remove RoleScout");return 1;}
    }

    [STAThread]
    static int Main(string[] args) {
        if(args.Length==1&&(args[0]=="--uninstall"||args[0]=="--finish-remove"))return Uninstall(args[0]=="--finish-remove");
        bool test = args.Length == 1 && args[0] == "--self-test";
        if (test) {
            data = Path.Combine(Path.GetTempPath(),"RoleScout-test-" + Guid.NewGuid().ToString("N"));
            address = "http://127.0.0.1:18790/";
        }
        bool first;
        using (var mutex = new Mutex(true, "Local\\RoleScoutHost" + (test?"Test":""), out first)) {
            if (!first) {
                if (!test) { try { if (Get("api/health").Length == 32) { Open(); return 0; } } catch (Exception) {} MessageBox.Show("RoleScout is starting. Try the tray icon shortly."); }
                return 2;
            }
            try {
                Start(test);
                if (test) {
                    if (!Get("").Contains("RoleScout") || !Get("api/state").Contains("sourceHealth") ||
                        !Get("api/jobs.csv").Contains("Employer,Role") || !Get("desktop.js").Contains("workbench"))
                        throw new Exception("Dashboard self-test failed.");
                    return 0;
                }
                Application.EnableVisualStyles();
                var menu = new ContextMenuStrip();
                menu.Items.Add("Open RoleScout", null, (s,e)=>Open());
                menu.Items.Add("Open local data folder", null, (s,e)=>Process.Start(data));
                menu.Items.Add("Chrome helper folder", null, (s,e)=>Process.Start(Path.Combine(root,"chrome-extension")));
                menu.Items.Add(StartupOption());
                menu.Items.Add("Exit RoleScout", null, (s,e)=>Application.Exit());
                tray = new NotifyIcon { Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text="RoleScout | Job search", ContextMenuStrip=menu, Visible=true };
                tray.DoubleClick += (s,e)=>Open();
                var timer = new System.Windows.Forms.Timer { Interval=2500 };
                timer.Tick += (s,e)=> {
                    if (!quitting && service.HasExited) {
                        timer.Stop();
                        MessageBox.Show("Local service stopped. Reopen RoleScout.\n" + error);
                        Application.Exit();
                    }
                };
                timer.Start();
                var reminders = new System.Windows.Forms.Timer { Interval=60000 };
                reminders.Tick += (s,e)=> {
                    if(quitting)return;
                    try{
                        string message=Get("api/reminder");
                        if(message.Length>0)tray.ShowBalloonTip(12000,"RoleScout reminder",message,ToolTipIcon.Info);
                    }catch(WebException){}
                };
                reminders.Start();
                if (args.Length == 0 || args[0] != "--tray") Open();
                Application.Run();
                return 0;
            } catch (Exception ex) {
                if (test) Console.Error.WriteLine(ex.Message);
                else MessageBox.Show(ex.Message,"RoleScout",MessageBoxButtons.OK,MessageBoxIcon.Error);
                return 1;
            } finally {
                if (tray != null) { tray.Visible=false; tray.Dispose(); }
                Stop();
                if (test && Directory.Exists(data) && Directory.GetFileSystemEntries(data).Length==0) Directory.Delete(data);
            }
        }
    }
}
