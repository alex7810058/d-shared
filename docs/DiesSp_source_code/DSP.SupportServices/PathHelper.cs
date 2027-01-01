using System;
using System.Diagnostics;
using System.IO;
using Microsoft.Win32;

namespace DSP.SupportServices
{
  public static class PathHelper
  {
    private const string WinadsProfileName = "winads.ini";

    // папка приложения
    private static string _appFolder;
    private static string _diesFolder;

    public static string DiesFolder
    {
      get {
        if (!string.IsNullOrEmpty(_diesFolder)) return _diesFolder;
        string path;
        var regKey = RegistryKey.OpenBaseKey(RegistryHive.ClassesRoot, RegistryView.Default);
        regKey = regKey.OpenSubKey(@"CLSID\{04D72A8A-CCE6-4c70-ACB5-564210219828}\LocalServer32");
        if (null != regKey) {
          path = regKey.GetValue(string.Empty).ToString().Trim('"');
          path = Path.GetDirectoryName(Path.GetFullPath(path));
        }
        else {
          var pf = Environment.Is64BitOperatingSystem
            ? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86)
            : Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
          Debug.Assert(pf != null);
          path = Path.Combine(pf, "Winads");
        }
        return _diesFolder = path;
      }
    }

    public static string DiesProfilePath => Path.Combine(DiesFolder, WinadsProfileName);

    /// <summary>
    /// Путь к папке программы
    /// </summary>
    public static string AppFolder
    {
      get
      {
        if (string.IsNullOrEmpty(_appFolder))
          _appFolder = AppDomain.CurrentDomain.BaseDirectory;
        return _appFolder;
      }
    }

    public static bool IsRelativeTo(this string path, string folder)
    {
      if (string.IsNullOrEmpty(path)) return false;
      path = path.Trim();
      path = Path.GetFullPath(path);
      return path.StartsWith(folder, StringComparison.OrdinalIgnoreCase);
    }

    public static string RelativeTo(this string path, string folder)
    {
      if (string.IsNullOrEmpty(path)) return path;
      path = path.Trim();
      if (path.StartsWith(folder, StringComparison.OrdinalIgnoreCase)) {
        var length = folder.Length;
        if (!folder.EndsWith("\\"))
          length++;
        path = path.Remove(0, length);
      }
      return path;
    }

    public static string AbsoluteTo(this string path, string folder)
    {
      if (string.IsNullOrEmpty(path)) return path;
      path = path.Trim();
      if (!Path.IsPathRooted(path))
        path = Path.Combine(folder, path);
      return path;
    }

  }

}