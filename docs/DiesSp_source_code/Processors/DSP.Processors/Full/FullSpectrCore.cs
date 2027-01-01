using System;
using System.Collections.Generic;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;

namespace DSP.Processors.Full
{
  /// <summary>Беспараметрический расчет максимального спектра</summary>
  public class FullSpectrCore : ProcessorBase
  {
    #region Consts
    public const double Peak2Rms = 0.707107;  // коэффициент амплитуд для RMS-спектра
    public const double Grad2Rad = Math.PI / 180;   // коэффициент для перевода градусов в радианы
    private const string NoneSeriesByTypes = "Акустические данные подходящих типов не выбраны.";
    private const string NotEnoughSeries = "Недостаточно акустик для расчета";
    #endregion

    private List<AcsSeries> _acsSeries;    // Обрабатываемые акустики

    #region Constructors
    public FullSpectrCore(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Полный спектр"; } }
    public override int ImageIndex { get { return 19; } }
    public override string ShortDescr { get { return "ПолнСп"; } }
    public override DspType DspType { get { return DspType.Full; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return false;
    }
    /// <summary> Запуск обработчика </summary>
    public override bool Start(List<AcsSeries> acsSeries)
    {
      _acsSeries = acsSeries;
      return StartWithSignal(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      if (null == _acsSeries || _acsSeries.Count < 2) {
        _logger.WriteError(NotEnoughSeries);
        return false;
      }
      var valid =
        _acsSeries[0].Frequency == _acsSeries[1].Frequency &&
        _acsSeries[0].Type == _acsSeries[1].Type &&
        _acsSeries[1].Type == AcsType.Signal &&
        _acsSeries[0].YValues.Length == _acsSeries[1].YValues.Length &&
        _acsSeries[0].Units == _acsSeries[1].Units;
      if (!valid) {
        _logger.WriteError(NoneSeriesByTypes);
        return false;
      }
      var sp1 = _acsSeries[0].Copy();
      var sp2 = _acsSeries[1].Copy();
      var center = new Center(_logger);
      center.Start(sp1);
      center.Start(sp2);
      var calcSpectr = new CalcSpectr(_logger);
      calcSpectr.Start(sp1);
      calcSpectr.Start(sp2);
      var length = sp1.YValues.Length;
      var ys1 = new double[length];
      var ys2 = new double[length];
      for (var idx = 0; idx < length; idx++) {
        var y1Left = sp1.YValues[idx];
        var y2Left = sp2.YValues[idx];
        var sum = y1Left + y2Left;
        var p1 = sum * sum;
        var p2 = 2.0 * y1Left * y2Left;
        var p3 = Math.Sin((sp1.YPhaseValues[idx] - sp2.YPhaseValues[idx]) * Grad2Rad); // синус разности фаз
        ys1[idx] = Math.Sqrt(p1 - p2 * (1.0 - p3)) / 2.0; // положительная часть графика
        ys2[idx] = Math.Sqrt(p1 - p2 * (1.0 + p3)) / 2.0; // отрицательная часть графика
      }
      _acsSeries[0].Mode = _acsSeries[1].Mode = AcsMode.FullSpectr;
      _acsSeries[0].Comment = "(Зона +)";
      _acsSeries[0].FilterFreq = 1; //Зона +
      _acsSeries[0].CreateSeries(AcsType.Spectr, ys1, sp1.YPhaseValues, _acsSeries[0].Frequency).CopyTo(_acsSeries[0]);
      _acsSeries[1].Comment = "(Зона -)";
      _acsSeries[1].FilterFreq = 0; //Зона -
      _acsSeries[1].CreateSeries(AcsType.Spectr, ys2, sp2.YPhaseValues, _acsSeries[1].Frequency).CopyTo(_acsSeries[1]);
      return true;
    }

    public override IProcessor Copy()
    {
      return new FullSpectrCore(_logger);
    }
    #endregion

  }
}
