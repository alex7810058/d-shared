using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  public static class AcsScaleHelper
  {
    public static IProcessor ProcessorFromScale(AcsScale scale, ILogger logger)
    {
      return (scale == AcsScale.Lin)
        ? (IProcessor)new LogScale(logger)
        : new LinScale(logger);
    }
  }
}
