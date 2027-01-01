using System;
using System.Diagnostics;
using System.IO;
using System.Text;

namespace DSP.SupportServices
{
  /// <summary> Журнал в текстовом файле </summary>
  public class TextFileLogger : ILogger
  {
    #region Consts

    #endregion

    #region Fields
    private readonly string _fileName;
    #endregion

    #region Constructors

    public TextFileLogger(string fileName)
    {
      _fileName = fileName;
    }
    #endregion
    #region Methods
    public void WriteMessage(string message, EventLogEntryType type, string source)
    {
      Debug.Assert(!string.IsNullOrEmpty(message));
      const string delimiter = ": ";
      var sb = new StringBuilder();
      sb.Append(DateTime.Now);
      sb.Append(delimiter);
      sb.Append(type);
      sb.Append(delimiter);
      if (!string.IsNullOrEmpty(source)) {
        sb.Append(source);
        sb.Append(delimiter);
      }
      sb.Append(message);
      using (var sw = new StreamWriter(_fileName, true, Encoding.GetEncoding(1251)))
      {
        sw.WriteLine(sb.ToString());
        //sw.Flush();
      }
    }

    public void Write(Exception ex, string source)
    {
      WriteMessage(ex.Message, EventLogEntryType.Error, source);
    }

    public void WriteMessage(string message, EventLogEntryType type)
    {
      WriteMessage(message, type, null);
    }

    public void WriteError(string message, string source)
    {
      WriteMessage(message, EventLogEntryType.Error, source);
    }

    public void WriteWarning(string message, string source = null)
    {
      WriteMessage(message, EventLogEntryType.Warning, source);
    }

    public void WriteInfo(string message, string source = null)
    {
      WriteMessage(message, EventLogEntryType.Information, source);
    }

    #endregion
  }
}
