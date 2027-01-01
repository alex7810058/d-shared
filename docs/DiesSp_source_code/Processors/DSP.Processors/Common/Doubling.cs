using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Удвоение отсчетов </summary>
  public class Doubling : ProcessorBase
  {
    #region Constructors
    public Doubling(ILogger logger) : base(logger)
    {
      _logger = logger;
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Удвоение"; } }
    public override int ImageIndex { get { return 1; } }
    public override string ShortDescr { get { return "x2"; }
    }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var yValues = _series.YValues;
      var length = yValues.Length;
      var amplRes = new double[2*length];
      for (var i = 0; i < length; i++)
      {
        amplRes[i] = yValues[i];
        amplRes[length + i] = yValues[i];
      }
      _series.YValues = amplRes;
      _series.YPhaseValues = new double[2*length];
      return true;
    }

    public override IProcessor Copy()
    {
      return new Doubling(_logger);
    }
    #endregion
  }
}
