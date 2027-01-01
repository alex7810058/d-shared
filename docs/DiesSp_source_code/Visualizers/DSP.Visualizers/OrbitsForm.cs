using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Reactive;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;
using Steema.TeeChart.Drawing;
using Steema.TeeChart.Tools;
using Filter = DSP.Processors.Common.Filter;

namespace DSP.Visualizers
{
  /// <summary> Орбиты </summary>
  public partial class OrbitsForm : VisualizerForm
  {
    #region Consts
    private const decimal MinTimeRange = 0.5m;     // минимальный диапазон времени отображения
    private const decimal MinFreqRange = 1.0m;     // минимальный частотный диапазон
    private const decimal MinTimeFrom = 0m;
    private const decimal MinFreqFrom = 0m;
    #endregion

    #region Fields

    private decimal _spinFreq = 10m;
    private decimal _period = 0.05m;
    private decimal _harmFrom;
    private decimal _harmTo = 1m;
    private decimal _maxTimeFrom = 4.5m;
    private decimal _maxFreqFrom = 9.0m;
    private decimal _minTimeTo = 0.5m;
    private decimal _minFreqTo = 1.0m;
    private readonly Action<decimal>[] _actionList;
    private readonly NumericUpDown[] _numericList;
    private bool _block;
    #endregion

    #region Constructors
    public OrbitsForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      MaxFreqTo = 100000m;
      MaxTimeTo = 100000m;
      TimeFrom = 0m;
      FreqFrom = 0m;
      InitializeComponent();
      _actionList = new Action<decimal>[]
        { NumTimeFrom, NumFreqFrom, NumHarmFrom, NumTimeTo, NumFreqTo, NumHarmTo, NumSpinFreq, NumPeriod };
      _numericList = new[]
        { numTimeFrom, numFreqFrom, numHarmFrom, numTimeTo, numFreqTo, numHarmTo, numSpinFreq, numPeriod };
      panelFilling.Visible = false;
      panelLook.Visible = false;
      panelNavigate.Visible = false;
      panelMarkers.Visible = false;
      NumTimeFrom(5m);
      NumTimeTo(200);
      NumFreqFrom(50m);
      NumFreqTo(400);
      InitializeEventHandlers();
    }
    #endregion

    #region Properties
    public decimal MaxTimeTo { get; set; }

    public decimal MaxFreqTo { get; set; }

    public decimal TimeFrom { get; set; }

    public decimal TimeTo { get; private set; } = 5m;

    public decimal FreqFrom { get; set; }

    public decimal FreqTo { get; private set; } = 10m;

    #endregion

    #region UI Setters
    private void NumTimeFrom(decimal value)
    {
      if (value == TimeFrom) return;
      if (chbFixWindow.Checked || chbHarmonics.Checked)
      {
        var range = TimeTo - TimeFrom;
        TimeFrom = Math.Max(MinTimeFrom, Math.Min(MaxTimeTo - range, value));
        if (!chbFixWindow.Checked)
          _minTimeTo = TimeFrom + MinTimeRange;
        TimeTo = TimeFrom + range;
      }
      else
      {
        TimeFrom = Math.Max(MinTimeFrom, Math.Min(_maxTimeFrom, value));
        _minTimeTo = TimeFrom + MinTimeRange;
        _period = (TimeTo - TimeFrom) * _spinFreq / Sec2Ms;
      }
      UpdateValues();
    }

    private void NumTimeTo(decimal value)
    {
      if (value == TimeTo) return;
      if (chbFixWindow.Checked)
      {
        var range = TimeTo - TimeFrom;
        TimeTo = Math.Max(range, Math.Min(MaxTimeTo, value));
        TimeFrom = TimeTo - range;
      }
      else
      {
        TimeTo = Math.Min(MaxTimeTo, Math.Max(_minTimeTo, value));
        if (!chbHarmonics.Checked)
          _maxTimeFrom = TimeTo - MinTimeRange;
        if (TimeFrom > _maxTimeFrom)
        {
          TimeFrom = _maxTimeFrom;
          _minTimeTo = TimeTo;
        }
        _period = (TimeTo - TimeFrom) * _spinFreq / Sec2Ms;
      }
      UpdateValues();
    }

