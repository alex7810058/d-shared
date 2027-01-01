using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using DSP.SupportServices;
using LinqToDB;

// ReSharper disable InconsistentlySynchronizedField

namespace DSP.DataService
{
  
  /// <summary> Служба доступа к данным </summary>
  public sealed class DataServiceLinq2db : IDataService
  {
    #region Fields
    private readonly ConnectionInfo _info;
    private Dictionary<string, List<Unit>> _cacheUnits = new Dictionary<string, List<Unit>>();
    private readonly object _sync = new object();

    #endregion

    #region Constructors
    public DataServiceLinq2db(ConnectionInfo info)
    {
      Debug.Assert(null != info);
      _info = info;
    }

    #endregion

    #region Operations
    #region Parameters
    /// <summary> Поиск параметра по идентификатору канала, извлекается самая новая запись </summary>
    public TechParameter GetParameter(int chanId)
    {
      using (var db = SadkoDb.Create(_info)) {
        return db.TechParameters
          .Where(n => n.ChanId == chanId)
          .OrderByDescending(m => m.Seconds)
          .FirstOrDefault();
      }
    }

    /// <summary>
    /// Поиск параметра по идентификатору канала и времени поступления, извлекается самая новая запись
    /// </summary>
    public TechParameter GetParameter(int chanId, DateTime from, DateTime to)
    {
      using (var db = SadkoDb.Create(_info)) {
        return db.TechParameters
        .Where(n => n.ChanId == chanId && n.Time>=from && n.Time < to)
        .OrderByDescending(m => m.Seconds)
        .FirstOrDefault();
      }
    }

    /// <summary> Поиск параметров по времени поступления </summary>
    public IList<TechParameter> GetParameters(DateTime from, DateTime to)
    {
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToArray(db.TechParameters.Where(n => n.Time >= from && n.Time < to));
      }
    }
    
    /// <summary> Обновить параметр </summary>
    public void UpdateParameter(TechParameter parameter)
    {
      if (null == parameter)
        throw new ArgumentNullException(nameof(parameter));
      using (var db = SadkoDb.Create(_info)) {
        db.Delete(parameter);
        db.Insert(parameter);
      }
    }

    /// <summary> Обновить параметры </summary>
    public void UpdateParameters(IEnumerable<TechParameter> parameters)
    {
      if (null == parameters)
        throw new ArgumentNullException(nameof(parameters));
      using (var db = SadkoDb.Create(_info)) {
        db.Update(parameters);
      }
    }

    /// <summary> Удалить параметр </summary>
    public void DeleteParameter(TechParameter parameter)
    {
      if (null == parameter)
        throw new ArgumentNullException(nameof(parameter));
      using (var db = SadkoDb.Create(_info)) {
        db.Delete(parameter);
      }
    }

    #endregion

    #region Acoustics
    /// <summary> Поиск акустических данных на заданную глубину хранения от текущего времени </summary>
    public IList<Acoustic> GetAcoustics(TimeSpan depth)
    {
      using (var db = SadkoDb.Create(_info)) {
        var dt = DateTime.Now - depth;
        return SadkoDb.ToArray(db.Acoustics.Where(n => n.Time > dt));
      }
    }

    /// <summary> Обновить акустические данные </summary>
    public void UpdateAcoustic(Acoustic acoustic)
    {
      if (null == acoustic)
        throw new ArgumentNullException(nameof(acoustic));
      var isNew = (acoustic.AcsId == 0);
      using (var db = SadkoDb.Create(_info)) {
        if (isNew)
          acoustic.AcsId = db.InsertWithInt32Identity(acoustic);
        else
          db.Update(acoustic);
      }
    }

    #endregion

