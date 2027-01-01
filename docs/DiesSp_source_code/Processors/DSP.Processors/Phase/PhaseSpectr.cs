using System;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Phase
{
  /// <summary> Перевод спектра в фазовый </summary>
  public class PhaseSpectr : ProcessorBase
  {
    #region Constructors
    public PhaseSpectr(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Фазовый спектр"; } }
    public override int ImageIndex { get { return 0; } }
    public override DspType DspType { get { return DspType.Phase; } }
    public override string ShortDescr { get { return "Фаза"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSpectr(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      _series.Mode = AcsMode.PhaseSpectr;
      Array.Copy(_series.YPhaseValues, _series.YValues, _series.YPhaseValues.Length);
      return true;
    }

    public override IProcessor Copy()
    {
      return new PhaseSpectr(_logger);
    }
    #endregion
  }
}
