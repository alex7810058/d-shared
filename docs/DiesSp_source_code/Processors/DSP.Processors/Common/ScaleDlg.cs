using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров масштабирования </summary>
  internal partial class ScaleDlg : Form
  {
    #region Constructors
    public ScaleDlg(float scaleCoef)
    {
      InitializeComponent();
      InitializeEventHandlers();
      ScaleCoef = scaleCoef;
    }

    private void InitializeEventHandlers()
    {
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      Load += (s, e) => { numScaleCoef.Value = (decimal)ScaleCoef; }; // Загрузка окна
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }
    #endregion

    #region Properties
    /// <summary> Коэффициент масштабирования </summary>
    public float ScaleCoef { get; private set; }
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      ScaleCoef = (float) numScaleCoef.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion
  }
}
