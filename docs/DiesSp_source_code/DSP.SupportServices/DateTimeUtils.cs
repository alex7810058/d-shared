using System;

namespace DSP.SupportServices
{
  /// <summary> Класс работы с датой и временем </summary>
  public static class DateTimeUtils
  {
    #region Properties
    public static DateTime MinDateTime = new DateTime(1970, 1, 1);
    public static uint MinTime = 0;
    #endregion

    #region Static operations
    /// <summary> Перевод даты uint->DateTime </summary>
    /// <param name="time">Секунды с 1970г.</param>
    /// <returns>DateTime</returns>
    public static DateTime Time2DateTime(this uint time)
    {
      return MinDateTime.AddSeconds(time);
    }
    /// <summary> Перевод даты DateTime->uint </summary>
    /// <param name="dateTime">DateTime</param>
    /// <returns>Секунды с 1970г.</returns>
    public static uint DateTime2Time(this DateTime dateTime)
    {
      return Convert.ToUInt32((dateTime - MinDateTime).TotalSeconds);
    }
    #endregion
  }
}
