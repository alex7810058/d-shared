using DSP.DataService;

namespace DSP.Processors.Scalar
{
  /// <summary> Тип скаляра </summary>
  public enum ScalarMode
  {
    Undefined = 0,
    ExpectedValue,
    Rms,
    Excess,
    PeakFactor,
    Peak,
    Scope
  }

  /// <summary> Класс расширений для типа скаляра </summary>
  public static class ScalarModeExtensions
  {
    #region Consts
    public const string ExpectedValueCaption  = "Мат.ожидание";
    public const string RmsCaption            = "СКЗ";
    public const string ExcessCaption         = "Эксцесс";
    public const string PeakFactorCaption     = "Пик-фактор";
    public const string PeakCaption           = "Пик";
    public const string ScopeCaption          = "Размах";
    public const string UndefinedCaption      = "Не определен";
    #endregion

    #region Methods
    /// <summary> Строковое представление типа скаляра </summary>
    public static string Caption(this ScalarMode scalarMode)
    {
      switch (scalarMode)
      {
        case ScalarMode.ExpectedValue:  return ExpectedValueCaption;
        case ScalarMode.Rms:            return RmsCaption;
        case ScalarMode.Excess:         return ExcessCaption;
        case ScalarMode.PeakFactor:     return PeakFactorCaption;
        case ScalarMode.Peak:           return PeakCaption;
        case ScalarMode.Scope:          return ScopeCaption;
        /*case ScalarMode.Undefined:*/ default: return UndefinedCaption;
      }
    }

    /// <summary> Тип скаляра из его строкового представления </summary>
    public static ScalarMode ToScalarMode(this string caption)
    {
      switch (caption)
      {
        case ExpectedValueCaption:  return ScalarMode.ExpectedValue;
        case RmsCaption:            return ScalarMode.Rms;
        case ExcessCaption:         return ScalarMode.Excess;
        case PeakFactorCaption:     return ScalarMode.PeakFactor;
        case PeakCaption:           return ScalarMode.Peak;
        case ScopeCaption:          return ScalarMode.Scope;
        /*case UndefinedCaption:*/ default: return ScalarMode.Undefined;
      }
    }

    /// <summary> Тип скаляра из маршрута </summary>
    public static ScalarMode ToScalarMode(this Route route)
    {
      if (route.Type != AcsType.Scalar) return ScalarMode.Undefined;
      switch (route.Mode)
      {
        case AcsMode.ExpectedValue: return ScalarMode.ExpectedValue;
        case AcsMode.Vibration:     return ScalarMode.Rms;
        case AcsMode.Excess:        return ScalarMode.Excess;
        case AcsMode.PeakFactor:    return ScalarMode.PeakFactor;
        case AcsMode.Peak:          return ScalarMode.Peak;
        case AcsMode.Scope:         return ScalarMode.Scope;
        default: return ScalarMode.Undefined;
      }
    }

    /// <summary> Режим снятия акустической информации из типа скаляра </summary>
    public static AcsMode ToAcsMode(this ScalarMode scalarMode)
    {
      switch (scalarMode)
      {
        case ScalarMode.ExpectedValue:  return AcsMode.ExpectedValue;
        case ScalarMode.Rms:            return AcsMode.Vibration;
        case ScalarMode.Excess:         return AcsMode.Excess;
        case ScalarMode.PeakFactor:     return AcsMode.PeakFactor;
        case ScalarMode.Peak:           return AcsMode.Peak;
        case ScalarMode.Scope:          return AcsMode.Scope;
        /*case ScalarMode.Undefined:*/ default: return AcsMode.Ordinary;
      }
    }
    #endregion
  }
}
