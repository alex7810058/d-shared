using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Common;
using DSP.SupportServices;

namespace DSP.Processors.Ordinary
{
  /// <summary> Расчет спектра из маршрута </summary>
  public class OrdSpectr : ProcessorBase
  {
    #region Consts
    private const string NeedZeroFill = "Требуется дозаполнить нулями до {0} точек, но операция запрещена";
    private const string UpperFreqTooBig = "Частота спектра {0} выше частоты сигнала {1}";
    public const string AllowCenterParameter = "AllowCenter";
    public const string AllowLowFilterParameter = "AllowLowFilter";
    public const string FilterOrderParameter = "FilterOrder";
    public const string AllowDecimateParameter = "AllowDecimate";
    public const string AllowZeroFillParameter = "AllowZeroFill";
    public const string AllowHannWindowParameter = "AllowHannWindow";
    public const string SpectrInfoParameter = "SpectrInfo";

    private const bool AllowCenterDefault = true;
    private const bool AllowLowFilterDefault = true;
    private const int FilterOrderDefault = 6;
    private const bool AllowDecimateDefault = true;
    private const bool AllowZeroFillDefault = true;
    private const bool AllowHannWindowDefault = true;
    private const SpectrInfo SpectrInfoDefault = null;

    #endregion

    #region Constructors

    public OrdSpectr(ILogger logger) : base(logger)
    {
      AllowCenter = AllowCenterDefault;
      AllowLowFilter = AllowLowFilterDefault;
      FilterOrder = FilterOrderDefault;
      AllowDecimate = AllowDecimateDefault;
      AllowZeroFill = AllowZeroFillDefault;
      AllowHannWindow = AllowHannWindowDefault;
      SpectrInfo = SpectrInfoDefault;
    }

    public OrdSpectr(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }

    #endregion

    #region Properties

    public override string ProcName { get { return "Прямой спектр"; } }
    public override int ImageIndex {get { return 12; } }
    public override string ShortDescr { get { return "Сп"; } } 
  
    public override DspType DspType { get { return DspType.Ordinary; } }
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg 
    {
      get
      {
        return new OrdSpectrDlg(AllowCenter, AllowLowFilter, FilterOrder, AllowDecimate,
          AllowZeroFill, AllowHannWindow, SpectrInfo);
      }
    }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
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
      get { return string.Format("{0} : {1}", ProcName, SpectrInfo == null ? "Нет" : SpectrInfo.UpperFreq + " Гц"); }
    }

    #endregion

    #region Parameters
    /// <summary> Применение центрирования </summary>
    public bool AllowCenter { get; private set; }

    /// <summary> Применение фильтра низких частот </summary>
    public bool AllowLowFilter { get; private set; }

    /// <summary> Порядок фильтра низких частот </summary>
    public int FilterOrder { get; private set; }

    /// <summary> Применение децимации </summary>
    public bool AllowDecimate { get; private set; }

