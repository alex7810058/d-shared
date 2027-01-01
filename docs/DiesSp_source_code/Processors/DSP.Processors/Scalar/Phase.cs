using System;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Scalar
{
  public class Phase : ProcessorBase
  {
    #region Consts
    public const string HarmNoParameter = "HarmNo";
    public const string LBoundParameter = "LBound";
    public const string RBoundParameter = "RBound";
    private const int HarmNoDefault = 1;
    private const double LBoundDefault = 0.0;
    private const double RBoundDefault = 50.0;
    private const string WrongBounds = "Левая граница больше правой";
    #endregion

    #region Constructors
    public Phase(ILogger logger) : base(logger)
    {
      HarmNo = HarmNoDefault;
      LBound = LBoundDefault;
      RBound = RBoundDefault;
    }

    public Phase(DataDictionary dict, ILogger logger) : this(logger)
    {
      ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Фаза на гармонике"; } }

    public override int ImageIndex { get { return 8; } }

    public override DspType DspType { get { return DspType.Scalar; } }

    public override string ShortDescr { get { return string.Format("Phase {0}", HarmNo); } }

    public override bool HasParametersDlg { get { return true; } }

    public override Form ParametersDlg { get { return new HarmonicDlg(HarmNo, LBound, RBound); } }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {HarmNoParameter, HarmNo},
          {LBoundParameter, LBound},
          {RBoundParameter, RBound}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description => $"{ProcName} {HarmNo}: {LBound:f1}-{RBound:f1}Гц";

    #endregion

    #region Parameters
    public int HarmNo { get; private set; }
    public double LBound { get; private set; }
    public double RBound { get; private set; }
    #endregion

    #region Methods
    private void ExtractParameters(DataDictionary dict)
    {
      if (null == dict) return;
      object tmp;
      if (dict.TryGetValue(HarmNoParameter, out tmp))
        HarmNo = Convert.ToInt32(tmp);
      if (dict.TryGetValue(LBoundParameter, out tmp))
        LBound = Convert.ToDouble(tmp);
      if (dict.TryGetValue(RBoundParameter, out tmp))
        RBound = Convert.ToDouble(tmp);
    }

    public override void GetParametersFromRoute(Route route)
    {
      HarmNo = route.NumAvg;
      LBound = route.UpperFreq;
      RBound = route.FilterFreq;
    }

    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (HarmonicDlg)dialog;
      HarmNo = dlg.HarmNo;
      LBound = dlg.LBound;
      RBound = dlg.RBound;
    }

    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSpectr(acsSeries);
    }

    /// <summary> Проверка режима выходных данных </summary>
    public override bool CanProduce(AcsMode mode)
    {
      return AcsMode.Phase == mode;
    }

    protected override bool Process()
    {
      if (LBound > RBound) {
        _logger.WriteError(WrongBounds, ProcName);
        return false;
      }
      var scalar = _series.Copy();
      var bounds = new DataDictionary { { LBoundParameter, LBound }, { RBoundParameter, RBound } };
      if (!new SpinFreq(bounds, _logger).Start(scalar)) return false;
      var freq = HarmNo * scalar.YValues[0];
      var step = _series.Step;
      var idx = (int)Math.Floor(freq / step);
      var val = _series.YValues[idx];
      if (_series.YValues[idx + 1] > val)
        idx++;
      var phase = _series.YPhaseValues[idx];
      _series.CreateScalar(AcsMode.Phase, 0, phase).CopyTo(_series);
      _series.Frequency = (int)LBound;
      _series.FilterFreq = (int)RBound;
      _series.NumAvg = HarmNo;
      _series.Units = AcsUnits.Degree;
      return true;
    }

    public override IProcessor Copy()
    {
      return new Phase(Parameters, _logger);
    }
    #endregion
  }
}
