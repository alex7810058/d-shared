using DSP.DspService;

namespace DSP.VisualService
{
  /// <summary>
  /// Визуальная модель серии
  /// </summary>
  public class SeriesVm
  {
    #region Constructors
    public SeriesVm(int colorIdx, string caption, string toolTipText, double[] xValues, double[] yValues, bool isChecked = true)
    {
      ColorIdx = colorIdx;
      Caption = caption;
      ToolTipText = toolTipText;
      XValues = xValues;
      YValues = yValues;
      Checked = isChecked;
    }

    public SeriesVm(int colorIdx, AcsSeries series, bool isChecked = true)
    {
      ColorIdx = colorIdx;
      Caption = series.Caption();
      ToolTipText = series.DspToolTip();
      XValues = series.XValues;
      YValues = series.YValues;
      Checked = isChecked;
    }
    #endregion

    #region Properties
    public int ColorIdx { get; set; }
    public string Caption { get; set; }
    public string ToolTipText { get; set; }
    public double[] XValues { get; set; }
    public double[] YValues { get; set; }
    public bool Checked { get; set; }
    #endregion
  }
}
