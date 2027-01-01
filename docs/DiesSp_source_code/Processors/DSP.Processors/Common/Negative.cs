using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Отражение амплитуды сигнала относительно нуля </summary>
  public class Negative : ProcessorBase
  {
    #region Constructors
    public Negative(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Обращение"; } }
    public override int ImageIndex { get { return 0; } }
    public override string ShortDescr { get { return "Обр"; } }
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
      for (var i = 0; i < _series.YValues.Length; i++)
        _series.YValues[i] = - _series.YValues[i];
      return true;
    }

    public override IProcessor Copy()
    {
      return new Negative(_logger);
    }
    #endregion
  }
}
