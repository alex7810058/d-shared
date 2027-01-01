using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;
using DSP.VisualService;
using Steema.TeeChart;
using Steema.TeeChart.Drawing;
using Steema.TeeChart.Tools;

namespace DSP.Visualizers
{
  /// <summary> Визуализатор анализа спектров </summary>
  public partial class AnalysisSpectrumForm : VisualizerForm
  {
    #region Consts
    private const string VsName = "Анализ спектра";
    private const string FreqAxisCaption = "Частота [Гц]";
    #endregion

    #region Fields
    private double _amplLevel;        // Уровень фильтрации по амплитуде
    private CursorType _cursorType;   // Тип курсора
    private double _xval;             // Текущее положение курсора
    private double _xfixed;           // Фиксированная точка курсора
    private bool _interpolate;        // Флаг интерполирования положения курсора
    private ChartBlock _block;        // Указатель графика, блокирующего действия другого графика
    private AcsSeries _series;        // текущая серия
    #endregion

    #region Constructors
    public AnalysisSpectrumForm(Form mainForm, ILogger logger)
      : base(mainForm, logger)
    {
      InitializeComponent();
      cbMarkerMode.SelectedIndex = 0;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return Properties.Resources.AnalysisSpectrum; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(List<AcsSeries> seriesList)
    {
      return Valid = SetAcsSeriesList(seriesList) && CheckAcsData();
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      if (!Valid) return;
      var series = AcsSeriesList[0].Copy();
      if (series.AcsType == AcsType.Signal)
        new CalcSpectr(Logger).Start(series);
      var dict = new DataDictionary { { AmplFilter.AmplLevelParameter, _amplLevel } };
      new AmplFilter(dict, Logger).Start(series);
      cursorAmplFilter.YValue = Math.Min(chartSpectr.Chart.MaxYValue(chartSpectr.Axes.Left), _amplLevel);
      GraphicHelper.SetCaptions(chartSpectr, FreqAxisCaption, series.Units.Caption());
      GraphicHelper.DrawResult(chartSpectr, series.XValues, series.YValues, Color.Blue, PenWidth, FillType.None, true);
      GraphicHelper.DrawResult(chartPhase, series.XValues, series.YPhaseValues, Color.Blue, PenWidth, FillType.None, true);
      _series = series;
      UndoneZoom();
    }

    /// <summary> Восстановить масштаб на графиках </summary>
    private void UndoneZoom()
    {
      var max = _series.XValues[_series.XValues.Length - 1];
      chartSpectr.Axes.Bottom.SetMinMax(0, max);
      chartPhase.Axes.Bottom.SetMinMax(0, max);
    }

    ///// <summary> Рисование курсора в зависимости от выбранного типа </summary>
    //private void DrawTypedCursor(TChart chart, Graphics3D g)
    //{
    //  if (chart.Series.Count == 0) return;
    //  var series = chart.Series[0];
    //  switch (_cursorType)
    //  {
    //    case CursorType.Peak: DrawCursorHelper.DrawPeakCursor(chart, series, series, g, _xval); break;
    //    case CursorType.Row: DrawCursorHelper.DrawRowCursor(chart, series, g, _xfixed, _xval, _interpolate); break;
    //    case CursorType.Band1: DrawCursorHelper.DrawBand1Cursor(chart, series, g, _xfixed, _xval, _interpolate); break;
    //    case CursorType.Band2: DrawCursorHelper.DrawBand2Cursor(chart, series, g, _xfixed, _xval, _interpolate); break;
    //    /*case CursorType.Free:*/ default: DrawCursor(chart, g, _interpolate); break;
    //  }
    //}

    ///// <summary> Рисование простого курсора </summary>
    //protected void DrawCursor(TChart chart, Graphics3D g, bool interpolate)
    //{
    //  PointDouble point;
    //  for (var i = 0; i < chart.Series.Count; i++)
    //    DrawCursorHelper.DrawDefaultCursor(chart, chart.Series[i], g, _xval,
    //      out point, interpolate);
    //}

    /// <summary> Сохраняем положение фиксированной точки курсора </summary>
    private void FixTypedCursor(double xval)
    {
      switch (_cursorType)
      {
        case CursorType.Row:
        case CursorType.Band1:
        case CursorType.Band2: _xfixed = xval; break;
      }
    }

    /// <summary> Возвращает другой график </summary>
    private TChart OtherChart(TChart chart)
    {
      return chartSpectr == chart ? chartPhase : chartSpectr;
    }

    /// <summary> Возвращает блокировку графиком </summary>
    private ChartBlock Chart2Block(TChart chart)
    {
      return chartSpectr == chart ? ChartBlock.Spectr : ChartBlock.Phase;
    }

    /// <summary> Возвращает курсор графика </summary>
    private CursorTool Chart2Cursor(TChart chart)
    {
      return chartSpectr == chart ? cursorSpectr : cursorPhase;
    }

    /// <summary> Возвращает график по курсору </summary>
    private TChart Cursor2Chart(CursorTool cursor)
    {
      return cursorSpectr == cursor ? chartSpectr : chartPhase;
    }
    #endregion

    #region Event Handlers
    /// <summary> Смена типа курсора </summary>
    private void cbMarkerMode_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (cbMarkerMode.SelectedIndex == -1) return;
      _cursorType = (CursorType)cbMarkerMode.SelectedIndex;
    }

