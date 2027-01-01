using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров дополнения нулями </summary>
  internal partial class ZeroFillDlg : Form
  {
    #region Constructors
    public ZeroFillDlg(int fullSize)
    {
      InitializeComponent();
      InitializeEventHandlers();
      FullSize = fullSize;
    }

    private void InitializeEventHandlers()
    {
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      Load += (s, e) => { numFullSize.Value = FullSize; };  // Загрузка окна
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }
    #endregion

    #region Properties
    /// <summary> Результирующая длина </summary>
    public int FullSize { get; private set; }
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      FullSize = (int)numFullSize.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion
  }
}
