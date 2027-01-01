using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.DspService
{
  /// <summary> Реализация интерфейса обработчика </summary>
  public abstract class ProcessorBase : IProcessor
  {
    #region Consts
    public const string SystemCaption = "Система анализа";
    public const string SpectrSelected = "Выбран спектр, а не сигнал.";
    public const string SignalSelected = "Выбран сигнал, а не спектр.";
    public const string AcousticIsNull = "Ни одна акустика не выделена";
    public const string AcousticListIsNull = "Акустические данные не выбраны.";
    public const string AcousticDataIsNull = "Данные отсутствуют.";
    public const string WrongUnits = "Несоответствие единиц измерения ({0}). {1}";
    public const string WrongScale = "Требуется линейный масштаб акустики";
    public const string DataFileName = "Data.SFS";

    public const double Rad2Grad = 180 / Math.PI;   // перевод из радиан в градусы
    #endregion

    #region Fields
    protected ILogger _logger;        // Журнал событий
    protected AcsSeries _series;      // Обрабатываемая акустика
    protected List<AcsSeries> _seriesColl;      // Обрабатываемая коллекция акустиков
    #endregion

    #region Constructors

    protected ProcessorBase(ILogger logger)
    {
      _logger = logger;
    }
    #endregion

    #region Properties
    public abstract string ProcName { get; }
    public abstract int ImageIndex { get; }

    public virtual Image Picture { get { return null; } }
    public virtual bool HasParametersDlg { get { return false; } }
    public virtual Form ParametersDlg { get { return null; } }
    public virtual DataDictionary Parameters { get { return new DataDictionary(); } set { } }
    public virtual string Description { get { return ProcName; } }
    public abstract string ShortDescr { get; }
    public virtual DspType DspType { get { return DspType.Common; } }
    #endregion

    #region Methods
    /// <summary> Извлечение параметров из маршрута </summary>
    public virtual void GetParametersFromRoute(Route route) { }

    /// <summary> Получение значений параметров из диалога настройки </summary>
    public virtual void GetParametersFromDlg(Form dialog) { }

    /// <summary> Запуск обработки </summary>
    public virtual bool Start(AcsSeries acsSeries)
    {
      if (null == acsSeries) return false;
      return (AcsType.Signal == acsSeries.Type) 
        ? StartWithSignal(acsSeries) 
        : StartWithSpectr(acsSeries);
    }

    /// <summary> Запуск обработчика </summary>
    /// <param name="acsSeries">Входные данные</param>
    /// <param name="tgtMode">Режим выходных данных</param>
    public virtual bool Start(AcsSeries acsSeries, AcsMode tgtMode)
    {
      return CanProduce(tgtMode) && Start(acsSeries);
    }

    public virtual bool Start(List<AcsSeries> acsSeries)
    {
      return false;
    }
    
    /// <summary> Запуск по умолчанию </summary>
    protected bool StartDefault(AcsSeries acsSeries)
    {
      return SetData(acsSeries) && Process();
    }

    /// <summary> Вариант запуска только для сигналов </summary>
    protected bool StartWithSignal(AcsSeries acsSeries)
    {
      return StartOption(acsSeries, AcsType.Signal);
    }
    /// <summary> Вариант запуска только для сигналов </summary>
    /// <param name="acsSeries">Входные данные</param>
    /// <param name="tgtMode">Режим выходных данных</param>
    protected bool StartWithSignal(AcsSeries acsSeries, AcsMode tgtMode)
    {
      return CanProduce(tgtMode) && StartOption(acsSeries, AcsType.Signal);
    }

    /// <summary> Вариант запуска только для сигналов </summary>
    protected bool StartWithSignal(List<AcsSeries> acsSeries)
    {
      return StartOption(acsSeries, AcsType.Signal);
    }

    /// <summary> Вариант запуска только для спектров </summary>
    protected bool StartWithSpectr(AcsSeries acsSeries)
    {
      return StartOption(acsSeries, AcsType.Spectr);
    }

    /// <summary> Вариант запуска с проверкой типа акустики </summary>
    private bool StartOption(AcsSeries acsSeries, AcsType acsType)
    {
      return CheckType(acsSeries, acsType) && SetData(acsSeries) && Process();
    }

    /// <summary> Вариант запуска с проверкой типа акустики </summary>
    private bool StartOption(IEnumerable<AcsSeries> acsSeries, AcsType acsType)
    {
      if (null == acsSeries) return false;
      return acsSeries.All(series => SetData(series) && CheckType(series, acsType)) && Process();
    }

    /// <summary> Установка и проверка наличия данных в акустике </summary>
    /// <param name="series">Акустические данные</param>
    private bool SetData(AcsSeries series)
    {
      var valid = (null != (_series = series));
      if (!valid)
        _logger.WriteError(AcousticIsNull);
      else if (!(valid = (series.YValues != null)))
        _logger.WriteError(AcousticDataIsNull);
      return valid;
    }

    /// <summary> Проверка типа входных данных </summary>
    private bool CheckType(AcsSeries series, AcsType acsType)
    {
      var valid = (series?.Type == acsType);
      if (!valid)
        _logger.WriteError((acsType == AcsType.Signal) ? SpectrSelected : SignalSelected);
      return valid;
    }

    /// <summary> Проверка режима выходных данных </summary>
    public virtual bool CanProduce(AcsMode mode)
    {
      return true;
    }

    /// <summary> Основной процесс обработчика </summary>
    protected abstract bool Process();

    /// <summary> Копирование </summary>
    public abstract IProcessor Copy();
    #endregion

    public int CompareTo(IProcessor other)
    {
      if (null == other) return 1;
      var cmp = DspType - other.DspType;
      if (0 != cmp) return Math.Sign(cmp);
      return string.Compare(ProcName, other.ProcName, StringComparison.Ordinal);
    }

    public int CompareTo(object obj)
    {
      return CompareTo(obj as IProcessor);
    }

    public bool Equals(IProcessor other)
    {
      return null != other && ProcName.Equals(other.ProcName);
    }

    public override bool Equals(object obj)
    {
      return Equals(obj as IProcessor);
    }

    public override int GetHashCode()
    {
      return ProcName.GetHashCode();
    }
  }
}
