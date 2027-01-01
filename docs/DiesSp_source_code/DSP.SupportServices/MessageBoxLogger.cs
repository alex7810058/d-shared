using System.Diagnostics;
using System.Windows.Forms;

namespace DSP.SupportServices
{
  /// <summary> Оповещения с помощью диалогов </summary>
  public class MessageBoxLogger : ILogger
  {
    #region Consts
    private const string SystemCaption = "Система анализа";
    #endregion

    #region Methods
    public void WriteMessage(string message, EventLogEntryType type, string source)
    {
      MessageBox.Show(message, source, MessageBoxButtons.OK, GetIcon(type));
    }

    public void WriteMessage(string message, EventLogEntryType type)
    {
      WriteMessage(message, type, SystemCaption);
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

    /// <summary> Перевод иконок EventLogEntryType в MessageBox </summary>
    private MessageBoxIcon GetIcon(EventLogEntryType type)
    {
      switch (type)
      {
        case EventLogEntryType.Error: return MessageBoxIcon.Error;
        case EventLogEntryType.Warning:
        case EventLogEntryType.FailureAudit: return MessageBoxIcon.Warning;
        default: return MessageBoxIcon.Information;
      }
    }
    #endregion
  }
}
