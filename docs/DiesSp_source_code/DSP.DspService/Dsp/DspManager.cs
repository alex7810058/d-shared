using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Serialization;
using DSP.SupportServices;
using Unity;
using Unity.Injection;

namespace DSP.DspService.Dsp
{
  /// <summary> Менеджер Dsp </summary>
  public class DspManager
  {
    #region Consts
    private const string ProcFolder = "Processors";
    private const string AnyDllRegEx = "*.dll";
    private const string AnyXmlRegEx = "*.xml";
    #endregion

    #region Fields
    private readonly IUnityContainer _cnt;             // контейнер Unity
    private readonly ILogger _logger;                       // журнал событий
    private readonly List<Dsp> _dspList = new List<Dsp>();  // список сборок
    private readonly Dictionary<string, IProcessor> _processors =
      new Dictionary<string, IProcessor>();                 // список обработчиков
    private bool _loaded;
    #endregion

    #region Constructors

    public DspManager(IUnityContainer cnt, ILogger logger)
    {
      _cnt = cnt ?? throw new ArgumentNullException(nameof(cnt));
      _logger = logger ?? throw new ArgumentNullException(nameof(logger));
      LoadProcessors();
    }

    #endregion

    #region Properties
    /// <summary> Список доступных Dsp </summary>
    [XmlArray("DspList")][XmlArrayItem("Dsp")]
    public List<Dsp> DspList { get { return _dspList; } }

    /// <summary> Список доступных обработчиков </summary>
    public Dictionary<string, IProcessor> Processors { get { return _processors; } }

    /// <summary> Путь к директории с обработчиками </summary>
    public string ProcPath
    {
      get
      {
        var parentAssembly = Assembly.GetEntryAssembly() ?? Assembly.GetCallingAssembly();
        var dirName = Path.GetDirectoryName(parentAssembly.Location) ?? AppDomain.CurrentDomain.BaseDirectory;
        return Path.Combine(dirName, ProcFolder);
      }
    }
    #endregion

    #region Methods
    /// <summary> Загрузка коллекции из набора xml-файлов сборок </summary>
    public void FullLoad()
    {
      if (_loaded) return;
      LoadDspList();
      SetupProcessors();
      _loaded = true;
    }

    /// <summary> Загрузка Dsp заданного типа </summary>
    public void LoadByType(DspType type)
    {
      LoadDspListByType(type);
      SetupProcessors();
    }

    /// <summary> Сохранение коллекции в набор xml-файлов сборок </summary>
    public void Save()
    {
      foreach (var dsp in _dspList)
      {
        dsp.DeleteXml();
        dsp.Save();
      }
    }

    /// <summary> Загрузка сборок </summary>
    private void LoadDspList()
    {
      if (_dspList.Count != 0) return;
      var files = Directory.GetFiles(Dsp.ConfigPath, AnyXmlRegEx);
      foreach (var file in files)
        try { _dspList.Add(Dsp.Load(file, _logger)); }
        catch (Exception ex)
        {
          _logger.WriteError(ex.Message, $"Загрузка обработчиков из {file}");
        }
    }

    /// <summary> Получить список Dsp по типу </summary>
    private void LoadDspListByType(DspType type)
    {
      if (_dspList.Count != 0 && _dspList[0].DspType == type) return;
      _dspList.Clear();
      var dspPrefix = type.FileNamePrefix().TrimEnd('_');
      var regEx = $"{dspPrefix}*{AnyXmlRegEx}";
      var files = Directory.GetFiles(Dsp.ConfigPath, regEx);
      foreach (var file in files)
        try { _dspList.Add(Dsp.Load(file, _logger)); }
        catch (Exception ex)
        {
          _logger.WriteError(ex.Message, $"Загрузка обработчиков из {file}");
        }
    }

    /// <summary> Загрузка обработчиков </summary>
    public void LoadProcessors()
    {
      AddProcessors(Directory.GetFiles(ProcPath, AnyDllRegEx));
    }

    /// <summary> Добавление обработчиков к списку </summary>
    public List<IProcessor> AddProcessors(string[] filePaths)
    {
      bool IsRelevant(Type type)
      {
        return type.IsClass && !type.IsAbstract &&
               typeof(IProcessor).IsAssignableFrom(type);
      }

      var result = new List<IProcessor>();
      foreach (var filePath in filePaths)
        try
        {
          var assembly = Assembly.LoadFile(filePath);
          foreach (var type in assembly.GetExportedTypes().Where(IsRelevant))
          {
            _cnt.RegisterType(typeof(IProcessor), type, type.Name, new InjectionConstructor(_logger));
            var processor = _cnt.Resolve<IProcessor>(type.Name);
            if (_processors.ContainsKey(processor.ProcName)) continue; // без повторений по имени
            result.Add(processor);
          }
        }
        catch (Exception ex)
        {
          _logger.WriteError(ex.Message, "Ошибка загрузки обработчика");
        }
      result.Sort();
      foreach (var processor in result)
        _processors.Add(processor.ProcName, processor);
      return result;
    }

    /// <summary> Установка обработчиков в сборки </summary>
    public void SetupProcessors()
    {
      foreach (var dsp in _dspList)
        dsp.SetProcessorsFromList(_processors);
    }

    /// <summary> Поиск сборки по ее имени </summary>
    /// <param name="name">Имя сборки</param>
    public Dsp GetDspByName(string name)
    {
      return DspList.FirstOrDefault(dsp => dsp.DspName == name);
    }

    public IProcessor GetProcessor(string typeName)
    {
      return string.IsNullOrEmpty(typeName) 
        ? null 
        : _cnt.Resolve<IProcessor>(typeName);
    }

    public IProcessor GetProcessor(Type type)
    {
      return GetProcessor(type?.Name);
    }
    #endregion

  }
}
