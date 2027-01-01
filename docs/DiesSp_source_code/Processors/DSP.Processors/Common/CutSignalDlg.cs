using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  public partial class CutSignalDlg : Form
  {
    #region Consts
    public const DataSourceUpdateMode OnChanged = DataSourceUpdateMode.OnPropertyChanged;
    #endregion

    #region Fields
    private int _times;   // время вырезания
    private bool _isFirst; // с начала резать или с конца
    #endregion

    public CutSignalDlg(int times, bool isFirst)
    {
      InitializeComponent();
      InitializeEventHandlers();
      numTimes.Value = _times = Times = times;
      _isFirst = IsFirst = isFirst;
      if (isFirst) rbFirst.Checked = true;
      else rbEnd.Checked = true;
    }

    private void InitializeEventHandlers()
    {
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }


    #region Parameters
    /// <summary> время сигнала для вырезания </summary>
    public int Times { get; private set; }

    /// <summary> с начала или с конца </summary>
    public bool IsFirst { get; private set; }
    #endregion

    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      Times = _times;
      IsFirst = _isFirst = rbFirst.Checked;
      DialogResult = DialogResult.OK;
      Close();
    }

    private void numTimes_ValueChanged(object sender, EventArgs e)
    {
      _times = Convert.ToInt32(numTimes.Value);
    }
  }
}
