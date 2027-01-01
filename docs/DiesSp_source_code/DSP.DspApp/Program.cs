using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Common;
using DSP.Processors.Full;
using DSP.Processors.Ordinary;
using DSP.Processors.Phase;
using DSP.Processors.Rounded;
using DSP.Processors.Scalar;
using DSP.SupportServices;
using DSP.DataService.Profile;
using Unity;
using Unity.Lifetime;

namespace DSP.DspApp
{
  /// <summary> Расчет акустик по маршрутам в безоконном режиме </summary>
  internal class Program : IDisposable
  {
    #region Consts
    private const string ResultMessage = "Обработка сигналов агрегата {0} завершена.\n" +
                                         "Акустик расcчитано: {1}\n{2}";
    private const string DiesSpComment = "Рассчитано в Dies SP ";
    private const string SystemTitle = "Dies Signal Processing";
    #endregion

    #region Fields
    // сервис доступа к данным
    private IDataService _dataService;
    // журнал событий
    private ILogger _logger;
    // менеджер Dsp
    private DspManager _dspManager;
    // выбранный агрегат
    private string _unitId;
    // выбранная дата
    private DateTime _date;
    // флаг перезаписи 
    private bool _overwrite;
    // флаг пользовательского интерфейса 
    private static bool _ui;
    // список нерасчитанных акустик
    private readonly List<string> _failCaptions = new List<string>();
    // количество успешно расчитанных акустик
    private int _successCount;
    // дата и время расчета
    private DateTime _dateTime;
    private readonly List<Acoustic> _acoustics = new List<Acoustic>();
    #endregion

    #region Methods
    /// <summary> The main entry point for the application. </summary>
    [STAThread]
    private static int Main(string[] args)
    {
#if DEBUG
      Debugger.Launch();
#endif
      var prg = new Program();
      try {
        return prg.Run(args);
      }
      catch (Exception ex) {
        WriteError(ex.Message, SystemTitle);
      }
      finally {
        prg.Dispose();
      }
      return 1;
    }

    #region Operations
    public int Run(string[] args)
    {
      if (args.Length < 2) return 0;
      _unitId = args[0];
      _date = Convert.ToDateTime(args[1]);
      _overwrite = args.Length > 2 && Convert.ToBoolean(args[2]);
      _ui = args.Length > 3 && Convert.ToBoolean(args[3]);
      _dateTime = DateTime.Now;

      var container = My.Container;
      ConfigureContainer(container);
      // MessageBox.Show("Начинаем обработку...",SystemTitle, MessageBoxButtons.OK, MessageBoxIcon.Information);
      return Process();
    }

    #endregion

