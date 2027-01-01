using System;
using System.Windows.Forms;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Фильтрация по амплитуде </summary>
  public class AmplFilter : ProcessorBase
  {
    #region Consts
    public const string AmplLevelParameter = "AmplLevel";
    private const float AmplLevelDefault = 0;
    #endregion

    #region Constructors
    public AmplFilter(ILogger logger) : base(logger)
    {
      AmplLevel = AmplLevelDefault;
    }

    public AmplFilter(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Фильтрация по амплитуде"; } }
    public override int ImageIndex { get { return 11; } }
    public override string ShortDescr { get { return string.Format("Ампл{0}", AmplLevel); } }
   
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new AmplFilterDlg(AmplLevel); } }

    public override DataDictionary Parameters
    {
      get { return new DataDictionary { {AmplLevelParameter, AmplLevel} }; }
      set { ExtractParameters(value); }
    }

    public override string Description { get { return string.Format("{0}: {1}", ProcName, AmplLevel); } }
    #endregion

    #region Parameters
    /// <summary> Уровень фильтрации амплитуды </summary>
    public float AmplLevel { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(AmplLevelParameter, out tmp))
        AmplLevel = Convert.ToSingle(tmp);
    }

    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      AmplLevel = ((AmplFilterDlg)dialog).AmplLevel;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSpectr(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var ampl = _series.YValues;
      var phase = _series.YPhaseValues;
      var count = ampl.Length;
      for (var i = 0; i < count; ++i)
      {
        if (ampl[i] >= AmplLevel) continue;
        ampl[i] = phase[i] = 0;
      }
      return true;
    }

    public override IProcessor Copy()
    {
      return new AmplFilter(Parameters, _logger);
    }
    #endregion
  }
}
