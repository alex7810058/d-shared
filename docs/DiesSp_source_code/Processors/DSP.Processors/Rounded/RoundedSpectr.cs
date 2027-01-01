using System;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;

namespace DSP.Processors.Rounded
{
  /// <summary> Расчет спектра огибающей из маршрута </summary>
  public class RoundedSpectr : ProcessorBase
  {
    #region Consts
    private const string WrongFilterFreq = "Частота фильтра {0} Гц выше частоты сигнала {1} Гц";

    public const string BandPassFreqParameter = "BandPassFreq";
    public const string BandOrderParameter = "BandOrder";
    public const string AllowCenterParameter = "AllowCenter";
    public const string AllowLowFilterParameter = "AllowLowFilter";
    public const string FilterOrderParameter = "FilterOrder";
    public const string AllowDecimateParameter = "AllowDecimate";
    public const string AllowZeroFillParameter = "AllowZeroFill";
    public const string AllowHannWindowParameter = "AllowHannWindow";
    public const string SpectrInfoParameter = "SpectrInfo";

    private const int BandPassFreqDefault = 0;
    private const int BandOrderDefault = 6;
    private const bool AllowCenterDefault = true;
    private const bool AllowLowFilterDefault = true;
    private const int FilterOrderDefault = 6;
    private const bool AllowDecimateDefault = true;
    private const bool AllowZeroFillDefault = true;
    private const bool AllowHannWindowDefault = true;
    private const SpectrInfo SpectrInfoDefault = null;

    public const double BandPassWidth = 1.125;
    #endregion

    #region Constructors
    public RoundedSpectr(ILogger logger) : base(logger)
    {
      BandPassFreq = BandPassFreqDefault;
      BandOrder = BandOrderDefault;
      AllowCenter = AllowCenterDefault;
      AllowLowFilter = AllowLowFilterDefault;
      FilterOrder = FilterOrderDefault;
      AllowDecimate = AllowDecimateDefault;
      AllowZeroFill = AllowZeroFillDefault;
      AllowHannWindow = AllowHannWindowDefault;
      SpectrInfo = SpectrInfoDefault;
    }

