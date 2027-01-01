using System.Diagnostics;

namespace DSP.SupportServices
{
  /// <summary> Интерфейс журнала событий </summary>
  public interface ILogger
  {
    void WriteMessage(string message, EventLogEntryType type, string source);
    void WriteMessage(string message, EventLogEntryType type);

    void WriteError(string message, string source=null);
    void WriteWarning(string message, string source=null);
    void WriteInfo(string message, string source=null);
  }
}
