using System;
using System.Collections.Generic;
using JetBrains.Annotations;

namespace DSP.DataService
{
  /// <summary> Служба доступа к данным </summary>
  public interface IDataService
  {

    #region Operations

    #region Parameters

    /// <summary> Поиск параметра по идентификатору канала, извлекается самая новая запись </summary>
    TechParameter GetParameter(int chanId);

    /// <summary>
    /// Поиск параметра по идентификатору канала и времени поступления, извлекается самая новая запись
    /// </summary>
    TechParameter GetParameter(int chanId, DateTime from, DateTime to);

    /// <summary> Поиск параметров по времени поступления </summary>
    [NotNull]
    IList<TechParameter> GetParameters(DateTime from, DateTime to);

    /// <summary> Обновить параметр </summary>
    void UpdateParameter(TechParameter parameter);

    /// <summary> Обновить параметры </summary>
    void UpdateParameters(IEnumerable<TechParameter> parameters);

    /// <summary> Удалить параметр </summary>
    void DeleteParameter(TechParameter parameter);

    #endregion

    #region Acoustics

    /// <summary> Поиск акустических данных на заданную глубину хранения от текущего времени </summary>
    [NotNull]
    IList<Acoustic> GetAcoustics(TimeSpan depth);

    /// <summary> Обновить акустические данные </summary>
    void UpdateAcoustic(Acoustic acoustic);

    #endregion

    #region Plants

    /// <summary> Запросить все предприятия </summary>
    [NotNull]
    List<Plant> GetPlants();
    #endregion

    #region Houses

    /// <summary> Запросить все цеха у данного предприятия </summary>
    [NotNull]
    List<House> GetHouses(Plant plant);
    #endregion

    #region Units

    /// <summary> Запросить все цеха у данного предприятия </summary>
    [NotNull]
    IList<Unit> GetUnits(House house);

    /// <summary> Запросить максимальную опору у агрегата </summary>
    int GetMaxPtNo(string unitId);

    /// <summary> Запросить минимальную опору у агрегата </summary>
    int GetMinPtNo(string unitId);
    #endregion

    #region Acoustic

    /// <summary> Запросить acoustic данные у агрегата за дату </summary>
    [NotNull]
    IList<Acoustic> GetAcousticsOnTime(string unitId, DateTime time, AcsType acsType);

    /// <summary> Запросить все данные удовлетворяющие критерию поиска </summary>
    [NotNull]
    IList<Acoustic> GetAcousticFrom(string unitId, DateTime time, int ptNo);

    /// <summary> Вывести все даты измерений акустических данных на агрегате </summary>
    [NotNull]
    IList<DateTime> GetAcousticTimes(string unitId);

    /// <summary> Удалить все данные у агрегата за дату </summary>
    int DeleteAcoustics(string unitId, DateTime time);

    /// <summary> Удалить все данные у агрегата </summary>
    int DeleteAcoustics(string unitId);

    void DeleteAcoustics(IEnumerable<Acoustic> acoustics);

    /// <summary> Обновить акустические данные </summary>
    void InsertAcoustics(IEnumerable<Acoustic> acoustics);

    /// <summary> Обновить акустические данные </summary>
    void InsertAcoustic(Acoustic acoustic);
    #endregion

    #region Route

    /// <summary> Запросить маршрут агрегата </summary>
    [NotNull]
    IList<Route> GetRouteFromUnit(string unitId);
    #endregion
    #endregion
  }
}
