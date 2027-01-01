using System.Linq;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Центрирование </summary>
  public sealed class Center : ProcessorBase
  {
    #region Constructors
    public Center(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Центрирование"; } }
    public override int ImageIndex { get { return 1; } }
    public override string ShortDescr { get { return "Цнт"; } }
    #endregion

    #region Parameters
    /// <summary> Среднее значение </summary>
    public double Average { get; private set; }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSignal(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      Average = _series.YValues.Average();
      for (var i = 0; i < _series.YValues.Length; ++i)
        _series.YValues[i] -= Average;
      return true;
    }

    public override IProcessor Copy()
    {
      return new Center(_logger);
    }
    #endregion
  }
}