    private static void WriteError(string msg, string source)
    {
      var container = My.Container;
      if (container.IsRegistered<ILogger>()) {
        var logger = container.Resolve<ILogger>();
        logger.WriteError(msg, source);
      }
      if (_ui)
        MessageBox.Show(@"Расчет прерван из-за ошибки:\n" + msg,
          SystemTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    /// <summary> Конфигурирование контейнера Unity </summary>
    /// <param name="container">Контейнер Unity</param>
    private void ConfigureContainer(IUnityContainer container)
    {
      // Загрузка настроек приложения
      Profile.BaseDirectory = AppDomain.CurrentDomain.BaseDirectory;
      var profile = Profile.Create();
      var iniStg = new IniFileStorage(){Path = PathHelper.DiesProfilePath};
      var connStr = iniStg.GetString("General", "ArchiveConn", "Provider=MSDASQL.1;Data Source=Sadko32");
      var ci = ConnectionInfo.Parse(connStr);
      _dataService = new DataServiceLinq2db(ci);
      _logger = new TextFileLogger("DspApp.Log");
      _dspManager = new DspManager(container, _logger);
      container
        .RegisterInstance(_logger, new ContainerControlledLifetimeManager())
        .RegisterInstance(profile, new ContainerControlledLifetimeManager())
        .RegisterInstance(_dataService, new ContainerControlledLifetimeManager())
        .RegisterInstance(_dspManager, new ContainerControlledLifetimeManager());
    }


    /// <summary> Обработка </summary>
    /// <returns>Кол-во полученных результатов</returns>
    private int Process()
    {
      var resCount = 0;
      try
      {
        // Полный маршрут
        var route = _dataService.GetRouteFromUnit(string.Concat(_unitId, @"%%9"));
        // очистим маршрут для полных спектров
        route = Refine4FullSpc(route).ToArray();
        if (route.Count == 0) return resCount;
        var maxPtNo = route.Max(e => e.PtNo);
        // проходим по имеющимся опорам
        for (var ptNo = 1; ptNo <= maxPtNo; ptNo++)
          resCount += WorkWithPtNo(ptNo, route);
        _dataService.InsertAcoustics(_acoustics);
        var failCount = _failCaptions.Count;
        if (failCount > 0 && _ui) {
          var txt = string.Join("\n", _failCaptions.Take(15));
          var term = (failCount > 15 ? "\n..." : string.Empty);
          var msg = $"Нераcсчитанные акустики:\n{txt}{term}";
          MessageBox.Show(string.Format(ResultMessage, _unitId, _successCount, msg),
            SystemTitle, MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
      }
      catch (Exception ex)
      {
        WriteError(ex.Message, "DspApp.Process()");
      }
      return resCount;
    }

    /// <summary> Обработка по опоре </summary>
    /// <returns>Кол-во полученных результатов</returns>
    private int WorkWithPtNo(int ptNo, IEnumerable<Route> route)
    {
      var resCount = 0;
      var acoustics = _dataService.GetAcousticFrom(_unitId, _date, ptNo).ToArray();
      var signals = acoustics.Where(a => a.Type == AcsType.Signal && a.Enabled && a.Mode!= AcsMode.Rounded).ToArray();
      // Элементы маршрута для выбранной опоры
      var routeElems = route.Where(elem => elem.PtNo == ptNo);
      if (signals.Length == 0) {
        _failCaptions.AddRange(routeElems.Select(e => e.Caption));
        return resCount;
      }
      foreach (var routeElem in routeElems) {
        List<Acoustic> result = null;
        List<AcsSeries> series;
        if (routeElem.Mode != AcsMode.FullSpectr)
          series = signals.Where(a => a.Direction == routeElem.Direction).Select(ac => new AcsSeries(ac)).ToList();
        else
          series = signals
            .Where(a => a.Direction.IsRadial() && a.UpperFreq == routeElem.UpperFreq)
            .Select(ac => new AcsSeries(ac)).ToList();
        // Определяем тип результата
        var dspType = routeElem.ToDspType();
        // Выбираем Dsp, способные выдать такой результат
        _dspManager.LoadByType(dspType);
        foreach (var dsp in _dspManager.DspList) {
          if (routeElem.Mode != AcsMode.FullSpectr) {
            if (TryStartDsp(dsp, routeElem, series, out result)) break;
          }
          else
            if (TryStartDsp2(dsp, routeElem, series, out result)) break;
        }
        if (null == result && !TryStartDefaultDsp(dspType, routeElem, series, out result)) {
          _failCaptions.Add(routeElem.Caption);
          continue;
        }
        _successCount++;
        resCount += result.Count;
        foreach (var r in result) {
          var copy = FindMatching(r, acoustics);
          if (null != copy)  // Id найден - запись обновляем
          {
            r.AcsId = copy.AcsId;
            _acoustics.Remove(r);
            _dataService.UpdateAcoustic(r);
          }
          else // новая запись
            _acoustics.Add(r);
        }
      }
      return resCount;
    }

    /// <summary> Запуск Dsp </summary>
    /// <param name="dsp">Запускаемый Dsp</param>
    /// <param name="routeElem">Элемент маршрута</param>
    /// <param name="acoustics">Набор акустик для подачи на вход</param>
    /// <param name="result">Результат обработки</param>
    /// <returns>Обработка успешно проведена</returns>
    private bool TryStartDsp(Dsp dsp, Route routeElem, IEnumerable<AcsSeries> acoustics, out List<Acoustic> result)
    {
      result = null;
      dsp.GetParametersFromRoute(routeElem);
      if (!dsp.CanProduce(routeElem.Mode)) return false;

      var src = acoustics
        .OrderBy(s => s.Frequency / s.Size)
        .Select(acs => acs.Copy())
        .Select(acs => ConvertUnits(acs, routeElem))
        .Where(series => null != series);
      foreach (var series in src)
      {
        // вся обработка в линейном масштабе
        if (series.Scale == AcsScale.Log)
          new LinScale(_logger).Start(series);
        if (series.Type == AcsType.Signal)
          new Center(_logger).Start(series);
        if (!dsp.Start(series)) continue;
        // обработка результата
        if (series.Scale != routeElem.Scale)
          AcsScaleHelper.ProcessorFromScale(series.Scale, _logger).Start(series);
        result = new List<Acoustic> {series.GetAcoustic()};
        foreach (var r in result)
        {
          if (r.Type == AcsType.Scalar)
          {
            routeElem.GetLimits(out var low, out var high);
            r.SetLimits(low, high);
          }
          r.Comment += DiesSpComment + _dateTime;
        }
        return true;
      }
      return false;
    }

    /// <summary> Запуск Dsp </summary>
    /// <param name="dsp">Запускаемый Dsp</param>
    /// <param name="routeElem">Элемент маршрута</param>
    /// <param name="acoustics">Набор акустик для подачи на вход</param>
    /// <param name="result">Результат обработки в виде набора данных</param>
    /// <returns>Обработка успешно проведена</returns>
    private bool TryStartDsp2(Dsp dsp, Route routeElem, IEnumerable<AcsSeries> acoustics,
      out List<Acoustic> result)
    {
      result = null;
      dsp.GetParametersFromRoute(routeElem);
      if (!dsp.CanProduce(routeElem.Mode)) return false;

      //var series = acoustics.Select(acs => acs.Copy()).Select(acs => CorrectUnits(acs, routeElem)).ToList();
      var series = acoustics.Select(acs => acs.Copy()).ToList();
      // вся обработка в линейном масштабе
      foreach (var s in series)
      {
        if (s.Scale == AcsScale.Log)
          new LinScale(_logger).Start(s);
        new Center(_logger).Start(s);
      }
      if (!dsp.Start(series)) return false;
      // обработка результата
      result = new List<Acoustic>(series.Select(s => s.GetAcoustic()));
      for (var i = 0; i < result.Count; i++)
      {
        var r = result[i];
        if (!routeElem.Validate2(r)) return false;
        if (r.Type == AcsType.Scalar)
        {
          routeElem.GetLimits(out var low, out var high);
          r.SetLimits(low, high);
        }
        r.Comment += DiesSpComment + _dateTime + " " + r.Comment +", получен из: " + series[i].SourceDescr;
      }
      return true;
    }

    /// <summary>
    /// Преобразование ед. измерения серии к ед. измерения маршрута
    /// </summary>
    /// <param name="series">Серия данных</param>
    /// <param name="routeElem">Целевой элемент</param>
    /// <returns></returns>
    private AcsSeries ConvertUnits(AcsSeries series, Route routeElem)
    {
      var tgtType = routeElem.Type;
      if (!(tgtType==AcsType.Signal || tgtType==AcsType.Spectr)) return series;

      var tgtUnits = routeElem.Units;
      if (tgtUnits != AcsUnits.Accel && tgtUnits != AcsUnits.Speed && tgtUnits != AcsUnits.Mkm) return null;

      var integ = new Integrate(_logger);
      var diff = new Differentiate(_logger);
      switch (series.Units)
      {
        case AcsUnits.Accel:
          if (tgtUnits == AcsUnits.Speed || tgtUnits == AcsUnits.Mkm)
            integ.Start(series);
          if (tgtUnits == AcsUnits.Mkm)
            integ.Start(series);
          break;
        case AcsUnits.Speed:
          if (tgtUnits == AcsUnits.Accel)
            diff.Start(series);
          if (tgtUnits == AcsUnits.Mkm)
            integ.Start(series);
          break;
        case AcsUnits.Mkm:
          if (tgtUnits == AcsUnits.Speed || tgtUnits == AcsUnits.Accel)
            diff.Start(series);
          if (tgtUnits == AcsUnits.Accel)
            diff.Start(series);
          break;
        default: return null;
      }
      return series;
    }

    private bool TryStartDefaultDsp(DspType dspType, Route routeElem, IEnumerable<AcsSeries> acoustics,
      out List<Acoustic> result)
    {
      result = null;
      IProcessor proc;
      switch (dspType)
      {
        case DspType.Ordinary:  proc = _dspManager.GetProcessor(typeof(OrdSpectr)); break;
        case DspType.Phase:     proc = _dspManager.GetProcessor(typeof(PhaseSpectr)); break;
        case DspType.Rounded:   proc = _dspManager.GetProcessor(typeof(RoundedSpectr)); break;
        case DspType.Scalar:    proc = _dspManager.GetProcessor(typeof(CalcScalar)); break;
        case DspType.Full:      proc = _dspManager.GetProcessor(typeof(FullSpectrCore)); break;
        default: return false;
      }
      var dsp = new Dsp(dspType.FileNamePrefix(), _logger);
      dsp.Processors.Add(new ProcProxy(proc));
      switch (dspType)
      {
        case DspType.Full:  return TryStartDsp2(dsp, routeElem, acoustics, out result);
      }
      return TryStartDsp(dsp, routeElem, acoustics, out result);
    }

    /// <summary> Поиск записи с теми же параметрами </summary>
    /// <param name="src">акустика с образцом набора параметров</param>
    /// <param name="acList">список акустик из базы</param>
    /// <returns>Копия образца</returns>
    private Acoustic FindMatching(Acoustic src, IEnumerable<Acoustic> acList)
    {
      return acList.FirstOrDefault(ac => 
        (_overwrite || (ac.Comment != null &&  ac.Comment.Contains(DiesSpComment))) && 
        ac.PtNo == src.PtNo &&
        ac.Direction == src.Direction &&
        ac.Type == src.Type &&
        ac.Mode == src.Mode &&
        ac.Units == src.Units &&
        ac.Scale == src.Scale &&
        ac.Size == src.Size &&
        ac.UpperFreq == src.UpperFreq &&
       // Math.Abs(src.FilterFreq - (ac.FilterFreq < 100.0f ? ac.FilterFreq * 1000.0f : ac.FilterFreq)) < 0.1f &&
        ac.NumAvg == src.NumAvg);
    }

    /// <summary>
    /// Очистка маршрута от дублирующих элементов полных спектров
    /// </summary>
    /// <param name="route">Исходный маршрут</param>
    /// <returns>Очищенный маршрут</returns>
    private static IEnumerable<Route> Refine4FullSpc(ICollection<Route> route)
    {
      if (route.Count == 0) return route;
      //для полных спектров используем только один спектр v и h направления по каждой опоре
      var fullSpc = route
        .Where(ri => ri.Mode == AcsMode.FullSpectr && ri.Direction.IsRadial())
        .GroupBy(ri => ri.PtNo, (ptNo, items) => items.First());
      // остальные элементы
      var others = route.Where(ri => ri.Mode != AcsMode.FullSpectr);
      return others.Concat(fullSpc);
    }

    #endregion

    #region IDisposable Members
    private bool _disposed;
    public void Dispose()
    {
      if (_disposed) return;
      My.Dispose();
      _disposed = true;
    }
    #endregion

  }
}
