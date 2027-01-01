using System;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using Dew.Signal;
using Dew.Signal.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Фильтрация сигнала </summary>
  public class Filter : ProcessorBase
  {
    #region Consts
    public const string FilterTypeParameter = "FilterType";
    public const string FilterModeParameter = "FilterMode";
    public const string OrderParameter = "Order";
    public const string FilterBandModeParameter = "FilterBandMode";
    public const string LowFreqParameter = "LowFreq";
    public const string HighFreqParameter = "HighFreq";

    private const FilterType FilterTypeDefault = FilterType.Butter;
    private const FilterMode FilterModeDefault = FilterMode.LowPass;
    private const int OrderDefault = 6;
    private const FilterBandMode FilterBandModeDefault = FilterBandMode.Border;
    private const double LowFreqDefault = 1000.0;
    private const double HighFreqDefault = 2000.0;
    #endregion

    #region Constructors
    public Filter(ILogger logger) : base(logger)
    {
      FilterType = FilterTypeDefault;
      FilterMode = FilterModeDefault;
      Order = OrderDefault;
      FilterBandMode = FilterBandModeDefault;
      LowFreq = LowFreqDefault;
      HighFreq = HighFreqDefault;
    }

    public Filter(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Фильтрация"; } }
    public override int ImageIndex { get { return 5; } }
    public override string ShortDescr { get { return this.ShortDescr(); } }
    public override string Description { get { return this.Descr(); } }

    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg
    {
      get { return new FilterDlg(FilterType, FilterMode, Order, FilterBandMode, LowFreq, HighFreq); }
    }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {FilterTypeParameter, FilterType},
          {FilterModeParameter, FilterMode},
          {OrderParameter, Order},
          {FilterBandModeParameter, FilterBandMode},
          {LowFreqParameter, LowFreq},
          {HighFreqParameter, HighFreq}
        };
      }
      set { ExtractParameters(value); }
    }
    #endregion

    #region Parameters
    /// <summary> Тип фильтра </summary>
    public FilterType FilterType { get; private set; }

    /// <summary> Режим фильтра </summary>
    public FilterMode FilterMode { get; private set; }
    
    /// <summary> Порядок фильтра </summary>
    public int Order { get; private set; }

    /// <summary> Метод задания полосы </summary>
    public FilterBandMode FilterBandMode { get; private set; }

    /// <summary> Нижняя частота </summary>
    public double LowFreq { get; private set; }

    /// <summary> Верхняя частота </summary>
    public double HighFreq { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(FilterTypeParameter, out tmp))
        FilterType = Convert.ToString(tmp).ToFilterType();
      if (dict.TryGetValue(FilterModeParameter, out tmp))
        FilterMode = Convert.ToString(tmp).ToFilterMode();
      if (dict.TryGetValue(OrderParameter, out tmp))
        Order = Convert.ToInt32(tmp);
      if (dict.TryGetValue(FilterBandModeParameter, out tmp))
        FilterBandMode = (FilterBandMode)Convert.ToInt32(tmp);
      if (dict.TryGetValue(LowFreqParameter, out tmp))
        LowFreq = Convert.ToDouble(tmp);
      if (dict.TryGetValue(HighFreqParameter, out tmp))
        HighFreq = Convert.ToDouble(tmp);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (FilterDlg)dialog;
      FilterType = dlg.FilterType;
      FilterMode = dlg.FilterMode;
      Order = dlg.Order;
      FilterBandMode = dlg.FilterBandMode;
      LowFreq = dlg.LowFreq;
      HighFreq = dlg.HighFreq;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSignal(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
       var sampleRate = (int) (_series.Frequency*_series.DevType.Freq2Rate());
      if (FilterMode == FilterMode.BandPass)
      {
        DoFiltering(FilterType, FilterMode.LowPass, FilterMode.LowPass.GetFilterFreqs(LowFreq, HighFreq, sampleRate));
        DoFiltering(FilterType, FilterMode.HighPass, FilterMode.HighPass.GetFilterFreqs(LowFreq, HighFreq, sampleRate));
        _series.FilterFreq = (int)Math.Sqrt(LowFreq * HighFreq);  // частота центра полосы записывается в серию
        return true;
      }
      DoFiltering(FilterType, FilterMode, FilterMode.GetFilterFreqs(LowFreq, HighFreq, sampleRate));
      return true;
    }

    /// <summary> Непосредственно фильтрация </summary>
    private void DoFiltering(FilterType filterType, FilterMode filterMode, double[] filterFreqs)
    {
      var iirState = new TIirState();
      TVec fIn, fOut, num, den;
      MtxVec.CreateIt(out fIn, out fOut, out num, out den); // создаем 4 вектора  
      try
      {
        var length = _series.YValues.Length;
        fIn.Length = length;
        fOut.Length = length;
        // Создаем фильтр
        DesignFilter(filterType, Order, filterFreqs, filterMode.ToDewFilterType(), false, num, den,
              TIirFrequencyTransform.ftStateSpaceAnalog);
        // инициализация фильтра ("num" - числитель, "den" - знаменатель передаточной функции)
        SignalUtils.IirInit(num, den, ref iirState, false);
        fIn.CopyFromArray(_series.YValues, 0, 0, length); // Копируем для фильтрации
        // фильтруем, результат помещается в fOut
        SignalUtils.IirFilter(fIn, fOut, ref iirState);
        var result = new double[length];
        fOut.CopyToArray(ref result, 0, 0, length);
        _series.YValues = result;
      }
      finally
      {
        SignalUtils.IirFree(ref iirState);
        MtxVec.FreeIt(ref fIn, ref fOut, ref num, ref den);
      }
    }

    private double DesignFilter(FilterType type,
      int order, double[] filterFreqs, TFilterType tFilterType, bool b, TVec num, TVec den, TIirFrequencyTransform tIirFt)
    {
      switch (type)
      {
        case FilterType.Bessel: return IIRFilters.BesselFilter(order, filterFreqs, tFilterType, b, num, den, tIirFt);
        /*case FilterType.Butter:*/
        default: return IIRFilters.ButterFilter(order, filterFreqs, tFilterType, b, num, den, tIirFt);
      }
    }

    public override IProcessor Copy()
    {
      return new Filter(Parameters, _logger);
    }
    #endregion
  }
}
