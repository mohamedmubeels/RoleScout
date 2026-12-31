using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;
using Microsoft.Win32;

[assembly: AssemblyTitle("RoleScout Setup")]
[assembly: AssemblyVersion("3.3.0.0")]
[assembly: AssemblyProduct("RoleScout")]

static class Setup {
    const string key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RoleScout";

    static string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
    static string root {get {return Path.Combine(home,"RoleScout");}}
    static string app {get {return Path.Combine(root,"RoleScout.exe");}}
    static string remove {get {return Path.Combine(root,"Uninstall.exe");}}
    static string self = Application.ExecutablePath;
    static string[] links = {
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"RoleScout.lnk"),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"RoleScout.lnk")
    };
    static string Quote(string path){return "\"" + path + "\"";}
    static void CheckFolder(string path){
        if(Directory.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint)!=0)
            throw new IOException("Unexpected linked directory: "+path);
    }
    static void Clean(string dir){
        CheckFolder(dir);
        if(!Directory.Exists(dir))return;
        foreach(var path in Directory.GetFiles(dir)){
            if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("Linked file detected.");
            File.Delete(path);
        }
        foreach(var child in Directory.GetDirectories(dir))Clean(child);
        Directory.Delete(dir);
    }
    static void Shortcut(string path,bool delete){
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link=shell.CreateShortcut(path);
        if(File.Exists(path)&&!String.Equals((string)link.TargetPath,app,StringComparison.OrdinalIgnoreCase)){
            if(delete)return;
            throw new IOException("An unrelated shortcut exists: "+path);
        }
        if(delete){if(File.Exists(path))File.Delete(path);return;}
        link.TargetPath=app;
        link.WorkingDirectory=root;
        link.IconLocation=app+",0";
        link.Save();
        dynamic check=shell.CreateShortcut(path);
        if(!File.Exists(path)||!String.Equals((string)check.TargetPath,app,StringComparison.OrdinalIgnoreCase))
            throw new IOException("Could not verify shortcut.");
    }
    static void Install(bool test){
        Directory.CreateDirectory(home);
        CheckFolder(root);
        bool upgrade=Directory.Exists(root);
        if(upgrade&&!File.Exists(Path.Combine(root,".rolescout-install")))
            throw new IOException("The install folder already contains unrelated files. Move it first: "+root);
        string stage=Path.Combine(home,"RoleScout-stage-"+Guid.NewGuid().ToString("N"));
        string old=stage+"-previous";
        Directory.CreateDirectory(stage);
        try{
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
            using(var archive=new ZipArchive(stream,ZipArchiveMode.Read)){
                foreach(var entry in archive.Entries){
                    var name=entry.FullName.Replace('\\','/');
                    if(!name.StartsWith("RoleScout/")||name.Contains("..")||name.Contains(":"))throw new IOException("Invalid package entry.");
                    if(name=="RoleScout/")continue;
                    var path=Path.GetFullPath(Path.Combine(stage,name.Substring(10)));
                    if(!path.StartsWith(stage+"\\",StringComparison.OrdinalIgnoreCase))throw new IOException("Invalid package path.");
                    if(name.EndsWith("/")){Directory.CreateDirectory(path);continue;}
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    entry.ExtractToFile(path);
                }
            }
            File.WriteAllText(Path.Combine(stage,".rolescout-install"),"3.3.0");
            File.Copy(Path.Combine(stage,"RoleScout.exe"),Path.Combine(stage,"Uninstall.exe"));
            if(upgrade)Directory.Move(root,old);
            try{
                Directory.Move(stage,root);
                foreach(var path in links)Shortcut(path,false);
                if(!test)using(var k=Registry.CurrentUser.CreateSubKey(key)){
                    k.SetValue("DisplayName","RoleScout");
                    k.SetValue("DisplayVersion","3.3.0");
                    k.SetValue("Publisher","RoleScout contributors");
                    k.SetValue("DisplayIcon",app);
                    k.SetValue("InstallLocation",root);
                    k.SetValue("NoModify",1);k.SetValue("NoRepair",1);
                    k.SetValue("UninstallString",Quote(remove)+" --uninstall");
                }
            }catch{
                if(Directory.Exists(root)&&!Directory.Exists(stage))Directory.Move(root,stage);
                if(upgrade)Directory.Move(old,root);
                else foreach(var path in links)Shortcut(path,true);
                throw;
            }
            if(upgrade)RoleScout.RemoveFiles(old);
        }finally{if(Directory.Exists(stage))Clean(stage);}
    }
    [STAThread]
    static int Main(string[] args){
        bool test=args.Length==1&&args[0]=="--self-test";
        try{
            bool first;
            using(var mutex=new Mutex(true,@"Local\RoleScoutSetup",out first)){
                if(!first)throw new Exception("Setup is already running.");
                if(test){
                    home=Path.Combine(Path.GetTempPath(),"RoleScout QA "+Guid.NewGuid().ToString("N"));
                    links=new[]{Path.Combine(home,"Desktop.lnk"),Path.Combine(home,"Start.lnk")};
                    Install(true);
                    File.WriteAllText(Path.Combine(home,"profile.fixture"),"keep");
                    Install(true);
                    using(var p=Process.Start(app,"--self-test")){
                        if(!p.WaitForExit(45000)||p.ExitCode!=0)throw new Exception("Startup failed");
                    }
                    foreach(var link in links)Shortcut(link,true);
                    RoleScout.RemoveFiles(root);
                    if(File.ReadAllText(Path.Combine(home,"profile.fixture"))!="keep")throw new Exception("Profile check failed");
                    File.Delete(Path.Combine(home,"profile.fixture"));
                    Directory.Delete(home);
                    return 0;
                }
                Mutex running;
                if(Mutex.TryOpenExisting(@"Local\RoleScoutHost",out running)){
                    running.Dispose();
                    throw new Exception("Exit RoleScout from the system tray before installing.");
                }
                Application.EnableVisualStyles();
                using(var window=new Form{Text="RoleScout Setup",Width=430,Height=142,StartPosition=FormStartPosition.CenterScreen,FormBorderStyle=FormBorderStyle.FixedDialog,ControlBox=false,Icon=System.Drawing.Icon.ExtractAssociatedIcon(self)}){
                    window.Controls.Add(new Label{Text="Installing RoleScout for your Windows account…",Left=22,Top=20,Width=380});
                    window.Controls.Add(new ProgressBar{Left=22,Top=54,Width=370,Style=ProgressBarStyle.Marquee});
                    window.Show();window.Refresh();
                    Install(false);
                }
                Process.Start(app);
                return 0;
            }
        }catch(Exception ex){
            if(test)Console.Error.WriteLine(ex.ToString());
            else MessageBox.Show(ex.Message,"RoleScout Setup",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
