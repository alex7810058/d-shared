using System;
using Dew.Signal;

namespace DSP.Processors.Common
{
  public enum FilterType
  {
    Butter,
    Bessel//,
    //Elliptic
  }

  /// <summary> Тип фильтра </summary>
  public enum FilterMode
  {
    LowPass,
    HighPass,
    BandPass,
    BandStop
  }
  
  /// <summary> Метод задания полосы фильтра </summary>
  public enum FilterBandMode
  {
    Center,
    Border
  }

  internal static class FilterCaptionExtensions
  {

    public static string BandStr(this Filter filter)
    {
      switch (filter.FilterMode)
      {
        case FilterMode.LowPass: return filter.HighFreq.ToString();
        case FilterMode.HighPass: return filter.LowFreq.ToString();
        default:
          switch (filter.FilterBandMode)
          {
            case FilterBandMode.Center:
              double centerFreq, bandWidth;
              FilterBandModeExtensions.ToCenterMode(filter.LowFreq, filter.HighFreq, out centerFreq, out bandWidth);
              return string.Format("{0:F3}**{1:F1}", bandWidth, centerFreq);
            /*case FilterBandMode.Border:*/
            default: return string.Format("{0:F1}-{1:F1}", filter.LowFreq, filter.HighFreq);
          }
      }
    }
    
    public static string ShortDescr(this Filter filter)
    {
      return string.Format("{0}:{1}Гц", filter.FilterMode.ShortCaption(), filter.BandStr());
    }

    public static string Descr(this Filter filter)
    {
      return string.Format("Фильтр {0} {1}-{2}; {3} Гц",
         filter.FilterType.ShortCaption(), filter.FilterMode.ShortCaption(), filter.Order, filter.BandStr());
    }
  }

  /// <summary> Класс расширений для типа фильтра </summary>
  public static class FilterTypeExtensions
  {
    #region Consts
    private const string ButterCaption = "Баттерворта";
    private const string BesselCaption = "Бесселя";

    private const string ButterName = "Butter";
    private const string BesselName = "Bessel";

    private const string ButterShort = "БТ";
    private const string BesselShort = "БC";
    #endregion

    #region Methods
    /// <summary> Имя типа фильтра </summary>
    public static string Caption(this FilterType type)
    {
      switch (type)
      {
        case FilterType.Bessel: return BesselCaption;
        /*case FilterType.Butter:*/ default: return ButterCaption;
      }
    }

    /// <summary> Короткое имя типа фильтра </summary>
    public static string ShortCaption(this FilterType type)
    {
      switch (type)
      {
        case FilterType.Bessel: return BesselShort;
        /*case FilterType.Butter:*/ default: return ButterShort;
      }
    }

    /// <summary> Тип фильтра из строкового представления </summary>
    public static FilterType ToFilterType(this string name)
    {
      switch (name)
      {
        case BesselName: return FilterType.Bessel;
        /*case ButterName:*/default: return FilterType.Butter;
      }
    }
    #endregion
  }

  /// <summary> Класс расширений для режима фильтра </summary>
  public static class FilterModeExtensions
  {
    #region Consts
    private const string LowPassCaption = "Нижних частот";
    private const string HighPassCaption = "Верхних частот";
    private const string BandPassCaption = "Полосовой";
    private const string BandStopCaption = "Режекторный";

    private const string LowPassShort = "ФНЧ";
    private const string HighPassShort = "ФВЧ";
    private const string BandPassShort = "ППФ";
    private const string BandStopShort = "ПЗФ";

    private const string LowPassName = "LowPass";
    private const string HighPassName = "HighPass";
    private const string BandPassName = "BandPass";
    private const string BandStopName = "BandStop";
    #endregion

    #region Methods
    public static FilterMode? GetFilterMode(bool onlyLowCond, bool onlyHighCond)
    {
      return onlyLowCond && onlyHighCond
        ? (FilterMode?)null
        : (onlyLowCond
          ? FilterMode.LowPass
          : (onlyHighCond
            ? FilterMode.HighPass
            : FilterMode.BandPass));
    }

    /// <summary> Описание типа фильтра </summary>
    public static string Caption(this FilterMode mode)
    {
      switch (mode)
      {
        case FilterMode.LowPass: return LowPassCaption;
        case FilterMode.HighPass: return HighPassCaption;
        case FilterMode.BandPass: return BandPassCaption;
        case FilterMode.BandStop: return BandStopCaption;
        default: return LowPassCaption;
      }
    }

    /// <summary> Короткое описание типа фильтра </summary>
    public static string ShortCaption(this FilterMode mode)
    {
      switch (mode)
      {
        case FilterMode.LowPass: return LowPassShort;
        case FilterMode.HighPass: return HighPassShort;
        case FilterMode.BandPass: return BandPassShort;
        case FilterMode.BandStop: return BandStopShort;
        default: return LowPassShort;
      }
    }

    /// <summary> Получение частот фильтра в виде массива </summary>
    public static double[] GetFilterFreqs(this FilterMode mode, double lowFreq, double highFreq, int sampleRate)
    {
      var mult = 2.0 / sampleRate;  // Dew-библиотечный коэффициент
      var low = Math.Min(lowFreq * mult, 1);
      var high = Math.Min(highFreq * mult, 1);
      switch (mode)
      {
        case FilterMode.LowPass: return new[] { high };
        case FilterMode.HighPass: return new[] { low };
        case FilterMode.BandPass: return new[] { low, high };
        case FilterMode.BandStop: return new[] { low, high };
        default: return new[] { high };
      }
    }

    /// <summary> Тип фильтра из строкового представления </summary>
    public static FilterMode ToFilterMode(this string name)
    {
      switch (name)
      {
        case LowPassName: return FilterMode.LowPass;
        case HighPassName: return FilterMode.HighPass;
        case BandPassName: return FilterMode.BandPass;
        case BandStopName: return FilterMode.BandStop;
        default: return FilterMode.LowPass;
      }
    }

    /// <summary> Dew-тип фильтра </summary>
    public static TFilterType ToDewFilterType(this FilterMode mode)
    {
      switch (mode)
      {
        case FilterMode.LowPass: return TFilterType.ftLowPass;
        case FilterMode.HighPass: return TFilterType.ftHighPass;
        case FilterMode.BandPass: return TFilterType.ftBandPass;
        case FilterMode.BandStop: return TFilterType.ftBandStop;
        default: return TFilterType.ftLowPass;
      }
    }
    #endregion
  }

  /// <summary> Класс расширений для метода задания полосы фильтра </summary>
  public static class FilterBandModeExtensions
  {
    public static FilterBandMode ToFilterMode(this bool centerMode)
    {
      return centerMode ? FilterBandMode.Center : FilterBandMode.Border;
    }

    public static bool IsCenterMode(this FilterBandMode bandMode)
    {
      return bandMode == FilterBandMode.Center;
    }

    /// <summary> Пересчет частот границ полосы в частоту центра полосы и ширину </summary>
    public static void ToCenterMode(double lowFreq, double highFreq, out double centerFreq, out double bandWidth)
    {
      centerFreq = Math.Sqrt(lowFreq * highFreq);
      bandWidth = highFreq / centerFreq;
    }

    /// <summary> Пересчет частоты центра полосы и ширины в частоты границ полосы </summary>
    public static void ToBorderMode(double centerFreq, double bandWidth, out double lowFreq, out double highFreq)
    {
      lowFreq = centerFreq / bandWidth;
      highFreq = centerFreq * bandWidth;
    }
  }
}
