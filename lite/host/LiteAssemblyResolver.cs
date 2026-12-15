// LiteAssemblyResolver.cs
// ps1 は LiteHost の DLL をバイト列から読み込む（下の理由）。そうして読んだ DLL からは、
// 先に読み込んだ WebView2 の DLL を自動では見つけられないので、ここで渡す。
// このクラスは WebView2 の型を使わない（使うと、渡す前に WebView2 を探しに行って失敗する）。
using System;
using System.IO;
using System.Reflection;

namespace ThinktankLite
{
    public static class LiteAssemblyResolver
    {
        private static string libDir;

        public static void Install(string dir)
        {
            if (libDir != null) return;
            libDir = dir;
            AppDomain.CurrentDomain.AssemblyResolve += Resolve;
        }

        private static Assembly Resolve(object sender, ResolveEventArgs args)
        {
            string name = new AssemblyName(args.Name).Name;
            // ほかのライブラリの解決には口を出さない
            if (!name.StartsWith("Microsoft.Web.WebView2", StringComparison.OrdinalIgnoreCase)) return null;
            foreach (Assembly loaded in AppDomain.CurrentDomain.GetAssemblies())
            {
                if (string.Equals(loaded.GetName().Name, name, StringComparison.OrdinalIgnoreCase)) return loaded;
            }
            string path = Path.Combine(libDir, name + ".dll");
            return File.Exists(path) ? Assembly.LoadFrom(path) : null;
        }
    }
}
