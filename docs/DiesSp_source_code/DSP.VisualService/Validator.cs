using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.VisualService
{
  /// <summary> Проверка акустик на допустимость на входе визуализаторов </summary>
  public class Validator
  {
    #region Consts
    private const string NoneSeriesByTypes = "Акустические данные подходящих типов не выбраны.";
    private const string NotEnoughSeries = "Недостаточно акустик для расчета";
    #endregion

    #region Fields
    private readonly string _visName; // имя визуализатора
    private readonly ILogger _logger; // журнал событий
    private AcsSeries[] _acsSeries;   // валидируемые акустические серии
    #endregion

    #region Constructors
    public Validator(string visName, IEnumerable<AcsSeries> acsSeriesList, ILogger logger)
    {
      _acsSeries = (acsSeriesList ?? throw new ArgumentNullException(nameof(acsSeriesList))).ToArray();
      _visName = visName;
      _logger = logger;
    }
    #endregion

    #region Methods
    /// <summary> Проверка и получение двух выбранных акустик </summary>
    public bool GetNumberOfSeries(int count)
    {
      if (_acsSeries.Length < count)
      {
        _logger.WriteMessage(NotEnoughSeries, EventLogEntryType.Error, _visName);
        return false;
      }   
      _acsSeries = _acsSeries.Take(count).ToArray();
      return true;
    }

    /// <summary> Получение списка сигналов </summary>
    public bool GetSeriesByType(AcsType type)
    {
      _acsSeries = _acsSeries.Where(ac => ac.Type == type).ToArray();
      if (_acsSeries.Any()) return true;
      _logger.WriteMessage(NoneSeriesByTypes, EventLogEntryType.Error, _visName);
      return false;
    }

    /// <summary> Получение списка сигналов </summary>
    public bool GetSeriesByTypes(params AcsType[] types)
    {
      Debug.Assert(null != types);

      var success =
        (0 == _acsSeries.Length ||
        (_acsSeries = _acsSeries.Where(ac => Array.IndexOf(types, ac.Type) >= 0).ToArray()).Length > 0);
      if (!success)
        _logger.WriteMessage(NoneSeriesByTypes, EventLogEntryType.Error, _visName);
      return success;
    }

    /// <summary> Проверка сигналов на совпадение по размерности </summary>
    public bool CheckSameSignals()
    {
      if (0 == _acsSeries.Length) return false;
      var first = _acsSeries.First();
      var rate = first.Rate;
      var units = first.Units;
      _acsSeries = _acsSeries.Where(ac => ac.Rate == rate && ac.Units == units).ToArray();
      return true;
    }

    /// <summary> Проверка сигналов на совпадение по размерности </summary>
    public bool CheckSameUnits()
    {
      if (0 == _acsSeries.Length) return false;
      var units = _acsSeries.First().Units;
      _acsSeries = _acsSeries.Where(ac => ac.Units == units).ToArray();
      return true;
    }

    /// <summary> Проверка спектров на совпадение по размерности и разрешению по частоте </summary>
    public bool CheckSameSpectrs()
    {
      if (0 == _acsSeries.Length) return false;
      var first = _acsSeries.First();
      var step = first.Step;
      var units = first.Units;
      _acsSeries = _acsSeries.Where(ac => Math.Abs(ac.Step - step) < 0.01 && ac.Units == units).ToArray();
      return true;
    }

    /// <summary> Возврат проверенного списка </summary>
    public AcsSeries[] Result => _acsSeries.Select(a => a.Copy()).ToArray();
    #endregion
  }
}
