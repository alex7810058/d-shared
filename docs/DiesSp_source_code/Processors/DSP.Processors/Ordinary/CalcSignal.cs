using Dew.Math;
using Dew.Math.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Ordinary
{
  public class CalcSignal : ProcessorBase
  {
    #region Consts
    public const double Peak2Rms = 0.707107;  // коэффициент амплитуд для RMS-спектра
    #endregion

    #region Constructors
    public CalcSignal(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Восстановление сигнала"; } }
    public override int ImageIndex { get { return 0; } }
    public override string ShortDescr { get { return "Сигнал"; } }
    #endregion

    #region Methods
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSpectr(acsSeries);
    }

    protected override bool Process()
    {
      var resLen = _series.YValues.Length;
      var length = (int) ((resLen - 1) * _series.DevType.Freq2Rate());
      var dewLen = length / 2 + 1;
      var spAmpl = new double[dewLen];
      var spPh = new double[dewLen];
      var ampl = new double[length];
      for (var i = 0; i < resLen; i++)
      {
        spAmpl[i] = _series.YValues[i]/Peak2Rms;
        spPh[i] = _series.YPhaseValues[i]/Rad2Grad;
      }
      spAmpl[0] *= 2.0;
      TVec x, y, a, z;
      MtxVec.CreateIt(out x, out y, out z, out a);
      try
      {
        a.Length = dewLen;
        z.Length = dewLen;
        x.Length = length;
        a.CopyFromArray(spAmpl, 0, 0, dewLen);
        z.CopyFromArray(spPh, 0, 0, dewLen);
        a.Scale(length / 2.0);
        y.PolarToCart(a, z);
        x.IFFTToReal(y, false);
        x.CopyToArray(ref ampl, 0, 0, length);
        _series.CreateSeries(AcsType.Signal, ampl, new double[length], _series.Frequency).CopyTo(_series);
        return true;
      }
      finally
      {
        MtxVec.FreeIt(ref x, ref y, ref z, ref a);
      }
    }

    public override IProcessor Copy()
    {
      return new CalcSignal(_logger);
    }
    #endregion
  }
}