    private void NumFreqFrom(decimal value)
    {
      if (value == FreqFrom) return;
      if (chbFixWindow.Checked)
      {
        var range = FreqTo - FreqFrom;
        FreqFrom = Math.Max(MinFreqFrom, Math.Min(MaxFreqTo - range, value));
        FreqTo = FreqFrom + range;
        _harmFrom = FreqFrom / _spinFreq;
        _harmTo = FreqTo / _spinFreq;
      }
      else
      {
        FreqFrom = Math.Max(MinFreqFrom, Math.Min(_maxFreqFrom, value));
        _minFreqTo = FreqFrom + MinFreqRange;
        _harmFrom = FreqFrom / _spinFreq;
      }
      UpdateValues();
    }

    private void NumFreqTo(decimal value)
    {
      if (value == FreqTo) return;
      if (chbFixWindow.Checked)
      {
        var range = FreqTo - FreqFrom;
        FreqTo = Math.Max(range, Math.Min(MaxFreqTo, value));
        FreqFrom = FreqTo - range;
        _harmFrom = FreqFrom / _spinFreq;
        _harmTo = FreqTo / _spinFreq;
      }
      else
      {
        FreqTo = Math.Min(MaxFreqTo, Math.Max(_minFreqTo, value));
        _harmTo = FreqTo / _spinFreq;
        _maxFreqFrom = FreqTo - MinFreqRange;
        if (FreqFrom > _maxFreqFrom)
        {
          FreqFrom = _maxFreqFrom;
          _harmFrom = FreqFrom / _spinFreq;
        }
      }
      UpdateValues();
    }

    private void NumSpinFreq(decimal value)
    {
      if (value == _spinFreq) return;
      if (value - _spinFreq > 0)
      {
        _spinFreq = Math.Min(MaxFreqTo, value);
        TimeTo = Math.Max(_minTimeTo, TimeFrom + Sec2Ms * (_period / _spinFreq));
        FreqTo = Math.Min(MaxFreqTo, _spinFreq * _harmTo);
        FreqFrom = Math.Min(MaxFreqTo - MinFreqRange, _spinFreq * _harmFrom);
      }
      else
      {
        _spinFreq = Math.Max(MinFreqFrom, value);
        TimeTo = Math.Min(MaxTimeTo, TimeFrom + Sec2Ms * (_period / _spinFreq));
        FreqFrom = Math.Max(MinFreqFrom, _spinFreq * _harmFrom);
        FreqTo = Math.Max(FreqFrom + MinFreqRange, _spinFreq * _harmTo);
      }
      _period = (TimeTo - TimeFrom) * _spinFreq / Sec2Ms;
      _harmTo = FreqTo / _spinFreq;
      _harmFrom = FreqFrom / _spinFreq;

      if (chbFixWindow.Checked)
      {
        _minFreqTo = FreqFrom + MinFreqRange;
        _maxFreqFrom = FreqTo - MinFreqRange;
      }
      UpdateValues();
    }

    private void NumPeriod(decimal value)
    {
      if (value == _period) return;
      TimeTo = Math.Max(_minTimeTo, Math.Min(MaxTimeTo, TimeFrom + Sec2Ms * (value / _spinFreq)));
      if (chbFixWindow.Checked)
        _maxTimeFrom = TimeTo - MinTimeRange;
      _period = (TimeTo - TimeFrom) * _spinFreq / Sec2Ms;
      UpdateValues();
    }

    private void NumHarmFrom(decimal value)
    {
      if (value == _harmFrom) return;
      if (chbFixWindow.Checked)
      {
        var freqShift = (value - _harmFrom) * _spinFreq;
        var df = freqShift < 0
          ? Math.Max(MinFreqFrom - FreqFrom, freqShift)
          : Math.Min(MaxFreqTo - FreqTo, freqShift);
        FreqFrom += df;
        FreqTo += df;
        _harmFrom = FreqFrom / _spinFreq;
        _harmTo = FreqTo / _spinFreq;
      }
      else
      {
        FreqFrom = Math.Max(MinFreqFrom, Math.Min(_maxFreqFrom, _spinFreq * value));
        _harmFrom = FreqFrom / _spinFreq;
        _minFreqTo = FreqFrom + MinFreqRange;
      }
      UpdateValues();
    }

