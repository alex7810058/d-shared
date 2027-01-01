using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  public class AutocorrelationVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.Autocorrelation;
    private const string VsName = "Автокорреляция";
    #endregion

    #region Constructors
    public AutocorrelationVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new AutocorrelationForm(mainForm,_iconImage);
      VisForm.OnFireProcess += VisualizerForm_OnFireProcess;
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return _iconImage; } }
    public override UnitType UnitType { get { return UnitType.Time; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByType(AcsType.Signal);
      if (Valid) _series = v.Result;
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      for (var i = 0; i < _series.Length; i++)
      {
        var acsSeries = _series[i];
        var center = new Center(_logger);
        center.Start(acsSeries);
        MtxVec.CreateIt(out var a, out TVec b); // создаем 2 вектора
        try
        {
          var length = acsSeries.YValues.Length;
          a.Length = length;
          a.CopyFromArray(acsSeries.YValues, 0, 0, length);
          if (((AutocorrelationForm)VisForm).BiasedChecked)
            b.AutoCorrBiased(a, length);
          else
            b.AutoCorrUnBiased(a, length); // рассчитываем нормальную автокорреляцию
          var first = b.Values[0];
          if (((AutocorrelationForm)VisForm).NormalChecked)
            b.Scale(1 / first);
          var ys = new double[length];
          b.CopyToArray(ref ys, 0, 0, length); // координаты "у" для построения графика
          VisForm.AddSeries(i, acsSeries.Caption(), acsSeries.DspToolTip(), acsSeries.XValues, ys);
        }
        finally
        {
          MtxVec.FreeIt(ref a, ref b);
        }
      }
    }
    #endregion
  }
}