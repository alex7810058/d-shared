using System.Diagnostics;

namespace DSP.SupportServices
{
  /// <summary> Журнал-заглушка </summary>
  public class MockLogger : ILogger
  {
    public void WriteMessage(string message, EventLogEntryType type, string source) { }
    public void WriteMessage(string message, EventLogEntryType type) { }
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
  }
}
