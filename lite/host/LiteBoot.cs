// LiteBoot.cs
// ThinktankLite.ps1 が最初に呼ぶ入口。コンパイルした host の DLL はファイルからではなくバイト列で読み込むので、
// その DLL が参照する WebView2 の DLL を .NET が自分では見つけられない。見つけ方をここで教えてから LiteHost を始める。

using System;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;

namespace ThinktankLite
{
    public static class LiteBoot
    {
        public static void Run(string webDir, string dataDir, string loaderDir, string version, string libDir)
        {
            AppDomain.CurrentDomain.AssemblyResolve += delegate (object sender, ResolveEventArgs e)
            {
                string name = new AssemblyName(e.Name).Name;
                foreach (Assembly loaded in AppDomain.CurrentDomain.GetAssemblies())
                {
                    if (string.Equals(loaded.GetName().Name, name, StringComparison.OrdinalIgnoreCase)) return loaded;
                }
                string path = Path.Combine(libDir, name + ".dll");
                return File.Exists(path) ? Assembly.LoadFrom(path) : null;
            };
            StartHost(webDir, dataDir, loaderDir, version);
        }

        // WebView2 の型を使うメソッドは、上の登録の後に初めてコンパイルされるよう別にしておく
        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void StartHost(string webDir, string dataDir, string loaderDir, string version)
        {
            LiteHost.Run(webDir, dataDir, loaderDir, version);
        }
    }
}
