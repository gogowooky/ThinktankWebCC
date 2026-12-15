// LiteBridge.cs
// 画面（WebView2 内の JS）からの依頼を受けて処理する。依頼と応答の形は src/lite/host/hostTypes.ts と揃える。
// 画面から渡すのは ThinkID だけにし、パスは開いているフォルダからこちらで組み立てる（任意のパスへ書かせない）。

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

namespace ThinktankLite
{
    public class LiteBridge
    {
        private static readonly UTF8Encoding Utf8NoBom = new UTF8Encoding(false);
        private readonly string dataDir;
        private readonly string version;
        private readonly object vaultLock = new object();
        private LiteVaultFiles vault;

        public LiteBridge(string dataDir, string version)
        {
            this.dataDir = dataDir;
            this.version = version;
        }

        public static JavaScriptSerializer NewSerializer()
        {
            JavaScriptSerializer s = new JavaScriptSerializer();
            // 既定の上限（約2MB）では大きな Think や数千件の一覧を送れない
            s.MaxJsonLength = int.MaxValue;
            return s;
        }

        private string SettingsPath { get { return Path.Combine(dataDir, "settings.json"); } }

        /** UI スレッド以外で呼んでよい依頼を処理する。フォルダ選択など UI が要るものは MainForm が受け持つ。 */
        public object Handle(string op, IDictionary<string, object> args)
        {
            switch (op)
            {
                case "hello": return Hello();
                case "saveSettings":
                    Directory.CreateDirectory(dataDir);
                    File.WriteAllText(SettingsPath, Str(args, "text"), Utf8NoBom);
                    return null;
                case "openVault": return OpenVault(Str(args, "root"), Bool(args, "create"));
                case "listThinks": return Vault().List();
                case "readThink": return ReadThink(Id(args));
                case "searchBodies": return Vault().SearchBodies(StrList(args, "terms"));
                case "writeThink": return WriteThink(Id(args), StrOrNull(args, "md"), StrOrNull(args, "support"));
                case "trashThink":
                    Vault().Trash(Id(args));
                    return null;
                case "stashThink": return Vault().Stash(Id(args), Str(args, "reason"));
                case "readIndexShard": return Vault().ReadIndexShard(Str(args, "deviceId"));
                case "writeIndexShard":
                    Vault().WriteIndexShard(Str(args, "deviceId"), Str(args, "text"));
                    return null;
                case "openExternal":
                    OpenExternal(Str(args, "target"));
                    return null;
                default:
                    throw new InvalidOperationException("不明な依頼です: " + op);
            }
        }

        private Dictionary<string, object> Hello()
        {
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["version"] = version;
            r["machineName"] = Environment.MachineName;
            r["settingsText"] = File.Exists(SettingsPath) ? File.ReadAllText(SettingsPath, Utf8NoBom) : null;
            r["isMainAppRunning"] = IsMainAppRunning();
            return r;
        }

        // 本体（Thinktank.exe）が同じフォルダを開いていると上書きし合うので、画面で注意を出すために調べる
        private static bool IsMainAppRunning()
        {
            try { return Process.GetProcessesByName("Thinktank").Length > 0; }
            catch (InvalidOperationException) { return false; }
        }

        private Dictionary<string, object> OpenVault(string root, bool create)
        {
            LiteVaultFiles v;
            if (create)
            {
                string full = Path.GetFullPath(root);
                if (Directory.Exists(full) && Directory.GetFileSystemEntries(full).Length > 0)
                    throw new InvalidOperationException("空のフォルダを指定してください: " + full);
                v = LiteVaultFiles.CreateLocal(full);
            }
            else
            {
                v = LiteVaultFiles.Open(root);
            }
            lock (vaultLock) { vault = v; }

            Dictionary<string, object> r = new Dictionary<string, object>();
            r["root"] = v.Root;
            r["kind"] = v.Kind;
            r["thinksDir"] = v.ThinksDir;
            r["hasIndex"] = v.IndexDir != null;
            return r;
        }

        private Dictionary<string, object> ReadThink(string id)
        {
            LiteVaultFiles v = Vault();
            double mtime;
            string md = v.ReadMd(id, out mtime);
            if (md == null) return null;
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["md"] = md;
            r["support"] = v.ReadSupport(id);
            r["mtimeMs"] = mtime;
            return r;
        }

        private Dictionary<string, object> WriteThink(string id, string md, string support)
        {
            LiteVaultFiles v = Vault();
            if (v.Kind == "backup")
                throw new InvalidOperationException("Markdownバックアップは Firestore から上書きされるため、簡易版では保存しません。");
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["mtimeMs"] = v.Write(id, md, support);
            return r;
        }

        /** http(s) の URL と、実在するファイル・フォルダだけを開く（任意のコマンドを起動させない）。 */
        public static void OpenExternal(string target)
        {
            string t = (target ?? "").Trim();
            Uri uri;
            bool isWeb = Uri.TryCreate(t, UriKind.Absolute, out uri)
                && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeMailto);
            if (isWeb)
            {
                Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
                return;
            }
            if (uri != null && uri.IsFile) t = uri.LocalPath;
            if (Directory.Exists(t))
            {
                Process.Start(new ProcessStartInfo("explorer.exe", "\"" + t + "\"") { UseShellExecute = false });
                return;
            }
            if (File.Exists(t))
            {
                Process.Start(new ProcessStartInfo(t) { UseShellExecute = true });
                return;
            }
            throw new FileNotFoundException("開けません（URL でも実在するパスでもありません）: " + t);
        }

        private LiteVaultFiles Vault()
        {
            lock (vaultLock)
            {
                if (vault == null) throw new InvalidOperationException("フォルダが開かれていません。");
                return vault;
            }
        }

        private static string Id(IDictionary<string, object> args)
        {
            string id = Str(args, "id");
            if (!LiteVaultFiles.IsSafeId(id)) throw new ArgumentException("不正な thinkid です: " + id);
            return id;
        }

        public static string Str(IDictionary<string, object> args, string key)
        {
            object v;
            if (args == null || !args.TryGetValue(key, out v) || v == null) return "";
            return Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture);
        }

        private static string StrOrNull(IDictionary<string, object> args, string key)
        {
            object v;
            if (args == null || !args.TryGetValue(key, out v) || v == null) return null;
            return Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture);
        }

        // JavaScriptSerializer は JSON の配列を ArrayList（object の並び）にする
        private static List<string> StrList(IDictionary<string, object> args, string key)
        {
            List<string> list = new List<string>();
            object v;
            if (args == null || !args.TryGetValue(key, out v)) return list;
            System.Collections.IEnumerable items = v as System.Collections.IEnumerable;
            if (items == null || v is string) return list;
            foreach (object item in items)
            {
                if (item != null) list.Add(Convert.ToString(item, System.Globalization.CultureInfo.InvariantCulture));
            }
            return list;
        }

        private static bool Bool(IDictionary<string, object> args, string key)
        {
            object v;
            return args != null && args.TryGetValue(key, out v) && v is bool && (bool)v;
        }
    }
}
