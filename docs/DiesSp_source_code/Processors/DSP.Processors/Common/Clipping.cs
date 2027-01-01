using System;
using System.Diagnostics;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Scalar;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  public class Clipping : ProcessorBase
  {
    #region Consts
    public const string ClippingTypeParameter = "ClippingType";
    public const string FilterTypeParameter = "FilterType";
    public const string OrderParameter = "Order";
    public const string LowFreqParameter = "LowFreq";
    public const string HighFreqParameter = "HighFreq";
    public const string SetpointTypeParameter = "SetpointType";
    public const string SetpointParameter = "Setpoint";
    public const string NormParameter = "Norm";

    private const ClippingType ClippingTypeDefault = ClippingType.Count;
    private const FilterType FilterTypeDefault = FilterType.Bessel;
    private const int OrderDefault = 6;
    private const double LowFreqDefault = 1000.0;
    private const double HighFreqDefault = 2000.0;
    private const SetpointType SetpointTypeDefault = SetpointType.Relative;
    private const double SetpointDefault = 1.0;
    private const double NormDefault = 1.0;

    private const string OutOfFreqRangeMsg = "Частота сигнала {0} Гц не выше частоты полосовой фильтрации {1} Гц";

    private const double Epsilon = double.Epsilon;
    #endregion

    #region Constructors
    public Clipping(ILogger logger) : base(logger)
    {
      ClippingType = ClippingTypeDefault;
      FilterType = FilterTypeDefault;
      BandOrder = OrderDefault;
      LowFreq = LowFreqDefault;
      HighFreq = HighFreqDefault;
      SetpointType = SetpointTypeDefault;
      Setpoint = SetpointDefault;
      Norm = NormDefault;
    }

    public Clipping(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Клиппирование"; } }
    public override int ImageIndex { get { return 6; } }
    public override DspType DspType { get { return DspType.Scalar; } }
    public override string ShortDescr { get { return this.ShortDescr(); } }
    public override string Description { get { return this.ShortDescr(); } }
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg
    {
      get { return new ClippingDlg(ClippingType, FilterType, BandOrder, 
        LowFreq, HighFreq, SetpointType, Setpoint, Norm); }
    }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {ClippingTypeParameter, ClippingType},
          {FilterTypeParameter, FilterType},
          {OrderParameter, BandOrder},
          {LowFreqParameter, LowFreq},
          {HighFreqParameter, HighFreq},
          {SetpointTypeParameter, SetpointType},
          {SetpointParameter, Setpoint},
          {NormParameter, Norm}
        };
      }
      set { ExtractParameters(value); }
    }
    #endregion

    #region Parameters
    public ClippingType ClippingType { get; set; }
    public FilterType FilterType { get; set; }
    public int BandOrder { get; set; }
    public double LowFreq { get; set; }
    public double HighFreq { get; set; }   
    public SetpointType SetpointType { get; set; }
    public double Setpoint { get; set; }
    public double Norm { get; set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(ClippingTypeParameter, out tmp))
        ClippingType = (ClippingType)Convert.ToInt32(tmp);
      if (dict.TryGetValue(FilterTypeParameter, out tmp))
        FilterType = (FilterType)Convert.ToInt32(tmp);
      if (dict.TryGetValue(OrderParameter, out tmp))      
        BandOrder = Convert.ToInt32(tmp);
      if (dict.TryGetValue(LowFreqParameter, out tmp))
        LowFreq = Convert.ToDouble(tmp);
      if (dict.TryGetValue(HighFreqParameter, out tmp))
        HighFreq = Convert.ToDouble(tmp);
      if (dict.TryGetValue(SetpointTypeParameter, out tmp))
        SetpointType = (SetpointType)Convert.ToInt32(tmp);
      if (dict.TryGetValue(SetpointParameter, out tmp))
        Setpoint = Convert.ToDouble(tmp);
      if (dict.TryGetValue(NormParameter, out tmp))
        Norm = Convert.ToDouble(tmp);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (ClippingDlg)dialog;
      ClippingType = dlg.ClippingType;
      FilterType = dlg.FilterType;
      BandOrder = dlg.BandOrder;
      LowFreq = dlg.LowFreq;
      HighFreq = dlg.HighFreq;
      SetpointType = dlg.SetpointType;
      Setpoint = dlg.Setpoint;
      Norm = dlg.Norm;      
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSignal(series);
    }

    /// <summary> Проверка типа выходных данных </summary>
    public override bool CanProduce(AcsMode mode)
    {
      return ToAcsMode(ClippingType) == mode;
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      double Sqr(double d)
      {
        return d * d;
      }

      if (_series.Frequency <= LowFreq)
      {
        _logger.WriteError(string.Format(OutOfFreqRangeMsg, _series.Frequency, LowFreq), ProcName);
        return false;
      }
      var dict = new DataDictionary
      {
        { Filter.FilterTypeParameter, FilterType },
        { Filter.FilterModeParameter, FilterMode.BandPass },
        { Filter.OrderParameter, BandOrder },
        { Filter.LowFreqParameter, LowFreq },
        { Filter.HighFreqParameter, HighFreq }
      };
      var filter = new Filter(dict, _logger);
      var series = _series.Copy();
      filter.Start(series);
      new Center(_logger).Start(series);
      var border = Setpoint;
      if (border < Epsilon) border = Epsilon;
      if (SetpointType == SetpointType.Relative)
      {
        var data = _series.YValues;
        var len = data.Length;
        // мат.ожидание
        var expected = data.Average();
        // среднеквадратическое отклонение
        var sigma = Math.Sqrt(data.Sum(d => Sqr(d - expected)) / len);
        border *= sigma;
      }
      var exceeds = series.YValues.Where(y => Math.Abs(y) > border).ToList();
      var exceedCount = exceeds.Count();
      switch (ClippingType)
      {
        case ClippingType.Count:
          _series.CreateScalar(AcsMode.ClippingCount, 0.0, exceedCount * Norm).CopyTo(_series);
          return true;
        case ClippingType.Energy:
          _series.CreateScalar(AcsMode.ClippingEnergy, 0.0, exceedCount * exceeds.Sum(y => Math.Abs(y)) / border * Norm)
            .CopyTo(_series);
          return true;
        default: return false;
      }
    }

    private AcsMode ToAcsMode(ClippingType type)
    {
      switch (ClippingType) {
      case ClippingType.Count: return AcsMode.ClippingCount;
      case ClippingType.Energy: return AcsMode.ClippingEnergy;
      }
      Debug.Assert(false);
      return AcsMode.ClippingCount;
    }

    public override IProcessor Copy()
    {
      return new Clipping(Parameters, _logger);
    }
    #endregion
  }
}
