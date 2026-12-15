// LiteHost.cs
// Thinktank Lite のウィンドウ。WebView2 で画面（web/ の HTML/JS）を表示し、画面との間をメッセージでつなぐ。
// ThinktankLite.ps1 が Add-Type でコンパイルし、LiteHost.Run を呼ぶ。HTTP の口は開かない。

using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ThinktankLite
{
    public static class LiteHost
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        public static void Run(string webDir, string dataDir, string loaderDir, string version)
        {
            // powershell.exe は DPI 非対応のままなので、そのままだと高 DPI の画面で文字がぼやける
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); }   // PER_MONITOR_AWARE_V2（Windows 10 1703 以降）
            catch (EntryPointNotFoundException) { SetProcessDPIAware(); }

            Application.EnableVisualStyles();
            // Add-Type で読み込んだ DLL の隣には WebView2Loader.dll が無い（powershell.exe のフォルダを探す）ので場所を教える
            CoreWebView2Environment.SetLoaderDllFolderPath(loaderDir);
            Application.Run(new MainForm(webDir, dataDir, version));
        }
    }

    public class MainForm : Form
    {
        // 予約済みのトップレベルドメイン .example を使い、実在のサイトと取り違えないようにする
        private const string HostName = "thinktank-lite.example";
        private const int CloseWaitMs = 5000;

        private readonly string webDir;
        private readonly string dataDir;
        private readonly LiteBridge bridge;
        private readonly WebView2 web;
        private bool pageReady;
        private bool allowClose;

        public MainForm(string webDir, string dataDir, string version)
        {
            this.webDir = webDir;
            this.dataDir = dataDir;
            bridge = new LiteBridge(dataDir, version);

            Text = "Thinktank Lite";
            StartPosition = FormStartPosition.Manual;
            Bounds = LoadBounds();
            MinimumSize = new Size(640, 400);

            web = new WebView2();
            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = ColorTranslator.FromHtml("#1e2030");
            // 既定では実行ファイル（powershell.exe）の隣に作ろうとして書き込めない
            web.CreationProperties = new CoreWebView2CreationProperties();
            web.CreationProperties.UserDataFolder = Path.Combine(dataDir, "WebView2");
            Controls.Add(web);

            Load += delegate { InitWebView(); };
            FormClosing += OnFormClosing;
        }

        private async void InitWebView()
        {
            try
            {
                await web.EnsureCoreWebView2Async(null);
            }
            catch (Exception ex)
            {
                MessageBox.Show(this,
                    "WebView2 ランタイムを起動できませんでした。\r\nMicrosoft Edge WebView2 Runtime が入っているか確認してください。\r\n\r\n" + ex.Message,
                    "Thinktank Lite", MessageBoxButtons.OK, MessageBoxIcon.Error);
                allowClose = true;
                Close();
                return;
            }

            CoreWebView2 core = web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(HostName, webDir, CoreWebView2HostResourceAccessKind.Deny);
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = true;
            // F5 の再読み込みで編集中の内容を失わないよう、ブラウザのショートカットは切る（Ctrl+S 等は画面側で扱う）
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.WebMessageReceived += OnWebMessage;
            core.NewWindowRequested += delegate (object s, CoreWebView2NewWindowRequestedEventArgs e)
            {
                e.Handled = true;
                TryOpenExternal(e.Uri);
            };
            core.NavigationStarting += delegate (object s, CoreWebView2NavigationStartingEventArgs e)
            {
                // 画面の中でリンクを踏んでも別サイトへ移らない（編集中の画面を失わない）
                if (e.Uri.StartsWith("https://" + HostName + "/", StringComparison.OrdinalIgnoreCase)) return;
                e.Cancel = true;
                TryOpenExternal(e.Uri);
            };
            core.Navigate("https://" + HostName + "/index.html");
        }

        private void TryOpenExternal(string uri)
        {
            try { LiteBridge.OpenExternal(uri); }
            catch (Exception) { }
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            Dictionary<string, object> msg;
            try
            {
                msg = LiteBridge.NewSerializer().Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
            }
            catch (ArgumentException) { return; }
            if (msg == null) return;

            string op = LiteBridge.Str(msg, "op");
            object idObj;
            msg.TryGetValue("id", out idObj);
            object argsObj;
            msg.TryGetValue("args", out argsObj);
            IDictionary<string, object> args = argsObj as IDictionary<string, object>;

            // UI を使う依頼と、画面の状態を知らせるだけのものはここで済ませる
            switch (op)
            {
                case "ready":
                    pageReady = true;
                    Reply(idObj, true, null, null);
                    return;
                case "setTitle":
                    Text = LiteBridge.Str(args, "title");
                    Reply(idObj, true, null, null);
                    return;
                case "pickFolder":
                    Reply(idObj, true, PickFolder(LiteBridge.Str(args, "initial")), null);
                    return;
                case "droppedFiles":
                    Reply(idObj, true, DroppedPaths(e), null);
                    return;
                case "closeWindow":
                    Reply(idObj, true, null, null);
                    allowClose = true;
                    BeginInvoke(new MethodInvoker(Close));
                    return;
            }

            // ファイルの読み書きは G: などで待たされるので UI スレッドを止めない
            TaskScheduler ui = TaskScheduler.FromCurrentSynchronizationContext();
            Task.Factory.StartNew(delegate { return bridge.Handle(op, args); })
                .ContinueWith(delegate (Task<object> t)
                {
                    if (t.IsFaulted)
                    {
                        Exception ex = t.Exception.GetBaseException();
                        Reply(idObj, false, null, ex.Message);
                    }
                    else
                    {
                        Reply(idObj, true, t.Result, null);
                    }
                }, ui);
        }

        // Explorer から落としたファイルのフルパス。ブラウザの File からは取れないので WebView2 の追加オブジェクトで受け取る
        private static List<string> DroppedPaths(CoreWebView2WebMessageReceivedEventArgs e)
        {
            List<string> paths = new List<string>();
            IReadOnlyList<object> objects = e.AdditionalObjects;
            if (objects == null) return paths;
            for (int i = 0; i < objects.Count; i++)
            {
                CoreWebView2File f = objects[i] as CoreWebView2File;
                if (f != null && !string.IsNullOrEmpty(f.Path)) paths.Add(f.Path);
            }
            return paths;
        }

        private string PickFolder(string initial)
        {
            using (FolderBrowserDialog dlg = new FolderBrowserDialog())
            {
                dlg.Description = "ThinkファイルFolder（thinks フォルダの親）を選んでください";
                dlg.ShowNewFolderButton = true;
                if (!string.IsNullOrEmpty(initial) && Directory.Exists(initial)) dlg.SelectedPath = initial;
                return dlg.ShowDialog(this) == DialogResult.OK ? dlg.SelectedPath : null;
            }
        }

        private void Reply(object id, bool ok, object result, string error)
        {
            if (id == null || web.CoreWebView2 == null) return;
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["id"] = id;
            r["ok"] = ok;
            r["result"] = result;
            if (error != null) r["error"] = error;
            web.CoreWebView2.PostWebMessageAsJson(LiteBridge.NewSerializer().Serialize(r));
        }

        private void PostEvent(string name)
        {
            if (web.CoreWebView2 == null) return;
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["event"] = name;
            web.CoreWebView2.PostWebMessageAsJson(LiteBridge.NewSerializer().Serialize(r));
        }

        /** 閉じる前に画面へ保存を頼み、保存が済んだ知らせ（closeWindow）を待つ。画面が応えなくても一定時間で閉じる。 */
        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            if (!allowClose && pageReady)
            {
                e.Cancel = true;
                PostEvent("beforeClose");
                Timer timer = new Timer();
                timer.Interval = CloseWaitMs;
                timer.Tick += delegate
                {
                    timer.Stop();
                    timer.Dispose();
                    allowClose = true;
                    Close();
                };
                timer.Start();
                return;
            }
            SaveBounds();
        }

        private string BoundsPath { get { return Path.Combine(dataDir, "window.txt"); } }

        private Rectangle LoadBounds()
        {
            Rectangle fallback = new Rectangle(80, 60, 1280, 820);
            try
            {
                if (!File.Exists(BoundsPath)) return fallback;
                string[] p = File.ReadAllText(BoundsPath).Trim().Split(',');
                Rectangle r = new Rectangle(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
                if (p.Length > 4 && p[4] == "max") WindowState = FormWindowState.Maximized;
                // 外したモニターの位置に出て見えなくならないよう、どこかの画面に掛かっているときだけ使う
                foreach (Screen s in Screen.AllScreens) if (s.WorkingArea.IntersectsWith(r)) return r;
            }
            catch (FormatException) { }
            catch (IndexOutOfRangeException) { }
            catch (IOException) { }
            return fallback;
        }

        private void SaveBounds()
        {
            try
            {
                Rectangle r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                Directory.CreateDirectory(dataDir);
                File.WriteAllText(BoundsPath, r.X + "," + r.Y + "," + r.Width + "," + r.Height
                    + (WindowState == FormWindowState.Maximized ? ",max" : ""));
            }
            catch (IOException) { }
        }
    }
}
