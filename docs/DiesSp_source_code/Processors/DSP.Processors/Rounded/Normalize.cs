using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Rounded
{
  /// <summary> Нормализация огибающей </summary>
  public class Normalize : ProcessorBase
  {
    #region Consts
    public const string ZeroFirstPoint = "Нулевое значение первой точки недопустимо";
    public const int PercentCoef = 100;       // перевод числа в проценты
    #endregion

    #region Constructors
    public Normalize(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Нормализация огибающей"; } }
    public override int ImageIndex { get { return 9; } }
    public override DspType DspType { get { return DspType.Rounded; } }
    public override string ShortDescr { get { return "Норм"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSpectr(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var zeroElem = _series.YValues[0];
      _series.Mode = AcsMode.Rounded;
// ReSharper disable once CompareOfFloatsByEqualityOperator
      if (0 == zeroElem) return true;
      _series.YValues[0] = 0;
      _series.YValues[1] = 0;
      var firstValue = PercentCoef/zeroElem;
      for (var i = 2; i < _series.YValues.Length; ++i)
        _series.YValues[i] *= firstValue;
      return true;
    }

    public override IProcessor Copy()
    {
      return new Normalize(_logger);
    }
    #endregion
  }
}
