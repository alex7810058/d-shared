using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Serialization;
using DSP.DataService;
using DSP.SupportServices;

namespace DSP.DspService.Dsp
{
  /// <summary> Сборка </summary>
  public class Dsp
  {
    #region Consts
    private const string ConfigFolder = "Dsp";
    #endregion

    #region Fields
    private ILogger _logger;                                                    // журнал событий
    private readonly List<ProcProxy> _processors = new List<ProcProxy>();       // список обработчиков сборки
    private readonly List<string> _actionsList = new List<string>();            // список выполненных обработчиков
    #endregion

    #region Constructors
    private Dsp() { }

    public Dsp(string name, ILogger logger)
    {
      if (null == logger)
        throw new ArgumentNullException("logger");
      _logger = logger;
      DspName = name;
    }
    #endregion

    #region Properties
    /// <summary> Имя сборки </summary>
    public string DspName { get; set; }

    /// <summary> Иконка сборки </summary>
    public int ImageIndex { get; set; }

    public DspType DspType
    {
      get
      {
        return (_processors.Count == 0 
          ? DspType.Common 
          : _processors.Select(proc => proc.DspType).Max());
      }
    }

    /// <summary> Путь к директории с файлами конфигурации </summary>
    public static string ConfigPath
    {
      get
      {
        var parentAssembly = Assembly.GetEntryAssembly() ?? Assembly.GetCallingAssembly();
        var dirName = Path.GetDirectoryName(parentAssembly.Location) ?? AppDomain.CurrentDomain.BaseDirectory;
        return Path.Combine(dirName, ConfigFolder);
      }
    }

    /// <summary> Имя файла </summary>
    public string FileName { get { return string.Concat(DspTypePrefix(), DspName, ".xml"); } }

    /// <summary> Путь к файлу </summary>
    public string FilePath { get { return Path.Combine(ConfigPath, FileName); } }

    /// <summary> Обработчики сборки </summary>
    [XmlArray("Processors")][XmlArrayItem("Processor")]
    public List<ProcProxy> Processors { get { return _processors; } }

    /// <summary> Список выполненных обработчиков </summary>
    [XmlIgnore] public List<string> ActionsList { get { return _actionsList; } } 
    #endregion

    #region Methods
    /// <summary> Загрузка сборки из xml </summary>
    public static Dsp Load(string fileName, ILogger logger)
    {
      // dll-файлы в этой папке
      var filePath = Path.Combine(ConfigPath, fileName);
      using (var reader = new StreamReader(filePath))
      {
        var deserializer = new XmlSerializer(typeof (Dsp));
        var dsp = (Dsp) deserializer.Deserialize(reader);
        dsp._logger = logger;
        return dsp;
      }
    }

    /// <summary> Сохранение сборки в xml </summary>
    public void Save()
    {
      try
      {
        using (TextWriter writer = new StreamWriter(FilePath))
        {
          var serializer = new XmlSerializer(typeof(Dsp));
          serializer.Serialize(writer, this);
        }
      }
      catch (Exception ex) {
        _logger.WriteError(ex.Message, $"Ошибка сохранения сборки {DspName}");
      }
    }

    /// <summary> Удаление xml-файла сборки </summary>
    public void DeleteXml()
    {
      try
      {
        // удаляем файлы с любым типом обработчиков
        foreach (DspType type in Enum.GetValues(typeof (DspType)))
          File.Delete(Path.Combine(ConfigPath, string.Concat(type.FileNamePrefix(), DspName, ".xml")));
      }
      catch (Exception ex) {
        _logger.WriteError(ex.Message, $"Ошибка удаления сборки {DspName}");
      }
    }

    /// <summary> Определение типа Dsp </summary>
    /// Определение типа Dsp по максимальному (с учетом приоритетов) типу обработчика в Dsp
    private string DspTypePrefix()
    {
      return DspType.FileNamePrefix();
    }

    /// <summary> Извлечение значений параметров из маршрута </summary>
    public void GetParametersFromRoute(Route route)
    {
      foreach (var proc in _processors)
        proc.GetParametersFromRoute(route);
    }

    /// <summary> Заполнение оболочки обработчиком из списка </summary>
    /// <param name="processors">Список доступных обработчиков</param>
    public void SetProcessorsFromList(Dictionary<string, IProcessor> processors)
    {
      foreach (var processor in _processors)
        processor.SetProcessorFromList(processors);
    }

    /// <summary> Запуск обработки </summary>
    public bool Start(AcsSeries series)
    {
      _actionsList.Clear();
      var descr = series.Caption();
      foreach (var processor in _processors)
      {
        if (!processor.Start(series)) return false;
        _actionsList.Add(processor.Description);
        series.History.Add(new DescrStruct {ShortDescr = processor.ShortDescr, Descr = processor.Description});
        if (series.SourceDescr == null)
          series.SourceDescr = descr;
      }
      series.Calculated = true;
      return true;
    }

    /// <summary> Запуск обработки </summary>
    /// <param name="series">Входные данные</param>
    /// <param name="tgtMode">Режим выходных данных</param>
    public bool Start(AcsSeries series, AcsMode tgtMode)
    {
      return CanProduce(tgtMode) && Start(series);
    }

    /// <summary> Проверка режима выходных данных </summary>
    public bool CanProduce(AcsMode mode)
    {
      return _processors.All(p => p.CanProduce(mode));
    }

    public bool Start(List<AcsSeries> series)
    {
      _actionsList.Clear();
      var descr = series.Select(s => s.Caption()).ToList();
      foreach (var processor in _processors)
      {
        if (!processor.Start(series)) return false;
        _actionsList.Add(processor.Description);
        for (var i = 0; i < series.Count; i++)
        {
          var s = series[i];
          s.History.Add(new DescrStruct {ShortDescr = processor.ShortDescr, Descr = processor.Description});
          if (s.SourceDescr == null)
         s.SourceDescr = descr[i];
        }
      }
      foreach (var s in series)
        s.Calculated = true;
      return true;
    }

    public override string ToString()
    {
      return DspName;
    }
    #endregion
  }
}
