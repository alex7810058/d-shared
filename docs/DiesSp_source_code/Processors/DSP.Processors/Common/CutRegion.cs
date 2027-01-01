using System;
using System.Diagnostics;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Вырезание области </summary>
  public sealed class CutRegion: ProcessorBase
  {
    #region Consts
    public const string NotEnoughPoints = "Область выходит за пределы акустики ({0}-{1} требуется, 0-{2} имеется)";

    public const string LeftPointParameter = "LeftPoint";
    public const string RegionSizeParameter = "RegionSize";
    private const int LeftPointDefault = 0;
    private const int RegionSizeDefault = 1600;
    #endregion

    #region Constructors
    public CutRegion(ILogger logger) : base(logger)
    {
      _logger = logger;
      LeftPoint = LeftPointDefault;
      RegionSize = RegionSizeDefault;
    }

    public CutRegion(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Область сигнала"; } }
    public override int ImageIndex { get { return 2; } }
    public override string ShortDescr { get { return string.Format("Обл{0}:{1}", RegionSize, LeftPoint); } }
   
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new CutRegionDlg(LeftPoint, RegionSize); } }

    public override DataDictionary Parameters
    {
      get
      {
        return new DataDictionary
        {
          {LeftPointParameter, LeftPoint},
          {RegionSizeParameter, RegionSize}
        };
      }
      set { ExtractParameters(value); }
    }

    public override string Description => $"{ProcName}: {LeftPoint} - {LeftPoint + RegionSize - 1} ({RegionSize} точек)"
      ;

    #endregion

    #region Parameters
    /// <summary> Левая точка выбранной области </summary>
    public int LeftPoint { get; private set; }

    /// <summary> Размер выбранной области в точках </summary>
    public int RegionSize { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(LeftPointParameter, out tmp))
        LeftPoint = Convert.ToInt32(tmp);
      if (dict.TryGetValue(RegionSizeParameter, out tmp))
        RegionSize = Convert.ToInt32(tmp);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      var dlg = (CutRegionDlg)dialog;
      LeftPoint = dlg.LeftPoint;
      RegionSize = dlg.RegionSize;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartDefault(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var leftPoint = _series.Type == AcsType.Spectr ? 0 : LeftPoint;
      if (!CheckEnoughLength(leftPoint)) return false;
      var data = new double[RegionSize];
      var phaseData = new double[RegionSize];
      Array.Copy(_series.YValues, leftPoint, data, 0, RegionSize);
      Array.Copy(_series.YPhaseValues, leftPoint, phaseData, 0, RegionSize);
      if (_series.Type == AcsType.Spectr)
        _series.Frequency = (int) (_series.Frequency*(RegionSize - 1)/(_series.YValues.Length - 1.0));
      _series.YValues = data;
      _series.YPhaseValues = phaseData;
      return true;
    }

    /// <summary> Проверка на достаточную длину серии </summary>
    private bool CheckEnoughLength(int leftPoint)
    {
      var success = (_series.YValues.Length >= leftPoint + RegionSize);
      if (!success)
        _logger.WriteError(string.Format(NotEnoughPoints, leftPoint,
          leftPoint + RegionSize - 1, _series.YValues.Length - 1), ProcName);
      return success;
    }

    public override IProcessor Copy()
    {
      return new CutRegion(Parameters, _logger);
    }
    #endregion
  }
}
