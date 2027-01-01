using DSP.DataService;

namespace DSP.DspService.Dsp
{
  /// <summary> Тип Dsp или обработчика </summary>
  public enum DspType
  {
    Common = 0,   // Приоритеты
    Ordinary = 1,
    Phase = 2,
    Rounded = 3,
    Scalar = 4,
    Full
  }

  public static class DspTypeExtensions
  {
    /// <summary> Префикс в имени файла конфигурации Dsp </summary>
    public static string FileNamePrefix(this DspType type)
    {
      switch (type)
      {
        case DspType.Ordinary: return "Ord_";
        case DspType.Phase: return "Phase_";
        case DspType.Rounded: return "Round_";
        case DspType.Scalar: return "Scalar_";
        case DspType.Full: return "Full_";
        /*case DspType.Common:*/
        default: return "Common_";
      }
    }

    /// <summary> Определить тип DSP по маршруту </summary>
    public static DspType ToDspType(this Route route)
    {
      switch (route.Type)
      {
        case AcsType.Scalar: return DspType.Scalar;
        case AcsType.Signal: return DspType.Common;
        case AcsType.Spectr:
          switch (route.Mode)
          {
            case AcsMode.Ordinary: return DspType.Ordinary;
            case AcsMode.Rounded: return DspType.Rounded;
            case AcsMode.PhaseSpectr: return DspType.Phase;
            case AcsMode.FullSpectr: return DspType.Full;
            default: return DspType.Common;
          }
        default: return DspType.Common;
      }
    }

    /// <summary> Тип Dsp по имени файла </summary>
    public static DspType ToDspType(this string fileName)
    {
      var prefix = fileName.Split('_')[0];
      switch (prefix)
      {
        case "Ord": return DspType.Ordinary;
        case "Phase": return DspType.Phase;
        case "Round": return DspType.Rounded;
        case "Scalar": return DspType.Scalar;
        case "Full": return DspType.Full;
        /*case "Common":*/
        default: return DspType.Common;
      }
    }
  }
}
