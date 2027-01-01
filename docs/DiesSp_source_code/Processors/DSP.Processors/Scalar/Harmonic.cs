using System;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Ordinary;
using DSP.SupportServices;

namespace DSP.Processors.Scalar
{
  public class Harmonic : ProcessorBase
  {
    #region Consts
    public const string   HarmNoParameter = "HarmNo";
    public const string   LBoundParameter = "LBound";
    public const string   RBoundParameter = "RBound";
    private const int     HarmNoDefault   = 1;
    private const double  LBoundDefault   = 0.0;
    private const double  RBoundDefault   = 50.0;
    private const string  WrongBounds     = "Левая граница больше правой";
    #endregion

    #region Constructors
    public Harmonic(ILogger logger) : base(logger)
    {
      HarmNo = HarmNoDefault;
      LBound = LBoundDefault;
      RBound = RBoundDefault;
    }

    public Harmonic(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion
    
    #region Properties
    public override string ProcName { get { return "Гармоники оборотной частоты"; } }

    public override int ImageIndex { get { return 0; } }

    public override DspType DspType { get { return DspType.Scalar; } }

    public override string ShortDescr { get { return string.Format("Harm {0}", HarmNo); } }

    public override bool HasParametersDlg { get { return true; } }
    
    public override Form ParametersDlg { get { return new HarmonicDlg(HarmNo, LBound, RBound); } }

    public override DataDictionary Parameters
    {
      get
      { return new DataDictionary
        {
          {HarmNoParameter,     HarmNo},
          {LBoundParameter,  LBound},
          {RBoundParameter, RBound}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0} {1}: {2:f1}-{3:f1}Гц", ProcName, HarmNo, LBound, RBound); }
    }
    #endregion

    #region Parameters
    public int HarmNo { get; private set; }
    public double LBound { get; private set; }
    public double RBound { get; private set; }
    #endregion

    #region Methods
    private void ExtractParameters(DataDictionary dict)
    {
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
      return StartDefault(acsSeries);
    }

    /// <summary> Проверка режима выходных данных </summary>
    public override bool CanProduce(AcsMode mode)
    {
      return AcsMode.ScalHarmonic == mode;
    }

    protected override bool Process()
    {
      var success = LBound <= RBound;
      if (!success) {
        _logger.WriteError(WrongBounds, ProcName);
      }
      else {
        var series = _series.Copy();
        if (series.Type == AcsType.Signal)
          success = new CalcSpectr(_logger).Start(series);
        var scalar = series.Copy();
        if (success) {
          var dict = new DataDictionary {{LBoundParameter, LBound}, {RBoundParameter, RBound}};
          success = new SpinFreq(dict, _logger).Start(scalar);
        }
        if (success) {
          var harm = HarmNo * scalar.YValues[0];
          var length = series.YValues.Length;
          var step = series.Frequency / (length - 1.0);
          var xval = (int)Math.Floor(harm / step);
          _series.CreateScalar(AcsMode.ScalHarmonic, 0.0, (Math.Max(series.YValues[xval], series.YValues[xval + 1])))
            .CopyTo(_series);
          _series.Frequency = (int)LBound;
          _series.FilterFreq = (int)RBound;
          _series.NumAvg = HarmNo;
        }
      }
      return success;
    }

    public override IProcessor Copy()
    {
      return new Harmonic(Parameters, _logger);
    }
    #endregion
  }
}
