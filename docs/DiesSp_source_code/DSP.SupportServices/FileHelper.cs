using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;

namespace DSP.SupportServices
{
  public class FileHelper
  {
    private const string profileName = "DiesSp.ini";
    public const string DefArchiveConn = "Server=127.0.0.1; User Id=sadko; Password=sadko; Database=sadko;";
    private static TextFileLogger Logger = new TextFileLogger("DspApp.Log");
    /// <summary> Поиск каталога </summary>
    public static string[] FindDir(string path, string findDir, bool recursive = false)
    {
      string[] r;
      try
      {
        r = Directory.GetDirectories(path, findDir, recursive
          ? SearchOption.AllDirectories
          : SearchOption.TopDirectoryOnly);
      }
      catch (Exception ex)
      {
        Logger.Write(ex, "DiesSp.SupportServices.FileHelper FindDir('" + path + "', '" + findDir + "')");
        r = null;
      }
      return r;
    }

    public static void FindInDir(DirectoryInfo dir, string pattern, bool recursive, ref List<string> result)
    {
      result.AddRange(dir.GetFiles(pattern).Select(file => file.FullName));
      if (recursive)
      {
        foreach (var subdir in dir.GetDirectories())
        {
          FindInDir(subdir, pattern, true, ref result);
        }
      }
    }

    /// <summary> Поиск файла </summary>
    public static ErrorCode FindFiles(string dir, string pattern, ref List<string> result)
    {
      try
      {
        var extension = Path.GetExtension(dir);
        if (!string.IsNullOrEmpty(extension)) return ErrorCode.DirectoryNotFound; // это не папка
        FindInDir(new DirectoryInfo(dir), pattern, true, ref result);
        if (result.Count == 0) return ErrorCode.NoData;
      }
      catch (DirectoryNotFoundException ex)
      {
        Logger.Write(ex, "FindFiles(" + dir + ", " + pattern + ")");
        return ErrorCode.DirectoryNotFound;
      }
      return ErrorCode.NoError;
    }

    /// <summary> Копирование файла </summary>
    public static void CopyFile(string sourcefn, string destinfn)
    {
      var fn = new FileInfo(sourcefn);
      fn.CopyTo(destinfn, true);
    }

    /// <summary> Копирование каталога </summary>
    public static void CopyDir(string from, string to)
    {
      Directory.CreateDirectory(to);
      foreach (var f in Directory.GetFiles(from))
        File.Copy(f, to + "\\" + Path.GetFileName(f));
      foreach (var d in Directory.GetDirectories(from))
        CopyDir(d, to + "\\" + Path.GetFileName(d));
    }

    /// <summary> Очистить директорию </summary>
    public static ErrorCode DeleteDir(string dir, bool recursive = false)
    {
      try
      {
        Directory.Delete(dir, recursive);
      }
      catch (Exception ex)
      {
        Logger.Write(ex, "DiesSp.SupportServices.FileHelper DeleteDir('" + dir + "')");
        return ErrorCode.AccessingFileSys;
      }
      return ErrorCode.NoError;
    }

    public static ErrorCode ClearDir(string dir)
    {
      var err = DeleteDir(dir, true);
      CreateDir(dir);
      return err;
    }

    public static bool DeleteFile(string fileName)
    {
      try
      {
        if (File.Exists(fileName))
          File.Delete(fileName);
      }
      catch (Exception)
      {
        return false;
      }
      return true;
    }

    /// <summary> Прочитать файл построчно </summary>
    public static List<string> ReadLines(string fileName)
    {
      var lines = new List<string>();
      using (var sr = new StreamReader(fileName, Encoding.Default))
      {
        string line;
        while ((line = sr.ReadLine()) != null)
          lines.Add(line.Trim());
      }
      return lines.Count == 0 ? null : lines;
    }

