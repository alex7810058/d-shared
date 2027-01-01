using System;
using System.Diagnostics;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Вырезание области </summary>
  public sealed class CutSignal : ProcessorBase
  {
    #region Consts
    public const string NotEnoughPoints = "Область выходит за пределы акустики ({0}-{1} требуется, 0-{2} имеется)";

    public const string TimesParameter = "Times";
    public const string IsFirstParameter = "IsFirst";
    private const int TimesDefault = 400;
    private const bool IsFirstDefault = true;
    #endregion

    #region Constructors
    public CutSignal(ILogger logger) : base(logger)
    {
      _logger = logger;
      Times = TimesDefault;
      IsFirst = IsFirstDefault;
    }

    public CutSignal(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Укоротить сигнал"; } }
    public override int ImageIndex { get { return 2; } }

    public override string ShortDescr
    {
      get
      {
        var str = IsFirst ? "First" : "End";
        return string.Format("Cut{0}:{1}", Times, str);
      }
    }

    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new CutSignalDlg(Times, IsFirst); } }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {TimesParameter, Times},
          {IsFirstParameter, IsFirst}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get
      {
        var str = IsFirst ? "First" : "End";
        return $"{ProcName}: {Times} - {str}";
      }
    }

    #endregion

    #region Parameters
    /// <summary> время сигнала для вырезания </summary>
    public int Times { get; private set; }

    /// <summary> с начала или с конца </summary>
    public bool IsFirst { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(TimesParameter, out tmp))
        Times = Convert.ToInt32(tmp);
      if (dict.TryGetValue(IsFirstParameter, out tmp))
        IsFirst = Convert.ToBoolean(tmp);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (CutSignalDlg)dialog;
      Times = dlg.Times;
      IsFirst = dlg.IsFirst;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartDefault(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      if(_series.Type != AcsType.Signal) return false;
      //определим сколько точек отрезать
      int lnCut = 0;
      for (var i = 0; i < _series.Size; i++)
      {
        if (!(_series.XValues[i] >= Times)) continue;
        lnCut = i;
        break;
      }
      double[] yValue = new double[_series.Size - lnCut];
      switch (IsFirst)
      {
        case true: //отрезать начало
          Array.Copy(_series.YValues, lnCut, yValue, 0, _series.Size - lnCut);
          break;
        case false: //отрезать конец
          Array.Copy(_series.YValues, 0, yValue, 0, _series.Size - lnCut);
          break;
      }
      _series.YValues = yValue;
      _series.Comment += ShortDescr;
      return true;
    }


    public override IProcessor Copy()
    {
      return new CutSignal(Parameters, _logger);
    }
    #endregion
  }
}
