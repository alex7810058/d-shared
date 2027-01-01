using System;
using System.Threading;
using Unity;

namespace DSP.SupportServices
{
  public static class My
  {
    private static bool _disposed;

    private static readonly Lazy<IUnityContainer> _contaner = new Lazy<IUnityContainer>(
      ()=>new UnityContainer(), LazyThreadSafetyMode.PublicationOnly
    );

    public static IUnityContainer Container => _contaner.Value;

    public static void Dispose()
    {
      if (!_disposed) {
        Container?.Dispose();
        _disposed = true;
      }
    }
  }
}
