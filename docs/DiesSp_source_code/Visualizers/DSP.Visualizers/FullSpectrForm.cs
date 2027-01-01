using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  /// <summary> Полный спектр </summary>
  public partial class FullSpectrForm : VisualizerForm
  { 
    #region Constructors
    public FullSpectrForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      btSymmCursors.Click += (s, e) => SetCursor(GetOther(_mainCursor), true, -_cursorPoints[(int)_mainCursor].X);
      panelTools.Controls.Add(panelSymmCursors);
    }
    #endregion

    #region Properties
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion
  }

  /// <summary> Полный спектр </summary>
  public class FullSpectrVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.FullSpectr;
    private const string VsName = "Полный спектр";
    private const string FreqAxisCaption = "Частота [Гц]";

    public const int EllipseRad = 4;
    public const int EllipseDiam = 2 * EllipseRad;
    public const double Grad2Rad = Math.PI / 180;   // коэффициент для перевода градусов в радианы
    #endregion

    #region Fields
    private AcsSeries _ac1, _ac2;     // выбранные акустики
    #endregion

    #region Constructors
    public FullSpectrVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new FullSpectrForm(mainForm, _iconImage);
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return _iconImage; } }
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByType(AcsType.Signal) && v.CheckSameSpectrs() && v.GetNumberOfSeries(2);
      if (Valid) {
        _series = v.Result;
        //_ac1 = _series[0].Copy();
        //_ac2 = _series[1].Copy();
        _ac1 = _series[0];
        _ac2 = _series[1];
      }
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      var sp1 = _ac1.Copy();
      var sp2 = _ac2.Copy();
      var center = new Center(_logger);
      center.Start(sp1);
      center.Start(sp2);
      var calcSpectr = new CalcSpectr(_logger);
      calcSpectr.Start(sp1);
      calcSpectr.Start(sp2);
      var length = sp1.YValues.Length;
      var xs = new double[2*length - 1]; // отрицательная часть
      var ys = new double[2*length - 1];
      xs[length - 1] = 0.0;
      ys[length - 1] = 0.0;
      for (var idx = 1; idx < length; idx++)
      {
        var y1Left = sp1.YValues[idx];
        var y2Left = sp2.YValues[idx];
        xs[length - idx - 1] = -sp1.XValues[idx];
        xs[length + idx - 1] = sp2.XValues[idx];
        var p1 = Math.Pow(y1Left + y2Left, 2.0);
        var p2 = 2.0*y1Left*y2Left;
        var p3 = Math.Sin((sp1.YPhaseValues[idx] - sp2.YPhaseValues[idx])*Grad2Rad); // синус разности фаз
        ys[length + idx - 1] = Math.Sqrt(p1 - p2*(1.0 - p3))/2.0; // положительная часть графика
        ys[length - idx - 1] = Math.Sqrt(p1 - p2*(1.0 + p3))/2.0; // отрицательная часть графика
      }
      VisForm.SetCaptions(FreqAxisCaption, sp1.UnitCaption());
      VisForm.AddSeries(0, "1-2", string.Empty, xs, ys);
    }
    #endregion
  }
}