    private void NumHarmTo(decimal value)
    {
      if (value == _harmTo) return;
      if (chbFixWindow.Checked)
      {
        var freqShift = (value - _harmTo) * _spinFreq;
        var df = freqShift < 0
          ? Math.Max(MinFreqFrom - FreqFrom, freqShift)
          : Math.Min(MaxFreqTo - FreqTo, freqShift);
        FreqFrom += df;
        FreqTo += df;
        _harmFrom = FreqFrom / _spinFreq;
        _harmTo = FreqTo / _spinFreq;
      }
      else
      {
        FreqTo = Math.Max(_minFreqTo, Math.Min(MaxFreqTo, _spinFreq * value));
        _harmTo = FreqTo / _spinFreq;
        _maxFreqFrom = FreqTo - MinFreqRange;
      }
      UpdateValues();
    }
    #endregion

    #region Methods
    private Action<decimal> NumSetter(NumericUpDown sender)
    {
      for (var i = 0; i < _numericList.Length; i++)
        if (_numericList[i] == sender) return _actionList[i];
      return d => {};
    }

    private void InitializeEventHandlers()
    {
      foreach (var num in _numericList)
      {
        var num1 = num;
        num.ValueChanged += (s, e) => { if (!_block) NumSetter(num1).Invoke(num1.Value); };
      }
    }

    public void CheckValues()
    {
      CanFireProcess = false;
      if (TimeTo > MaxTimeTo)
        NumTimeTo(MaxTimeTo);
      if (FreqTo > MaxFreqTo)
        NumFreqTo(MaxFreqTo);
      CanFireProcess = true;
    }

    private void UpdateValues()
    {
      _block = true;
      numTimeFrom.Value = TimeFrom;
      numTimeTo.Value = TimeTo;
      numFreqFrom.Value = FreqFrom;
      numFreqTo.Value = FreqTo;
      numSpinFreq.Value = _spinFreq;
      numPeriod.Value = _period;
      numHarmFrom.Value = _harmFrom;
      numHarmTo.Value = _harmTo;
      _block = false;
      FireProcess();
    }

    private void ChangeCursorPosition(double xPos, double yPos)
    {
      if (chart.Series.Count == 0) return;
      const CursorType type = CursorType.Mouse;
      _cursorPoints[(int)type] = new PointDouble(xPos, yPos);
      UpdateCursorIndicators(type);
      UpdateLegendItems(type);
    }

    private void SetupCursorFromMouse(CursorType type)
    {
      if (chart.Series.Count == 0) return;
      _cursorPoints[(int)type] = _cursorPoints[(int)CursorType.Mouse];
      UpdateCursorIndicators(type);
      UpdateLegendItems(type);
      UpdateCursorPosition(type);
    }

    private void PutCursor(CursorType type, double xValue, double yValue)
    {
      _cursorPoints[(int)type].X = xValue;
      _cursorPoints[(int)type].Y = yValue;
      UpdateCursorIndicators(type);
      //ShowSeriesPoints(type);
      UpdateCursorPosition(type);
    }

    public override void DrawChart()
    {
      Chart.Series.Clear();
      if (lvSeries.Items.Count == 0) return;
      var series = (SeriesVm) lvSeries.Items[0].Tag;
      GraphicHelper.DrawResult(chart, series.XValues, series.YValues, ColorList[0], PenWidth, FillType.None, false);
      var length = series.YValues.Length - 1;
      if (length < 0) return;
      PutCursor(CursorType.Fixed, series.XValues[0], series.YValues[0]);
      PutCursor(CursorType.Keyboard, series.XValues[length], series.YValues[length]);
    }
    #endregion