    /// <summary> Создать каталог если он отсутствует </summary>
    public static bool CreateDir(string dir)
    {
      if (Directory.Exists(dir)) return false;
      Directory.CreateDirectory(dir);
      return true;
    }

    /// <summary> Записать бинарный файл </summary>
    public static bool WriteBinary(byte[] file, string resultPathFile)
    {
      try
      {
        using (var binary = new BinaryWriter(File.Open(resultPathFile, FileMode.Create)))
        {
          binary.Write(file);
        }
      }
      catch (Exception ex)
      {
        Logger.Write(ex, "DiesSp.SupportServices.FileHelper WriteBinary('..., " + resultPathFile + "')");
        return false;
      }
      return true;
    }

    /// <summary> Создать текстовой файл </summary>
    public static void CreateTxtFile(string resultPathFile, IEnumerable<string> lines)
    {
      try
      {
        File.WriteAllLines(resultPathFile, lines.ToArray(), Encoding.Default);
      }
      catch (Exception ex)
      {
        Logger.Write(ex, "DiesSp.SupportServices.FileHelper CreateTxtFile(" + resultPathFile + ", " + lines + ")");
      }
    }

    /// <summary> Создать текстовой файл </summary>
    public static void CreateTxtFile(string resultPathFile, string line)
    {
      try
      {
        File.WriteAllText(resultPathFile, line, Encoding.Default);
      }
      catch (Exception ex)
      {
        Logger.Write(ex, "DiesSp.SupportServices.FileHelper CreateTxtFile(" + resultPathFile + ", " + line + ")");
      }
    }

    /// <summary> транслитерирование </summary>
    public static string Translit(string str)
    {
      const string symbol = "~`!@\"№$;%^:?&*()-=\\/|<>,.";
      const string rus = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЬЫЪЭЮЯабвгдеёжзийклмнопрстуфхцчшщьыъэюя ";
      var lat = new[]
      {
          "A", "B", "V", "G", "D", "E", "E", "Zh", "Z", "I", "I", "K", "L", "M", "N", "O", "P", "R",
          "S", "T", "U", "F", "H", "C", "Ch", "Sh", "Sh", "", "i", "", "E", "Yu", "Ya",
          "a", "b", "v", "g", "d", "e", "e", "zh", "z", "i", "i", "k", "l", "m", "n", "o", "p", "r",
          "s", "t", "u", "f", "h", "c", "ch", "sh", "sh", "", "i", "", "e", "yu", "ya", "_"
      };
      var res = "";
      foreach (var ch in str)
      {
        var pos = rus.IndexOf(ch);
        if (pos >= 0) res += lat[pos];
        else
        {
          if (ch < 0) res += '_';
          else
          {
            pos = symbol.IndexOf(ch);
            if (pos >= 0) res += "#";
            else res += ch;
          }
        }
      }
      return res;
    }

    public static string ReadIniParam(string dirFileIni, string paramName)
    {
      string newFalconProfileName =
        Path.Combine(dirFileIni, profileName); //файл конфигурации Falcon в корневом каталоге
      try
      {
        var profFiles = new List<string>();
        var err = FindFiles(dirFileIni, profileName, ref profFiles);
        if (err != ErrorCode.NoError || profFiles.Count == 0)
          CreateTxtFile(newFalconProfileName, "ArchiveConn" + "\t" + DefArchiveConn); //если нет файла, создадим его
        var lines = ReadLines(newFalconProfileName);
        foreach (var line in lines)
        {
          var split = line.Split('\t');
          if (split[0].Trim() == paramName)
            return split[1];
        }
        Logger.WriteError("Файл: " + profileName,
          "DiesSp.SupportServices.FileHelper ReadIniParam(" + newFalconProfileName + ", " + paramName + ")");
        return "";
      }
      catch (Exception ex)
      {
        Logger.Write(ex,
          "DiesSp.SupportServices.FileHelper ReadIniParam(" + newFalconProfileName + ", " + paramName + ")");
        return "";
      }

    }
  }
}
