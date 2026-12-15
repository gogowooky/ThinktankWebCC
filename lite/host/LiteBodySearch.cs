// LiteBodySearch.cs
// 全文検索のうち「本文に語があるか」だけを調べる。本体の shared/searchIndex.ts searchVaultRecords と同じく
// frontmatter は対象にせず、大文字小文字を区別しない。タイトル・タグ・種別の照合は画面側（src/lite/models/liteSearch.ts）で行う。
// 本文を画面へ全部送ると数千件のフォルダでは重いので、ホストで照合して「どの語が本文にあったか」だけを返す。

using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading.Tasks;

namespace ThinktankLite
{
    public class LiteBodySearch
    {
        private class Entry
        {
            public double mtimeMs;
            public long size;
            public string lowerBody;
        }

        private static readonly UTF8Encoding Utf8NoBom = new UTF8Encoding(false);
        // Google Drive 等では読み直しが遅いので本文を覚えておく。大きなフォルダでメモリを使い切らないよう上限を置く
        private const long CacheLimitChars = 64L * 1024 * 1024;
        private const int MaxTerms = 32;

        private readonly string thinksDir;
        private readonly object cacheLock = new object();
        private readonly Dictionary<string, Entry> cache = new Dictionary<string, Entry>(StringComparer.Ordinal);
        private long cachedChars;

        public LiteBodySearch(string thinksDir)
        {
            this.thinksDir = thinksDir;
        }

        /** 本文にどれかの語がある Think について、ThinkID → 本文にあった語の番号（terms の添字）を返す。 */
        public Dictionary<string, int[]> Search(IList<string> terms)
        {
            Dictionary<string, int[]> result = new Dictionary<string, int[]>(StringComparer.Ordinal);
            int count = Math.Min(terms.Count, MaxTerms);
            if (count == 0 || !Directory.Exists(thinksDir)) return result;
            string[] lowered = new string[count];
            for (int k = 0; k < count; k++) lowered[k] = (terms[k] ?? "").ToLowerInvariant();

            string[] files = Directory.GetFiles(thinksDir, "*.md");
            string[] ids = new string[files.Length];
            int[][] found = new int[files.Length][];
            Parallel.For(0, files.Length, new ParallelOptions { MaxDegreeOfParallelism = 8 }, delegate (int i)
            {
                string id = Path.GetFileNameWithoutExtension(files[i]);
                // 一覧（LiteVaultFiles.List）に出さないファイルは検索にも出さない
                if (!LiteVaultFiles.IsSafeId(id)) return;
                ids[i] = id;
                try
                {
                    string body = LowerBody(files[i], id);
                    List<int> hits = null;
                    for (int k = 0; k < count; k++)
                    {
                        if (lowered[k].Length == 0 || body.IndexOf(lowered[k], StringComparison.Ordinal) < 0) continue;
                        if (hits == null) hits = new List<int>();
                        hits.Add(k);
                    }
                    if (hits != null) found[i] = hits.ToArray();
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            });

            HashSet<string> present = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < files.Length; i++)
            {
                if (ids[i] == null) continue;
                present.Add(ids[i]);
                if (found[i] != null) result[ids[i]] = found[i];
            }
            Prune(present);
            return result;
        }

        private string LowerBody(string path, string id)
        {
            FileInfo fi = new FileInfo(path);
            double mtime = LiteVaultFiles.ToEpochMs(fi.LastWriteTimeUtc);
            long size = fi.Length;
            lock (cacheLock)
            {
                Entry e;
                if (cache.TryGetValue(id, out e) && e.mtimeMs == mtime && e.size == size) return e.lowerBody;
            }

            string body = StripFrontmatter(File.ReadAllText(path, Utf8NoBom)).ToLowerInvariant();
            lock (cacheLock)
            {
                Entry old;
                if (cache.TryGetValue(id, out old))
                {
                    cachedChars -= old.lowerBody.Length;
                    cache.Remove(id);
                }
                if (cachedChars + body.Length <= CacheLimitChars)
                {
                    Entry e = new Entry();
                    e.mtimeMs = mtime;
                    e.size = size;
                    e.lowerBody = body;
                    cache[id] = e;
                    cachedChars += body.Length;
                }
            }
            return body;
        }

        // 消えた・移された Think の本文を覚え続けない
        private void Prune(HashSet<string> present)
        {
            lock (cacheLock)
            {
                List<string> gone = new List<string>();
                foreach (KeyValuePair<string, Entry> kv in cache) if (!present.Contains(kv.Key)) gone.Add(kv.Key);
                foreach (string id in gone)
                {
                    cachedChars -= cache[id].lowerBody.Length;
                    cache.Remove(id);
                }
            }
        }

        /** 本体の shared/vaultFormat.ts parseMdRecord と同じ規則で frontmatter を除いた本文を返す。 */
        public static string StripFrontmatter(string raw)
        {
            if (!(raw.StartsWith("---\n", StringComparison.Ordinal) || raw.StartsWith("---\r\n", StringComparison.Ordinal))) return raw;
            int pos = raw.IndexOf('\n') + 1;
            while (pos <= raw.Length)
            {
                int nextNl = raw.IndexOf('\n', pos);
                int lineEnd = nextNl < 0 ? raw.Length : nextNl;
                string line = raw.Substring(pos, lineEnd - pos);
                if (line.EndsWith("\r", StringComparison.Ordinal)) line = line.Substring(0, line.Length - 1);
                if (line == "---") return nextNl < 0 ? "" : raw.Substring(nextNl + 1);
                if (nextNl < 0) break;
                pos = nextNl + 1;
            }
            // 閉じの --- が無いものは本体と同じく全体を本文として扱う
            return raw;
        }
    }
}