    #region Plants
    /// <summary> Запросить все предприятия </summary>
    public List<Plant> GetPlants()
    {
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToList(db.Plants);
      }
    }
    #endregion

    #region Houses
    /// <summary> Запросить все цеха у данного предприятия </summary>
    public List<House> GetHouses(Plant plant)
    {
      if (null == plant)
        throw new ArgumentNullException(nameof(plant));
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToList(db.Houses.Where(h => h.PlantId == plant.PlantId));
      }
    }
    #endregion

    #region Units
    public Unit[] GetUnits()
    {
      if (0 == _cacheUnits.Count)
        lock (_sync) if (0 == _cacheUnits.Count) UpdateUnitCache();
      return _cacheUnits.Values.SelectMany(t => t).ToArray();
    }

    public List<Unit> GetUnits(string unitId)
    {
      if (string.IsNullOrEmpty(unitId)) 
        return new List<Unit>();
      if (0 == _cacheUnits.Count)
        lock (_sync) if (0 == _cacheUnits.Count) UpdateUnitCache();
      return _cacheUnits.TryGetValue(unitId, out var units) 
        ? units 
        : new List<Unit>();
    }

    /// <summary>
    /// Обновить кэш агрегатов
    /// </summary>
    private void UpdateUnitCache()
    {
      SadkoDb db = null;
      try {
        db = SadkoDb.Create(_info);
        var units = SadkoDb.ToArray(db.Units.OrderBy(u => u.UnitId));
        var result = units.GroupBy(u => u.UnitId).ToDictionary(g => g.Key, g => g.ToList());
        lock (_sync) _cacheUnits = result;
      }
      finally {
        db?.Dispose();
      }
    }

    /// <summary> Запросить все цеха у данного предприятия </summary>
    public IList<Unit> GetUnits(House house)
    {
      if (null == house)
        throw new ArgumentNullException(nameof(house));
      return GetUnits().Where(u => u.HouseId == house.HouseId).ToArray();
    }

    /// <summary> Запросить максимальную опору у агрегата </summary>
    public int GetMaxPtNo(string unitId)
    {
      return GetUnits(unitId).MaxOrDefault(n => n.PtNo, 0);
    }

    /// <summary> Запросить минимальную опору у агрегата </summary>
    public int GetMinPtNo(string unitId)
    {
      return GetUnits(unitId).MinOrDefault(n => n.PtNo, 0);
    }
    #endregion

    #region Acoustic
    /// <summary> Запросить acoustic данные у агрегата за дату </summary>
    public IList<Acoustic> GetAcousticsOnTime(string unitId, DateTime time, AcsType acsType)
    {
      if (string.IsNullOrEmpty(unitId)) return new Acoustic[0];
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToArray(db.Acoustics.Where(n => n.UnitId == unitId && n.Time == time && n.Type == acsType));
      }
    }

    /// <summary> Запросить все данные удовлетворяющие критерию поиска </summary>
    public IList<Acoustic> GetAcousticFrom(string unitId, DateTime time, int ptNo)
    {
      if (string.IsNullOrEmpty(unitId)) return new Acoustic[0];
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToArray(db.Acoustics.Where(n => n.UnitId == unitId && n.Time == time && n.PtNo == ptNo));
      }
    }

    /// <summary> Вывести все даты измерений акустических данных на агрегате </summary>
    public IList<DateTime> GetAcousticTimes(string unitId)
    {
      if (string.IsNullOrEmpty(unitId)) return new DateTime[0];
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToArray(db.Acoustics
          .Where(d => d.UnitId == unitId)
          .Select(n => n.Time)
          .OrderByDescending(t => t)
          .Distinct());
      }
    }

    /// <summary> Удалить все данные у агрегата за дату </summary>
    public int DeleteAcoustics(string unitId, DateTime time)
    {
      if (string.IsNullOrEmpty(unitId)) return 0;
      using (var db = SadkoDb.Create(_info)) {
        return db.Acoustics.Where(a => a.UnitId==unitId && a.Time == time).Delete();
      }
    }

    /// <summary> Удалить все данные у агрегата </summary>
    public int DeleteAcoustics(string unitId)
    {
      if (string.IsNullOrEmpty(unitId)) return 0;
      using (var db = SadkoDb.Create(_info)) {
        return db.Acoustics.Where(a => a.UnitId == unitId).Delete();
      }
    }

    /*
    public void DeleteAcoustics(IEnumerable<Acoustic> acoustics)
    {
      if (null == acoustics)
        throw new ArgumentNullException(nameof(acoustics));
      using (var db = SadkoDb.Create(_info)) {
        foreach (var acs in acoustics) {
          var delAcs = db.Acoustic.Select(n => n).Where(a =>
            a.UnitId == acs.UnitId && a.Time == acs.Time && a.PtNo == acs.PtNo && a.Sec == acs.Sec &&
            a.SerNo == acs.SerNo && a.Type == acs.Type && a.DevType == acs.DevType &&
            a.Direction == acs.Direction && a.FilterFreq == acs.FilterFreq && a.NumAvg == acs.NumAvg &&
            a.Size == acs.Size && a.Enabled == acs.Enabled && a.Mode == acs.Mode &&
            a.Units == acs.Units).ToList();
          foreach (var dacs in delAcs)
            db.Delete(dacs);
        }
      }
    }
    */

    public void DeleteAcoustics(IEnumerable<Acoustic> acoustics)
    {
      if (null == acoustics)
        throw new ArgumentNullException(nameof(acoustics));
      var acsArr = acoustics.ToArray();
      var acsIds = acsArr.Select(a => a.AcsId).Where(n => 0 != n).ToArray();
      using (var db = SadkoDb.Create(_info)) {
        db.Acoustics.Delete(a => acsIds.Contains(a.AcsId));
      }
    }

    /// <summary> Обновить акустические данные </summary>
    public void InsertAcoustics(IEnumerable<Acoustic> acoustics)
    {
      if (null == acoustics)
        throw new ArgumentNullException(nameof(acoustics));
      var acsArr = acoustics.ToArray();
      if(acsArr.Length == 0) return;
      using (var db = SadkoDb.Create(_info)) {
        foreach (var a in acsArr)
          a.AcsId = db.InsertWithInt32Identity(a);
      }
    }

    /// <summary> Обновить акустические данные </summary>
    public void InsertAcoustic(Acoustic acoustic)
    {
      if (null == acoustic)
        throw new ArgumentNullException(nameof(acoustic));
      using (var db = SadkoDb.Create(_info)) {
        acoustic.AcsId = db.InsertWithInt32Identity(acoustic);
      }
    }
    #endregion

    #region Route
    /// <summary> Запросить маршрут агрегата </summary>
    public IList<Route> GetRouteFromUnit(string unitId)
    {
      if (string.IsNullOrEmpty(unitId)) return new Route[0];
      using (var db = SadkoDb.Create(_info)) {
        return SadkoDb.ToArray(db.Routes.Where(r => r.UnitId == unitId));
      }
    }
    #endregion
    #endregion

  }
  
}