    #region Event Handlers
    private void chbFixWindow_CheckedChanged(object sender, EventArgs e)
    {
      if (chbFixWindow.Checked)
      {
        _maxFreqFrom = MaxFreqTo - MinFreqRange;
        _minTimeTo = MinTimeFrom + MinTimeRange;
        _minFreqTo = MinFreqFrom + MinFreqRange;
      }
      else
      {
        _maxFreqFrom = FreqTo - MinFreqRange;
        _minTimeTo = TimeFrom + MinTimeRange;
        _minFreqTo = FreqFrom + MinFreqRange;
      }
      _maxTimeFrom = chbHarmonics.Checked || chbFixWindow.Checked
        ? MaxTimeTo - MinTimeRange
        : TimeTo - MinTimeRange;
    }

    private void btSettings_Click(object sender, EventArgs e)
    {
      panelAddition.Visible = !panelAddition.Visible;
      panelHarmonics.Visible = panelAddition.Visible && chbHarmonics.Checked;
    }

    private void chbHarmonics_CheckedChanged(object sender, EventArgs e)
    {
      _maxTimeFrom = chbHarmonics.Checked || chbFixWindow.Checked
        ? MaxTimeTo - MinTimeRange
        : TimeTo - MinTimeRange;
      panelHarmonics.Visible = chbHarmonics.Checked;
    }

    protected override void cursorMouse_Change(EventPattern<CursorChangeEventArgs> e)
    {
      ChangeCursorPosition(e.EventArgs.XValue, e.EventArgs.YValue);
    }

    protected override void chart_MouseClick(object sender, MouseEventArgs e)
    {
      if ((ModifierKeys & Keys.Alt) == Keys.Alt)
      {
        SetupCursorFromMouse(CursorType.Fixed);
        return;
      }
      if ((ModifierKeys & Keys.Control) != Keys.Control) return;
      SetupCursorFromMouse(CursorType.Keyboard);
    }

    protected override void chart_KeyDown(object sender, KeyEventArgs e)
    {
      if (chart.Series.Count == 0) return;
      var series = chart.Series[chart.Series.Count - 1];
      var step = series.XValues[1] - series.XValues[0];
      var bottom = chart.Axes.Bottom;
      var left = chart.Axes.Left;
      switch (e.Modifiers)
      {
        case Keys.Alt:  // фиксированный курсор
          switch (e.KeyCode)
          {
            // Установка курсора
            case Keys.NumPad5:
            case Keys.Enter: SetupCursorFromMouse(CursorType.Fixed); break;
          }
          break;
        case Keys.Control:  // Основной курсор

          switch (e.KeyCode)
          {
            // Установка курсора
            case Keys.NumPad5:
            case Keys.Enter: SetupCursorFromMouse(CursorType.Keyboard); break;
            //  Уменьшение и увеличение масштаба по высоте
            case Keys.NumPad1:
            case Keys.End: left.SetMinMax(left.Minimum * 2.0, left.Maximum * 2.0); break;
            case Keys.NumPad7:
            case Keys.Home: left.SetMinMax(left.Minimum * 0.5, left.Maximum * 0.5); break;
            // Масштабирование на пространство между курсорами
            case Keys.NumPad0:
            case Keys.Insert:
              var fixedX = _cursorPoints[(int)CursorType.Fixed].X;
              var keyboardX = _cursorPoints[(int)CursorType.Keyboard].X;
              var minimum = Math.Min(fixedX, keyboardX);
              var maximum = Math.Max(fixedX, keyboardX);
              if (maximum - minimum < step) maximum = minimum + step;
              if (maximum > bottom.MaxXValue)
              {
                minimum -= maximum - bottom.MaxXValue;
                maximum = bottom.MaxXValue;
              }
              bottom.SetMinMax(minimum, maximum);
              break;
          }
          break;
        // Возврат к исходному масштабированию
        default: if (e.KeyCode == Keys.Escape) ResetZoom(); break;
      }
    }