    public RoundedSpectr(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Спектр огибающей"; } }
    public override int ImageIndex { get { return 0; } }
    public override DspType DspType { get { return DspType.Rounded; } }
    public override string ShortDescr { get { return "Сп.Огиб"; } }
    
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg
    {
      get
      {
        return new RoundedSpectrDlg(BandPassFreq, BandOrder, AllowCenter, AllowLowFilter,
          FilterOrder, AllowDecimate, AllowZeroFill, AllowHannWindow, SpectrInfo);
      }
    }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {BandPassFreqParameter, BandPassFreq},
          {BandOrderParameter, BandOrder},
          {AllowCenterParameter, AllowCenter},
          {AllowLowFilterParameter, AllowLowFilter},
          {FilterOrderParameter, FilterOrder},
          {AllowDecimateParameter, AllowDecimate},
          {AllowZeroFillParameter, AllowZeroFill},
          {AllowHannWindowParameter, AllowHannWindow},
          {SpectrInfoParameter, SpectrInfo}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0} : {1}, фильтр {2} Гц", ProcName,
        SpectrInfo == null ? "Нет" : SpectrInfo.UpperFreq + " Гц", BandPassFreq); }
    }
    #endregion
    
    #region Parameters
    /// <summary> Центральная частота полосового фильтра </summary>
    public int BandPassFreq { get; private set; }

    /// <summary> Порядок полосового фильтра </summary>
    public int BandOrder { get; private set; }

    /// <summary> Применение центрирования </summary>
    public bool AllowCenter { get; private set; }

    /// <summary> Применение фильтра низких частот </summary>
    public bool AllowLowFilter { get; private set; }

    /// <summary> Порядок фильтра низких частот </summary>
    public int FilterOrder { get; private set; }

    /// <summary> Применение децимации </summary>
    public bool AllowDecimate { get; private set; }

    /// <summary> Применение дозаполнения сигнала нулями </summary>
    public bool AllowZeroFill { get; private set; }

    /// <summary> Применение окна Ханна </summary>
    public bool AllowHannWindow { get; private set; }

    /// <summary> Настройки вычисляемого спектра </summary>
    public SpectrInfo SpectrInfo { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      if (dict.TryGetValue(BandPassFreqParameter, out var tmp))
        BandPassFreq = Convert.ToInt32(tmp);
      if (dict.TryGetValue(BandOrderParameter, out tmp))
        BandOrder = Convert.ToInt32(tmp);
      if (dict.TryGetValue(AllowCenterParameter, out tmp))
        AllowCenter = Convert.ToBoolean(tmp);
      if (dict.TryGetValue(AllowLowFilterParameter, out tmp))
        AllowLowFilter = Convert.ToBoolean(tmp);
      if (dict.TryGetValue(FilterOrderParameter, out tmp))
        FilterOrder = Convert.ToInt32(tmp);
      if (dict.TryGetValue(AllowDecimateParameter, out tmp))
        AllowDecimate = Convert.ToBoolean(tmp);
      if (dict.TryGetValue(AllowZeroFillParameter, out tmp))
        AllowZeroFill = Convert.ToBoolean(tmp);
      if (dict.TryGetValue(AllowHannWindowParameter, out tmp))
        AllowHannWindow = Convert.ToBoolean(tmp);
      SpectrInfo sp = null;
      if (dict.TryGetValue(SpectrInfoParameter, out tmp))
        sp = tmp as SpectrInfo;
      if (sp != null) SpectrInfo = sp;
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public override void GetParametersFromRoute(Route route)
    {
      BandPassFreq = route.FilterFreq;
      if (BandPassFreq < 100) BandPassFreq *= 1000;
      SpectrInfo = new SpectrInfo(route.UpperFreq, route.Size, route.NumAvg);
    }
    
    /// <summary> Получение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (RoundedSpectrDlg)dialog;
      BandPassFreq = dlg.BandPassFreq;
      BandOrder = dlg.BandOrder;
      AllowCenter = dlg.AllowCenter;
      AllowLowFilter = dlg.AllowLowFilter;
      FilterOrder = dlg.FilterOrder;
      AllowDecimate = dlg.AllowDecimate;
      AllowZeroFill = dlg.AllowZeroFill;
      AllowHannWindow = dlg.AllowHannWindow;
      SpectrInfo = dlg.SpectrInfo;
    }
    
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }
    
    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var success = (BandPassFreq <= _series.Frequency);
      if (!success) {
        _logger.WriteError(string.Format(WrongFilterFreq, BandPassFreq, _series.Frequency), ProcName);
      }
      else {
        var series = _series.Copy();
        success = (!AllowCenter || new Center(_logger).Start(series))
                  && UseBandFilter(series)
                  && new LinearDetect(_logger).Start(series)
                  && UseOrdSpectr(series)
                  && new Normalize(_logger).Start(series);
        if (success)
          series.CopyTo(_series);
      }
      return success;
    }

    /// <summary> Применение полосового фильтра </summary>
    private bool UseBandFilter(AcsSeries series)
    {
      FilterBandModeExtensions.ToBorderMode(BandPassFreq, BandPassWidth, out var lowFreq, out var highFreq);
      var dict = new DataDictionary
      {
        {Filter.FilterModeParameter, FilterMode.BandPass},
        {Filter.OrderParameter, BandOrder},
        {Filter.LowFreqParameter, lowFreq},
        {Filter.HighFreqParameter, highFreq}
      };
      return new Filter(dict, _logger).Start(series);
    }

    /// <summary> Применение расчета спектра </summary>
    private bool UseOrdSpectr(AcsSeries series)
    {
      var dict = new DataDictionary
      {
        {OrdSpectr.AllowCenterParameter, false},
        {OrdSpectr.AllowLowFilterParameter, AllowLowFilter},
        {OrdSpectr.FilterOrderParameter, FilterOrder},
        {OrdSpectr.AllowDecimateParameter, AllowDecimate},
        {OrdSpectr.AllowZeroFillParameter, AllowZeroFill},
        {OrdSpectr.AllowHannWindowParameter, AllowHannWindow},
        {OrdSpectr.SpectrInfoParameter, SpectrInfo}
      }; 
      return new OrdSpectr(dict, _logger).Start(series);
    }

    public override IProcessor Copy()
    {
      return new RoundedSpectr(Parameters, _logger);
    }
    #endregion
  }
}
