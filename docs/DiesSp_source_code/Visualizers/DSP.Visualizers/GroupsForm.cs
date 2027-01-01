using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;
using Filter = DSP.Processors.Common.Filter;

namespace DSP.Visualizers
{
  /// <summary> Анализ группы </summary>
  public partial class GroupsForm : VisualizerForm
  {
    #region Consts
    public const string VsName = "Группа акустик";
    
    private const string FreqAxisCaption = "Частота [Гц]";
    private const string TimeAxisCaption = "Время [мс]";
    public const decimal MinTimeRange = 0.5m;     // минимальный диапазон времени отображения
    public const decimal MinFreqRange = 1.0m;     // минимальный частотный диапазон

    public const DataSourceUpdateMode OnChanged = DataSourceUpdateMode.OnPropertyChanged;
    #endregion

    #region Fields
    private ViewType _viewType;            // тип объектов отображения (сигнал-спектр-фаза)
    private decimal _timeFrom;
    private decimal _timeTo = 5.0m;
    private decimal _freqFrom;
    private decimal _freqTo = 10.0m;

    #endregion

    #region Constructors
    public GroupsForm(Form mainForm, ILogger logger)
      : base(mainForm, logger)
    {
      InitializeComponent();
      foreach (ViewType view in Enum.GetValues(typeof (ViewType)))
        cbViewType.Items.Add(view.Caption());
      cbViewType.SelectedIndex = 0;
      numTimeFrom.DataBindings.Add("Value", this, "ValueNumTimeFrom", false, OnChanged);
      numTimeTo.DataBindings.Add("Value", this, "ValueNumTimeTo", false, OnChanged);
      numFreqFrom.DataBindings.Add("Value", this, "ValueNumFreqFrom", false, OnChanged);
      numFreqTo.DataBindings.Add("Value", this, "ValueNumFreqTo", false, OnChanged);
      Loaded = true;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return Resources.Groups; } }
    
    //private bool AdditionVisible
    //{
    //  get { return panelAddition.Visible; }
    //  set
    //  {
    //    if (value)
    //    {
    //      labelAddition.Image = _upArrow;
    //      SetPanelAdditionPosition();
    //      panelAddition.Visible = true;
    //      timerAddition.Start();
    //    }
    //    else
    //    {
    //      labelAddition.Image = _downArrow;
    //      panelAddition.Visible = false;
    //      timerAddition.Stop();
    //    }
    //  }
    //}
    #endregion

    #region UI Properties
    public decimal ValueNumTimeFrom
    {
      get { return _timeFrom; }
      set
      {
        if (chbFixWindow.Checked)
        {
          var range = _timeTo - _timeFrom;
          _timeFrom = Math.Min(numTimeTo.Maximum - range, value);
          _timeTo = _timeFrom + range;
        }
        else
        {
          _timeFrom = value;
          numTimeTo.Minimum = _timeFrom + MinTimeRange;
        }
        if (Loaded && AcsSeriesList.Count > 0)
        {
          Process();
          Draw();
        }
      }
    }

    public decimal ValueNumTimeTo
    {
      get { return _timeTo; }
      set
      {
        if (chbFixWindow.Checked)
        {
          var range = _timeTo - _timeFrom;
          _timeTo = Math.Max(range, value);
          _timeFrom = _timeTo - range;
        }
        else
        {
          _timeTo = value;
          numTimeFrom.Maximum = _timeTo - MinTimeRange;
        }
        if (Loaded && AcsSeriesList.Count > 0)
        {
          Process();
          Draw();
        }
      }
    }

    public decimal ValueNumFreqFrom
    {
      get { return _freqFrom; }
      set
      {
        if (chbFixWindow.Checked)
        {
          var range = _freqTo - _freqFrom;
          _freqFrom = Math.Min(numFreqTo.Maximum - range, value);
          _freqTo = _freqFrom + range;
        }
        else
        {
          _freqFrom = value;
          numFreqTo.Minimum = _freqFrom + MinFreqRange;
        }
        if (Loaded && AcsSeriesList.Count > 0)
        {
          Process();
          Draw();
        }
      }
    }