    /// <summary> Изменение фильтрации по амплитуде </summary>
    private void numAmplLevel_ValueChanged(object sender, EventArgs e)
    {
      _amplLevel = (double)numAmplLevel.Value;
      Process();
    }

    /// <summary> Блокирование графиков перед рисованием </summary>
    private void chart_BeforeDraw(object sender, Graphics3D g)
    {
      var chart = (TChart) sender;
      if (_block == ChartBlock.Free)
        _block = Chart2Block(chart);
    }

    /// <summary> Рисование курсоров и разблокирование графиков после рисования </summary>
    private void chart_AfterDraw(object sender, Graphics3D g)
    {
      var chart = (TChart)sender;
      //DrawTypedCursor(chart, g);
      if (_block == Chart2Block(chart))
        OtherChart(chart).Axes.Bottom.SetMinMax(chart.Axes.Bottom.Minimum, chart.Axes.Bottom.Maximum);
      else
        _block = ChartBlock.Free;
    }

    /// <summary> Изменение позиции курсора на графике </summary>
    private void cursor_Change(object sender, CursorChangeEventArgs e)
    {
      var chart = Cursor2Chart((CursorTool)sender);
      ChangeCursorPosition(e.XValue);
      _xval = e.XValue;
      if (_block == Chart2Block(chart))
        Chart2Cursor(OtherChart(chart)).XValue = _xval;
    }

    /// <summary> Масштабирование графика фазы </summary>
    private void ChartPhase_Zoomed(object sender, EventArgs e)
    {
      chartPhase.Axes.Left.SetMinMax(-180, 180);
    }

    /// <summary> Возврат к исходному масштабу на графиках </summary>
    private void chart_UndoneZoom(object sender, EventArgs e)
    {
      UndoneZoom();
    }

    /// <summary> Нажатие Shift + кнопка мыши на графике с </summary>
    private void chart_MouseClick(object sender, MouseEventArgs e)
    {
      if ((ModifierKeys & Keys.Shift) != Keys.Shift) return;
      var chart = (TChart) sender;
      if (chart.Series.Count == 0) return;
      switch (e.Button)
      {
        case MouseButtons.Left: FixTypedCursor(chart[0].XScreenToValue(e.X)); break;
        case MouseButtons.Right: _xfixed = 0; break;
      }
    }

    /// <summary> Флаг интерполяции при рисовании курсора </summary>
    private void chbInterpolate_CheckedChanged(object sender, EventArgs e)
    {
      _interpolate = chbInterpolate.Checked;
    }

    /// <summary> Закрытие окна визуализатора </summary>
    private void AnalysisSpectrumForm_FormClosing(object sender, FormClosingEventArgs e)
    {
      VisualizerFormClosing(e);
    }
    #endregion
  }
}
