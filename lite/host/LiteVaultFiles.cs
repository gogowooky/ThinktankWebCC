// LiteVaultFiles.cs
// ThinkファイルFolder の .md / .support.json の読み書き。本体（electron/vault/*.cjs）と同じ置き方・退避名にする。
// PowerShell 5.1 の Add-Type（C# 5）でコンパイルするので、$"" や ?. などの新しい構文は使わない。

using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace ThinktankLite
{
    public class ThinkFileHead
    {
        public string id;
        public string head;
        public double mtimeMs;
        public long size;
        public bool hasSupport;
    }

    public class LiteVaultFiles
    {
        // 本体の shared/vaultFormat.ts SAFE_ID_RE と同じ。パスの組み立てに使う値はこれで縛る
        private static readonly Regex SafeIdRe = new Regex("^[A-Za-z0-9_-]{1,200}$");
        private static readonly UTF8Encoding Utf8NoBom = new UTF8Encoding(false);
        // frontmatter が閉じないまま長く続く .md で一覧の読み込みが重くならないよう、読む量に上限を置く
        private const int HeadLimitChars = 32 * 1024;

        public string Root { get; private set; }
        /** local: ローカル運用の ThinkファイルFolder / backup: Firestore 運用の Markdownバックアップ / plain: それ以外の .md のフォルダ */
        public string Kind { get; private set; }
        public string ThinksDir { get; private set; }
        public string TrashDir { get; private set; }
        public string IndexDir { get; private set; }

        private readonly object searchLock = new object();
        private LiteBodySearch bodySearch;

        private LiteVaultFiles() { }

        /** 本文の全文検索。読んだ本文はこのフォルダを開いている間だけ覚えておく（LiteBodySearch）。 */
        public Dictionary<string, int[]> SearchBodies(IList<string> terms)
        {
            LiteBodySearch s;
            lock (searchLock)
            {
                if (bodySearch == null) bodySearch = new LiteBodySearch(ThinksDir);
                s = bodySearch;
            }
            return s.Search(terms);
        }

        public static bool IsSafeId(string id)
        {
            return id != null && SafeIdRe.IsMatch(id);
        }

        /** 本体の appMode.cjs / vaultEngine.cjs getVaultDir と同じ規則で、フォルダの種類と置き場を決める。 */
        public static LiteVaultFiles Open(string root)
        {
            if (string.IsNullOrEmpty(root)) throw new ArgumentException("フォルダが指定されていません。");
            string full = Path.GetFullPath(root);
            if (!Directory.Exists(full)) throw new DirectoryNotFoundException("フォルダがありません: " + full);
            // thinks フォルダそのものを選んだときは、ローカル運用の ThinkファイルFolder（その親）として開く
            string parentOfThinks = Path.GetDirectoryName(full);
            if (string.Equals(Path.GetFileName(full), "thinks", StringComparison.OrdinalIgnoreCase) && parentOfThinks != null
                && (Directory.Exists(Path.Combine(parentOfThinks, "system")) || Directory.Exists(Path.Combine(parentOfThinks, "trash"))))
            {
                full = parentOfThinks;
            }

            LiteVaultFiles v = new LiteVaultFiles();
            v.Root = full;
            if (Directory.Exists(Path.Combine(full, "thinks")))
            {
                v.Kind = "local";
                v.ThinksDir = Path.Combine(full, "thinks");
                v.TrashDir = Path.Combine(full, "trash");
                v.IndexDir = Path.Combine(full, "system", "index");
            }
            else if (string.Equals(Path.GetFileName(full), "vault_ver2", StringComparison.OrdinalIgnoreCase))
            {
                string parent = Path.GetDirectoryName(full);
                v.Kind = "backup";
                v.ThinksDir = full;
                v.TrashDir = Path.Combine(parent, "trash");
                v.IndexDir = Path.Combine(parent, ".thinktank", "index");
            }
            else if (Directory.Exists(Path.Combine(full, "vault_ver2")))
            {
                v.Kind = "backup";
                v.ThinksDir = Path.Combine(full, "vault_ver2");
                v.TrashDir = Path.Combine(full, "trash");
                v.IndexDir = Path.Combine(full, ".thinktank", "index");
            }
            else if (Directory.Exists(Path.Combine(full, ".thinktank")))
            {
                v.Kind = "backup";
                v.ThinksDir = full;
                v.TrashDir = Path.Combine(full, "trash");
                v.IndexDir = Path.Combine(full, ".thinktank", "index");
            }
            else
            {
                v.Kind = "plain";
                v.ThinksDir = full;
                v.TrashDir = Path.Combine(full, "trash");
                v.IndexDir = null;
            }
            return v;
        }

        /** 空のフォルダを、本体のローカル運用と同じ構成（appMode.cjs LOCAL_SUBDIRS）にする。 */
        public static LiteVaultFiles CreateLocal(string root)
        {
            string full = Path.GetFullPath(root);
            Directory.CreateDirectory(Path.Combine(full, "thinks"));
            Directory.CreateDirectory(Path.Combine(full, "snapshots"));
            Directory.CreateDirectory(Path.Combine(full, "trash"));
            Directory.CreateDirectory(Path.Combine(full, "system", "index"));
            return Open(full);
        }

        public List<ThinkFileHead> List()
        {
            string[] files = Directory.GetFiles(ThinksDir, "*.md");
            HashSet<string> supports = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string s in Directory.GetFiles(ThinksDir, "*.support.json"))
            {
                string name = Path.GetFileName(s);
                supports.Add(name.Substring(0, name.Length - ".support.json".Length));
            }

            ThinkFileHead[] heads = new ThinkFileHead[files.Length];
            // Google Drive 等の仮想ドライブでは1件ずつの待ち時間が長いので、並べて読む
            Parallel.For(0, files.Length, new ParallelOptions { MaxDegreeOfParallelism = 8 }, delegate (int i)
            {
                string path = files[i];
                string id = Path.GetFileNameWithoutExtension(path);
                // 同期ソフトの衝突コピー（"<id> (1).md"）や名前が ThinkID でないものは、本体も保存できないので出さない
                if (!IsSafeId(id)) return;
                try
                {
                    FileInfo fi = new FileInfo(path);
                    ThinkFileHead h = new ThinkFileHead();
                    h.id = id;
                    h.head = ReadHead(path);
                    h.mtimeMs = ToEpochMs(fi.LastWriteTimeUtc);
                    h.size = fi.Length;
                    h.hasSupport = supports.Contains(id);
                    heads[i] = h;
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            });

            List<ThinkFileHead> result = new List<ThinkFileHead>(files.Length);
            foreach (ThinkFileHead h in heads) if (h != null) result.Add(h);
            return result;
        }

        /**
         * frontmatter と本文の1行目までを返す。一覧に要るのはタイトル・種別・日時だけなので、
         * 数千件のフォルダでも画面へ送る量を小さく保つ。
         */
        private static string ReadHead(string path)
        {
            using (StreamReader r = new StreamReader(path, Utf8NoBom, true))
            {
                StringBuilder sb = new StringBuilder();
                string first = r.ReadLine();
                if (first == null) return "";
                sb.Append(first).Append('\n');
                if (first.TrimEnd('\r') != "---") return sb.ToString();

                bool closed = false;
                string line;
                while ((line = r.ReadLine()) != null)
                {
                    sb.Append(line).Append('\n');
                    if (closed) break;
                    if (line.TrimEnd('\r') == "---") closed = true;
                    if (sb.Length > HeadLimitChars) break;
                }
                return sb.ToString();
            }
        }

        public string ReadMd(string id, out double mtimeMs)
        {
            string path = MdPath(id);
            mtimeMs = 0;
            if (!File.Exists(path)) return null;
            mtimeMs = ToEpochMs(File.GetLastWriteTimeUtc(path));
            return File.ReadAllText(path, Utf8NoBom);
        }

        public string ReadSupport(string id)
        {
            string path = SupportPath(id);
            return File.Exists(path) ? File.ReadAllText(path, Utf8NoBom) : null;
        }

        /**
         * md / support が null のときはそのファイルに触れない（折り畳み状態だけの保存で .md の更新時刻を変えない、
         * 本体の思考支援メタデータを消さない）。
         */
        public double Write(string id, string md, string support)
        {
            EnsureWritable();
            Directory.CreateDirectory(ThinksDir);
            if (md != null) AtomicWrite(MdPath(id), md);
            if (support != null) AtomicWrite(SupportPath(id), support);
            return ToEpochMs(File.GetLastWriteTimeUtc(MdPath(id)));
        }

        /** 本体の deleteRecord（ローカル運用）と同じく、消さずに trash/<id>.deleted-<日時>.md へ移す。 */
        public void Trash(string id)
        {
            EnsureWritable();
            Directory.CreateDirectory(TrashDir);
            string md = MdPath(id);
            string sup = SupportPath(id);
            if (File.Exists(md)) File.Move(md, TrashPath(id, "deleted", ".md"));
            if (File.Exists(sup)) File.Move(sup, TrashPath(id, "deleted", ".support.json"));
        }

        /** 上書きされる側の版を trash/<id>.<理由>-<日時>.md に写して残す（本体の stashCurrentVersion と同じ）。 */
        public bool Stash(string id, string reason)
        {
            EnsureWritable();
            string md = MdPath(id);
            if (!File.Exists(md)) return false;
            Directory.CreateDirectory(TrashDir);
            File.Copy(md, TrashPath(id, reason, ".md"));
            string sup = SupportPath(id);
            if (File.Exists(sup)) File.Copy(sup, TrashPath(id, reason, ".support.json"));
            return true;
        }

        public string ReadIndexShard(string deviceId)
        {
            string path = ShardPath(deviceId);
            return path != null && File.Exists(path) ? File.ReadAllText(path, Utf8NoBom) : null;
        }

        /** 本体が「別の端末の更新」として一覧へ取り込めるよう、簡易版の索引シャードを書く。 */
        public void WriteIndexShard(string deviceId, string text)
        {
            EnsureWritable();
            string path = ShardPath(deviceId);
            if (path == null) return;
            Directory.CreateDirectory(IndexDir);
            AtomicWrite(path, text);
        }

        private void EnsureWritable()
        {
            if (Kind == "backup") throw new InvalidOperationException("Markdownバックアップは閲覧専用です。");
        }

        private string ShardPath(string deviceId)
        {
            if (IndexDir == null || !IsSafeId(deviceId)) return null;
            return Path.Combine(IndexDir, "shard-" + deviceId + ".json");
        }

        private string MdPath(string id)
        {
            if (!IsSafeId(id)) throw new ArgumentException("不正な thinkid です: " + id);
            return Path.Combine(ThinksDir, id + ".md");
        }

        private string SupportPath(string id)
        {
            if (!IsSafeId(id)) throw new ArgumentException("不正な thinkid です: " + id);
            return Path.Combine(ThinksDir, id + ".support.json");
        }

        private string TrashPath(string id, string reason, string ext)
        {
            // 本体の helpers.cjs fileTimestamp（ISO 形式の : と . を - にしたもの）に合わせる
            string stamp = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH-mm-ss-fff'Z'");
            string safeReason = IsSafeId(reason) ? reason : "lite";
            string baseName = Path.Combine(TrashDir, id + "." + safeReason + "-" + stamp);
            string candidate = baseName + ext;
            for (int n = 1; File.Exists(candidate); n++) candidate = baseName + "-" + n + ext;
            return candidate;
        }

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool MoveFileEx(string existingFileName, string newFileName, int flags);
        private const int MOVEFILE_REPLACE_EXISTING = 0x1;
        private const int MOVEFILE_WRITE_THROUGH = 0x8;

        /**
         * 一時ファイルに書いてから置き換える（書きかけの .md を残さない）。
         * .NET Framework の File.Move は上書きできないので、Node の renameSync と同じ MoveFileEx を使う。
         */
        private static void AtomicWrite(string target, string content)
        {
            string dir = Path.GetDirectoryName(target);
            string tmp = Path.Combine(dir, "." + Path.GetFileName(target) + "." + System.Diagnostics.Process.GetCurrentProcess().Id
                + "." + Guid.NewGuid().ToString("N").Substring(0, 8) + ".tmp");
            File.WriteAllText(tmp, content, Utf8NoBom);
            if (!MoveFileEx(tmp, target, MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH))
            {
                int err = Marshal.GetLastWin32Error();
                // 置き換えに失敗した場合（同期ソフトがファイルを掴んでいる等）でも元の版は残っている
                try { File.Delete(tmp); } catch (IOException) { }
                throw new IOException("保存できませんでした（Windows エラー " + err + "）: " + target);
            }
        }

        public static double ToEpochMs(DateTime utc)
        {
            return Math.Floor((utc - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds);
        }
    }
}
