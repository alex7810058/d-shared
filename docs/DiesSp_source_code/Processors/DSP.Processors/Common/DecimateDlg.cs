using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров децимации </summary>
  public partial class DecimateDlg : Form
  {
    #region Constructors
    public DecimateDlg(int decCoef)
    {
      InitializeComponent();
      InitializeEventHandlers();
      DecCoef = decCoef;
    }

    private void InitializeEventHandlers()
    {
      btOK.Click += (s, e) => CloseWithSave();      // Закрытие диалога с сохранением параметров
      btCancel.Click += (s, e) => Close();          // Закрытие диалога без сохранения
      Load += (s, e) => numDecCoef.Value = DecCoef; // Загрузка окна
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }
    #endregion

    #region Properties
    /// <summary> Коэффициент децимации </summary>
    public int DecCoef { get; private set; }
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      DecCoef = (int)numDecCoef.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion
  }
}
