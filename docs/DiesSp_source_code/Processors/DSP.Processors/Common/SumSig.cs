using System.Collections.Generic;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Центрирование </summary>
  public sealed class SumSig : ProcessorBase
  {
    #region Constructors
    public SumSig(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Сумма сигналов"; } }
    public override int ImageIndex { get { return 11; } }
    public override string ShortDescr { get { return "СумСиг"; } }
    public override DspType DspType { get { return DspType.Full;} }

    #endregion

    #region Parameters
    /// <summary> Среднее значение </summary>
    public int Average { get; private set; }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(List<AcsSeries> series)
    {
      _seriesColl = series;
      return StartWithSignal(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      if (_seriesColl.Count == 0)
        return true;
      Average = 0;
      var l =_seriesColl[0].YValues.Length;
      var avrgData  = new double[l];
      foreach (var sig in _seriesColl)
      {
        if(sig.YValues.Length != l) continue;
        for (var i = 0; i < l; i++)
          avrgData[i] += sig.YValues[i];
        Average++;
      }
      for (var i = 0; i < l; i++)
        avrgData[i] = avrgData[i]/Average;
      AcsSeries series = new AcsSeries(_seriesColl[0].GetAcoustic())
      {
        YValues = avrgData,
        NumAvg = Average
      };
      _seriesColl.Clear();
      _seriesColl.Add(series);
      return true;
    }

    public override IProcessor Copy()
    {
      return new SumSig(_logger);
    }
    #endregion
  }
}
