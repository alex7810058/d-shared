using System;
using System.Globalization;

namespace DSP.SupportServices
{
  // ReSharper disable PossibleNullReferenceException
  // ReSharper disable AssignNullToNotNullAttribute
  public static class ConvertHelper
  {
    public static string ToText(this double d)
    {
      return d.ToString("F", CultureInfo.InvariantCulture);
    }

    public static string ToText(this float f)
    {
      return f.ToString("F", CultureInfo.InvariantCulture);
    }

    public static double ToDouble(this string str)
    {
      double d;
      return double.TryParse(str, NumberStyles.Any, CultureInfo.InvariantCulture, out d) ? d : 0;
    }

    public static float ToFloat(this string str)
    {
      float f;
      return float.TryParse(str, NumberStyles.Any, CultureInfo.InvariantCulture, out f) ? f : 0;
    }

    public static string ToText(this int i)
    {
      return i.ToString(CultureInfo.InvariantCulture);
    }

    public static int ToInt(this string str)
    {
      if (string.IsNullOrEmpty(str)) return 0;
      int i;
      return int.TryParse(str, NumberStyles.Integer, CultureInfo.InvariantCulture, out i) ? i : 0;
    }

    public static string ToText(this bool b)
    {
      return b.ToString(CultureInfo.InvariantCulture);
    }

    public static bool ToBool(this string str)
    {
      if (string.IsNullOrEmpty(str)) return false;
      bool b;
      return bool.TryParse(str, out b) && b;
    }

    public static string ToText(this Enum e)
    {
      return e.ToString();
    }

    public static TEnum ToEnum<TEnum>(this string str) where TEnum: struct
    {
      if (string.IsNullOrEmpty(str)) return default(TEnum);
      TEnum e;
      Enum.TryParse(str, true, out e);
      return e;
    }
    public static TEnum ToEnum<TEnum>(this int i) where TEnum : struct
    {
      if (!Enum.IsDefined(typeof(TEnum), i)) return default(TEnum);
      return (TEnum)Enum.ToObject(typeof(TEnum), i);
    }
    public static TEnum ToEnum<TEnum>(this object o) where TEnum : struct
    {
      if (!Enum.IsDefined(typeof(TEnum), o)) return default(TEnum);
      return (TEnum)Enum.ToObject(typeof(TEnum), o);
    }

  }
  // ReSharper restore AssignNullToNotNullAttribute
  // ReSharper restore PossibleNullReferenceException

}