    public decimal ValueNumFreqTo
    {
      get { return _freqTo; }
      set
      {
        if (chbFixWindow.Checked)
        {
          var range = _freqTo - _freqFrom;
          _freqTo = Math.Max(range, value);
          _freqFrom = _freqTo - range;
        }
        else
        {
          _freqTo = value;
          numFreqFrom.Maximum = _freqTo - MinFreqRange;
        }
        if (Loaded && AcsSeriesList.Count > 0)
        {
          Process();
          Draw();
        }
      }
    }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(List<AcsSeries> acsSeriesList)
    {
      Valid = SetAcsSeriesList(acsSeriesList) && TryGetAcoustics() && CheckSameUnits();
      if (Valid) SetFreqTimeRange();
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      DrawList.Clear();
      if (!Valid || !Loaded || AcsSeriesList.Count == 0) return;
      if (_viewType == ViewType.Signal)
      {
        if (AcsSeriesList.All(ac => ac.AcsType != AcsType.Signal))
        {
          cbViewType.SelectedIndex = (int) ViewType.Spectr;
          return;
        }
        CalcSignals();
      }
      else
        CalcSpectrs();
    }

    /// <summary> Рисование сигналов </summary>
    private void CalcSignals()
    {
      var filter = CreateFilter(_freqFrom, _freqTo);  // создание BandPass-фильтра 
      var acList = AcsSeriesList.Select(ac => ac.Copy()).ToList();
      var units = acList[0].Units.Caption();
      GraphicHelper.SetCaptions(chartResult, TimeAxisCaption, units);
      for (var i = 0; i < acList.Count; i++)
      {
        var series = acList[i];
        if (series.AcsType != AcsType.Signal) continue;
        if (filter != null) filter.Start(series);
        CutSignal(series); // обрезка сигнала
        if (series.YValues.Length == 0) continue;
        var mult = Sec2Ms / (series.Frequency * series.DevType.Freq2Rate()); //?
        var stepFrom = (int)Math.Floor(_timeFrom / (decimal)mult);
        var sigX = GetXCoord(stepFrom * mult, mult, series.YValues.Length);
        DrawList.Add(new DrawSeries(i%ColorList.Length, series.Caption, series.Comment, sigX, series.YValues));
      }
    }

    /// <summary> Рисование прямых или фазовых спектров </summary>
    private void CalcSpectrs()
    {
      var filter = CreateFilter(_freqFrom, _freqTo);  // создание BandPass-фильтра 
      // словарь для амплитудного фильтра
      var dict = new DataDictionary { { AmplFilter.AmplLevelParameter, AmplLevel } };
      var acList = AcsSeriesList.Select(ac => ac.Copy()).ToList();
      var units = acList[0].Units.Caption();
      var calcSpectr = new CalcSpectr(Logger);
      var amplFilter = new AmplFilter(dict, Logger);
      GraphicHelper.SetCaptions(chartResult, FreqAxisCaption, units);
      for (var i = 0; i < acList.Count; i++)
      {
        var series = acList[i];
        if (series.AcsType == AcsType.Signal)
        {
          if (filter != null) filter.Start(series); // фильтрация
          CutSignal(series); // обрезка сигнала
          if (series.YValues.Length == 0) continue;
          calcSpectr.Start(series);
        }
        var phase = series.Copy();
        amplFilter.Start(phase);
        DrawList.Add(new DrawSeries(i % ColorList.Length, series.Caption, series.Comment,
          series.XValues, _viewType == ViewType.Spectr ? series.YValues : phase.YPhaseValues));
      }
    }

    /// <summary> Построение координат по оси абсцисс </summary>
    private double[] GetXCoord(double start, double step, int length)
    {
      var result = new double[length];
      for (var i = 0; i < length; i++)
        result[i] = start + i * step;
      return result;
    }

    /// <summary> Установка максимумов по времени и частоте </summary>
    private void SetFreqTimeRange()
    {
      Loaded = false;
      var signalList = AcsSeriesList.Where(series => series.AcsType == AcsType.Signal).ToList();
      if (signalList.Count == 0)
      {
        Loaded = true;
        return;
      }
      var timeTo = (decimal)(Sec2Ms * signalList.Select(series =>
        (series.YValues.Length - 2) / (series.Frequency * series.DevType.Freq2Rate())).Max());
      numTimeTo.Maximum = timeTo;
      ValueNumTimeTo = timeTo;
      var freqTo = signalList.Select(series => series.Frequency).Max();
      numFreqTo.Maximum = freqTo;
      ValueNumFreqTo = freqTo;
      Loaded = true;
    }

