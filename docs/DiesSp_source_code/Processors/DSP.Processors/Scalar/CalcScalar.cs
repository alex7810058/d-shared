using System;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Common;
using DSP.SupportServices;

namespace DSP.Processors.Scalar
{
  /// <summary> Расчет скаляров </summary>
  public class CalcScalar : ProcessorBase
  {
    #region Consts
    public const string ScalarModeParameter = "ScalarMode";
    public const string FilterTypeParameter = "FilterType";
    public const string OrderParameter = "Order";
    public const string LowFreqParameter = "LowFreq";
    public const string HighFreqParameter = "HighFreq";
    private const int OrderDefault = 5;
    private const double LowFreqDefault = 5000.0;
    private const double HighFreqDefault = 10000.0;
    #endregion

    #region Constructors
    public CalcScalar(ILogger logger) : base(logger)
    {
      ScalarMode = ScalarMode.Undefined;
      FilterType = FilterType.Bessel;
      Order = OrderDefault;
      LowFreq = LowFreqDefault;
      HighFreq = HighFreqDefault;
    }

    public CalcScalar(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Расчет скаляров"; } }
    public override int ImageIndex { get { return 0; } }
    public override DspType DspType { get { return DspType.Scalar; } }
    public override string ShortDescr { get { return "Склр"; } }
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new CalcScalarDlg(ScalarMode, FilterType, Order, LowFreq, HighFreq); } }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {ScalarModeParameter, ScalarMode},
          {FilterTypeParameter, FilterType},
          {OrderParameter, Order},
          {LowFreqParameter, LowFreq},
          {HighFreqParameter, HighFreq}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1} {2:f0}-{3:f0}Гц", ProcName, ScalarMode.Caption(), LowFreq, HighFreq); }
    }
    #endregion

    #region Parameters
    /// <summary> Тип скаляра </summary>
    public ScalarMode ScalarMode { get; private set; }

    /// <summary> Тип фильтра </summary>
    public FilterType FilterType { get; private set; }

    /// <summary> Порядок фильтра </summary>
    public int Order { get; private set; }

    /// <summary> Нижняя частота </summary>
    public double LowFreq { get; private set; }

    /// <summary> Верхняя частота </summary>
    public double HighFreq { get; private set; }

    /// <summary> Мат.ожидание </summary>
    public double ExpectedValue { get; private set; }
    
    /// <summary> Среднеквадратическое значение</summary>
    public double Rms { get; private set; }
    
    /// <summary> Эксцесс </summary>
    public double Excess { get; private set; }

    /// <summary> Пик-фактор </summary>
    public double PeakFactor { get; private set; }

    /// <summary> Пик </summary>
    public double Peak { get; private set; }
    
    /// <summary> Размах </summary>
    public double Scope { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(ScalarModeParameter, out tmp))
        ScalarMode = tmp.ToEnum<ScalarMode>();
      if (dict.TryGetValue(FilterTypeParameter, out tmp))
        FilterType = Convert.ToString(tmp).ToFilterType();
      if (dict.TryGetValue(OrderParameter, out tmp))
        Order = Convert.ToInt32(tmp);
      if (dict.TryGetValue(LowFreqParameter, out tmp))
        LowFreq = Convert.ToDouble(tmp);
      if (dict.TryGetValue(HighFreqParameter, out tmp))
        HighFreq = Convert.ToDouble(tmp);
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public override void GetParametersFromRoute(Route route)
    {
      ScalarMode = route.ToScalarMode();
      Order = 0;
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (CalcScalarDlg)dialog;
      ScalarMode = dlg.ScalarMode;
      FilterType = dlg.FilterType;
      Order = dlg.Order;
      LowFreq = dlg.LowFreq;
      HighFreq = dlg.HighFreq;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    private double ValueByScalarMode(ScalarMode mode)
    {
      switch (mode)
      {
        case ScalarMode.ExpectedValue:  return ExpectedValue;
        case ScalarMode.Rms:            return Rms;
        case ScalarMode.Excess:         return Excess;
        case ScalarMode.PeakFactor:     return PeakFactor;
        case ScalarMode.Peak:           return Peak;
        case ScalarMode.Scope:          return Scope;
        /*case ScalarMode.Undefined:*/  default: return -1.0;
      }
    }

    /// <summary> Проверка типа выходных данных </summary>
    public override bool CanProduce(AcsMode mode)
    {
      return ScalarMode.ToAcsMode() == mode;
    }


    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      double Sqr(double d)
      {
        return d * d;
      }

      if (Order != 0)
      {
        var dict = new DataDictionary
        {
          {Filter.FilterModeParameter, FilterMode.BandPass},
          {Filter.FilterTypeParameter, FilterType},
          {Filter.OrderParameter, Order},
          {Filter.LowFreqParameter, LowFreq},
          {Filter.HighFreqParameter, HighFreq}
        };
        new Filter(dict, _logger).Start(_series);
      }
      var data = _series.YValues;
      var len = data.Length;
      // мат.ожидание
      ExpectedValue = data.Average();
      // среднеквадратическое значение (с центровкой сигнала)
      Rms = Math.Sqrt(data.Sum(d => Sqr(d - ExpectedValue)) / len);
      // эксцесс
      Excess = data.Sum(d => Math.Pow(d - ExpectedValue, 4.0)) / (Math.Pow(Rms, 4.0) * len) - 3;
      // пик
      Peak = data.Max(Math.Abs);
      // пик-фактор
      PeakFactor = Peak / Rms;
      // размах
      Scope = data.Max() - data.Min();
      if (ScalarMode.Undefined != ScalarMode)
        _series.CreateScalar(ScalarMode.ToAcsMode(), 0.0, ValueByScalarMode(ScalarMode)).CopyTo(_series);
      return true;
    }

    public override IProcessor Copy()
    {
      return new CalcScalar(Parameters, _logger);
    }
    #endregion
  }
}
