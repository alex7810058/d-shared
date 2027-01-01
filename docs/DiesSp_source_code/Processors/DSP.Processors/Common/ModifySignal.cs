using System;
using System.Diagnostics;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary>Обрезка, децимация сигнала</summary>
  public class ModifySignal : ProcessorBase
  {
    #region Consts
    private const string NeedZeroFill = "Требуется дозаполнить нулями до {0} точек, но операция запрещена";
    private const string UpperFreqTooBig = "Частота спектра {0} выше частоты сигнала {1}";
    public const string FreqParameter = "Freq";
    public const string LengthParameter = "Length";
    
    private const int FreqDefault = 1000;
    private const int LengthDefault = 800;
    #endregion

    #region Constructors

    public ModifySignal(ILogger logger) : base(logger)
    {
      Freq = FreqDefault;
      Length = LengthDefault;
    }

    public ModifySignal(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }

    #endregion

    #region Properties

    public override string ProcName { get { return "Расчет сигнала"; } }
    public override int ImageIndex { get { return 1; } }
    public override string ShortDescr { get { return "Сиг"; } } 
  
    public override DspType DspType { get { return DspType.Common; } }
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg 
    {
      get
      {
        return new ModifySignalDlg(Freq, Length);
      }
    }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {FreqParameter, Freq},
          {LengthParameter, Length}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0} : {1}", ProcName, Freq); }
    }

    #endregion

    #region Parameters
    /// <summary> Частота сигнала </summary>
    public int Freq { get; private set; }

    /// <summary> Длина сигнала </summary>
    public int Length { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(FreqParameter, out tmp))
        Freq = Convert.ToInt32(tmp);
      if (dict.TryGetValue(LengthParameter, out tmp))
        Length = Convert.ToInt32(tmp);
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public override void GetParametersFromRoute(Route route)
    {
      Freq = route.UpperFreq;
      Length = route.Size;
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (ModifySignalDlg) dialog;
      Freq = dlg.Freq;
      Length = dlg.Length;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var success = CheckFrequency();
      if (success) {
        var regionSize = (_series.Frequency / Freq * Length);
        success = (regionSize <= _series.YValues.Length);
        if (!success)
          _logger.WriteError(string.Format(NeedZeroFill, regionSize), ProcName);
      }
      if (success) {
        var signal = _series.Copy();
        new Center(_logger).Start(signal);
        UseDecimate(signal);
        if (Length < signal.YValues.Length) {
          var cutDict = new DataDictionary {
            {CutRegion.LeftPointParameter, 0},
            {CutRegion.RegionSizeParameter, Length}
          };
          new CutRegion(cutDict, _logger).Start(signal);
        }
        signal.CopyTo(_series);
      }
      return success;
    }

    /// <summary> Проверка частоты спектра </summary>
    private bool CheckFrequency()
    {
      var success = (Freq <= _series.Frequency);
      if (!success)
        _logger.WriteError(string.Format(UpperFreqTooBig, Freq, _series.Frequency), ProcName);
      return success;
    }

    /// <summary> Применение децимации </summary>
    private void UseDecimate(AcsSeries series)
    {
      var decCoef = series.Frequency / Freq;
      if (decCoef < 2) return;
      var dict = new DataDictionary {{Decimate.DecCoefParameter, decCoef}};
      new Decimate(dict, _logger).Start(series);
    }

    public override IProcessor Copy()
    {
      return new ModifySignal(Parameters, _logger);
    }
    #endregion
  }
}