    /// <summary> Создание фильтра </summary>
    private Filter CreateFilter(decimal freqFrom, decimal freqTo)
    {
      var type = FilterTypeExtensions.GetFilterType(freqFrom == 0.0m, freqTo == numFreqTo.Maximum);
      if (type == null) return null;
      var dict = new DataDictionary
      {
        {Filter.FilterTypeParameter, type},
        {Filter.LowFreqParameter, freqFrom},
        {Filter.HighFreqParameter, freqTo},
      };
      return new Filter(dict, Logger);
    }

    /// <summary> Обрезка сигнала по времени </summary>
    private void CutSignal(AcsSeries ac)
    {
      var mult = Sec2Ms / (ac.Frequency * ac.DevType.Freq2Rate());
      var stepFrom = Math.Min(ac.YValues.Length, (int)Math.Floor(_timeFrom / (decimal) mult));
      var stepTo = Math.Min(ac.YValues.Length-1, (int)Math.Ceiling(_timeTo / (decimal) mult));
      var length = stepTo - stepFrom + 1;
      var yList = new double[length];
      var yPhaseList = new double[length];
      Array.Copy(ac.YValues, stepFrom, yList, 0, length);
      ac.YValues = yList;
      Array.Copy(ac.YPhaseValues, stepFrom, yPhaseList, 0, length);
      ac.YPhaseValues = yPhaseList;
    }

    //private void SetPanelAdditionPosition()
    //{
    //  var pointSettings = panelSettings.PointToClient(Point.Empty);
    //  var pointMain = panelMain.PointToClient(Point.Empty);
    //  panelAddition.Location = new Point(labelAddition.Location.X - pointSettings.X + pointMain.X,
    //    labelAddition.Location.Y + labelAddition.Size.Height - pointSettings.Y + pointMain.Y);
    //}
    #endregion

    #region Event Handlers
    //private void labelAddition_Click(object sender, EventArgs e)
    //{
    //  AdditionVisible = !AdditionVisible;
    //}

    //private void labelAddition_MouseHover(object sender, EventArgs e)
    //{
    //  AdditionVisible = true;
    //}

    //private void timerAddition_Tick(object sender, EventArgs e)
    //{
    //  var pointMain = panelMain.PointToClient(Point.Empty);
    //  var pointSettings = panelSettings.PointToClient(Point.Empty);
    //  var curPos = Cursor.Position;
    //  if (panelAddition.Bounds.Contains(new Point(curPos.X+pointMain.X, curPos.Y + pointMain.Y)) ||
    //    labelAddition.Bounds.Contains(new Point(curPos.X+pointSettings.X, curPos.Y + pointSettings.Y)))
    //    return;
    //  AdditionVisible = false;
    //}

    private void cbViewType_SelectedIndexChanged(object sender, EventArgs e)
    {
      _viewType = (ViewType)cbViewType.SelectedIndex;
      Process();
      Draw();
    }

    private void chbFixWindow_CheckedChanged(object sender, EventArgs e)
    {
      if (chbFixWindow.Checked)
      {
        numTimeFrom.Maximum = numTimeTo.Maximum - MinTimeRange;
        numFreqFrom.Maximum = numFreqTo.Maximum - MinFreqRange;
        numTimeTo.Minimum = numTimeFrom.Minimum + MinTimeRange;
        numFreqTo.Minimum = numFreqFrom.Minimum + MinFreqRange;
      }
      else
      {
        numTimeFrom.Maximum = numTimeTo.Value - MinTimeRange;
        numFreqFrom.Maximum = numFreqTo.Value - MinFreqRange;
        numTimeTo.Minimum = numTimeFrom.Value + MinTimeRange;
        numFreqTo.Minimum = numFreqFrom.Value + MinFreqRange;
      }
    }
    #endregion

    private void btSettings_Click(object sender, EventArgs e)
    {
      panelSettings.Visible = !panelSettings.Visible;
    }
  }
}
