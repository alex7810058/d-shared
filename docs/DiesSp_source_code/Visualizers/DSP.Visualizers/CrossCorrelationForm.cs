using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.Processors.Scalar;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  /// <summary> Кросс-корреляция </summary>
  public partial class CrossCorrelationForm : VisualizerForm
  {
    #region Consts
    private const string ShiftingAxisCaption = "Сдвиг [мс]";
    private const string CorrelationCoefAxisCaption = "Коэф. корреляции";
    #endregion

    #region Constructors
    public CrossCorrelationForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      InitializeEventHandlers();
      SetCaptions(ShiftingAxisCaption, CorrelationCoefAxisCaption);
    }

    private void InitializeEventHandlers()
    {
      void OnZoomOrScroll(object s, EventArgs e) => VerticalFixedZoom();
      void OnProcess(object s, EventArgs e) => FireProcess();

      chart.Zoomed += OnZoomOrScroll;
      chart.Scroll += OnZoomOrScroll;
      chbNormal.CheckedChanged += OnProcess;
      chbBiased.CheckedChanged += OnProcess;
      chbSettings.Click += (s, e) => { panelSettings.Visible = !panelSettings.Visible; };
    }
    #endregion

    #region Properties
    public bool NormalChecked { get { return chbNormal.Checked; } }
    public bool BiasedChecked { get { return chbBiased.Checked; } }
    public override UnitType UnitType { get { return UnitType.Time; } }
    #endregion

    #region Methods
    public override void ResetZoom()
    {
      var bottom = chart.Axes.Bottom;
      bottom.SetMinMax(bottom.MinXValue, bottom.MaxXValue);
      VerticalFixedZoom();
    }

    private void VerticalFixedZoom()
    {
      var left = chart.Axes.Left;
      double min, max;
      if (NormalChecked)
      {
        min = Math.Min(left.MinYValue, -1.5);
        max = Math.Max(left.MaxYValue, 1.5);
      }
      else
      {
        min = left.MinYValue;
        max = left.MaxYValue;
      }
      left.SetMinMax(min, max);
    }
    #endregion
  }

  /// <summary> Кросс-корреляция </summary>
  public class CrossCorrelationVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.CrossCorrelation;
    private const string VsName = "Взаимная корреляция";
    private const string LabelCaptionPart = "{0} - {1}";
    private const string AcousticCaption = VsName + " " + LabelCaptionPart;
    #endregion

    #region Fields
    private AcsSeries _ac1, _ac2;    // выбранные акустики
    #endregion

    #region Constructors
    public CrossCorrelationVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new CrossCorrelationForm(mainForm, _iconImage);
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
      Valid = v.GetSeriesByType(AcsType.Signal) && v.CheckSameSignals() && v.GetNumberOfSeries(2);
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
      var center = new Center(_logger);
      center.Start(_ac1);
      center.Start(_ac2);
      var scalar = new CalcScalar(_logger);
      scalar.Start(_ac1);
      var rms1 = scalar.Rms;
      scalar.Start(_ac2);
      var rms2 = scalar.Rms;
      var normal = rms1 * rms2;
      var step = Sec2Ms / (_ac1.Frequency * _ac1.DevType.Freq2Rate());
      var acData1 = _ac1.YValues;
      var length1 = acData1.Length;
      var acData2 = _ac2.YValues;
      var length2 = acData2.Length;
      var minLength = Math.Min(length1, length2);
      var maxLength = Math.Max(length1, length2);
      MtxVec.CreateIt(out var vec1, out var vec2, out TVec result); //создаем 3 вектора
      //берем за основу запись с наименьшим количеством данных
      try
      {
        vec1.Length = length1;
        vec2.Length = length2;
        vec1.CopyFromArray(acData1, 0, 0, length1);
        vec2.CopyFromArray(acData2, 0, 0, length2);
        result.CrossCorr(vec2, vec1, length1 - 1, -length2 + 1); // расчет кросс-корреляции двух векторов
        result.Scale(1.0 / minLength);
        if (((CrossCorrelationForm)VisForm).NormalChecked)
          result.Scale(1.0 / normal);
        var xs = Enumerable.Range(-length2 + 1, length1 + length2 - 1).Select(el => el * step).ToArray(); //координаты "х" для построения графика
        var ys = new double[length1 + length2 - 1];
        result.CopyToArray(ref ys);
        if (!((CrossCorrelationForm)VisForm).BiasedChecked)
        {
          var i = 0;
          for (; i < minLength; i++)
            ys[i] *= minLength / (i + 1.0);
          for (i = maxLength; i < ys.Length; i++)
            ys[i] *= minLength / (double)(ys.Length - i);
        }
        VisForm.AddSeries(0, string.Format(AcousticCaption, "1", "2"),
          string.Format(LabelCaptionPart, _ac1.Caption(), _ac2.Caption()), xs, ys);
      }
      catch (Exception ex)
      {
        _logger.WriteMessage("Ошибка расчета.\n" + ex.Message, EventLogEntryType.Error, VsName);
      }
      finally
      {
        MtxVec.FreeIt(ref vec1, ref vec2, ref result);
      }
    }
    #endregion
  }
}
