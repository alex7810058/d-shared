using System;
using System.Windows.Forms;

namespace DSP.Processors.Scalar
{
  /// <summary> Диалог настройки параметров расчета скаляров </summary>
  internal partial class SpinFreqDlg : Form
  {
    #region Constructors
    public SpinFreqDlg(double lBound, double rBound)
    {
      InitializeComponent();
      InitializeEventHandlers();
      LBound = lBound;
      RBound = rBound;
    }

    private void InitializeEventHandlers()
    {
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }
    #endregion

    #region Properties
    /// <summary> Нижняя частота </summary>
    public double LBound { get; private set; }
    
    /// <summary> Верхняя частота </summary>
    public double RBound { get; private set; } 
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      LBound = (double)numLBound.Value;
      RBound = (double)numRBound.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void CalcScalarDlg_Load(object sender, EventArgs e)
    {
      numLBound.Value = (decimal)LBound;
      numRBound.Value = (decimal)RBound;      
    }
    #endregion
  }
}
