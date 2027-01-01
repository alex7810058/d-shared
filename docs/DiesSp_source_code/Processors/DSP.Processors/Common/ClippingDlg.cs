using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  public partial class ClippingDlg : Form
  {
    #region Consts
    private const decimal Epsilon = (decimal)double.Epsilon;
    #endregion

    #region Constructors
    public ClippingDlg(ClippingType clippingType, FilterType filterType, int bandOrder,
      double lowFreq, double highFreq, SetpointType setpointType, double setpoint, double norm)
    {
      InitializeComponent();
      InitializeEventHandlers();
      numSetpoint.Minimum = Epsilon;
      numNorm.Minimum = Epsilon;
      ClippingType = clippingType;
      FilterType = filterType;
      BandOrder = bandOrder;
      LowFreq = lowFreq;
      HighFreq = highFreq;
      SetpointType = setpointType;
      Setpoint = setpoint;
      Norm = norm;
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
    public ClippingType ClippingType { get; private set; }
    public FilterType FilterType { get; private set; }
    public int BandOrder { get; private set; }
    public double LowFreq { get; private set; }
    public double HighFreq { get; private set; }
    public SetpointType SetpointType { get; private set; }
    public double Setpoint { get; set; }
    public double Norm { get; set; } 
    #endregion

    #region Methods
    /// <summary> Закрытие окна с сохранением параметров </summary>
    private void CloseWithSave()
    {
      ClippingType = (ClippingType)cbClippingType.SelectedIndex;
      FilterType = (FilterType)cbFilterType.SelectedIndex;
      BandOrder = (int)numOrder.Value;
      LowFreq = (double)numLowFreq.Value;
      HighFreq = (double)numHighFreq.Value;
      SetpointType = (SetpointType)cbSetpointType.SelectedIndex;
      Setpoint = (double)numSetpoint.Value;
      Norm = (double)numNorm.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void ClippingDlg_Load(object sender, EventArgs e)
    {
      foreach (ClippingType type in Enum.GetValues(typeof(ClippingType)))
        cbClippingType.Items.Add(type.Caption());
      cbClippingType.SelectedIndex = (int)ClippingType;
      foreach (FilterType type in Enum.GetValues(typeof(FilterType)))
        cbFilterType.Items.Add(type.Caption());
      cbFilterType.SelectedIndex = (int)FilterType;
      numOrder.Value = BandOrder;
      numLowFreq.Value = (decimal)LowFreq;
      numHighFreq.Value = (decimal)HighFreq;
      foreach (SetpointType setpointType in Enum.GetValues(typeof(SetpointType)))
        cbSetpointType.Items.Add(setpointType.Caption());
      cbSetpointType.SelectedIndex = (int)SetpointType;
      numSetpoint.Value = (decimal)Setpoint;
      numNorm.Value = (decimal)Norm;      
    }
    #endregion
  }
}
