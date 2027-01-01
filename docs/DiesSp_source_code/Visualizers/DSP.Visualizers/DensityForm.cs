using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using Dew.Stats.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  /// <summary> Плотность распределения </summary>
  public partial class DensityForm : VisualizerForm
  {
    #region Consts
    private const string DensityAxisCaption = "Отсчет";
    #endregion

    #region Constructors
    public DensityForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      SetCaptions(string.Empty, DensityAxisCaption);
    }
    #endregion
  }

  /// <summary> Плотность распределения </summary>
  public class DensityVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.DensityDistribution;
    private const string VsName = "Плотность распределения";
    #endregion

    #region Constructors
    public DensityVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new DensityForm(mainForm, _iconImage);
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return _iconImage; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByType(AcsType.Signal) && v.CheckSameUnits();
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
        var series = _series[i];
        MtxVec.CreateIt(out var v1, out var vcount, out TVec vbins); //создаем 3 вектора
        try
        {
          var length = series.YValues.Length;
          v1.Length = length;
          var binsCount = (int) Math.Sqrt(length);
          v1.CopyFromArray(series.YValues, 0, 0, length);
          Statistics.Histogram(v1, binsCount, vcount, vbins, true);
          vcount.Mul(1.0/(length*(vbins[1]-vbins[0])));
          var x = new double[binsCount];
          var y = new double[binsCount];
          vbins.CopyToArray(ref x, 0, 0, binsCount); //координаты "х" для построения графика
          vcount.CopyToArray(ref y, 0, 0, binsCount); //координаты "у" для построения графика
          VisForm.AddSeries(i, series.Caption(), series.DspToolTip(), x, y);
        }
        finally
        {
          MtxVec.FreeIt(ref v1, ref vcount, ref vbins);
        }
      }
    }
    #endregion
  }
}
