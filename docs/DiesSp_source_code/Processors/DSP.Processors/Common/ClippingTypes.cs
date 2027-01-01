using System;

namespace DSP.Processors.Common
{
  public enum ClippingType
  {
    Count,
    Energy
  }

  public enum SetpointType
  {
    Absolute,
    Relative
  }

  public static class ClippingTypeExtensions
  {
    #region Consts
    private const string SetpointAbsolute =     "Абсолютный";
    private const string SetpointRelative =     "Относительно СКЗ";
    private const string ClippingCount =        "Количество";
    private const string ClippingEnergy =       "Энергия";
    private const string ClippingCountSymbol =  "N";
    private const string ClippingEnergySymbol = "E";
    #endregion

    #region Methods
    public static string Caption(this ClippingType type)
    {
      switch (type)
      {
        case ClippingType.Count:  return ClippingCount;
        case ClippingType.Energy: return ClippingEnergy;
        default: return ClippingCount;
      }
    }

    public static string Caption(this SetpointType type)
    {
      switch (type)
      {
        case SetpointType.Absolute: return SetpointAbsolute;
        case SetpointType.Relative: return SetpointRelative;
        default: return SetpointAbsolute;
      }
    }

    public static ClippingType ToClippingType(this string type)
    {
      switch (type)
      {
        case ClippingCount:   return ClippingType.Count;
        case ClippingEnergy:  return ClippingType.Energy;
        default: return ClippingType.Count;
      }
    }

    public static SetpointType ToSetpointType(this string type)
    {
      switch (type)
      {
        case SetpointAbsolute:  return SetpointType.Absolute;
        case SetpointRelative:  return SetpointType.Relative;
        default: return SetpointType.Absolute;
      }
    }

    private static string ToSymbol(this ClippingType type)
    {
      switch (type)
      {
        case ClippingType.Count:  return ClippingCountSymbol;
        case ClippingType.Energy: return ClippingEnergySymbol;
        default: return ClippingCountSymbol;
      }
    }

    public static string ShortDescr(this Clipping clipping)
    {
      var setpointString = clipping.SetpointType == SetpointType.Absolute
        ? clipping.Setpoint.ToString("F2")
        : string.Format("{0:F0}%", clipping.Setpoint * 100.0);
      return string.Format("Клип{0} {1} *{2:F2}", clipping.ClippingType.ToSymbol(), setpointString, clipping.Norm);
    }
    #endregion
  }
}