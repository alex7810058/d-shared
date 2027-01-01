using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

namespace DSP.DataService.Profile
{
  /// <summary> Поддержка профиля приложения (INI-файлов) </summary>
  public class IniFileStorage
  {
    #region импорт функций Win32 API
    [DllImport("kernel32.dll")]
    public static extern int GetPrivateProfileInt(string section, string entry, int nDefault, string path);

    [DllImport("kernel32.dll")]
    public static extern int GetPrivateProfileString(string section, string entry, string sDefault,
      StringBuilder buf, int nSize, string path);

    [DllImport("kernel32.dll", SetLastError=true)]
    public static extern bool WritePrivateProfileString(string section, string entry, string sValue, string path);
    #endregion

    private string _moduleName;   // название модуля
    private string _path;         // имя файла ini

    public IniFileStorage() { }
    public IniFileStorage(string moduleName)
    {
      ModuleName = moduleName;
    }

    public string ModuleName
    {
      get
      {
        if (_moduleName != null) return _moduleName;
        var parentAssembly = Assembly.GetEntryAssembly() ?? Assembly.GetCallingAssembly();
        _moduleName = System.IO.Path.GetFileNameWithoutExtension(parentAssembly.Location);
        return _moduleName;
      }
      set { _moduleName = value; }
    }

    public string Path
    {
      get
      {
	if (_path == null)
	  Path = ModuleName + ".ini";
	return _path;
      }
      set
      {
	if (value.IndexOf('\\') < 0)
	{
	  var parentAssembly = Assembly.GetEntryAssembly() ?? Assembly.GetCallingAssembly();
	  Debug.Assert(null != parentAssembly);
	  var fi = new FileInfo(parentAssembly.Location);
	  _path = System.IO.Path.Combine(fi.DirectoryName, value);
	}
	else
	  _path = value;
      }
    }

    public int GetInt(string section, string entry, int nDefault)
    {
      if (section == null)
	throw new ArgumentNullException("section");
      if (entry == null)
	throw new ArgumentNullException("entry");
      return GetPrivateProfileInt(section, entry, nDefault, Path);
    }

    public bool WriteInt(string section, string entry, int nValue)
    {
      if (section == null)
	throw new ArgumentNullException("section");
      if (entry == null)
	throw new ArgumentNullException("entry");
      return WritePrivateProfileString(section, entry, Convert.ToString(nValue), Path);
    }

    public string GetString(string section, string entry, string sDefault)
    {
      if (section == null)
	throw new ArgumentNullException("section");
      if (entry == null)
	throw new ArgumentNullException("entry");
      if (sDefault == null)
	sDefault = string.Empty;
      var buf = new StringBuilder(4095);
      GetPrivateProfileString(section, entry, sDefault, buf, buf.Capacity, Path);
      return buf.ToString();
    }

    public bool WriteString(string section, string entry, string sValue)
    {
      if (section == null)
	throw new ArgumentNullException("section");
      if (entry == null)
	throw new ArgumentNullException("entry");
      return WritePrivateProfileString(section, entry, sValue, Path);
    }
  }
}
