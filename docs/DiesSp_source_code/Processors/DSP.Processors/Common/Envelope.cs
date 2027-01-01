using System;
using System.Diagnostics;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Расчет огибающей из маршрута </summary>
  public class Envelope : ProcessorBase
  {
    #region Consts
    private const string WrongFilterFreq = "Частота фильтра {0} Гц выше частоты сигнала {1} Гц";

    public const string BandPassFreqParameter = "BandPassFreq";
    public const string BandOrderParameter = "BandOrder";
    public const string AllowCenterParameter = "AllowCenter";

    private const int BandPassFreqDefault = 0;
    private const int BandOrderDefault = 6;
    private const bool AllowCenterDefault = true;

    public const double BandPassWidth = 1.125;
    #endregion

    #region Constructors
    public Envelope(ILogger logger) : base(logger)
    {
      BandPassFreq = BandPassFreqDefault;
      BandOrder = BandOrderDefault;
      AllowCenter = AllowCenterDefault;
    }

    public Envelope(DataDictionary dict, ILogger logger)
      : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Огибающая"; } }
    public override int ImageIndex { get { return 0; } }
    public override DspType DspType { get { return DspType.Common; } }
    public override string ShortDescr { get { return "Огиб"; } }

    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg
    {
      get
      {
        return new EnvelopeDlg(BandPassFreq, BandOrder, AllowCenter);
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
          {AllowCenterParameter, AllowCenter}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get
      {
        return string.Format("{0} : фильтр {1} Гц", ProcName, BandPassFreq);
      }
    }
    #endregion

    #region Parameters
    /// <summary> Центральная частота полосового фильтра </summary>
    public int BandPassFreq { get; private set; }

    /// <summary> Порядок полосового фильтра </summary>
    public int BandOrder { get; private set; }

    /// <summary> Применение центрирования </summary>
    public bool AllowCenter { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(BandPassFreqParameter, out tmp))
        BandPassFreq = Convert.ToInt32(tmp);
      if (dict.TryGetValue(BandOrderParameter, out tmp))
        BandOrder = Convert.ToInt32(tmp);
      if (dict.TryGetValue(AllowCenterParameter, out tmp))
        AllowCenter = Convert.ToBoolean(tmp);
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public override void GetParametersFromRoute(Route route)
    {
      BandPassFreq = route.FilterFreq;
      if (BandPassFreq < 100) BandPassFreq *= 1000;
    }

    /// <summary> Получение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (EnvelopeDlg)dialog;
      BandPassFreq = dlg.BandPassFreq;
      BandOrder = dlg.BandOrder;
      AllowCenter = dlg.AllowCenter;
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
                  && CalcEnvSignal(series);
        if (success)
          series.CopyTo(_series);
      }
      return success;
    }

    private bool CalcEnvSignal(AcsSeries series)
    {
      var length = series.YValues.Length;
      var dewLen = length / 2 + 1; // длина спектра на выходе библиотечного метода
      var spPh = new double[length];
      var ampl = new double[length];
      var j = new TCplx {Re = 0, Im = 1};
      TVec x, y, a, z;
      MtxVec.CreateIt(out x, out y, out z, out a);
      try
      {
        a.Length = dewLen;
        z.Length = dewLen;
        x.Length = length;
        x.CopyFromArray(series.YValues, 0, 0, length);
        y.FFTFromReal(x); // Фурье
        y.Mul(j);
        x.IFFTToReal(y, false);
        x.CopyToArray(ref ampl, 0, 0, length);
        for (var i = 0; i < length; i++)
          spPh[i] = Math.Sqrt(Math.Pow(series.YValues[i], 2.0) + Math.Pow(ampl[i], 2.0));
        series.CreateSeries(AcsType.Signal, /*ampl*/spPh, new double[length], series.Frequency).CopyTo(series);
        return true;
      }
      finally
      {
        MtxVec.FreeIt(ref x, ref y, ref z, ref a);
      }
    }

    /// <summary> Применение полосового фильтра </summary>
    private bool UseBandFilter(AcsSeries series)
    {
      double lowFreq, highFreq;
      FilterBandModeExtensions.ToBorderMode(BandPassFreq, BandPassWidth, out lowFreq, out highFreq);
      var dict = new DataDictionary
      {
        {Filter.FilterModeParameter, FilterMode.BandPass},
        {Filter.OrderParameter, BandOrder},
        {Filter.LowFreqParameter, lowFreq},
        {Filter.HighFreqParameter, highFreq}
      };
      return new Filter(dict, _logger).Start(series);
    }

    public override IProcessor Copy()
    {
      return new Envelope(Parameters, _logger);
    }
    #endregion
  }
}

