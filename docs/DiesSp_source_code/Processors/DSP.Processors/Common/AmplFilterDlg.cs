using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки фильтрации по амплитуде </summary>
  internal partial class AmplFilterDlg : Form
  {
    #region Constructors
    public AmplFilterDlg(float amplLevel)
    {
      InitializeComponent();
      // Закрытие диалога без сохранения
      btCancel.Click += (s, e) => Close();
      
      // Закрытие диалога с сохранением параметров
      btOK.Click += (s, e) => CloseWithSave();
      
      // Загрузка окна
      Load += (s, e) => numAmplLevel.Value = (decimal)AmplLevel;
      
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
      AmplLevel = amplLevel;
    }
    #endregion

    #region Properties
    /// <summary> Уровень фильтрации по амплитуде </summary>
    public float AmplLevel { get; private set; }
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      AmplLevel = (float)numAmplLevel.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion
  }
}