    private void chartResult_AfterDraw(object sender, Graphics3D g)
    {
      var vms = lvSeries.Items.Cast<ListViewItem>().Select(lvi => (SeriesVm) lvi.Tag);
      foreach (var vm in vms)
      {
        var length = vm.YValues.Length - 1;
        GraphicHelper.DrawPoint(chart, g, vm.XValues[0], vm.YValues[0], Color.Blue, PointWidth);
        GraphicHelper.DrawPoint(chart, g, vm.XValues[length], vm.YValues[length], Color.Yellow, PointWidth);
      }
    }
    #endregion
  }

  /// <summary> Орбиты </summary>
  public class OrbitsVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.Orbits;
    private const string VsName = "Орбита";
    #endregion

    #region Fields
    private AcsSeries _ac1, _ac2; // выбранные серии
    #endregion

    #region Constructors
    public OrbitsVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new OrbitsForm(mainForm, _iconImage);
      VisForm.OnFireProcess += VisualizerForm_OnFireProcess;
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
      Valid = v.GetSeriesByType(AcsType.Signal) && v.CheckSameSignals() && v.GetNumberOfSeries(2);
      if (Valid) {
        _series = v.Result;
        //_ac1 = _series[0].Copy();
        //_ac2 = _series[1].Copy();
        _ac1 = _series[0];
        _ac2 = _series[1];
        VisForm.SetCaptions(_ac1.Caption(), _ac2.Caption());
      }
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      var orbitsForm = ((OrbitsForm) VisForm);
      SetFreqTimeRange();
      var processor = CreateFilter(orbitsForm.FreqFrom, orbitsForm.FreqTo);
      var ac1 = _ac1.Copy();
      var ac2 = _ac2.Copy();
      if (processor != null)
      {
        processor.Start(ac1);
        processor.Start(ac2);
      }
      CutSignal(ac1);   //обрезка сигнала по времени
      CutSignal(ac2);
      VisForm.AddSeries(0, "Орбита 1-2", string.Empty, ac1.YValues, ac2.YValues);
    }

    /// <summary> Установка настроек </summary>
    public void SetFreqTimeRange()
    {
      var freq = _ac1.Frequency;
      var maxTime1 = (_ac1.YValues.Length - 2)*Sec2Ms/(freq*_ac1.DevType.Freq2Rate());
      var maxTime2 = (_ac2.YValues.Length - 2)*Sec2Ms/(freq*_ac2.DevType.Freq2Rate());
      var orbitForm = (OrbitsForm)VisForm;
      orbitForm.MaxTimeTo = (decimal)Math.Min(maxTime1, maxTime2);
      orbitForm.MaxFreqTo = freq;
      orbitForm.CheckValues();
    }

    /// <summary> Создание фильтра </summary>
    private Filter CreateFilter(decimal freqFrom, decimal freqTo)
    {
      var type = FilterModeExtensions.GetFilterMode(freqFrom == 0.0m, freqTo == ((OrbitsForm)VisForm).MaxFreqTo);
      if (type == null) return null;
      var dict = new DataDictionary
      {
        {Filter.FilterModeParameter, type},
        {Filter.LowFreqParameter, freqFrom},
        {Filter.HighFreqParameter, freqTo},
      };
      return new Filter(dict, _logger);
    }

    /// <summary> Обрезка сигнала по времени </summary>
    public void CutSignal(AcsSeries ac)
    {
      var orbitsForm = ((OrbitsForm)VisForm);
      var mult = Sec2Ms / (ac.Frequency * ac.DevType.Freq2Rate());
      var stepFrom = Math.Min(ac.YValues.Length, (int)Math.Floor((double)orbitsForm.TimeFrom / mult));
      var stepTo = Math.Min(ac.YValues.Length - 1, (int)Math.Ceiling((double)orbitsForm.TimeTo / mult));
      var length = stepTo - stepFrom + 1;
      var yList = new double[length];
      var yPhaseList = new double[length];
      Array.Copy(ac.YValues, stepFrom, yList, 0, length);
      ac.YValues = yList;
      Array.Copy(ac.YPhaseValues, stepFrom, yPhaseList, 0, length);
      ac.YPhaseValues = yPhaseList;
    }
    #endregion
  }
}
