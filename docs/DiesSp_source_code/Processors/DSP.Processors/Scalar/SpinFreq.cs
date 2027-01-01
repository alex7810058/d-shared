using System;
using System.Diagnostics;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Scalar
{
  public class SpinFreq : ProcessorBase
  {
    #region Consts
    public const string LBoundParameter = "LBound";
    public const string RBoundParameter = "RBound";
    private const double LBoundDefault = 0.0;
    private const double RBoundDefault = 50.0;
    private const string WrongBorders = "Нижняя частота больше верхней";
    #endregion

    #region Constructors
    public SpinFreq(ILogger logger) : base(logger)
    {
      LBound = LBoundDefault;
      RBound = RBoundDefault;
    }

    public SpinFreq(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion
    
    #region Properties
    public override string ProcName { get { return "Оборотная частота"; } }

    public override int ImageIndex { get { return 0; } }

    public override DspType DspType { get { return DspType.Scalar; } }

    public override string ShortDescr { get { return "Spin"; } }

    public override bool HasParametersDlg { get { return true; } }
    
    public override Form ParametersDlg { get { return new SpinFreqDlg(LBound, RBound); } }

    public override DataDictionary Parameters
    {
      get
      { return new DataDictionary
        {
          {LBoundParameter, LBound},
          {RBoundParameter, RBound}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1:f1}-{2:f1}Гц", ProcName, LBound, RBound); }
    }
    #endregion

    #region Parameters
    public double LBound { get; private set; }
    public double RBound { get; private set; }
    #endregion

    #region Methods
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(LBoundParameter, out tmp))
        LBound = Convert.ToDouble(tmp);
      if (dict.TryGetValue(RBoundParameter, out tmp))
        RBound = Convert.ToDouble(tmp);
    }

    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (SpinFreqDlg)dialog;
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
      return AcsMode.Freq == mode;
    }

    protected override bool Process()
    {
      var success = (LBound <= RBound);
      if (!success) {
        _logger.WriteError(WrongBorders, ProcName);
      }
      else {
        var length = _series.YValues.Length;
        var step = _series.Step;
        if (Math.Abs(LBound - RBound) < 0.1 * step) {
          _series.CreateScalar(AcsMode.Freq, 0.0, LBound).CopyTo(_series);
        }
        else {
          var left = (int)Math.Floor(LBound / step);
          var right = (int)Math.Ceiling(RBound / step);
          if (left < 0) left = 0;
          if (right >= length) right = length - 1;
          var yvalues = _series.YValues;
          // инициализация значения реального адреса пика
          var realFreqChnl = (left + right) / 2.0;
          // Собственно сам поиск пиков
          var ampl = yvalues[(int)realFreqChnl];
          var peakChnl = left;
          for (var i = left + 1; i < right; i++) {
            if (yvalues[i] <= yvalues[i - 1] || yvalues[i] < yvalues[i + 1] || yvalues[i] < ampl) continue;
            ampl = yvalues[i];
            peakChnl = i;
          }
          if (peakChnl != left) {
            // определяем реальный адрес пика аппроксимированием:
            realFreqChnl = 0.5 * (yvalues[peakChnl + 1] - yvalues[peakChnl - 1]);
            realFreqChnl /= 2.0 * yvalues[peakChnl] - yvalues[peakChnl - 1] - yvalues[peakChnl + 1];
            realFreqChnl += peakChnl;
          }
          _series.CreateScalar(AcsMode.Freq, 0.0, realFreqChnl * step).CopyTo(_series);
        }
      }
      return success;
    }

    public override IProcessor Copy()
    {
      return new SpinFreq(Parameters, _logger);
    }
    #endregion
  }
}
