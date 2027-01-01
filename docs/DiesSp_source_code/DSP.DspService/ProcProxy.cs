using System;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Xml.Serialization;
using DSP.DataService;
using DSP.DspService.Dsp;

namespace DSP.DspService
{
  /// <summary> Xml-сериализуемый класс обработчиков </summary>
  public class ProcProxy
  {
    /// <summary> Обработчик </summary>
    private IProcessor _processor;


    #region Constructors
    private ProcProxy() { }

    public ProcProxy(IProcessor processor)
    {
      if (null == processor)
        throw new ArgumentNullException("processor");
      _processor = processor;
      ProcName = processor.ProcName;
      Parameters = processor.Parameters;
      HasParametersDialog = processor.HasParametersDlg;
    }
    #endregion

    #region Properties

    /// <summary> Имя обработчика </summary>
    public string ProcName { get; set; }

    /// <summary> Тип сборки </summary>
    [XmlIgnore] public DspType DspType { get { return _processor?.DspType ?? DspType.Common; } }

    /// <summary> Наличие диалога настройки параметров </summary>
    [XmlIgnore] public bool HasParametersDialog { get; private set; }

    /// <summary> Словарь свойств обработчика </summary>
    public DataDictionary Parameters { get; set; }

    /// <summary> Описание обработчика </summary>
    [XmlIgnore] public string Description
    {
      get
      {
        if (null == _processor) return ProcName;
        _processor.Parameters = Parameters;
        return _processor.Description;
      }
    }

    /// <summary> Короткое описание обработчика </summary>
    [XmlIgnore]
    public string ShortDescr
    {
      get
      {
        if (null == _processor) return ProcName;
        _processor.Parameters = Parameters;
        return _processor.ShortDescr;
      }
    }
    #endregion

    #region Methods
    /// <summary> Выбор из списка и установка обработчика в оболочку </summary>
    public void SetProcessorFromList(Dictionary<string, IProcessor> processors)
    {
      if (null != _processor) return;
      IProcessor processor;
      if (!processors.TryGetValue(ProcName, out processor)) return;
      _processor = processor.Copy();
      _processor.Parameters = Parameters;
      HasParametersDialog = processor.HasParametersDlg;
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public void GetParametersFromRoute(Route route)
    {
      if (null == _processor) return;
      _processor.GetParametersFromRoute(route);
      Parameters = _processor.Parameters;
    }

    /// <summary> Запуск обработчика </summary>
    public bool Start(AcsSeries series)
    {
      if (null == _processor) return false;
      _processor.Parameters = Parameters;
      return _processor.Start(series);
    }

    /// <summary> Запуск обработки </summary>
    /// <param name="series">Входные данные</param>
    /// <param name="tgtMode">Режим выходных данных</param>
    public bool Start(AcsSeries series, AcsMode tgtMode)
    {
      if (null == _processor) return false;
      _processor.Parameters = Parameters;
      return _processor.Start(series, tgtMode);
    }

    /// <summary> Запуск обработчика </summary>
    public bool Start(List<AcsSeries> series)
    {
      if (null == _processor) return false;
      _processor.Parameters = Parameters;
      return _processor.Start(series);
    }

    /// <summary> Диалог настройки </summary>
    public void ShowParametersDialog()
    {
      if (null == _processor) return;
      _processor.Parameters = Parameters;
      var dlg = _processor.ParametersDlg;
      if (null == dlg || DialogResult.Cancel == dlg.ShowDialog()) return;
      _processor.GetParametersFromDlg(dlg);
      Parameters = _processor.Parameters;
    }

    /// <summary> Глубокое копирование обработчика </summary>
    public ProcProxy Copy()
    {
      return null == _processor ?
        new ProcProxy
        {
          ProcName = ProcName,
          Parameters = Parameters.Copy(),
        } :
        new ProcProxy(_processor.Copy()) { Parameters = Parameters.Copy() };
    }

    /// <summary> Проверка режима выходных данных </summary>
    public bool CanProduce(AcsMode mode)
    {
      return _processor?.CanProduce(mode) ?? false;
    }

    public override string ToString()
    {
      return Description;
    }
    #endregion
  }
}