    /// <summary> Применение дополнения сигнала нулями </summary>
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
      object tmp;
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
      SpectrInfo = new SpectrInfo(route.UpperFreq, route.Size, route.NumAvg);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (OrdSpectrDlg) dialog;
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
      if (null == SpectrInfo) // расчет максимального спектра
      {
        if (AllowCenter) new Center(_logger).Start(_series);
        UseLowFilter(_series, null);
        UseHannWindow(_series);
        GetSpectr(_series);
        return true;
      }
      if (!CheckFrequency() || !CheckLength()) return false;
      var signal = _series.Copy();
      if (AllowCenter) new Center(_logger).Start(signal);
      UseLowFilter(signal, SpectrInfo.UpperFreq);
      UseDecimate(signal);
      GetAveragedSpectr(signal, SpectrInfo, out var spectr);
      GetCutSpectr(spectr, SpectrInfo);
      spectr.CopyTo(_series);
      return true;
    }

    /// <summary> Проверка частоты спектра </summary>
    private bool CheckFrequency()
    {
      var success = (SpectrInfo.UpperFreq <= _series.Frequency);
      if (!success)
        _logger.WriteError(string.Format(UpperFreqTooBig, SpectrInfo.UpperFreq, _series.Frequency), ProcName);
      return success;
    }

    private bool CheckLength()
    {
      var regionSize = _series.Rate * SpectrInfo.Length / SpectrInfo.UpperFreq;
      var success = (AllowZeroFill || regionSize <= _series.YValues.Length);
      if (!success)
        _logger.WriteError(string.Format(NeedZeroFill, regionSize), ProcName);
      return success;
    }

    /// <summary> Расчет спектра </summary>
    private AcsSeries GetSpectr(AcsSeries series)
    {
      var proc = new CalcSpectr(_logger);
      proc.Start(series);
      return series;
    }

    /// <summary> Расчет усредненного спектра  </summary>
    private void GetAveragedSpectr(AcsSeries signal, SpectrInfo spInfo, out AcsSeries spectr)
    {
      var resultList = new List<AcsSeries>();
      var regionSize = (int) (spInfo.Length*signal.Frequency*signal.DevType.Freq2Rate()/spInfo.UpperFreq);
        // размер сигнала на один спектр
      if (spInfo.NumAverages == 1)
      {
        spectr = signal.Copy();
        CreateRegion(spectr, 0, regionSize);
        GetSpectr(spectr);
        spectr.NumAvg = spInfo.NumAverages;
        return;
      }
      for (var i = 0; i < spInfo.NumAverages; i++)
      {
        var cutSignal = signal.Copy();
        var leftPoint = (i*cutSignal.YValues.Length/spInfo.NumAverages); // левая точка
        CreateRegion(cutSignal, leftPoint, regionSize);
        resultList.Add(GetSpectr(cutSignal)); // расчет спектра и добавление в список на усреднение
      }
      spectr = resultList[0].Copy();
      for (var i = 0; i < spectr.YValues.Length; i++) // усредняем
        spectr.YValues[i] = resultList.Select(sp => sp.YValues[i]).Average();
      spectr.NumAvg = spInfo.NumAverages;
    }

    /// <summary> подготовка сигнала с учетом усреднения </summary>
    private void CreateRegion(AcsSeries signal, int leftPoint, int regionSize)
    {
      var length = signal.YValues.Length;
      if (leftPoint != 0)
      {
        var tmp = new double[length];
        for (var i = 0; i < length; i++)
          tmp[i] = signal.YValues[(leftPoint + i)%length];
        signal.YValues = tmp;
      }
      if (regionSize < length)
      {
        var cutDict = new DataDictionary
        {
          {CutRegion.LeftPointParameter, 0},
          {CutRegion.RegionSizeParameter, regionSize}
        };
        new CutRegion(cutDict, _logger).Start(signal);
      }
      if (!AllowHannWindow && regionSize == length) return;
      // центровка
      var center = new Center(_logger);
      center.Start(signal);
      // окно Ханна
      UseHannWindow(signal);
      // заполнение 0
      if (regionSize != length)
        UseZeroFill(signal, regionSize);
      // восстановление в положение до центровки
      new OffsetY(new DataDictionary { { OffsetY.OffsetParameter, center.Average } }, _logger).Start(signal);
    }

    /// <summary> Подрезание спектра </summary>
    private void GetCutSpectr(AcsSeries spectr, SpectrInfo spInfo)
    {
      var length = spInfo.Length + 1;
      if (length == spectr.YValues.Length) return;
      UseCutRegion(spectr, 0, length);
      spectr.Frequency = spInfo.UpperFreq;
    }

    /// <summary> Применение фильтра </summary>
    private void UseLowFilter(AcsSeries signal, int? upperFreq)
    {
      if (!AllowLowFilter) return;
      var dict = new DataDictionary
      {
        {Filter.FilterModeParameter, FilterMode.LowPass},
        {Filter.HighFreqParameter, upperFreq ?? signal.Frequency},
        {Filter.OrderParameter, FilterOrder}
      };
      new Filter(dict, _logger).Start(signal);
    }

    /// <summary> Применение децимации </summary>
    private void UseDecimate(AcsSeries series)
    {
      var decCoef = series.Frequency / SpectrInfo.UpperFreq;
      if (!AllowDecimate || decCoef < 2) return;
      var dict = new DataDictionary {{Decimate.DecCoefParameter, decCoef}};
      new Decimate(dict, _logger).Start(series);
    }

    /// <summary> Применение вырезания области </summary>
    private void UseCutRegion(AcsSeries series, int leftPoint, int regionSize)
    {
      var dict = new DataDictionary
      {
        {CutRegion.LeftPointParameter, leftPoint},
        {CutRegion.RegionSizeParameter, regionSize}
      };
      new CutRegion(dict, _logger).Start(series);
    }

    /// <summary> Применение окна Ханна </summary>
    private void UseHannWindow(AcsSeries series)
    {
      if (!AllowHannWindow) return;
      new HannWindow(_logger).Start(series);
    }

    /// <summary> Применение дополнения нулями  </summary>
    private void UseZeroFill(AcsSeries series, int regionSize)
    {
      var zeroDict = new DataDictionary { { ZeroFill.FullSizeParameter, regionSize } };
      new ZeroFill(zeroDict, _logger).Start(series);
    }

    public override IProcessor Copy()
    {
      return new OrdSpectr(Parameters, _logger);
    }
    #endregion
  }
}
