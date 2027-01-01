using System;
using System.Windows.Forms;
using DSP.Processors.Common;

namespace DSP.Processors.Scalar
{
  /// <summary> Диалог настройки параметров расчета скаляров </summary>
  internal partial class CalcScalarDlg : Form
  {
    #region Constructors
    public CalcScalarDlg(ScalarMode scalarMode, FilterType filterType, int order, double lowFreq, double highFreq)
    {
      InitializeComponent();
      InitializeEventHandlers();
      ScalarMode = scalarMode;
      FilterType = filterType;
      Order = order;
      LowFreq = lowFreq;
      HighFreq = highFreq;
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
    /// <summary> Тип скаляра </summary>
    public ScalarMode ScalarMode { get; private set; }
    
    /// <summary> Тип фильтра </summary>
    public FilterType FilterType { get; private set; }
    
    /// <summary> Порядок фильтра </summary>
    public int Order { get; private set; }
    
    /// <summary> Нижняя частота </summary>
    public double LowFreq { get; private set; }
    
    /// <summary> Верхняя частота </summary>
    public double HighFreq { get; private set; } 
    #endregion

    #region Methods
    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      ScalarMode = (ScalarMode)cbScalarMode.SelectedIndex;
      FilterType = (FilterType)cbFilterType.SelectedIndex;
      Order = (int)numOrder.Value;
      LowFreq = (double)numLowFreq.Value;
      HighFreq = (double)numHighFreq.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void CalcScalarDlg_Load(object sender, EventArgs e)
    {
      foreach (ScalarMode mode in Enum.GetValues(typeof(ScalarMode)))
        cbScalarMode.Items.Add(mode.Caption());
      foreach (FilterType type in Enum.GetValues(typeof(FilterType)))
        cbFilterType.Items.Add(type.Caption());
      cbScalarMode.SelectedIndex = (int)ScalarMode;
      cbFilterType.SelectedIndex = (int)FilterType;
      numOrder.Value = Order;
      numLowFreq.Value = (decimal)LowFreq;
      numHighFreq.Value = (decimal)HighFreq;      
    }
    #endregion
  }
}
